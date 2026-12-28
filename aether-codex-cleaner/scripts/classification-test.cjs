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
(async()=>{
  const sys={...item(3,'Служебный'),threadSource:'aeon',originator:null};
  const raw={...item(4),threadSource:undefined,originator:undefined};
  raw.title=raw.id;
  const project=patch=>app.projectMetadata({thread:{...raw,title:undefined,name:null,threadSource:'aeon',originator:null,preview:secret,...patch}},raw.id);
  const lookup=async ids=>{assert.deepEqual([...ids],[raw.id]);return [project({})]};
  await test(async()=>{
    const h=harness([raw],{lookup});
    const s=await h.m.show();assert(!s.rows.length&&!s.skipped);
    const d=await h.m.diagnose(true);assert.equal(d.system[0].threadSource,'aeon');assert.equal(d.system[0].hasName,false);
    assert(!JSON.stringify(d).includes(secret));assert.deepEqual(Object.keys(d),['system']);
  });
  await test(async()=>{
    const h=harness([a,sys,b,raw],{lookup});
    const s=await h.m.show();assert.equal(s.rows.length,2);assert.equal(s.rows[1].number,2);assert(s.rows[1].duplicate);
    await h.m.open({snapshot:s.snapshot,number:2});assert.equal(h.actions[0][0],a.id);
    const d=await h.m.diagnose();assert.equal(d.system.length,2);assert.equal(d.user.length,2);
    await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/LIST_EXPIRED/);
  });
  for(const src of ['aeon','aeon_child','agent','subagent','automation','system','internal','unrecognized']){
    await test(async()=>{
      const h=harness([{...sys,threadSource:src,originator:"codex_cloud"}]);
      const s=await h.m.show();assert.equal(s.rows.length,0);
      const r=await h.m.open({title:sys.title});assert(!r.rows.length);
      await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}));
      await assert.rejects(h.m.open({id:sys.id}),/ONE_ONLY/);
      const d=await h.m.diagnose();assert.equal(d[src==='unrecognized'?'unknown':'system'].length,1);
      assert(!h.actions.length);
    });
  }
  for(const patch of [{agentRole:'worker'},{automationId:'id'},{source:'sub_agent'}])
    await test(async()=>assert.equal((await harness([{...a,...patch}]).m.diagnose()).system.length,1));
  await test(async()=>{
    const h=harness([raw],{lookup:async()=>[project({threadSource:'user',originator:'codex_cloud'})]});
    const s=await h.m.show();assert.equal(s.rows[0].title,raw.id);assert(s.rows[0].blocked);
    await assert.rejects(h.m.open({title:raw.id}),/BLOCKED/);assert(!h.actions.length);
  });
  await test(async()=>{
    const h=harness([{...a,title:null}]);const s=await h.m.show();assert(s.rows[0].blocked);
    await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/BLOCKED/);
  });
  await test(async()=>{
    const h=harness([raw],{lookup:async()=>[project({threadSource:null})]});
    const s=await h.m.show();assert(s.skipped&&!s.rows.length);assert.equal((await h.m.diagnose()).unknown.length,1);
  });
  for(const fn of [async()=>{throw Error(secret)},async()=>[],async()=>[{id:sys.id}]])
    await test(async()=>{const h=harness([raw,a],{lookup:fn});await assert.rejects(h.m.show(),/METADATA_UNAVAILABLE/);
      await assert.rejects(h.m.open({title:a.title}),/METADATA_UNAVAILABLE/);assert(!h.actions.length)});
  await test(async()=>{
    const h=harness([a],{list:async q=>({structuredContent:q.cursor?{threads:[],partial:true,nextCursor:null}:{threads:[a],nextCursor:'2'}})});
    await assert.rejects(h.m.show(),/INCOMPLETE/);
  });
  await test(async()=>{
    const h=harness([a]);const s=await h.m.show();h.rows=[{...a,threadSource:'aeon'}];
    await assert.rejects(h.m.open({snapshot:s.snapshot,number:1}),/STALE/);assert(!h.actions.length);
  });
  await test(async()=>{
    const h=harness([raw],{exec:async q=>{assert(q.cmd.includes('Metadata.ps1'));assert(!q.cmd.includes('Launch'));
      return {exit_code:0,output:'AETHER_META:'+JSON.stringify([project({})])+'\r\n'}}});
    assert.equal((await h.m.diagnose()).system.length,1);
  });
  await test(async()=>{
    let n=0;const h=harness([a,sys],{lookup:async()=>{n++;return []}});await h.m.show();assert.equal(n,0);
  });
  for(const change of [{source:'automation'},{agentRole:'worker'},{attachedToThreadId:'x'}])
    await test(async()=>assert.throws(()=>app.inspect({...a,archived:true,...change},a.id),app.Stop));
  console.log('PASS',count,'classification tests');
})().catch(e=>{console.error('FAIL classification',count+1,e.code??e.name);process.exitCode=1});
