'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const fail=()=>{throw Error('Unexpected external access')};
require('node:http2').connect=fail;
const app=require('./cleaner.cjs');
const create=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'desktop.js'),'utf8'),{});
const realRead=fs.readFileSync;
fs.readFileSync=(f,...a)=>/auth\.json$/i.test(String(f))?fail():realRead(f,...a);
fs.writeFileSync=fail;
const secret='DO_NOT_PRINT_CANARY_2938';
const item=(n,title='Серверы')=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),title,hostId:'durable',
  threadSource:"user",originator:"codex_cloud",projectId:null,kind:'codex',status:'idle',createdAt:1798220463,updatedAt:1798372335+n,summary:secret});
const a=item(1),b=item(2);
const hash=s=>createHash('sha256').update(s).digest('hex');
let count=0;
async function test(fn){await fn();count++}
const json=(v,status=200)=>({status,type:'json',bytes:Buffer.from(JSON.stringify(v))});
function harness(rows=[a],extras={}){
  const map=new Map(),actions=[];
  const h={rows,actions};
  h.m=create({zone:'Europe/Chisinau',store:(k,v)=>{assert(!JSON.stringify(v).includes(secret));map.set(k,v)},load:k=>map.get(k),
    list:async q=>{
      assert.equal(q.mode,'history');assert.equal(q.archived,true);assert.equal(q.source,'codex');assert.equal(q.hostId,'durable');assert.equal(q.limit,50);
      const i=Number(q.cursor||0);
      return {content:[{text:JSON.stringify({threads:h.rows.slice(i,i+1),nextCursor:i+1<h.rows.length?String(i+1):null})}]};
    },launch:async args=>{actions.push(args);return 'cancel'},...extras});
  return h;
}
async function protocol({initial={},second={},answer='ДА',expect='blocked',writes=0,deny,post,after,old=false,sessionFail=false}={}){
  const h=harness();await h.m.open({title:a.title});
  const args=h.actions[0].map(String);
  if(old)args[4]=String(Number(args[4])-700);
  let reads=0,sent=0,asks=0,log=[];
  const state=await app.operate(args,{session:()=>{if(sessionFail)throw Error(secret);return {fake:secret}},
    ask:async()=>{asks++;return answer},log:s=>log.push(s),transport:async(fake,route,body,id)=>{
      assert.equal(id,a.id);
      if(body){
        sent++;assert.equal(reads,2);assert.equal(asks,1);
        if(post==='timeout')throw Error(secret);
        return {status:200,type:'grpc',grpc:post??'0'};
      }
      if(sent)return json({secret},after??404);
      if(deny)return json({detail:secret},deny);
      return json({thread:{...a,archived:true,threadSource:'user',originator:'codex_cloud',...initial,...(++reads>1?second:{})}});
    }});
  assert.equal(state,expect);assert.equal(sent,writes);assert(asks<=1);
  assert(!log.join('').includes(secret));
}
(async()=>{
  await test(async()=>assert.equal((await harness([]).m.show()).rows.length,0));
  await test(async()=>{
    const h=harness([a,b]);const s=await h.m.open({title:'серверы'});
    assert(s.choose);assert.equal(s.rows.length,2);assert.equal(s.rows[0].duplicate,b.id.slice(-8));assert(!h.actions.length);
    h.rows.push(item(3,'Другой'));await h.m.open({snapshot:s.snapshot,number:2});assert.equal(h.actions[0][0],a.id);
  });
  await test(async()=>{
    const h=harness([a,item(4,'Сеть')]);const s=await h.m.show('сервер');
    assert.equal(s.rows.length,1);assert.equal(s.rows[0].updated,'27.12.2026, 13:52:16');assert(!JSON.stringify(s).includes(secret));
  });
  for(const patch of [{title:'Новый'},{createdAt:a.createdAt+2},{updatedAt:a.updatedAt+1},{id:b.id},{projectId:'p'}]){
    await test(async()=>{const h=harness();const s=await h.m.show();h.rows=[{...a,...patch}];
      await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/STALE/);assert(!h.actions.length)});
  }
  for(const patch of [{hostId:'local'},{archived:false},{kind:'chatgpt'},{status:'active'},{threadSource:'aeon_child'},
    {originator:'dot'},{parentId:'1'},{childThreadIds:['1']},{projectId:undefined},{title:'a\nexit'},{activeFlags:['running']},{title:'token='+secret}]){
    await test(async()=>{const h=harness([{...a,...patch}]);const s=await h.m.show();if(s.rows.length){assert(s.rows[0].blocked);await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/BLOCKED/)}else assert.equal(s.skipped,patch.threadSource?0:1);assert.equal(h.actions.length,0)});
  }
  await test(async()=>assert.rejects(harness([a,a]).m.show(),/DUPLICATE/));
  await test(async()=>assert.rejects(harness([],{list:async()=>({isError:true,content:[{text:secret}]})}).m.show(),/^Error: ARCHIVE_UNAVAILABLE$/));
  await test(async()=>assert.rejects(harness([],{list:async()=>({structuredContent:{threads:[],nextCursor:'same'}})}).m.show(),/BAD_CURSOR/));
  await test(async()=>assert.rejects(harness([],{list:async()=>({structuredContent:{threads:[]}})}).m.show(),/INCOMPLETE/));
  await test(async()=>assert.rejects(harness().m.open({snapshot:'old',number:2}),/LIST_EXPIRED/));
  await test(async()=>assert.rejects(harness().m.open([a,b]),/ONE_ONLY/));
  await test(async()=>{const h=harness([a]);const s=await h.m.show();await h.m.show();await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/LIST_EXPIRED/)});
  for(const title of ['x','Кодекс 😄','a'.repeat(55),'a'.repeat(56),'я'.repeat(350),'删除','$(exit) & " | % *']){
    await test(async()=>{const h=harness([item(1,title)]);await h.m.open({title});assert.equal(h.actions[0][3],hash(title))});
  }
  await test(async()=>{
    const title='$(exit) & " | % *';
    let call=0;
    const h=harness([item(1,title)],{launch:undefined,exec:async q=>{call++;assert(!q.cmd.includes(title));assert(q.cmd.includes(hash(title)));return {session_id:1}},
      poll:async q=>{assert.equal(q.chars,'');return {output:'AETHER:cancel\r\n'}}});
    assert.equal((await h.m.open({title})).state,'cancel');assert.equal(call,1);
  });
  await test(async()=>{let n=0;const h=harness([a],{launch:async()=>{n++;h.rows=[];return 'verified'}});
    assert.equal((await h.m.open({title:a.title})).inArchive,false);assert.equal(n,1);assert.equal((await h.m.verify()).inArchive,false)});
  await test(async()=>{const h=harness([{...a,status:'active'}]);assert.equal((await h.m.verify(a.id)).inArchive,true)});
  await test(async()=>{let n=0;const h=harness([a],{launch:async()=>{n++;throw Error(secret)}});
    const v=await h.m.open({title:a.title});assert.equal(v.state,'unknown');assert.equal(v.inArchive,true);assert.equal(n,1)});
  await test(()=>protocol({expect:'verified',writes:1}));
  await test(()=>protocol({answer:'',expect:'cancel'}));
  await test(()=>protocol({old:true}));
  await test(()=>protocol({sessionFail:true}));
  for(const deny of [401,403,429])await test(()=>protocol({deny}));
  for(const initial of [{threadSource:undefined},{threadSource:'aeon_child'},{projectId:'x'},{name:'Подмена'},{status:undefined},{originator:'dot'},{createdAt:a.createdAt+1},{forkedFromId:'123'}])
    await test(()=>protocol({initial}));
  for(const second of [{threadSource:'aeon'},{projectId:'p'},{archived:false},{status:'running'},{childThreads:['x']},{title:'Другой'}])
    await test(()=>protocol({second}));
  for(const p of [{post:'timeout'},{post:'7'},{after:200},{after:403}])await test(()=>protocol({...p,expect:'unknown',writes:1}));
  console.log('PASS',count,'manager tests');
})().catch(e=>{console.error('FAIL manager test',count+1,e.code??'unexpected');process.exitCode=1});
