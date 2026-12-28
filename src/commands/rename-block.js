/* Drawing labels are keyed by instance ID. Only the first name on a locally
   owned, unshared placeholder can seed RTL. A pin-view label never seeds RTL. */
(function(root){
  'use strict';
  const api={createBlockRename,verify,copy};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.WIUCommands=api;

  const segment=k=>String(k).replace(/~/g,'~0').replace(/\//g,'~1');
  function copy(p){return typeof structuredClone==='function'?structuredClone(p):JSON.parse(JSON.stringify(p));}
  // Compare the whole candidate, including layout and auto-size metadata.
  // The creation of a missing parent map grants no rights to its other keys.
  function verify(before,after,allowed,path=''){
    if(Object.is(before,after)||allowed.has(path))return;
    const object=v=>v!==null&&typeof v==='object';
    const adding=before===undefined&&object(after)&&!Array.isArray(after);
    if((adding||object(before)&&object(after))&&Array.isArray(before)===Array.isArray(after)){
      const keys=new Set([...Object.keys(before||{}),...Object.keys(after)]);
      if(keys.size){
        for(const key of keys)verify(before?.[key],after[key],allowed,path?path+'/'+segment(key):segment(key));
        return;
      }
      if(!adding)return;
    }
    throw Error('命令超出允許範圍 / Unexpected command write: '+path);
  }

  function createBlockRename(W,{ownedSource,identifier,title}){
    function check(p,id,value,{aliasOnly=false}={}){
      if(p.readOnlyDiagram)throw Error('唯讀圖無法修改接線，請匯入完整的 RTL。');
      if(p.hierarchy&&!aliasOnly)throw Error('請在階層工程的對應模組內編輯。');
      const matches=p.instances.filter(i=>i.id===id);
      if(!id||matches.length!==1)throw Error('找不到唯一的方塊，請重新選取。');
      const name=String(value??'').trim();
      if(!name)throw Error('請輸入方塊名稱。');
      const block=matches[0],aliases=p.workbook.displayNames?.blocks||{};
      const present=Object.hasOwn(aliases,id);
      const current=present?aliases[id]:aliasOnly?block.module:title(block);
      const plan={id,name,unchanged:name===current};
      if(plan.unchanged||aliasOnly||present||block.nameBinding?.mode!=='module')return plan;
      const mod=p.modules.find(m=>m.name===block.module),file=ownedSource(p,mod);
      if(!file||p.instances.some(i=>i!==block&&i.module===mod.name))return plan;
      const generated=identifier(p,name,mod.name,true,block);
      if(generated!==mod.name)plan.seed={block,mod,file,generated};
      return plan;
    }

    function writes(p,{id,seed}){
      const allowed=new Set(['workbook/displayNames/blocks/'+segment(id)]);
      if(!seed)return allowed;
      const {block,mod,file}=seed;
      const fields=(base,...names)=>names.forEach(name=>allowed.add(base+'/'+name));
      fields('instances/'+p.instances.indexOf(block),'name','module','nameBinding/lastGenerated','orgRef');
      fields('modules/'+p.modules.indexOf(mod),'name','source','filename','sourceFilename');
      fields('rtlSources/'+p.rtlSources.indexOf(file),'name','text');
      allowed.add('orgEdited');
      const diagram='workbook/diagrams/'+segment(mod.id);
      if(p.workbook.diagrams[mod.id])fields(diagram,'moduleName','nonPortIds');
      else allowed.add(diagram);
      p.companyConfig?.sources?.forEach((entry,i)=>{
        if(entry.moduleId?entry.moduleId===mod.id:entry.module===mod.name)
          fields('companyConfig/sources/'+i,'module');
      });
      // Allow only directly owned generated wires and actual identifiers
      // referencing those wires. A substring of another name is not a use.
      const names=new Set();
      p.nets.forEach((net,i)=>{
        const binding=net.nameBinding;
        if(binding?.mode!=='instance-port'||binding.instanceId!==id)return;
        names.add(net.name);
        fields('nets/'+i,'name','nameBinding/lastGenerated','nameBinding/suffix');
      });
      if(names.size){
        const refs=(prefix,rows,keys)=>rows?.forEach((r,i)=>{
          for(const key of keys)if(String(r[key]??'').match(/[A-Za-z_][\w$]*/g)?.some(token=>names.has(token)))
            fields(prefix+'/'+i,key);
        });
        refs('connections',p.connections,['expr']);
        refs('assigns',p.assigns,['expr','target']);
        refs('bundleConfig/outputTies',p.bundleConfig?.outputTies,['port','expr']);
      }
      return allowed;
    }

    function apply(project,id,value,options){
      const plan=check(project,id,value,options);
      if(plan.unchanged)return {project,id};
      const allowed=writes(project,plan);
      let next=copy(project);
      if(plan.seed){
        const {mod,generated}=plan.seed;
        next=W.renameModule(next,mod.id,generated);
        // The module editor materializes a default wave type on untouched
        // pins. Keep the original absence of that value on a rename.
        const updated=next.modules.find(m=>m.id===mod.id);
        updated.ports.forEach((pin,i)=>{
          if(!Object.hasOwn(mod.ports[i],'waveType')&&pin.waveType==='auto')delete pin.waveType;
        });
      }
      const labels=next.workbook.displayNames||={};
      labels.blocks={...labels.blocks,[id]:plan.name};
      verify(project,next,allowed);
      return {project:next,id};
    }
    return Object.freeze({check,writes,apply});
  }
})(globalThis);
