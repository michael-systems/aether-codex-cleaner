'use strict';
// Exercise the real prompt with a fake chat and an in-memory transport.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
require('node:http2').connect = () => {throw Error('No network in offline tests')};
const {operate} = require('./cleaner.cjs');
const id = '00000000-0000-4000-8000-000000000032';
const chat = {id, title:'Sample chat', archived:true, projectId:null, status:'idle',
  originator:'codex_cloud', threadSource:'user', createdAt:1798220463, updatedAt:1798372335};
const hash = createHash('sha256').update(chat.title).digest('hex');
async function test(answer, accept) {
  let prompts=0, writes=0, reads=0;
  const output=[];
  const state=await operate([id,String(chat.createdAt),String(chat.updatedAt),hash,String(Math.floor(Date.now()/1000))],{
    session:()=>({}),
    log:s=>output.push(s),
    ask:async prompt=>{prompts++;output.push(prompt);return answer},
    transport:async (_,route,body,selected)=>{
      assert.equal(selected,id);
      if(body){
        writes++;
        assert.equal(reads,2);
        assert.equal(prompts,1);
        return {type:'grpc',status:200,grpc:'0'};
      }
      reads++;
      return {type:'json',status:writes?404:200,bytes:Buffer.from(JSON.stringify(writes?{}:{thread:chat}))};
    }
  });
  assert.equal(state,accept?'verified':'cancel');
  assert.equal(prompts,1);
  assert.equal(writes,accept?1:0);
  assert.equal(reads,accept?3:1);
  const text=output.join('\n');
  assert.match(text,/Sample chat/);
  assert.ok(text.includes(id));
  assert.match(text,/This cannot be undone/);
  assert.match(text,/Type YES and press Enter to delete, or press Enter alone to cancel/);
  assert.doesNotMatch(text,/[А-Яа-яЁё]/);
  assert.equal(text.includes('Server confirmed deletion'),accept);
}
(async()=>{
  const yes=['YES','yes','ДА','да'];
  const cancel=['','  ','Y','YES!','NO','YЕS']; // last value contains Cyrillic Е
  for(const s of yes)await test(s,true);
  for(const s of cancel)await test(s,false);
  console.log('PASS',yes.length+cancel.length,'confirmation tests');
})().catch(e=>{console.error(e);process.exitCode=1});
