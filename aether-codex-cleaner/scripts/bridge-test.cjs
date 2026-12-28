'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const bridge=require('./bridge.cjs'), app=require('./cleaner.cjs');
const row={id:'00000000-0000-4000-8000-000000001234',title:'Чат "проба" & Пример',updatedAt:'2026-12-27T13:52:15+02:00',hostId:'durable',archived:true,projectId:null};
const other={...row,id:row.id.replace(/1234$/,'9999')};
const manifest=(rows=[row])=>JSON.stringify({format:'aether-archive-1',partial:false,threads:rows});
const parse=s=>bridge.parseArchive(s,app);
const json=(obj,status=200)=>({status,type:'json',bytes:Buffer.from(JSON.stringify(obj))});
let count=0;
async function scenario(rows,answers,expected,patch={},write=0){
  let posts=0,gets=0;
  const send=async(p,b,id)=>{
    assert.equal(id,row.id);
    assert.notEqual(p,'/v1/threads?archived=true');
    if(b){
      assert.equal(p,'/oaiproto.codex_app_server_backend.ThreadService/DeleteThread');
      assert.equal(b.subarray(7).toString(),row.id);assert.equal(gets,2);
      posts++;return {type:'grpc',status:200,grpc:'0'};
    }
    assert.equal(p,'/v1/threads/'+row.id);
    gets++;
    if(posts) return json({},404);
    return json({thread:{...row,name:row.title,threadSource:'user',originator:'codex_cloud',status:'idle',
      updatedAt:Date.parse(row.updatedAt)+133,...patch}});
  };
  const result=app.run(send,async()=>{assert(answers.length);return answers.shift()},()=>{},parse(manifest(rows)));
  if(expected==='stop')await assert.rejects(result,app.Stop);
  else assert.equal(await result,expected);
  assert.equal(posts,write);assert.equal(answers.length,0);count++;
}
(async()=>{
  for(const changes of [{hostId:'local'},{projectId:'id'},{archived:false},{id:'x'},{title:'a\nexit'},{updatedAt:null},{extra:'bad'}]){
    assert.throws(()=>parse(manifest([{...row,...changes}])),app.Stop);count++;
  }
  assert.throws(()=>parse(manifest([row,row])),app.Stop);count++;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aether-'));
  const f=path.join(dir,'archive.once.json');
  try{
    assert.throws(()=>bridge.consume(dir,app),app.Stop);count++;
    fs.writeFileSync(f,'\ufeff'+manifest());
    assert.throws(()=>bridge.consume(dir,app,Date.now()+620000),app.Stop);count++;
    assert.equal(bridge.consume(dir,app).rows[0].name,row.title);assert(!fs.existsSync(f));count++;
    assert.throws(()=>bridge.consume(dir,app),app.Stop);count++;
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  await scenario([],[],'cancel');
  await scenario([row,other],[''],'cancel');
  await scenario([other,row],['2','ДА'],'verified',{},1);
  await scenario([row],['yes'],'verified',{},1);
  await scenario([row],[''],'cancel');
  await scenario([row],['1234'],'cancel');
  await scenario([row,other],['3'],'stop');
  for(const change of [{archived:false},{threadSource:'aeon'},{name:'другой'},{updatedAt:Date.parse(row.updatedAt)+1000},{projectId:'a'}])await scenario([row],[],'stop',change);
  console.log('PASS',count,'local bridge tests');
})().catch(e=>{console.error(e);process.exitCode=1});
