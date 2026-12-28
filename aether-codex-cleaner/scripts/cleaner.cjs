// Aether Codex Cleaner 0.3.2 | No packages, background service, logging or telemetry.
// Undocumented Cloud RPC. One archived, user-created standalone conversation per launch.
'use strict';
const {parseArchive,chooseLocal}=require('./bridge.cjs');
const h2 = require('node:http2');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const host='https://codex-cloud-backend.chatgpt.com';
const archive='/v1/threads?archived=true';
const rpc='/oaiproto.codex_app_server_backend.ThreadService/DeleteThread';
const valid=id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) && id.length===36;
class Stop extends Error {}
function check(ok, message) { if (!ok) throw new Stop(message); }

function localSession() {
  const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  check(path.isAbsolute(home), 'Check the CODEX_HOME path.');
  check(!home.startsWith('\\\\'),'CODEX_HOME must be on a local drive.');
  let t;
  try { t = JSON.parse(fs.readFileSync(path.join(home,'auth.json'),'utf8')).tokens; }
  catch { throw new Stop('Cannot open the Codex sign-in file. Check CODEX_HOME.'); }
  check(typeof t?.access_token==='string' && typeof t.account_id==='string' && /^[!-~]+$/.test(t.access_token) && /^[!-~]+$/.test(t.account_id), 'Sign in to Codex Desktop with ChatGPT.');
  return { authorization: 'Bearer ' + t.access_token, 'chatgpt-account-id': t.account_id };
}
function request(auth, route, body, id) {
  check((!body && (route===archive || (valid(id) && route==='/v1/threads/'+id))) ||
    (body && valid(id) && route===rpc && body.equals(frame(id))), 'Unexpected request.');
  return new Promise((resolve,reject) => {
    const client = h2.connect(host, {rejectUnauthorized:true});
    const timer=setTimeout(()=>fail(),25000);
    client.once('close',()=>clearTimeout(timer));
    const fail = () => { reject(new Stop('Could not connect to Codex Cloud.')); client.destroy(); };
    client.on('error', fail);
    client.setTimeout(20000, fail);
    const headers = { ':path':route, ':method':body ? 'POST':'GET', ...auth,
      'user-agent':'AetherCodexCleaner/0.3.2', accept:body?'application/grpc':'application/json',
      [h2.sensitiveHeaders]: ['authorization','chatgpt-account-id'] };
    if (body) Object.assign(headers, {'content-type':'application/grpc',te:'trailers','grpc-accept-encoding':'identity'});
    const stream = client.request(headers);
    let status, grpc, chunks=[], size=0, type='other', challenge=false;
    stream.on('error', fail); stream.on('aborted',fail);
    stream.on('response', h => { status=h[':status']; grpc=h['grpc-status'];
      challenge=h['cf-mitigated']==='challenge';
      const mime=String(h['content-type']||'').split(';')[0].trim().toLowerCase();
      if(mime==='text/html') type='html';
      if(mime==='application/json'||mime.endsWith('+json')) type='json';
      if(mime==='application/grpc') type='grpc';
    });
    stream.on('trailers', h => { grpc=h['grpc-status'] ?? grpc; });
    stream.on('data', b => { size+=b.length; if(size>33554432) fail(); else chunks.push(b); });
    stream.on('end', () => {
      clearTimeout(timer); client.close();
      resolve({status,grpc,type,challenge,bytes:Buffer.concat(chunks)});
    });
    stream.end(body);
  });
}
// Never print raw response bodies, arbitrary header values or user data.
function diagnostic(r) {
  const hint='HTTP '+Number(r.status)+' | '+(r.type || 'other')+' | ';
  if(r.challenge) return hint+'CF_CHALLENGE (Cloudflare check).';
  let obj;
  if(r.type==='json') {
    try { obj=JSON.parse(r.bytes.toString()); } catch {}
  }
  const known = new Set(['insufficient_scope','insufficient_permissions','permission_denied',
    'unsupported_country_region_territory','workspace_disabled','account_deactivated',
    'access_denied','invalid_token','token_expired','expired_token','invalid_authentication',
    'invalid_account','invalid_account_id','account_mismatch','organization_restricted',
    'not_authorized','forbidden','unauthorized','missing_scope','rate_limit_exceeded']);
  const code=[obj?.error?.code,obj?.detail?.code,obj?.code,obj?.error?.type,obj?.error,obj?.detail]
    .find(v=>typeof v==='string' && known.has(v.toLowerCase()));
  if(code) return hint+code.toLowerCase();
  if(r.status===403 && r.type==='html') {
    const html=r.bytes.subarray(0,65536).toString();
    if(/error 1020|cf-error-code[^>]*>1020/i.test(html)) return hint+'ERROR_1020';
    if(/cloudflare ray id|cf-error-details/i.test(html)) return hint+'CLOUDFLARE_PAGE (reason unknown).';
  }
  if(r.status===403) return hint+'ACCESS_REFUSED (reason unknown).';
  if(r.status===401) return hint+'AUTH_REQUIRED (check your Codex sign-in).';
  return hint+'UNEXPECTED_RESPONSE';
}
function read(r) {
  if(r.status!==200 || r.challenge || r.type!=='json') throw Object.assign(new Stop('Could not read chat data. '+diagnostic(r)),{status:r.status,challenge:r.challenge});
  try { return JSON.parse(r.bytes.toString()); }
  catch { throw new Stop('Unexpected server response.'); }
}
function timestamp(x) {
  if(x && typeof x==='object' && x.seconds!=null) x=Number(x.seconds)+(Number(x.nanos||0)/1e9);
  if(typeof x==='string' && /^\d+(\.\d+)?$/.test(x)) x=Number(x);
  if(typeof x==='number' && x<1e11) x*=1000;
  if(typeof x==='string' && !/(Z|[+-]\d\d:\d\d)$/i.test(x)) return null;
  if(typeof x!=='string' && typeof x!=='number') return null;
  const d=new Date(x);
  return Number.isFinite(d.valueOf()) ? d.valueOf() : null;
}
function date(ms) {
  return new Date(ms).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
const cleanTitle=s=>typeof s==='string' && s.trim() && s.length<=350 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s);
function parseTarget(s) {
  s=s.trim();
  if(valid(s.toLowerCase())) return s.toLowerCase();
  const m=/^https:\/\/chatgpt\.com\/(?:codex\/)?(?:local|c|cloud\/threads|threads)\/([a-f0-9-]{36})\/?(?:[?#][^\s]*)?$/i.exec(s);
  check(m && valid(m[1].toLowerCase()),'Enter one chat UUID or a private chat link. Shared links are not supported.');
  return m[1].toLowerCase();
}
function summary(obj) {
  const t=obj?.thread??obj;
  const id=t?.id??t?.threadId??t?.thread_id;
  const name=t?.name||t?.title;
  const updated=timestamp(t?.updatedAt??t?.updated_at??obj?.updatedAt??obj?.updated_at);
  check(valid(id)&&cleanTitle(name)&&updated!==null,'Could not verify the chat ID, title or date.');
  return {id,name,updated};
}
function list(obj) {
  const data=Array.isArray(obj)?obj:(obj?.threads??obj?.items??obj?.data);
  check(Array.isArray(data),'Unexpected archive format.');
  const rows=[],seen=new Set();
  let skipped=0;
  for (const record of data) {
    let row;
    try {row=summary(record);} catch {skipped++; continue;}
    check(!seen.has(row.id),'Duplicate IDs in the archive.');
    seen.add(row.id);
    const t=record.thread??record;
    if(t.archived===false || t.projectId || t.project_id || (t.threadSource && t.threadSource!=='user')) {skipped++;continue;}
    rows.push(row);
  }
  return {rows,skipped,more:!!(obj.nextCursor||obj.next_cursor||obj.has_more||obj.hasMore||obj.next_page_token||obj.nextPageToken)};
}
// Project only bounded metadata. No previews, transcript, session data or arbitrary titles.
function projectMetadata(obj,id){
  const t=obj?.thread??obj;
  check(valid(id)&&t?.id===id,'Metadata identity');
  const out={id};
  const pick=(key,...aliases)=>{
    const xs=[...new Set([obj,t])].flatMap(o=>[key,...aliases].filter(k=>Object.hasOwn(o,k)).map(k=>o[k]));
    if(!xs.length)return;
    const value=xs[0];
    if(!xs.every(x=>x===value)){out.conflict=true;return}
    out[key]=typeof value==='string'?(/^[a-zA-Z0-9_:-]{1,50}$/.test(value)?value:'unknown'):
      typeof value==='boolean'||value===null?value:'unknown';
  };
  pick('threadSource','thread_source');pick('originator');pick('source');
  pick('archived','isArchived','is_archived');pick('canAcceptDirectInput','can_accept_direct_input');
  pick('ephemeral');pick('kind');pick('hostId','host_id');
  const status=t.status?.type??t.status;
  if(typeof status==='string'&&/^[a-z_]{1,30}$/i.test(status))out.status=status;
  out.hasName=!!cleanTitle(t.name||t.title);
  out.internal=internal(obj);
  out.linked=[obj,t].some(o=>['project','projectId','project_id','parent','parentThreadId','parent_thread_id',
    'parentId','parent_id','forkedFromId','forked_from_id','rootThreadId','root_thread_id','attachedToThreadId',
    'attached_to_thread_id','children','childThreads','child_threads','childThreadIds','child_thread_ids']
    .some(k=>o[k]!=null&&(!Array.isArray(o[k])||o[k].length)));
  try{inspect(obj,id);out.preflight=true}catch{out.preflight=false}
  return out;
}
function internal(obj){
  return [...new Set([obj,obj.thread].filter(Boolean))].some(o=>
    ['threadSource','thread_source','source','originator'].some(k=>/^(aeon|agent|sub_?agent|automation|internal|system|scheduler|cron)(_|$)/i.test(o[k]))||
    o.agentRole!=null||o.agentNickname!=null||o.automationId!=null||o.automation_id!=null||
    o.source?.subAgent!=null||o.source?.sub_agent!=null||o.isAutomation===true);
}
async function metadata(ids){
  check(ids.length>0&&ids.length<=16&&ids.every(valid)&&new Set(ids).size===ids.length,'Invalid IDs');
  const auth=localSession(), rows=[];
  for(const id of ids){
    const obj=read(await request(auth,'/v1/threads/'+id,undefined,id));
    rows.push(projectMetadata(obj,id));
  }
  return rows;
}
function inspect(obj,id) {
  check(!internal(obj)&&[obj,obj.thread].filter(Boolean).every(o=>o.attachedToThreadId==null&&o.attached_to_thread_id==null),'System or linked record. Deletion blocked.');
  const row=summary(obj),t=obj.thread??obj;
  const fields=(...keys)=>[...new Set([t,obj])].flatMap(o=>keys.map(k=>o[k])).filter(x=>x!=null);
  const agree=(xs,v)=>xs.length>0 && xs.every(x=>x===v);
  check(row.id===id && agree(fields('id','threadId','thread_id'),id),'Chat ID mismatch.');
  check(agree(fields('archived','isArchived','is_archived'),true),'Could not confirm that the chat is archived.');
  check(agree(fields('threadSource','thread_source'),'user') && agree(fields('originator'),'codex_cloud'),
    'Only your own Codex Cloud chats with threadSource=user are eligible.');
  check(!fields('projectId','project_id','project','parentThreadId','parent_thread_id','parentId','parent_id').some(Boolean)
    && fields('childThreadIds','child_thread_ids','children','childThreads','child_threads').every(x=>Array.isArray(x)&&x.length===0),
    'This chat is linked to a project or another conversation. Deletion blocked.');
  check(fields('status').every(v=>['idle','notLoaded','not_loaded','archived'].includes(v?.type??v)),
    'The chat is active or its status is unknown.');
  check(agree(fields('updatedAt','updated_at').map(timestamp),row.updated),'Could not verify the last update.');
  const created=fields('createdAt','created_at').map(timestamp);
  check(!created.length || (created[0]!==null && agree(created,created[0])),'Conflicting creation dates.');
  return {...row,created:created[0]??null};
}
function frame(id) {
  check(valid(id),'Invalid chat ID.');
  return Buffer.concat([Buffer.from([0,0,0,0,38,10,36]),Buffer.from(id,'ascii')]);
}
const same=(a,b)=>a.id===b.id && a.name===b.name && a.updated===b.updated;
async function choose(send,ask,log) {
  let rows=[];
  try {
    const info=list(read(await send(archive)));
    rows=info.rows;
    log('Codex Cloud archive  |  Local time');
    rows.forEach((r,i)=>log('  '+(i+1)+'. '+date(r.updated)+'   '+r.name+'   ['+r.id.slice(-8)+']'));
    if(!rows.length) log('No eligible chats in this list.');
    if(info.skipped||info.more) log('Partial results. You can enter a link to another chat.');
  } catch(e) {
    log(e instanceof Stop?e.message:'Could not read the archive.');
    if(e.challenge || e.status===401 || e.status===429) throw new Stop('Verification stopped.');
    log('Archive unavailable. You can enter a private link to one of your chats.');
  }
  const s=(await ask((rows.length?'Number, link or UUID':'Link or UUID')+'   [Enter to exit]  ')).trim();
  if(!s) return null;
  if(/^\d{1,6}$/.test(s)) {
    check(rows[Number(s)-1] && String(Number(s))===s,'No chat has that number.');
    return rows[Number(s)-1];
  }
  return {id:parseTarget(s)};
}
async function run(send,ask,log=console.log,local=null) {
  const chosen=local ? await chooseLocal(local,ask,log,{date,Stop}):await choose(send,ask,log);
  if(!chosen) return 'cancel';
  const id=chosen.id, route='/v1/threads/'+id;
  const get=async()=>{const obj=read(await send(route,undefined,id));const row=inspect(obj,id);if(local?.ticket) matchServer(obj,row,local.ticket);return row;};
  const first=await get();
  if(chosen.name) check(local ? (first.id===chosen.id && first.name===chosen.name &&
    Math.floor(first.updated/1000)===Math.floor(chosen.updated/1000)) : same(first,chosen),'The chat has changed since the list was loaded.');
  log('\n  Chat      '+first.name+'\n  Updated   '+date(first.updated)+(first.created!==null?'\n  Created   '+date(first.created):'')+'\n  ID        '+id);
  log('\n  Permanently delete this chat? This cannot be undone.\n  Check the title, dates and ID before confirming.\n');
  const code=id.slice(-4);
  const answer=await ask(local ? '  Type YES and press Enter to delete, or press Enter alone to cancel.\n  > ' :
    '  Type '+code+' to delete, or press Enter alone to cancel.  ');
  if(local ? !['да','yes'].includes(answer.trim().toLowerCase()) : answer.trim().toLowerCase()!==code) return 'cancel';
  const second=await get();
  check(same(first,second)&&first.created===second.created,'The chat changed. Deletion cancelled.');
  if(local?.ticket) fresh(local.ticket);
  const r=await send(rpc,frame(id),id);
  if(r.status!==200 || r.challenge || r.type!=='grpc') throw new Stop('Deletion could not be verified. '+diagnostic(r));
  check(r.grpc==='0','Server did not confirm deletion. gRPC '+(r.grpc===undefined?'status missing':Number(r.grpc))+'.');
  const after=await send(route,undefined,id);
  check(after.status===404 && after.type==='json' && !after.challenge,
    'The server accepted the request, but the follow-up check was inconclusive.');
  log('\n  Server confirmed deletion. Chat ID no longer found (HTTP 404).\n  Codex will check the archive.');
  return 'verified';
}

// The entry point accepts only a fresh single selection. No title in argv or on disk.
function fresh(t,now=Date.now()){
  check(now-t.issued*1000<=600000 && t.issued*1000-now<=5000,'Selection expired. Select the chat again.');
}
function ticket(args){
  const [id,created,updated,digest,issued]=args;
  check(args.length===5&&valid(id)&&[created,updated,issued].every(v=>typeof v==='string'&&/^[1-9]\d{0,10}$/.test(v))
    &&Number(updated)>=Number(created)&&typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest),'Select one chat from the archive.');
  const item={id,created:+created,updated:+updated,digest,issued:+issued};
  fresh(item);
  return item;
}
function matchServer(obj,row,ticket){
  const t=obj.thread??obj;
  const vals=(...names)=>[...new Set([obj,t])].flatMap(o=>names.filter(k=>Object.hasOwn(o,k)).map(k=>o[k]));
  const hash=createHash('sha256').update(row.name,'utf8').digest('hex');
  check(hash===ticket.digest && row.id===ticket.id && Math.floor(row.updated/1000)===ticket.updated &&
    (row.created===null||Math.floor(row.created/1000)===ticket.created)&&
    vals('title','name').every(v=>v===row.name),'The title, ID or date changed.');
  check(vals('hostId','host_id').every(x=>x==='durable') && vals('kind').every(x=>x==='codex') &&
    vals('threadSource','thread_source').every(x=>x==='user')&&vals('originator').every(x=>x==='codex_cloud')&&
    vals('archived','isArchived','is_archived').every(x=>x===true)&&
    vals('project','project_id','projectId','parentThreadId','parent_thread_id','parentId','parent_id',
      'forkedFromId','forked_from_id','parent','rootThreadId','root_thread_id').every(x=>x===null)&&
    vals('children','childThreadIds','child_thread_ids','childThreads','child_threads','activeFlags','active_flags').every(x=>x===null||Array.isArray(x)&&!x.length)&&
    vals('active','isActive','is_active').every(x=>x===false)&&
    vals('status').length>0&&vals('status').every(x=>['idle','archived','not_loaded','notLoaded'].includes(x?.type??x)&&
       (x?.activeFlags==null||Array.isArray(x.activeFlags)&&!x.activeFlags.length)),
    'Chat status, origin or links prevent deletion.');
  // Keep the original bridge schema and exact title restrictions at the server boundary.
  parseArchive(JSON.stringify({format:'aether-archive-1',partial:false,threads:[
    {id:ticket.id,title:row.name,updatedAt:ticket.updated,hostId:'durable',archived:true,projectId:null}
  ]}),{summary,Stop});
}
async function operate(args,io){
  let sent=false;
  try{
    const t=ticket(args);
    let auth;
    const send=(p,b,id)=>{
      check(id===t.id&&p===(b?rpc:'/v1/threads/'+id),'Unexpected request route.');
      fresh(t);
      auth??=io.session();
      if(b){check(!sent,'Duplicate request blocked.');sent=true;}
      return io.transport(auth,p,b,id);
    };
    return await run(send,io.ask,io.log,{rows:[{id:t.id}],partial:false,ticket:t});
  }catch(e){
    io.log(e instanceof Stop?e.message:'Operation stopped.');
    return sent?'unknown':'blocked';
  }
}
module.exports={metadata,projectMetadata,run,parseTarget,inspect,list,frame,Stop,request,summary,date,operate,ticket};
async function main(){
  if(!process.stdin.isTTY||!process.stdout.isTTY||!process.stderr.isTTY||
     process.execArgv.length||process.env.NODE_OPTIONS||process.env.NODE_DEBUG||
     process.env.NODE_DEBUG_NATIVE||process.env.SSLKEYLOGFILE||Number(process.versions.node.split('.')[0])<18){
    process.exitCode=11;return;
  }
  console.log('Aether Codex Cleaner 0.3.2  /  Codex Cloud');
  const ask=async prompt=>{
    const term=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout,historySize:0});
    try{return await term.question(prompt,{signal:AbortSignal.timeout(600000)});}
    finally{term.close();}
  };
  const state=await operate(process.argv.slice(2),{ask,log:console.log,session:localSession,transport:request});
  process.exitCode={verified:0,cancel:10,blocked:11,unknown:12}[state]??12;
  if(state==='cancel'||state==='blocked')console.log('No deletion request was sent.');
  if(state==='unknown')console.log('Result unknown. Do not retry. Check the archive first.');
  await new Promise(resolve=>setTimeout(resolve,state==='blocked'||state==='unknown'?5500:1500));
}
if(require.main===module){
  process.exitCode=12;
  main().then(()=>process.exit(process.exitCode),()=>process.exit(12));
}
