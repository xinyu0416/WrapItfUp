/* One transaction for a named set of pins. An empty expression means NC,
   null removes the binding. Numeric positions never identify a connection. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const commands=node?require('./rename-block'):root.WIUCommands;
  const get=(key,file)=>node?require('../'+file):root[key];
  const {copy,verify}=commands;
  const endpoint=c=>c.instance+'::'+c.port;
  const path=k=>k.replace(/~/g,'~0').replace(/\//g,'~1');
  const directions=new Set(['input','output','wire','inout']);
  const fields=(row,names)=>{
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!names.includes(k)))
      throw Error('接線命令超出允許範圍。');
  };
  function check(project,changes,options={}){
    if(project.readOnlyDiagram)throw Error('唯讀圖無法修改接線，請匯入完整的 RTL。');
    fields(options,['nets','updates']);
    const {nets=[],updates=[]}=options;
    if(![changes,nets,updates].every(Array.isArray))throw Error('接線變更必須是陣列。');
    const A=get('WIUActions','assembly-actions'),C=get('WIUCore','assembly-core');
    const pins=new Map(),targets=new Map(),refs=new Set();
    for(const pin of A.pinRows(project))pins.set(pin.key,pins.has(pin.key)?null:pin);
    for(const edit of changes){
      const locked=edit&&Object.hasOwn(edit,'key');
      fields(edit,locked?['key','portId','expr']:['instance','port','portId','expr']);
      const key=locked?edit.key:endpoint(edit),row=pins.get(key);
      if(!row||(!locked&&(edit.instance!==row.instance||edit.port!==row.port.name))||
        (edit.portId!==undefined&&edit.portId!==row.port.id))throw Error('接腳已變更或不存在，請重新選取。'+key);
      if(targets.has(key))throw Error('同一接腳不可重複指定。'+key);
      if(edit.expr!==null&&typeof edit.expr!=='string')throw Error('連線運算式必須是文字。');
      for(const expr of [row.expr,edit.expr])if(expr)for(const name of A.identifierSet(expr))refs.add(name);
      targets.set(key,{row,expr:edit.expr});
    }
    const ids=new Set(project.nets.map(n=>n.id)),names=new Set(project.nets.map(n=>n.name));
    const added=nets.map(n=>{
      fields(n,['id','name','direction','range','signed','comment','group']);
      if(typeof n.id!=='string'||!n.id||ids.has(n.id)||names.has(n.name)||!C.validName(n.name)||
         !directions.has(n.direction)||!refs.has(n.name))throw Error('無效、重複或不屬於本次接線的宣告。');
      if(['range','comment','group'].some(k=>Object.hasOwn(n,k)&&typeof n[k]!=='string')||
         (Object.hasOwn(n,'signed')&&typeof n.signed!=='boolean'))throw Error('線的宣告格式錯誤。');
      ids.add(n.id);names.add(n.name);
      return {signed:false,comment:'',group:'',range:'',...n};
    });
    const changed=new Map(),byId=new Map(project.nets.map((n,i)=>[n.id,i]));
    for(const u of updates){
      fields(u,['id','name','from','direction']);
      const i=byId.get(u.id),n=project.nets[i];
      if(!n||n.name!==u.name||n.direction!==u.from||!refs.has(n.name)||changed.has(i)||
        !directions.has(u.direction))throw Error('既有宣告已變更或不屬於本次接線。');
      changed.set(i,u.direction);
    }
    return {targets,added,changed,refs};
  }
  // A removal can shift thousands of rows. Compare keyed records, not a
  // blanket permission to overwrite the connections array.
  function view(p){
    const records=Object.fromEntries(p.connections.map(c=>[endpoint(c),c]));
    if(Object.keys(records).length!==p.connections.length)throw Error('同一接腳有重複接線。');
    return {...p,connections:records};
  }
  function writes(p,{targets,added,changed,refs}){
    const allowed=new Set(['orgEdited']);
    for(const [key,{row,expr}] of targets){
      allowed.add('connections/'+path(key)+(row.connection&&expr!==null?'/expr':''));
    }
    for(const i of changed.keys())allowed.add('nets/'+i+'/direction');
    added.forEach((_,i)=>allowed.add('nets/'+(p.nets.length+i)));
    const wb=p.workbook;
    if(wb?.diagrams?.top&&(added.some(n=>n.direction!=='wire')||changed.size))allowed.add('workbook/diagrams/top');
    if(wb?.wireLabels)allowed.add('workbook/wireLabels');
    if(wb?.graphAutoR99)for(const k of ['pendingRouting','layoutIdentity','lastRepair'])allowed.add('workbook/graphAutoR99/'+k);
    if(wb?.sketchLinks?.length){
      allowed.add('workbook/sketchLinks');
      for(const n of [...p.nets,...added])if(refs.has(n.name)){
        allowed.add('workbook/displayNames/nets/'+path(n.id));
        allowed.add('workbook/wireStyles/'+path(n.id));
      }
    }
    return allowed;
  }
  function apply(p,changes,options){
    const plan=check(p,changes,options),{targets,added,changed}=plan;
    const edits=[];
    for(const {row,expr} of targets.values()){
      if((row.expr??null)!==expr)edits.push({instance:row.instance,port:row.port.name,expr});
    }
    if(!edits.length&&!added.length&&!changed.size)return {project:p};
    const allowed=writes(p,plan),next=copy(p);
    next.nets.push(...added);
    for(const [i,direction] of changed)next.nets[i].direction=direction;
    get('WIUActions','assembly-actions').applyConnections(next,edits);
    next.orgEdited=true;
    // Recompute only dependent projections. A wiring edit must not populate
    // unrelated module sheets, change block coordinates or run the router.
    const wb=next.workbook;
    if(wb?.wireLabels||allowed.has('workbook/diagrams/top')){
      const normalized=get('WIUWorkbook','workbook').normalize(next,p).workbook;
      if(wb.wireLabels){
        if(normalized.wireLabels)wb.wireLabels=normalized.wireLabels;
        else delete wb.wireLabels;
      }
      if(allowed.has('workbook/diagrams/top'))wb.diagrams.top=normalized.diagrams.top;
    }
    if(wb?.sketchLinks?.length)get('WIUArchitectureActions','architecture-actions').reconcile(next);
    if(wb?.graphAutoR99)get('WIUTopScene','graph-scene').deferConnections(p,next);
    const result=view(next);
    verify(view(p),result,allowed);
    for(const [key,{expr}] of targets){
      const item=result.connections[key];
      if(expr===null?!!item:item?.expr!==expr)throw Error('接線結果與指定接腳不符。'+key);
    }
    return {project:next};
  }
  commands.connection=Object.freeze({check,writes,apply});
  if(node)module.exports=commands;
})(globalThis);
