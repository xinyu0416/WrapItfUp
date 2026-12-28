'use strict';
// One local, side-effect-free document transaction. Use the same architecture
// commands, project normalization and geometry as the single-file editor.
const C=require('../src/assembly-core'),W=require('../src/workbook'),A=require('../src/assembly-actions');
const X=require('../src/architecture-actions'),F=require('../src/architecture-flow');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132');
require('../src/system-hierarchy');

const text={type:'string'},ref={type:'string',minLength:1};
const width={type:['integer','null'],minimum:1},coord={type:'number'};
const bidirectional={type:'boolean',description:'Show arrows at both ends without changing RTL.'};
const members={type:'array',items:ref,minItems:2,uniqueItems:true};
const operation=(op,properties,required)=>({type:'object',properties:{op:{type:'string',const:op},...properties},
  required:['op',...required],additionalProperties:false});
const commandSchema={oneOf:[
  operation('addBlock',{name:ref,x:coord,y:coord},['name']),
  operation('addPin',{name:ref,direction:{type:'string',enum:['input','output','inout']},width},['name','direction']),
  operation('sketch',{from:ref,to:ref,name:text,width,bidirectional},['from','to']),
  operation('renameBlock',{block:ref,name:ref},['block','name']),
  operation('editWire',{wire:ref,name:text,width,bidirectional},['wire']),
  operation('addFrame',{name:ref,blocks:members},['name','blocks']),
  operation('removeFrame',{frame:ref},['frame']),
  operation('deleteBlock',{block:ref},['block']),
  operation('deleteWire',{wire:ref},['wire']),
  operation('setTitle',{title:text},['title'])
]};

const key=id=>JSON.stringify(['instance',id]);
const layerKey=layer=>JSON.stringify(['flow','',layer,false,false]);
const blockName=(p,b)=>p.workbook.displayNames?.blocks?.[b.id]??(b.name===b.module+'_inst'?b.module:b.name);
const netName=(p,n)=>p.workbook.displayNames?.nets?.[n.id]??n.name;
function resolve(p,value,kind){
  const rows=[];
  function add(id,type,entity,displayName){
    rows.push({id,type,entity,name:entity.name,displayName,rtlName:entity.name});
  }
  if(kind==='frame'){
    for(const f of p.workbook.frames||[])add(f.id,'frame',f,f.name);
  }else if(kind==='wire'){
    for(const s of p.workbook.sketchLinks||[])add(s.id,'sketch',s,s.label??s.name);
    for(const n of p.nets)add(n.id,'net',n,netName(p,n));
  }else{
    for(const b of p.instances)add(b.id,'block',b,blockName(p,b));
    if(kind==='endpoint')for(const n of p.nets)if(n.direction!=='wire')add('top:'+n.id,'pin',n,netName(p,n));
  }
  const name=value.trim();
  const lookup=rows.filter(r=>r.id===name||r.entity.id===name);
  const hits=lookup.length?lookup:rows.filter(r=>r.name===name||r.displayName===name);
  if(!hits.length)throw Error('Unknown '+kind+' "'+name+'".');
  if(hits.length>1){
    const e=Error('Ambiguous '+kind+' "'+name+'". Use one of the candidate IDs.');
    e.candidates=hits.map(({id,name,displayName,rtlName,type})=>({id,name,displayName,rtlName,type}));
    throw e;
  }
  return hits[0];
}

function validate(cmd){
  const schema=commandSchema.oneOf.find(t=>t.properties.op.const===cmd?.op);
  if(!schema)throw Error('Unknown drawing operation.');
  for(const key of schema.required)if(!Object.hasOwn(cmd,key))throw Error(key+' is required.');
  for(const [k,v] of Object.entries(cmd)){
    if(!Object.hasOwn(schema.properties,k))throw Error('Unexpected field '+k+'.');
    const t=schema.properties[k];
    if(t===width){
      if(v!==null&&(!Number.isSafeInteger(v)||v<1))throw Error('Width must be a positive integer or null.');
    }else if(t===bidirectional){
      if(typeof v!=='boolean')throw Error('bidirectional must be true or false.');
    }else if(t===members){
      if(!Array.isArray(v)||v.length<2||v.some(b=>typeof b!=='string'||!b.trim()))throw Error('Specify at least two block names or IDs.');
    }else if(t===coord){
      if(!Number.isFinite(v))throw Error('Coordinates must be finite numbers.');
    }else if(typeof v!=='string'||(t===ref&&!v.trim())||(t.enum&&!t.enum.includes(v)))throw Error('Invalid '+k+'.');
  }
  if((cmd.x===undefined)!==(cmd.y===undefined))throw Error('Provide both x and y or omit both.');
  if(cmd.op==='editWire'&&cmd.name===undefined&&cmd.width===undefined&&cmd.bidirectional===undefined)throw Error('Specify a new name, width or arrow setting.');
}

function realWidth(p,n,width){
  if(width===null)throw Error('An RTL wire must have a width. Only a sketch may leave its width unset.');
  const context=C.resolveParameters({parameters:C.projectView(p).parameters||[]},{}).context;
  const before=C.parseRange(n.range,context).width;
  if(before===width)return;
  const range=width===1?'':'['+(width-1)+':0]';
  C.parseRange(range,context);
  const plan=A.planRemoveNets(p,[n.id]);
  if(plan.blockers.length||plan.assigns.length||plan.ties.length||plan.connections.some(c=>c.expr.trim()!==n.name))
    throw Error('Check the expressions using '+n.name+' before changing its RTL width.');
  const files=new Map();
  const used=new Set();
  for(const c of plan.connections){
    const i=p.instances.find(b=>b.id===c.instance),m=p.modules.find(m=>m.name===i.module);
    const pin=m?.ports.find(t=>t.name===c.port);
    const src=m&&p.rtlSources.find(f=>f.name===(m.sourceFilename||m.filename)&&f.text===m.source);
    // Only regenerate interfaces originally created on the canvas. Imported
    // source code and siblings using the same definition must remain intact.
    if(!pin||!m.placeholder||!m.interfaceOnly||!src||m.source!==W.skeleton(m))
      throw Error('Cannot resize an imported RTL pin '+i.name+'.'+c.port+'.');
    if(p.instances.some(j=>j.module===i.module&&j.id!==i.id&&
        !plan.connections.some(r=>r.instance===j.id&&r.port===c.port)))
      throw Error('Changing '+i.name+'.'+c.port+' would affect other copies of '+i.module+'.');
    files.set(m,src);used.add(pin);
  }
  for(const pin of used)pin.range=range;
  for(const [m,src] of files)src.text=m.source=W.skeleton(m);
  n.range=range;p.orgEdited=true;
  if(n.direction!=='wire')for(const s of p.workbook.sketchLinks||[]){
    if(s.from==='top:'+n.id||s.to==='top:'+n.id)s.width=width;
  }
}
// A physical net can fan out or share a bundle. Resolve the same single
// branch as the diagram before changing its graphical arrows.
function branches(p){
  const model=D.model(p,N.index(p));
  return F.project(model,p,new Set(),'','all',false,false).edges.filter(e=>!e.sketch&&e.nets?.size===1);
}
function bidirectionalNets(p){
  const names=new Set();
  if(!p.workbook.wireStyles||p.readOnlyDiagram||p.hierarchy)return names;
  for(const e of branches(p))if(X.wireData(p,e).bidirectional)names.add([...e.nets][0]);
  return names;
}
function wireEdit(p,c){
  const w=resolve(p,c.wire,'wire');
  if(w.type==='sketch')return c.op==='deleteWire'?
    {...X.remove(p,{sketches:[w.id]}),id:w.id}:
    X.updateSketch(p,w.id,{label:c.name,width:c.width,bidirectional:c.bidirectional});
  if(p.readOnlyDiagram||p.hierarchy)throw Error('Open an editable single-level design.');
  // Use the same net removal operation as the table editor, including its
  // dependency checks. A sketch removal never deletes a real declaration.
  let next=W.normalize(p);
  const n=next.nets.find(t=>t.id===w.id);
  if(c.op==='deleteWire'){
    if(n.direction!=='wire')throw Error('This is a Top pin. Select the sketch ID instead.');
    return {...X.remove(p,{nets:[n.id]}),id:n.id};
  }else{
    if(c.bidirectional!==undefined){
      const edges=branches(next).filter(e=>e.nets.has(n.name));
      if(edges.length!==1)throw Error('Choose a single physical wire. Bundles and fan-out branches must be edited in the diagram.');
      if(X.wireData(next,edges[0]).bidirectional!==c.bidirectional)next=X.wireBoth(next,edges[0]).project;
    }
    if(c.width!==undefined)realWidth(next,next.nets.find(t=>t.id===w.id),c.width);
    if(c.name!==undefined)next=X.renameNet(next,n.id,c.name).project;
  }
  return {project:X.reconcile(W.normalize(next)),id:n.id};
}
function pair(p,c){
  const errors=[],candidates=[];
  const both=['from','to'].map(field=>{
    try{return resolve(p,c[field],'endpoint');}
    catch(e){errors.push(field+': '+e.message);candidates.push(...(e.candidates||[]));}
  });
  if(errors.length){
    const e=Error(errors.join(' '));if(candidates.length)e.candidates=candidates;throw e;
  }
  return both;
}
function frameMembers(p,blocks){
  const ids=[],errors=[],candidates=[];
  for(const [i,block] of blocks.entries()){
    try{
      const {id}=resolve(p,block,'block');
      if(ids.includes(id))throw Error('Duplicate block in frame.');
      ids.push(id);
    }catch(e){errors.push('blocks['+i+']: '+e.message);candidates.push(...(e.candidates||[]));}
  }
  if(errors.length){
    const error=Error(errors.join(' '));if(candidates.length)error.candidates=candidates;throw error;
  }
  return ids;
}
function execute(p,c){
  const label=(c.name??'').trim()+(c.width?' '+c.width+'b':'');
  switch(c.op){
    case 'setTitle':return X.title(p,c.title);
    case 'addBlock':return X.add(p,c.name);
    case 'addPin':return X.top(p,label,c.direction);
    case 'addFrame':return X.addFrame(p,frameMembers(p,c.blocks),c.name.trim());
    case 'removeFrame':return X.removeFrame(p,resolve(p,c.frame,'frame').id);
    case 'sketch':{
      const [a,b]=pair(p,c);
      return X.sketch(p,a.id,b.id,label,undefined,true,c.bidirectional);
    }
    case 'renameBlock':return X.label(p,resolve(p,c.block,'block').id,c.name);
    case 'deleteBlock':{
      const {id}=resolve(p,c.block,'block');
      return {...X.remove(p,{blocks:[id]}),id};
    }
    case 'editWire':case 'deleteWire':return wireEdit(p,c);
    default:throw Error('Unknown drawing operation.');
  }
}

function place(previous,p,additions,errors,activeLayer){
  if(!p.instances.length||p.readOnlyDiagram||p.hierarchy)return;
  const display=p.workbook.groupDiagram||={},records=display.bundleLayouts||={};
  const path=layerKey('path'),all=layerKey('all');
  const preferred=['all','path'].includes(activeLayer)?activeLayer:F.defaultLayer(p);
  // Compute one full data-flow layout for new drawings. For an existing
  // document this same editor hook freezes the scene *before* this batch.
  F.refreshFixed(p,previous,{layer:preferred});
  const explicit=additions.filter(({id,x})=>x!==undefined&&p.instances.some(i=>i.id===id));
  if(explicit.length){
    for(const name of [all,path]){
      const layout=records[name]?.architecture;
      if(!layout)continue;
      for(const a of additions){
        const v=layout[key(a.id)];
        if(!v)continue;
        if(a.x===undefined)delete layout[key(a.id)];
        else Object.assign(v,{x:a.x,y:a.y,fixed:true});
      }
    }
    // Find open slots for unpositioned peers around the new anchors.
    F.refreshFixed(p);
  }
  const data=D.model(p,N.index(p));
  // A sketch has no separate RTL layers yet. The browser opens a blank
  // drawing on All, while a fresh CLI reader starts with Main paths.
  if(!data.edges.length){
    if(!records[path]?.architecture&&records[all]?.architecture)
      (records[path]||={}).architecture=A.clone(records[all].architecture);
    if(!records[all]?.architecture&&records[path]?.architecture)
      (records[all]||={}).architecture=A.clone(records[path].architecture);
  }
  if(!explicit.length)return;
  const bad=new Set(),hide=new Set(display.hiddenGroups||[]);
  for(const layer of ['path','all']){
    const layout=records[layerKey(layer)]?.architecture;
    if(!layout)continue;
    const {scene}=F.draw(data,p,{layer,layout,hide});
    for(const a of explicit){
      const n=scene.nodes.find(x=>x.instanceId===a.id);
      if(!n||bad.has(a.index))continue;
      const conflict=scene.nodes.find(b=>b!==n&&n.x<b.x+b.width+10&&b.x<n.x+n.width+10&&
        n.y<b.y+b.height+10&&b.y<n.y+n.height+10);
      if(conflict){
        bad.add(a.index);
        errors.push({index:a.index,op:'addBlock',message:'Position overlaps '+conflict.title+'. Choose a free position or omit x and y.'});
      }
    }
  }
}
// Report what a user will actually see, including intersections with the
// frame heading. Explicit coordinates are authoritative, even when awkward.
function frameWarnings(p,layer){
  if(!p.workbook?.frames?.length)return [];
  const {out}=require('../src/drawing-pages170').render(p,D.model(p,N.index(p)),{layer});
  return F.frameConflicts(out.scene).map(({frame,outsiders,overlaps})=>{
    const blocks=outsiders.map(n=>n.title),intersections=overlaps.map(f=>f.name);
    const details=[];
    if(blocks.length)details.push('non-member blocks: '+blocks.join(', '));
    if(intersections.length)details.push('overlaps frames: '+intersections.join(', '));
    return {frame:frame.name,frameId:frame.id,blocks,blockIds:outsiders.map(n=>n.instanceId),
      overlaps:intersections,message:frame.name+' — '+details.join('; ')+'.'};
  });
}
// The older validate/apply API writes the pin-level overview. For a framed
// drawing, apply those layout instructions to the editor's visible layer.
function frameLayout(previous,next,commands,preview,layer){
  if(!next.workbook?.frames?.length||!commands?.some(c=>c.op==='layoutBlock'||c.op==='resetLayout'))return [];
  const state=next.workbook.groupDiagram,records=state.bundleLayouts||={};
  const prior=previous.workbook.groupDiagram?.architecture;
  if(prior)state.architecture=A.clone(prior);else delete state.architecture;
  const data=D.model(next,N.index(next)),hide=new Set(state.hiddenGroups);
  const view=require('../src/drawing-pages170').render(next,data,{layer});
  const record=records[layerKey(view.layer)]||={};
  record.architecture=F.freeze(record.architecture||{},view.out.scene);
  for(const [index,c] of commands.entries()){
    const change=preview.changes[index];
    if(c.op==='resetLayout'){
      change.blocks=Object.keys(record.architecture).length;
      record.architecture=F.arrangedLayout(data,next,{layer:view.layer,hide});
    }else if(c.op==='layoutBlock'){
      const k=key(resolve(next,c.instance,'block').id);
      change.before=record.architecture[k]||{};
      change.after=D.setLayout(record,k,c);
    }
  }
  if(!data.edges.length){
    const other=layerKey(view.layer==='all'?'path':'all');
    (records[other]||={}).architecture=A.clone(record.architecture);
  }
  const warnings=frameWarnings(next,view.layer);
  if(warnings.length)preview.frameWarnings=warnings;
  return warnings;
}
function batch(project,commands,schemaErrors=[],activeLayer){
  const errors=[...schemaErrors],skip=new Set(errors.map(e=>e.index));
  const changes=[],additions=[];
  if(!Array.isArray(commands)||!commands.length){
    return {ok:false,project,errors:[{index:0,op:null,message:'Provide at least one drawing command.'}],changes:[]};
  }
  // Field edits preserve the browser command's exact write set. Layout
  // preparation would create workbook.groupDiagram on an imported design.
  const fieldsOnly=commands.every(c=>['renameBlock','editWire','deleteBlock','deleteWire'].includes(c?.op));
  let next=fieldsOnly?project:W.normalize(project);
  const previous=next;
  for(const [index,c] of commands.entries()){
    if(skip.has(index))continue;
    const op=c?.op??null;
    try{
      validate(c);
      if(next.readOnlyDiagram)throw Error('The drawing is read-only.');
      const r=execute(next,c);
      next=r.project;
      changes.push({index,op,id:r.id,name:c.name??c.title??c.block??c.wire??c.frame??''});
      if(op==='addBlock')additions.push({index,id:r.id,x:c.x,y:c.y});
    }catch(e){
      errors.push({index,op,message:e.message,...(e.candidates?{candidates:e.candidates}:{})});
    }
  }
  let warnings;
  if(changes.length)try{
    if(!fieldsOnly)place(previous,next,additions,errors,activeLayer);
    if(!errors.length)warnings=frameWarnings(next,activeLayer);
  }
  catch(e){
    const item=changes.at(-1);
    errors.push({index:item.index,op:item.op,message:e.message});
  }
  if(errors.length)return {ok:false,project,errors:errors.sort((a,b)=>a.index-b.index),changes:[]};
  return {ok:true,project:next,errors,changes,...(warnings?.length?{warnings}:{})};
}
module.exports={batch,commandSchema,bidirectionalNets,frameLayout};
