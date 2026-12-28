/* Per-document drafts. A reload reads its predecessor, then edits a new
   record. No tab is ever permitted to write another tab's record ID. */
(function(root){
'use strict';
const prefix='WrapItfUp-169-journal/',head='WrapItfUp-169-current';
function create(legacyKey){
  const id=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const browser=()=>root.localStorage;
  const session=value=>{try{if(value)root.sessionStorage.setItem(head,value);return root.sessionStorage.getItem(head);}catch{return null;}};
  let owner=id(),last=0,source=null,previous='',serial=0;
  const db=new Promise(resolve=>{
    try{
      const request=root.indexedDB.open('WrapItfUp-local-drawings',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'id'}).createIndex('time','time');
      request.onerror=request.onblocked=()=>resolve(null);
      request.onsuccess=()=>resolve(request.result);
    }catch{resolve(null);}
  });
  const use=async(mode,fn)=>{
    const base=await db;if(!base)return null;
    return new Promise((resolve,reject)=>{
      const tx=base.transaction('drafts',mode),store=tx.objectStore('drafts');
      const req=fn(store);tx.oncomplete=()=>resolve(req?.result??true);
      tx.onabort=tx.onerror=()=>reject(tx.error||Error('無法寫入草稿'));
    });
  };
  const persist=row=>use('readwrite',store=>{
    store.put(row);
    let count=0;
    const walk=store.index('time').openKeyCursor(null,'prev');
    walk.onsuccess=()=>{const cursor=walk.result;if(!cursor)return;
      if(++count>16)store.delete(cursor.primaryKey);
      cursor.continue();
    };
  });
  const recent=async()=>{
    const rows=new Map();
    function collect(row){
      if(!row?.project?.workbook?.projectId||!Array.isArray(row.project.instances)||!Array.isArray(row.project.modules)||row.project.flow?.tutorial)return;
      if(!rows.has(row.id)||rows.get(row.id).time<row.time)rows.set(row.id,row);
      last=Math.max(last,row.time||0);
    }
    try{for(const r of await use('readonly',s=>s.getAll())||[])collect(r);}catch{}
    try{
      const s=browser();
      for(let i=0;i<s.length;i++){
        const k=s.key(i);
        if(k!==legacyKey&&!k?.startsWith(prefix))continue;
        try{
          const row=JSON.parse(s.getItem(k));
          if(k===legacyKey){row.id='legacy';row.time=Date.parse(row.at)||1;}
          collect(row);
        }catch{}
      }
    }catch{}
    return [...rows.values()].sort((a,b)=>b.time-a.time);
  };
  async function start(){
    const all=await recent();
    const preferred=all.find(x=>x.id===session());
    return preferred||all[0];
  }
  function adopt(row){
    source=row;session(row.id);owner=id();previous=JSON.stringify(row.project);
  }
  function rotate(){owner=id();source=null;previous='';}
  function save(project,workspace){
    const value=JSON.stringify(project);
    if(source&&source.id!==owner&&previous===value&&JSON.stringify(workspace)===JSON.stringify(source.workspace))return Promise.resolve(source.at);
    const stamp=last=Math.max(Date.now(),last+1);
    const row={id:owner,at:new Date(stamp).toISOString(),time:stamp,project,workspace,serial:++serial};
    const key=prefix+owner,json=JSON.stringify(row);
    let journal=false;
    // Small synchronous journal survives navigation before the IDB transaction
    // commits. Only its writer may remove that exact journal generation.
    try{browser().setItem(key,json);journal=true;}catch{}
    session(owner);source=row;previous=value;
    return persist(JSON.parse(json)).catch(()=>false).then(done=>{
      if(!done&&!journal)throw Error('本機儲存空間不足');
      if(done&&journal){
        try{if(browser().getItem(key)===json)browser().removeItem(key);}catch{}
      }
      return row.at;
    });
  }
  return {start,adopt,rotate,recent,save,current:()=>source?.id};
}
root.WIUDraftShelf={create};
if(typeof module==='object')module.exports=root.WIUDraftShelf;
})(globalThis);
