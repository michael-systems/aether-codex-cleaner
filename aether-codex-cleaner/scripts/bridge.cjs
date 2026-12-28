// Only the interactive Desktop conversation has list_threads.
// The handoff contains metadata, never instructions or a deletion command.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const filename='archive.once.json';
const freshFor=10*60*1000;
function parseArchive(text,utils){
  const {summary,Stop}=utils;
  const check=(ok,msg)=>{if(!ok)throw new Stop(msg);};
  let manifest;
  try {manifest=JSON.parse(text.replace(/^\uFEFF/,''));}
  catch {throw new Stop('Invalid archive data. Ask Codex to refresh the list.');}
  const exact=(o,keys)=>o && typeof o==='object' && !Array.isArray(o)
    && Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
  check(exact(manifest,['format','partial','threads']) && manifest.format==='aether-archive-1'
        && typeof manifest.partial==='boolean' && Array.isArray(manifest.threads)
        && manifest.threads.length<=500,'Unexpected Codex archive format.');
  const ids=new Set();
  const rows=manifest.threads.map(item=>{
    check(exact(item,['id','title','updatedAt','hostId','archived','projectId']) &&
        item.hostId==='durable' && item.archived===true && item.projectId===null,
        'Record outside your personal cloud archive.');
    const record=summary(item);
    check(record.updated>0 && !ids.has(record.id),'Invalid date or duplicate UUID.');
    ids.add(record.id);
    return record;
  });
  return {rows,partial:manifest.partial};
}
function consume(dir,utils,now=Date.now()){
  const file=path.join(dir,filename);
  const {Stop}=utils;
  let stat;
  try {stat=fs.lstatSync(file);}
  catch {throw new Stop('No recent list. Ask Codex to refresh the archive.');}
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1 || stat.size>1024*1024)
    throw new Stop('Expected a regular, single-use file of up to 1 MB.');
  if(now-stat.mtimeMs>freshFor || stat.mtimeMs>now+5000)
    throw new Stop('List expired or clocks disagree. Ask Codex to refresh the archive.');
  let data;
  try {data=fs.readFileSync(file,'utf8');}
  catch {throw new Stop('Could not open the Codex archive list.');}
  const archive=parseArchive(data,utils);
  try {
    const current=fs.lstatSync(file);
    if(!current.isFile() || current.ino!==stat.ino || current.size!==stat.size || current.mtimeMs!==stat.mtimeMs) throw Error();
    fs.unlinkSync(file);
  } catch {throw new Stop('Could not safely remove the temporary list. Operation stopped.');}
  return archive;
}
async function chooseLocal(archive,ask,log,{date,Stop}){
  const {rows,partial}=archive;
  log('  '+rows.length+(rows.length===1?' chat selected':' chats selected')+'  |  Local time');
  if(partial)log('  Partial archive listing.');
  if(!rows.length){log('  No eligible chats.');return null;}
  if(rows.length===1) return rows[0];
  rows.forEach((r,i)=>log('  '+(i+1)+'. '+date(r.updated)+'   '+r.name+'   ['+r.id.slice(-8)+']'));
  const n=(await ask('  Enter a chat number, or press Enter to exit.  ')).trim();
  if(!n)return null;
  if(!/^[1-9][0-9]{0,2}$/.test(n)||!rows[Number(n)-1]) throw new Stop('Invalid chat number.');
  return rows[Number(n)-1];
}
module.exports={parseArchive,consume,chooseLocal};
