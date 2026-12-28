/* Expression for Codex functions.exec. No input is evaluated. */
(function codexCleaner(options) {
  'use strict';
  const {list,zone,store,load,exec,poll}=options;
  const launch=options.launch??(async args=>{
    const line=args.join(' ');
    check(/^[a-f0-9-]{36} \d{1,11} \d{1,11} [a-f0-9]{64} \d{10}$/.test(line),'INVALID_INPUT');
    let result=await exec({
      cmd:'& "$env:USERPROFILE\\.agents\\skills\\aether-codex-cleaner\\scripts\\Launch.ps1" '+args.map(x=>"'"+x+"'").join(' '),
      login:false,sandbox_permissions:'require_escalated',
      justification:'Open Cleaner to review one archived chat? Deletion requires your confirmation in the separate window.',
      yield_time_ms:10000,max_output_tokens:120
    });
    while(result.session_id)result=await poll({session_id:result.session_id,chars:'',yield_time_ms:15000,max_output_tokens:120});
    return /^AETHER:(verified|blocked|cancel|unknown)$/m.exec(result.output??'')?.[1]??'unknown';
  });
  const key='aether-cleaner-v032-public.', uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  const valid=id=>typeof id==='string'&&id.length===36&&uuid.test(id);
  const time=x=>Number.isSafeInteger(x)&&x>0&&x<100000000000;
  const check=(x,s)=>{if(!x)throw Error(s)};
  check(typeof zone==='string'&&!!zone,'TIME_ZONE');
  const fmt=new Intl.DateTimeFormat('ru-RU',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const date=t=>fmt.format(new Date(t*1000));
  const fold=s=>s.normalize('NFKC').trim().toLocaleLowerCase('ru-RU').replace(/\s+/gu,' ');
  const safe=s=>typeof s==='string' && s.length<=350 && !!s.trim() &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|bearer\s+|sk-[a-z0-9_-]{15}|eyJ[\w-]+\.[\w-]+\.|(?:password|token|secret|пароль|токен|api[_-]?key)\s*[:=]/iu.test(s);

  // Standard SHA-256 over UTF-8. The isolated JS runtime has no WebCrypto.
  // Send only the digest to the launcher. Node independently hashes the server title.
  function digest(title) {
    const bytes=Array.from(encodeURIComponent(title).replace(/%([0-9A-F]{2})/g,(_,x)=>String.fromCharCode(parseInt(x,16))),x=>x.charCodeAt(0));
    const bits=bytes.length*8;
    bytes.push(128);
    while(bytes.length%64!==56)bytes.push(0);
    bytes.push(0,0,0,0,0,0,bits>>>8,bits&255);
    const k=[],h=[];
    for(let p=2;k.length<64;p++){
      let prime=true;
      for(let j=2;j*j<=p;j++)if(p%j===0){prime=false;break}
      if(prime){
        if(h.length<8)h.push(Math.sqrt(p)*4294967296|0);
        k.push(Math.cbrt(p)*4294967296|0);
      }
    }
    const r=(n,x)=>(x>>>n)|(x<<(32-n));
    for(let off=0;off<bytes.length;off+=64){
      let [a,b,c,d,e,f,g,z]=h;
      const w=[];
      for(let i=0;i<64;i++){
        const j=off+4*i,x=w[i-15],y=w[i-2];
        w[i]=i<16?((bytes[j]<<24)|(bytes[j+1]<<16)|(bytes[j+2]<<8)|bytes[j+3]):
          (w[i-16]+(r(7,x)^r(18,x)^(x>>>3))+w[i-7]+(r(17,y)^r(19,y)^(y>>>10)))|0;
        const t=z+(r(6,e)^r(11,e)^r(25,e))+((e&f)^(~e&g))+k[i]+w[i];
        const u=(r(2,a)^r(13,a)^r(22,a))+((a&b)^(a&c)^(b&c));
        [a,b,c,d,e,f,g,z]=[(t+u)|0,a,b,c,(d+t)|0,e,f,g];
      }
      [a,b,c,d,e,f,g,z].forEach((v,i)=>h[i]=(h[i]+v)|0);
    }
    return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
  }
  const lookup=options.lookup??(async ids=>{
    check(ids.length&&ids.length<=16&&ids.every(valid),'BAD_IDS');
    let result=await exec({
      cmd:'& "$env:USERPROFILE\\.agents\\skills\\aether-codex-cleaner\\scripts\\Metadata.ps1" '+ids.map(x=>"'"+x+"'").join(' '),
      login:false,sandbox_permissions:'require_escalated',max_output_tokens:6000,yield_time_ms:30000,
      justification:'Allow Aether Codex Cleaner to check archive metadata in Codex Cloud? These requests are read-only.'
    });
    let output=result.output||'';
    while(result.session_id){
      result=await poll({session_id:result.session_id,chars:'',yield_time_ms:30000,max_output_tokens:6000});
      output+=result.output||'';
    }
    check(result.exit_code===0,'METADATA_UNAVAILABLE');
    return JSON.parse(/^AETHER_META:(\[.*\])\r?$/m.exec(output)?.[1]);
  });
  const label=x=>typeof x==='string'&&/^[a-z0-9_:-]{1,50}$/i.test(x)&&safe(x)?x:null;
  const linked=t=>['project','project_id','parentThreadId','parent_thread_id','parentId','parent_id','forkedFromId','forked_from_id','parent','rootThreadId','root_thread_id','attachedToThreadId','attached_to_thread_id'].some(k=>t[k]!=null)||
    ['children','childThreadIds','child_thread_ids','childThreads','child_threads'].some(k=>t[k]!=null&&(!Array.isArray(t[k])||t[k].length));
  function classify(t,m){
    const sources=[t.threadSource,t.thread_source,m?.threadSource].filter(x=>x!=null);
    const origins=[t.originator,m?.originator].filter(x=>x!=null);
    const internal=m?.internal||[...sources,...origins,t.source,m?.source].some(x=>/^(aeon|agent|sub_?agent|automation|internal|system|scheduler|cron)(_|$)/i.test(x))||
      t.agentRole!=null||t.agentNickname!=null||t.automationId!=null||t.automation_id!=null||t.isAutomation===true||t.source?.subAgent!=null||t.source?.sub_agent!=null;
    if(internal)return 'system';
    if(t.hostId!=='durable'||t.kind!=='codex'||m?.conflict||
       (m?.kind!=null&&m.kind!=='codex')||(m?.hostId!=null&&m.hostId!=='durable')||
       ['archived','isArchived','is_archived'].some(k=>k in t&&t[k]!==true)||m?.archived===false)return 'unknown';
    if(!m&&(!sources.length||!origins.length))return 'lookup';
    const src=m?m.threadSource:sources[0],origin=m?m.originator:origins[0];
    return src==='user'&&origin==='codex_cloud'&&sources.every(x=>x==='user')&&origins.every(x=>x==='codex_cloud')?'user':'unknown';
  }
  function describe(t,m){
    const category=classify(t,m);
    const status=label(t.status?.type??t.status);
    const related=linked(t)||m?.linked||t.projectId!==null;
    const guarded=related||!safe(t.title)||m?.preflight===false||
      ['threadSource','thread_source'].some(k=>k in t&&t[k]!=='user')||
      ('originator'in t&&t.originator!=='codex_cloud')||
      ['activeFlags','active_flags'].some(k=>t[k]!=null&&(!Array.isArray(t[k])||t[k].length))||
      ['active','isActive','is_active'].some(k=>k in t&&t[k]!==false)||
      (t.status?.activeFlags!=null&&(!Array.isArray(t.status.activeFlags)||t.status.activeFlags.length))||
      !['idle','archived','notLoaded','not_loaded'].includes(status);
    return {id:t.id,category,threadSource:label(m?m.threadSource:t.threadSource??t.thread_source),
      originator:label(m?m.originator:t.originator),source:label(m?.source??t.source),kind:label(t.kind),host:label(t.hostId),
      title:safe(t.title)?t.title:null,hasName:m?.hasName??null,status,serverStatus:label(m?.status),
      direct:typeof (m?.canAcceptDirectInput??t.canAcceptDirectInput)==='boolean'?(m?.canAcceptDirectInput??t.canAcceptDirectInput):null,
      related,serverArchived:m?.archived??null,created:time(t.createdAt)?date(t.createdAt):null,updated:time(t.updatedAt)?date(t.updatedAt):null,
      reason:category==='system'?'internal source or agent metadata':category==='unknown'?'incomplete or conflicting origin':'user + codex_cloud',
      blocked:category!=='user'||guarded||!time(t.createdAt)||!time(t.updatedAt)||t.updatedAt<t.createdAt};
  }
  async function scan(idsOnly=false){
    const candidates=[], diagnostics=[];

    const rows=[],ids=new Set(),cursors=new Set();
    let cursor,skipped=0;
    do{
      let page;
      try {
        const response=await list({mode:'history',source:'codex',hostId:'durable',archived:true,limit:50,...(cursor?{cursor}:{})});
        if(response.isError)throw Error();
        page=response.structuredContent??JSON.parse(response.content[0].text);
      }catch{throw Error('ARCHIVE_UNAVAILABLE')}
      check(Array.isArray(page?.threads)&&Object.hasOwn(page,'nextCursor')&&!page.partial&&!(page.hasMore&&!page.nextCursor),'INCOMPLETE');
      for(const t of page.threads){
        check(valid(t?.id)&&!ids.has(t.id),'INVALID_OR_DUPLICATE_ID');
        ids.add(t.id);
        if(!idsOnly)candidates.push(t);
      }
      cursor=page.nextCursor;
      if(cursor!==null){
        check(typeof cursor==='string'&&cursor.length&&!cursors.has(cursor)&&cursors.size<1000,'BAD_CURSOR');
        cursors.add(cursor);
      }
    }while(cursor!==null);
    const pending=candidates.filter(t=>classify(t)==='lookup'),meta=new Map();
    for(let i=0;i<pending.length;i+=16){
      const batch=pending.slice(i,i+16).map(t=>t.id);
      try{
        const result=await lookup(batch);
        check(Array.isArray(result)&&result.length===batch.length,'METADATA_INCOMPLETE');
        result.forEach((r,j)=>{check(r?.id===batch[j],'METADATA_ID');meta.set(r.id,r)});
      }catch{throw Error('METADATA_UNAVAILABLE')}
    }
    for(const t of candidates){
      const info=describe(t,meta.get(t.id));
      diagnostics.push(info);
      if(info.category==='system')continue;
      if(info.category!=='user'||t.projectId!==null||!info.created||!info.updated||t.updatedAt<t.createdAt||
        (!safe(t.title)&&t.title!=null&&t.title!=='')){skipped++;continue}
      rows.push({id:t.id,title:info.title??'Без названия',createdAt:t.createdAt,updatedAt:t.updatedAt,blocked:info.blocked});
    }
    rows.sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
    return {rows,ids,skipped,diagnostics};
  }
  function display(rows,skipped){
    const seen=new Map();
    for(const t of rows)seen.set(fold(t.title),(seen.get(fold(t.title))||0)+1);
    const snapshot=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    store(key+'shown',{snapshot,rows});
    return {snapshot,skipped,rows:rows.map((t,i)=>({...t,number:i+1,created:date(t.createdAt),updated:date(t.updatedAt),
      duplicate:seen.get(fold(t.title))>1?t.id.slice(-8):null,project:null}))};
  }
  async function show(query=''){
    store(key+'shown',null);
    const {rows,skipped}=await scan();
    const words=fold(query).split(' ');
    return display(rows.filter(t=>words.every(w=>fold(t.title).includes(w))),skipped);
  }
  function original({snapshot,number}){
    const prev=load(key+'shown');
    check(prev&&prev.snapshot===snapshot&&Number.isSafeInteger(number)&&number>=1&&prev.rows[number-1],'LIST_EXPIRED');
    return prev.rows[number-1];
  }
  async function verify(target){
    const id=typeof target==='object'&&target?original(target).id:target??load(key+'last');
    check(valid(id),'NO_UUID');
    const data=await scan(true);
    return {id,inArchive:data.ids.has(id)};
  }
  async function open(selector){
    check(selector&&typeof selector==='object'&&!Array.isArray(selector),'ONE_ONLY');
    const exact=Object.hasOwn(selector,'title');
    check(exact?Object.keys(selector).length===1&&safe(selector.title):
      Object.keys(selector).length===2&&'snapshot'in selector&&'number'in selector,'ONE_ONLY');
    const old=exact?null:original(selector);
    const {rows,skipped}=await scan();
    let selected;
    if(exact){
      const matches=rows.filter(t=>fold(t.title)===fold(selector.title));
      if(matches.length!==1||skipped)return {choose:true,...display(matches,skipped)};
      selected=matches[0];
    }else{
      selected=rows.find(t=>t.id===old.id);
      check(selected&&selected.title===old.title&&selected.createdAt===old.createdAt&&selected.updatedAt===old.updatedAt,'STALE');
    }
    check(!selected.blocked&&!old?.blocked,'BLOCKED');
    const {id,title,createdAt,updatedAt}=selected;
    const args=[id,createdAt,updatedAt,digest(title),Math.floor(Date.now()/1000)];
    store(key+'last',id);
    let state='unknown';
    try{state=await launch(args)}catch{}
    if(!['verified','blocked','cancel','unknown'].includes(state))state='unknown';
    let inArchive=null;
    if(state==='verified'||state==='unknown'){
      try{inArchive=(await verify(id)).inArchive}catch{}
    }
    return {id,state,inArchive};
  }
  async function diagnose(systemOnly=false){
    store(key+'shown',null);
    const {diagnostics}=await scan();
    const groups={system:diagnostics.filter(t=>t.category==='system')};
    if(!systemOnly)for(const c of ['user','unknown'])groups[c]=diagnostics.filter(t=>t.category===c);
    return groups;
  }
  return {show,open,verify,diagnose};
})
