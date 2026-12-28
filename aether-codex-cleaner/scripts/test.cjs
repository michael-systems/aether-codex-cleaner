'use strict';
// Offline only. All traffic is simulated, and both runtime and network access are stubbed.
const assert=require('node:assert/strict');
const h2=require('node:http2');
const {EventEmitter}=require('node:events');
h2.connect=()=>{throw Error('No network during tests');};
const {run,request,Stop}=require('./cleaner.cjs');
const id='00000000-0000-4000-8000-000000001234';
const t={name:'Пример',id,archived:true,threadSource:'user',originator:'codex_cloud',
  updatedAt:'2026-10-12T09:13:01Z',createdAt:1791500000,status:{type:'idle'},projectId:null};
const other={...t,id:'00000000-0000-4000-8000-000000009999'};
const json=(v,status=200)=>({status,type:'json',bytes:Buffer.from(JSON.stringify(v))});
const rpc='/oaiproto.codex_app_server_backend.ThreadService/DeleteThread';
let count=0;
async function check(opts={}) {
  const {input='2',confirm='1234',select=200,change={},initial={},result='blocked',writes=0,grpc='0',post=404}=opts;
  const asks=[input,confirm], actions=[];
  let reads=0,n=0,bad=false;
  const send=async (path,body,requested)=>{
    if(path==='/v1/threads?archived=true'){
      assert.equal(body,undefined);
      if(select!==200) return {status:select,type:'html',challenge:opts.challenge,bytes:Buffer.from('hidden')};
      return json({threads:[other,t]});
    }
    assert.equal(requested,id);
    if(path===rpc){
      n++;
      assert.equal(reads,2);
      assert.equal(body.length,43);
      assert.equal(body.subarray(7).toString(),id);
      assert.deepEqual([...body.subarray(0,7)],[0,0,0,0,38,10,36]);
      return {status:200,type:'grpc',grpc};
    }
    assert.equal(path,'/v1/threads/'+id);
    if(n) return json({},post);
    reads++;
    if(opts.denied) return json({},403);
    return json({thread:{...t,...initial,...(reads>1?change:{})}});
  };
  try {
    const answer=await run(send,async prompt=>{actions.push(prompt);return asks.shift();},s=>assert(!s.includes('hidden')));
    assert.equal(result,answer);
  } catch(e) {
    if(!(e instanceof Stop)) throw e;
    assert.equal(result,'blocked');bad=true;
  }
  assert.equal(n,writes);
  if(opts.noPrompt) assert.equal(actions.length,0);
  if(result==='verified') assert.equal(bad,false);
  count++;
}
(async()=>{
  await check({result:'verified',writes:1});
  await check({select:403,input:id,result:'verified',writes:1});
  await check({select:403,input:'https://chatgpt.com/local/'+id+'?foo=1',result:'verified',writes:1});
  await check({input:'',result:'cancel'});
  for(const confirm of ['','1235','НЕТ']) await check({confirm,result:'cancel'});
  for(const input of ['3','0','01','-1','1,2','*','https://chatgpt.com/share/'+id,'https://chatgpt.com.evil.invalid/local/'+id,id+' '+id]) await check({input});
  for(const initial of [{archived:false},{threadSource:'aeon'},{threadSource:'aeon_child'},{threadSource:undefined,kind:'codex'},
     {originator:'local'},{projectId:'test'},{childThreadIds:['y']},{parentThreadId:'y'},{status:'running'},
     {id:other.id},{name:'\x1b[2Jalert'},{name:'test\nother'},{updatedAt:null}]) await check({initial});
  for(const change of [{name:'Другое'},{archived:false},{updatedAt:1791000000},{createdAt:1791000000},{threadSource:'aeon'}]) await check({change});
  for(const select of [401,429]) await check({select,noPrompt:true});
  await check({select:403,challenge:true,noPrompt:true});
  await check({denied:true});
  await check({grpc:'7',writes:1});
  await check({post:200,writes:1});
  await check({post:403,writes:1});
  assert.throws(()=>request({},'/other',null,id),Stop);
  assert.throws(()=>request({},rpc,Buffer.from('x'),id),Stop);
  count+=2;
  let written=false;
  h2.connect=(origin,options)=>{
    assert.equal(origin,'https://codex-cloud-backend.chatgpt.com');assert.equal(options.rejectUnauthorized,true);
    return Object.assign(new EventEmitter(),{setTimeout(){},close(){this.emit('close');},request(h){
      const stream=new EventEmitter();
      stream.end=b=>{
        const deletion=h[':method']==='POST';
        if(deletion){assert(!written);written=true;assert.equal(h[':path'],rpc);assert.equal(b.subarray(7).toString(),id);}
        const listing=h[':path']==='/v1/threads?archived=true';
        stream.emit('response',{':status':written&&!deletion?404:200,'content-type':deletion?'application/grpc':'application/json'});
        if(deletion)stream.emit('trailers',{'grpc-status':'0'});
        else stream.emit('data',json(listing?{threads:[t]}:{thread:t}).bytes);
        stream.emit('end');
      };
      return stream;
    }});
  };
  const keys=['1','1234'];
  assert.equal(await run((p,b,i)=>request({},p,b,i),async()=>keys.shift(),()=>{}),'verified');
  assert(written);count++;
  console.log('PASS',count,'offline tests');
})().catch(e=>{console.error(e);process.exitCode=1;});
