/* A body owns only its internal graph. Module ports are the one source of
   boundary nets. Instance paths identify views, never copies of a definition. */
(function(root){
  'use strict';
  const C=root.WIUCore||require('./assembly-core');
  const W=root.WIUWorkbook||require('./workbook');
  const A=root.WIUActions||require('./assembly-actions');
  const copy=A.clone,items=p=>p.hierarchy?.bodies||[],body=(p,id)=>items(p).find(b=>b.moduleId===id);
  const definition=(p,i)=>i?.defId?p.modules.find(m=>m.id===i.defId):p.modules.find(m=>m.name===i?.module);
  const external=m=>!m.interfaceOnly&&!m.placeholder&&!!(m.source||m.originalSource||m.sourceFilename);
  function resolve(p,path){
    let scope=p,m=null;
    const names=[p.top],ids=[];
    for(const id of path){
      const i=scope?.instances.find(i=>i.id===id);
      if(!i)throw Error(names.join(' / ')+' 找不到實例 '+id);
      names.push(i.name);m=definition(p,i);
      if(!m)throw Error(names.join(' / ')+' 缺少模組 '+i.module);
      if(ids.includes(m.id))throw Error(names.join(' / ')+' 循環引用 '+m.name);
      ids.push(m.id);scope=body(p,m.id);
    }
    return {names,ids,m,scope};
  }
  function assertTree(p){
    if(!p.hierarchy)return;
    if(p.hierarchy.version!==1||!Array.isArray(p.hierarchy.bodies))throw Error('無法識別子圖版本。');
    const seen=new Set(),stack=new Set(),defs=new Map(p.modules.map(m=>[m.id,m]));
    for(const b of items(p)){
      const m=defs.get(b.moduleId);
      if(!m||seen.has(m.id)||external(m))throw Error('子圖定義缺少、重複或覆蓋了原始 RTL · '+(m?.name||b.moduleId));
      seen.add(m.id);
      if(!['instances','connections','nets','assigns'].every(k=>Array.isArray(b[k]))||
         b.nets.some(n=>n.direction!=='wire'))throw Error('子圖資料格式錯誤 · '+m.name);
      if(new Set(b.instances.map(i=>i.id)).size!==b.instances.length)throw Error('實例 ID 重複 · '+m.name);
    }
    const done=new Set();
    function visit(id,names){
      if(names.length>48)throw Error('階層過深 · '+names.join(' / '));
      if(stack.has(id))throw Error('循環引用 · '+names.join(' / '));
      if(done.has(id))return;
      stack.add(id);
      const b=body(p,id);
      for(const i of b?.instances||[]){
        const m=defs.get(i.defId),path=names.concat(i.name);
        if(!m||m.name!==i.module)throw Error(path.join(' / ')+' 缺少模組或定義不符 · '+i.module);
        visit(m.id,path);
      }
      stack.delete(id);done.add(id);
    }
    for(const i of p.instances){const m=definition(p,i);if(m)visit(m.id,[p.top,i.name]);}
    for(const b of items(p))visit(b.moduleId,[defs.get(b.moduleId).name]);
  }
  const empty=m=>({moduleId:m.id,instances:[],nets:[],connections:[],assigns:[]});
  function create(p,path,newName){
    const q=copy(p),{m,scope}=resolve(q,path);
    if(!m||scope)throw Error('此層已有內部設計。');
    let target=m;
    if(external(m)){
      if(!C.validName(newName)||q.top===newName||q.modules.some(x=>x.name.toLowerCase()===newName.toLowerCase()))
        throw Error('請指定新的合法模組名稱，原始 RTL 會保留。');
      target={id:'hd_'+Math.random().toString(36).slice(2),name:newName,ports:copy(m.ports),
        parameters:copy(m.parameters||[]),interfaceOnly:true,placeholder:true,issues:[]};
      target.source=W.skeleton(target);q.modules.push(target);
      const parent=resolve(q,path.slice(0,-1)).scope;
      const inst=parent.instances.find(i=>i.id===path.at(-1));
      inst.module=target.name;if(parent!==q)inst.defId=target.id;
      inst.nameBinding={mode:'custom',lastGenerated:inst.name};
    }
    q.hierarchy||={version:1,bodies:[]};q.hierarchy.bodies.push(empty(target));
    q.orgEdited=true;assertTree(q);return W.normalize(q,p);
  }
  function view(p,path){
    if(!path.length)return p;
    const {m,ids,scope:b}=resolve(p,path);
    if(!b)throw Error('此實例尚無可編輯的內部設計。');
    const q=C.newProject();
    q.top=m.name;q.parameters=m.parameters||[];
    q.modules=p.modules.filter(x=>!ids.includes(x.id));
    q.defineConfig=p.defineConfig;q.rtlSources=p.rtlSources;
    q.instances=b.instances;q.connections=b.connections;q.assigns=b.assigns;
    q.nets=[...m.ports,...b.nets];
    q.workbook={...(b.layout||{}),schema:1,projectId:p.workbook.projectId+'::'+m.id};
    return W.normalize(q);
  }
  function tag(p,b){
    const defs=new Map();
    for(const i of b.instances){
      const m=definition(p,i);
      if(!m)throw Error('找不到 '+i.name+' 引用的 '+i.module);
      i.defId=m.id;i.module=m.name;defs.set(i.id,m);
    }
    for(const c of b.connections){
      const pin=defs.get(c.instance)?.ports.find(x=>x.name===c.port);
      if(pin)c.portId=pin.id;
    }
  }
  // When an interface is edited on its shared sheet, update both sides by ID.
  function sync(p,previous){
    if(!p.hierarchy)return p;
    const byId=new Map(p.modules.map(m=>[m.id,m]));
    for(const b of items(p)){
      const m=byId.get(b.moduleId),old=previous?.modules.find(x=>x.id===b.moduleId);
      if(!m)throw Error('這個模組仍有子圖。請先保留定義並移除不需要的實例。');
      if(old){
        const local={...b,nets:[...copy(old.ports),...b.nets],parameters:m.parameters,defineConfig:p.defineConfig};
        for(const pin of old.ports){
          const next=m.ports.find(v=>v.id===pin.id);
          if(next&&next.name!==pin.name)A.renameNet(local,pin.id,next.name);
        }
      }
      const defs=new Map();
      for(const i of b.instances){
        const x=byId.get(i.defId);if(!x)throw Error(m.name+' / '+i.name+' 仍引用 '+i.module);
        i.module=x.name;defs.set(i.id,x);
      }
      for(const c of b.connections){
        const pin=defs.get(c.instance)?.ports.find(x=>x.id===c.portId);
        if(pin)c.port=pin.name;
        else if(c.portId&&defs.get(c.instance)?.ports.some(x=>x.name===c.port))
          throw Error(m.name+' · '+c.port+' 已被同名新接腳取代，請先解除原接線。');
      }
    }
    assertTree(p);return p;
  }
  function put(p,path,local){
    const q=copy(p),{m,scope:b,ids}=resolve(q,path);
    if(!b||local.top!==m.name)throw Error('請回到根層修改模組名稱。');
    // Edit inner definitions in the same catalogue, retaining their stable IDs.
    const available=local.modules.map(x=>copy(x));
    for(const old of q.modules){
      if(ids.includes(old.id))continue;
      const next=available.find(x=>x.id===old.id);
      if(!next||next.name!==old.name)throw Error('請回到根層管理共用模組名稱與刪除。');
      Object.assign(old,next);
    }
    for(const next of available)if(!q.modules.some(x=>x.id===next.id)){
      if(q.modules.some(x=>x.name===next.name)||q.top===next.name)throw Error('這個名稱已由上層模組使用。');
      q.modules.push(next);
    }
    q.rtlSources=copy(local.rtlSources);
    // A nested interface sheet may edit a definition also instantiated at the root.
    for(const i of q.instances){
      const was=definition(p,i),now=definition(q,i);
      if(!was||!now||W.interfaceKey(was)===W.interfaceKey(now))continue;
      for(const c of q.connections.filter(c=>c.instance===i.id)){
        const id=was.ports.find(pin=>pin.name===c.port)?.id,target=now.ports.find(pin=>pin.id===id);
        if(target)c.port=target.name;
      }
    }
    const ports=copy(local.nets.filter(n=>n.direction!=='wire'));
    const oldPorts=m.ports;
    if(JSON.stringify(oldPorts)!==JSON.stringify(ports)||JSON.stringify(m.parameters||[])!==JSON.stringify(local.parameters||[])){
      m.ports=ports;m.parameters=copy(local.parameters||[]);m.source=W.skeleton(m);
      for(const i of q.instances.filter(i=>i.module===m.name)){
        for(const c of q.connections.filter(c=>c.instance===i.id)){
          const id=oldPorts.find(x=>x.name===c.port)?.id,next=ports.find(x=>x.id===id);
          if(next)c.port=next.name;
          else if(ports.some(x=>x.name===c.port))throw Error('同名接腳 ID 變更，請先解除原接線。');
        }
      }
    }
    // The active editor already renamed its own nets. Sync only other scopes.
    sync(q,{modules:p.modules.filter(x=>x.id!==m.id)});
    b.instances=copy(local.instances);b.connections=copy(local.connections);b.assigns=copy(local.assigns);
    b.nets=copy(local.nets.filter(n=>n.direction==='wire'));
    const {projectId,schema,...layout}=local.workbook;
    b.layout=copy(layout);tag(q,b);assertTree(q);
    return W.normalize(q,p);
  }
  function walk(p,each){
    const roots=C.resolveParameters({parameters:p.parameters||[]},{}).context;
    let count=0;
    function visit(scope,path,names,context,stack){
      for(const i of scope.instances){
        if(++count>50000||path.length>48)throw Error('階層超出可核對範圍，無法完整列出路徑。');
        const m=definition(p,i);if(!m)continue;
        const next=path.concat(i.id),labels=names.concat(i.name),b=body(p,m.id);
        if(stack.has(m.id))throw Error('循環引用 · '+labels.join(' / '));
        const params=C.resolveParameters(m,i.parameters||{},context);
        each({m,i,path:next,names:labels,params,b});
        if(b)visit(b,next,labels,params.context,new Set([...stack,m.id]));
      }
    }
    visit(p,[],[p.top],roots,new Set());
  }
  function uses(p,id){
    const paths=[];
    walk(p,x=>{if(x.m.id===id)paths.push({path:x.path,names:x.names});});
    return paths;
  }
  function report(p){
    const problems=[],ordered=[],leaves=new Map(),scopes=[],checked=new Map(),seen=new Set();
    assertTree(p);
    const add=(path,names,issue)=>{
      // org naming guidance belongs to the org export, not a structural RTL verdict.
      if(issue.severity!=='error'&&issue.code==='ORG_CUSTOM_INSTANCE')return;
      problems.push({...issue,path,names,message:names.join(' / ')+' · '+issue.message});
    };
    for(const issue of C.validate(p,{target:'verilog'}))add([],[p.top],issue);
    walk(p,x=>{
      const {m,path,names,b,params}=x;
      if(!b){leaves.set(m.id,m);return;}
      scopes.push(x);
      const key=JSON.stringify([m.id,params.context]);
      if(!checked.has(key)){
        const q=view(p,path);
        q.parameters=q.parameters.map(param=>Object.hasOwn(params.context,param.name)?
          {...param,value:String(params.context[param.name])}:param);
        checked.set(key,C.validate(q,{target:'verilog'}));
      }
      for(const issue of checked.get(key))add(path,names,issue);
      for(const e of params.errors)add(path,names,{severity:'error',code:'PARAMETER',message:e.message});
    });
    function order(scope,path){
      for(const i of scope.instances){
        const m=definition(p,i);if(!m||seen.has(m.id))continue;
        seen.add(m.id);
        const b=body(p,m.id);if(!b)continue;
        const next=path.concat(i.id);order(b,next);ordered.push(view(p,next));
      }
    }
    order(p,[]);ordered.push(p);
    return {problems,ordered,leaves:[...leaves.values()],scopes};
  }
  function files(p){
    const {problems,ordered,leaves}=report(p),errors=problems.filter(x=>x.severity==='error');
    if(errors.length)throw Error(errors[0].message);
    const result=[],list=[],missing=[],added=new Set();
    const push=(path,text)=>{if(!added.has(path)){added.add(path);result.push({path,text});list.push(path);}};
    for(const m of leaves){
      if(!external(m)){missing.push(m.name);push('stubs/'+m.name+'.v',W.skeleton(m));continue;}
      const source=p.rtlSources.find(f=>f.name===(m.sourceFilename||m.filename));
      const text=source?.text||m.source;
      if(!text)throw Error('找不到 RTL 來源 · '+m.name);
      const name=(source?.name||m.name+'.v').split(/[\\/]/).pop();
      if(!/^[\w.-]+$/.test(name))throw Error('請確認 RTL 檔名 · '+name);
      const dest='rtl/'+name;
      if(added.has(dest)&&result.find(f=>f.path===dest).text!==text)throw Error('RTL 來源檔名衝突 · '+name);
      push(dest,text);
    }
    const D=root.WIUDefines||require('./assembly-defines');
    for(const q of ordered){
      const source=C.exportVerilog(q);
      if(source.includes('// WIU configuration ')){
        const file=D.fileName(q);
        push(file,D.exportHeader(q.defineConfig));
      }
      push('generated/'+q.top+'.v',source);
    }
    result.push({path:'files.f',text:list.join('\n')+'\n'},
      {path:'README.txt',text:'Top '+p.top+'\nCompile from this directory with files.f. Generated modules are listed once, children before parents.\nInterface-only dependencies in stubs/ have no behavior. Replace them with real RTL before functional use.\nBlack boxes: '+(missing.join(', ')||'none')+'\nCheck any external includes and IP dependencies separately.\n'});
    return result;
  }
  const api={body,definition,external,resolve,assertTree,create,view,put,sync,tag,uses,report,files};
  root.WIUHierarchy=api;if(typeof module==='object')module.exports=api;
})(globalThis);
