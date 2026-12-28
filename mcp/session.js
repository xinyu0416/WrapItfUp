'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {randomUUID,createHash}=require('node:crypto');
const A=require('../src/agent-tools'), {obj,str,arr,one,tool,check}=A;
const C=require('../src/assembly-core'), W=require('../src/workbook'), H=require('../src/hierarchy');
const B=require('../src/assembly-bundle'), G=require('../src/graph-scene'), Atlas=require('../src/page-atlas');
const demo=require('../src/hierarchy-demo'),Drawing=require('./drawing170');
const names=require('../src/architecture-actions'),Visio=require('../src/visio-vsdx170');
const intake=require('../src/import-review-r118'),rtlTop=require('../src/rtl-top-import');
const revision={type:'integer',minimum:0,description:'Current revision returned by wiu_read'};
const id=str('Verilog identifier',128);
const terminal={name:id,range:str('Optional packed range, e.g. [7:0]'),group:str('Group name')};
const design=obj({
  top:id,
  nets:arr(obj({...terminal,direction:one('input','output','inout','wire')},['name','direction']),10000),
  modules:arr(obj({name:id,ports:arr(obj({...terminal,direction:one('input','output','inout')},['name','direction']),2000)},['name','ports']),512),
  instances:arr(obj({name:id,module:id},['name','module']),2048),
  connections:arr(obj({instance:id,port:id,expr:{type:'string',maxLength:2048}},['instance','port','expr']),20000),
  assigns:arr(obj({target:str('Net expression'),expr:str('Source expression',2048)},['target','expr']),2000)
},['top','nets','modules','instances','connections']);
const example={top:'pipe_top',nets:[{name:'din',range:'[7:0]',direction:'input'},{name:'dout',range:'[7:0]',direction:'output'}],
  modules:[{name:'pipe',ports:[{name:'a',direction:'input',range:'[7:0]'},{name:'y',direction:'output',range:'[7:0]'}]}],
  instances:[{name:'u_pipe',module:'pipe'}],connections:[{instance:'u_pipe',port:'a',expr:'din'},{instance:'u_pipe',port:'y',expr:'dout'}]};
const formats=['project','rtl','rtl_zip','org','svg','architecture_svg','vsdx','atlas_vbs'];
// Keep the shared in-browser agent schema unchanged. Only the MCP reader adds
// the frame projection and enriches sketch rows with the arrow setting.
const readTools=structuredClone(A.tools);
const reader=readTools.find(t=>t.name==='wiu_read');
reader.description='Read blocks, frames or wires. Sketches include arrow direction and nullable widths.';
reader.inputSchema.properties.section.enum.push('frames');
const list=[...readTools,
  tool('wiu_import_rtl','List, preview or import a structural Verilog Top from local imports.',
    obj({action:one('list','preview','create'),files:arr(str('RTL basename under imports'),512),top:id,revision,previewId:str('Token from wiu_import_rtl preview'),...A.page}),false),
  tool('wiu_project','List or open workbooks, load a demo, or create a structural design.',
    obj({action:one('list','open','demo','create'),revision,file:str('Basename from list'),folder:one('imports','exports'),design,...A.page},['action']),false),
  tool('wiu_apply','Apply one drawing batch by name or ID (revision 0 starts blank), or commit a validated wiring preview.',
    obj({revision,previewId:str('Token from wiu_validate'),confirmShared:{type:'boolean'},
      commands:{type:'array',minItems:1,items:Drawing.commandSchema}},['revision']),false),
  tool('wiu_history','Undo or redo one complete batch in this session.',obj({revision,action:one('undo','redo')},['revision','action']),false),
  tool('wiu_export','Save an artifact. architecture_svg returns SVG text, vsdx is editable, project preserves sketches.',
    obj({revision,format:one(...formats),architectureMode:one('flow','legacy')},['revision','format']),false),
  tool('wiu_artifact','Read one export chunk as base64. Continue at nextOffset.',
    obj({artifactId:str('From wiu_export'),offset:{type:'integer',minimum:0}},['artifactId']))
];
function drawingStats(p){
  return {frameCount:p.workbook.frames?.length||0,
    bidirectionalCount:(p.workbook.sketchLinks||[]).filter(s=>s.bidirectional).length+Drawing.bidirectionalNets(p).size};
}
function inspectDrawing(active,name,args){
  const {project:p,workspace}=active;
  const nested=!!args.path?.length;
  if(name==='wiu_read'&&args.section==='frames'){
    // Validate the path and reject pin-only filters through the shared reader.
    const {path}=A.inspect(p,name,{...args,section:'summary'},workspace);
    const frames=nested?[]:p.workbook.frames||[];
    const labels=new Map(p.instances.map(i=>[i.id,p.workbook.displayNames?.blocks?.[i.id]??(i.name===i.module+'_inst'?i.module:i.name)]));
    const rows=frames.map(({id,name,blocks})=>({id,name,blocks:[...blocks],blockNames:blocks.map(b=>labels.get(b))}));
    const query=args.query?.toLowerCase();
    return {path,section:'frames',...A.paginate(query?rows.filter(f=>[f.name,f.id,...f.blockNames].some(s=>s?.toLowerCase().includes(query))):rows,args)};
  }
  const result=A.inspect(p,name,args,workspace);
  if(nested)return result;
  if(name==='wiu_read'&&(!args.section||args.section==='summary'))return {...result,...drawingStats(p)};
  if(result.items?.length){
    const sketches=new Map((p.workbook.sketchLinks||[]).map(s=>[s.id,!!s.bidirectional]));
    const physical=Drawing.bidirectionalNets(p);
    for(const row of result.items){
      if(row.kind==='sketch')row.bidirectional=!!sketches.get(row.id);
      else if(row.kind==='net'&&!row.path?.length)row.bidirectional=physical.has(row.name);
      else if(name==='wiu_pair'&&row.net)row.bidirectional=physical.has(row.net);
      else if(args.section==='bundles')row.bidirectional=!!row.forward&&!!row.reverse;
    }
  }
  return result;
}
function make(spec){
  function named(rows,prefix){
    const seen=new Set();
    return rows.map((x,i)=>{
      if(!C.validName(x.name)||seen.has(x.name))throw Error('Invalid or duplicate name '+x.name);
      seen.add(x.name);return {...x,id:prefix+i};
    });
  }
  if(!C.validName(spec.top))throw Error('Invalid Top name');
  const p=C.newProject();p.top=spec.top;
  p.nets=named(spec.nets,'n');
  p.modules=named(spec.modules,'m').map(m=>({...m,parameters:[],issues:[],interfaceOnly:true,ports:named(m.ports,'p')}));
  p.instances=named(spec.instances,'i').map(i=>({...i,parameters:{}}));
  if(p.instances.reduce((n,i)=>n+(p.modules.find(m=>m.name===i.module)?.ports.length||0),0)>30000)throw Error('Too many pins');
  const seen=new Set();
  p.connections=spec.connections.map((c,i)=>{
    const inst=p.instances.find(x=>x.name===c.instance);
    const mod=p.modules.find(x=>x.name===inst?.module),key=c.instance+'.'+c.port;
    if(!mod?.ports.some(x=>x.name===c.port)||seen.has(key))throw Error('Missing or duplicate pin '+key);
    seen.add(key);return {...c,id:'c'+i,instance:inst.id};
  });
  p.assigns=(spec.assigns||[]).map((x,i)=>({...x,id:'a'+i}));
  const project=W.normalize(p),problem=C.validate(project).find(x=>x.severity==='error');
  if(problem)throw Error(problem.message);
  return project;
}
function storage(base=path.join(os.homedir(),'WrapItfUp-MCP')){
  const root=path.resolve(base);fs.mkdirSync(root,{recursive:true,mode:0o700});
  const real=fs.realpathSync(root);
  function dir(name){
    if(!['imports','exports'].includes(name))throw Error('Unknown folder');
    const dest=path.join(real,name);
    if(!fs.existsSync(dest))fs.mkdirSync(dest,{mode:0o700});
    const stat=fs.lstatSync(dest);
    if(stat.isSymbolicLink()||!stat.isDirectory()||fs.realpathSync(dest)!==dest)throw Error('Workspace folder must be a real directory');
    return dest;
  }
  dir('imports');dir('exports');
  function read(folder,file){
    if(!file||/[\\/:<>"|?*\x00-\x1f]/.test(file)||file.startsWith('.')||path.basename(file)!==file)throw Error('Invalid file name');
    const f=path.join(dir(folder),file);
    const stat=fs.lstatSync(f);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>32*1024*1024||fs.realpathSync(f)!==f)throw Error('Use a regular local file up to 32 MiB');
    return fs.readFileSync(f);
  }
  return {dir,read};
}
function session(store){
  const past=[],future=[],artifacts=new Map();
  let active=null,revision=0,pending=null,rtlPreview=null;
  function state(){
    return {revision,canUndo:!!past.length,canRedo:!!future.length,design:active?{...A.summary(active.project),...drawingStats(active.project)}:null};
  }
  function expect(a){if(a.revision!==revision)throw Error('Stale revision. Read current state first.');}
  function change(next){
    active=next;pending=null;rtlPreview=null;revision++;
    for(const h of [past,future])if(h.length>12)h.shift();
    return state();
  }
  function project(a){
    if(a.action==='list'){
      const files=['imports','exports'].flatMap(folder=>fs.readdirSync(store.dir(folder),{withFileTypes:true})
        .filter(x=>x.isFile()&&/\.wiu\.json$/i.test(x.name)&&!x.name.startsWith('.')).map(x=>({folder,file:x.name})));
      return {...state(),...A.paginate(files,a)};
    }
    if(active||a.revision!==undefined)expect(a);
    let next;
    if(a.action==='open'){
      if(!/\.wiu\.json$/i.test(a.file||''))throw Error('Specify a .wiu.json file');
      next=W.read(JSON.parse(store.read(a.folder||'imports',a.file).toString('utf8').replace(/^\uFEFF/,'')));
    }else{
      if(a.action==='create'&&!a.design)throw Error('Supply design. See wiu_discover');
      next={project:a.action==='demo'?demo.create():make(a.design),workspace:{view:'assembly',tab:'system'},origin:'user'};
    }
    past.length=future.length=0;
    return {...change(next),warnings:next.warnings||[]};
  }
  function importRtl(a){
    const isRtl=name=>/\.(?:sv|v)$/i.test(name)&&!name.startsWith('.');
    if(a.action==='list'){
      const names=fs.readdirSync(store.dir('imports'),{withFileTypes:true})
        .filter(x=>x.isFile()&&isRtl(x.name)).map(x=>x.name).sort();
      return {revision,...A.paginate(names,a)};
    }
    if(a.action==='create'){
      expect(a);
      if(!rtlPreview||a.previewId!==rtlPreview.id||a.files||a.top)throw Error('Supply only the current RTL previewId and revision. Preview again if the desired files have changed.');
      const result=write('project',rtlPreview.source);
      rtlPreview=null;
      return {...result,activeProjectUnchanged:true};
    }
    rtlPreview=null;
    if(a.revision!==undefined)expect(a);
    if(a.previewId||!a.files?.length)throw Error('Supply .v/.sv files for preview. Use action list to see basenames.');
    const seen=new Set();
    let bytes=0;
    const rows=a.files.map(name=>{
      if(!isRtl(name)||seen.has(name.toLowerCase()))throw Error('Use unique .v/.sv basenames');
      seen.add(name.toLowerCase());
      const data=store.read('imports',name);
      bytes+=data.length;
      if(bytes>32*1024*1024)throw Error('RTL input exceeds 32 MiB');
      return {name,role:'rtl',text:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data)};
    });
    const plan=intake.intake(W.normalize(C.newProject()),rows);
    const candidates=rtlTop.analyze(plan),roots=candidates.filter(c=>c.root);
    const top=a.top||(roots.length===1&&roots[0].name);
    if(!top||!candidates.some(c=>c.name===top)){
      if(!candidates.length)throw Error('No structural Top with child instances found. Include Top and child RTL.');
      throw Error('Choose an explicit top from '+candidates.map(x=>x.name).slice(0,32).join(', '));
    }
    const project=rtlTop.restore(plan,top);
    const source={project,workspace:{view:'assembly',tab:'groupGraph'},origin:'user'};
    const issues=C.validate(project);
    rtlPreview={id:randomUUID(),source};
    return {revision,previewId:rtlPreview.id,design:A.summary(project),files:a.files,bytes,
      sample:project.instances.slice(0,20).map(({name,module})=>({name,module})),
      issues:A.paginate(issues,a),activeProjectUnchanged:true,
      next:'Review the snapshot. Use action create with this revision and previewId to write a new project. Open it separately with wiu_project.'};
  }
  function write(format,source=active,architectureMode){
    if(architectureMode!==undefined&&!['architecture_svg','vsdx'].includes(format))throw Error('architectureMode is only valid for architecture_svg or vsdx');
    const p=source.project;
    const sketches=p.workbook.sketchLinks?.length;
    if((p.readOnlyDiagram||sketches)&&['rtl','org','rtl_zip'].includes(format))
      throw Error(p.readOnlyDiagram?'Read-only partial drawing. RTL export disabled.':'Add pins to all sketch wires before exporting RTL.');
    // The historic svg is pin-level. A sketch has no pin-level representation.
    if(format==='svg'&&(sketches||p.readOnlyDiagram))format='architecture_svg';
    let bytes,ext,notes=[];
    switch(format){
      case 'project':
        ext='wiu.json';bytes=JSON.stringify(W.envelope(p,source.workspace,source.origin));break;
      case 'rtl':
        if(p.hierarchy&&H.report(p).problems.some(x=>x.severity==='error'))throw Error('Fix hierarchy errors before exporting');
        ext='v';bytes=C.exportVerilog(p);notes.push('Top only. Dependencies are separate.');break;
      case 'rtl_zip':
        if(!p.hierarchy)throw Error('Use rtl for single-level designs');
        ext='zip';bytes=B.zip(H.files(p));notes.push('Check stubs and include paths before simulation.');break;
      case 'org':
        if(p.hierarchy)throw Error('Use rtl_zip for hierarchical projects. No implicit flattening.');
        ext='org';bytes=C.exportOrg(p);notes.push('External generator not run.');break;
      case 'vsdx':
      case 'architecture_svg':{
        const view=require('./architecture')(p,architectureMode,source.workspace?.groupLayer||undefined);
        notes.push(...view.notes);
        if(format==='vsdx'){
          ext='vsdx';bytes=Visio.export([{name:names.drawingTitle(p)||p.top,svg:view.svg}]);
        }else{ext='svg';bytes=view.svg;}
        break;
      }
      case 'svg':{
        const mode=globalThis.WIUInteractiveRouting;
        try{
          globalThis.WIUInteractiveRouting=true;
          const copy=structuredClone(p);
          if(copy.workbook.graphAutoR99?.pendingRouting){
            delete copy.workbook.graphAutoR99.pendingRouting;copy.workbook.graphAutoR99.settlingRouting=true;
          }
          const scene=G.create(copy,{full:true});
          ext='svg';bytes=G.svg(scene);notes.push('Top layout only. Overlaps: '+scene.crossingSummary.overlaps+', spacing: '+(scene.routeQualityR98?.summary?.parallelSpacing?.count??'unknown')+', unresolved: '+scene.crossingSummary.unresolved);
        }finally{globalThis.WIUInteractiveRouting=mode;}
        break;
      }
      case 'atlas_vbs':
        ext='vbs';bytes=Buffer.from('\uFEFF'+Atlas.build(p).vbs,'utf16le');
        notes.push('Contains the workbook. Requires Windows and Visio. Script not executed.');break;
      default:throw Error('Unknown format');
    }
    const data=Buffer.from(bytes);
    if(data.length>32*1024*1024)throw Error('Output exceeds 32 MiB');
    const artifactId=randomUUID(),file='wiu_'+Array.from(names.filename(p)).slice(0,55).join('')+'_r'+revision+'_'+artifactId.slice(0,10)+'.'+ext;
    const dest=path.join(store.dir('exports'),file);
    fs.writeFileSync(dest,data,{flag:'wx',mode:0o600});
    const sha256=createHash('sha256').update(data).digest('hex');
    artifacts.set(artifactId,{file,sha256});
    return {revision,artifactId,file,location:dest,bytes:data.length,sha256,notes,...(ext==='svg'?{svg:data.toString('utf8')}:{})};
  }
  // Collect syntax errors per item, then let the same dry run check the
  // remaining commands against a private copy. One revision covers the batch.
  function draw(args){
    const {commands,revision:requested,...other}=args;
    check(obj({revision:{type:'integer',minimum:0}},['revision']),{revision:requested,...other});
    expect(args);
    if(!Array.isArray(commands)||!commands.length)throw Error('Supply a nonempty commands array');
    const invalid=[];
    commands.forEach((c,index)=>{
      const op=typeof c?.op==='string'?c.op:'';
      const spec=Drawing.commandSchema.oneOf.find(x=>x.properties.op.const===op);
      if(!spec){invalid.push({index,op,message:'Unknown drawing command'});return;}
      const fields=[];
      for(const key of spec.required||[])if(!Object.hasOwn(c,key))fields.push(key+' required');
      for(const [key,v] of Object.entries(c)){
        if(key==='op')continue;
        if(!Object.hasOwn(spec.properties,key)){fields.push('Unexpected '+key);continue;}
        try{check(spec.properties[key],v,key)}catch(e){fields.push(e.message)}
      }
      if(fields.length)invalid.push({index,op,message:fields.join(', ')});
    });
    const base=active||{project:W.normalize(C.newProject()),workspace:{view:'assembly',tab:'groupGraph'},origin:'user'};
    const result=Drawing.batch(base.project,commands,invalid,base.workspace?.groupLayer);
    if(!result.ok)return {ok:false,revision,applied:0,errors:result.errors};
    const next={...base,project:result.project};
    past.push(base);future.length=0;
    return {ok:true,...change(next),applied:commands.length,changes:result.changes,
      ...(result.warnings?{warnings:result.warnings}:{})};
  }
  function call(name,args={}){
    const t=list.find(x=>x.name===name);
    if(!t)throw Error('Unknown tool');
    if(name==='wiu_validate'&&args?.commands)pending=null;
    if(name==='wiu_apply'&&args&&Object.hasOwn(args,'commands'))return draw(args);
    check(t.inputSchema,args);
    if(name==='wiu_discover')return {...A.inspect(null,name,args),...state(),
      drawing:{tool:'wiu_apply',arguments:{revision:0,commands:[
        {op:'setTitle',title:'CPU subsystem'},{op:'addBlock',name:'CPU Core'},
        {op:'addBlock',name:'DDR 控制器'},{op:'sketch',from:'CPU Core',to:'DDR 控制器',name:'AXI',width:128}
      ]},export:{tool:'wiu_export',arguments:{revision:1,format:'architecture_svg'}}},
      start:{demo:{action:'demo'},create:{action:'create',design:example},importRtl:{tool:'wiu_import_rtl',action:'preview',files:['child.v','top.v'],top:'top'}},
      editing:'Draw with wiu_apply commands. For wiring, validate → review affected paths → apply previewId. Export project to persist.',formats};
    if(name==='wiu_project')return project(args);
    if(name==='wiu_import_rtl')return importRtl(args);
    if(name==='wiu_artifact'){
      const record=artifacts.get(args.artifactId);
      if(!record)throw Error('Unknown artifact');
      const b=store.read('exports',record.file),n=args.offset||0;
      if(createHash('sha256').update(b).digest('hex')!==record.sha256||n>b.length)throw Error('File changed or offset invalid');
      const chunk=b.subarray(n,n+24576);
      return {offset:n,base64:chunk.toString('base64'),nextOffset:n+chunk.length<b.length?n+chunk.length:null};
    }
    if(!active)throw Error('First call wiu_project with action demo, open or create');
    if(name==='wiu_read'||name==='wiu_trace'||name==='wiu_pair')return {revision,...inspectDrawing(active,name,args)};
    if(name==='wiu_validate'){
      const {preview,next,after}=A.simulate(active.project,args);
      if(preview.canApply){
        const warnings=Drawing.frameLayout(active.project,next,args.commands,preview,active.workspace?.groupLayer);
        pending={id:randomUUID(),project:next,shared:preview.affectedCount>1,warnings};
      }
      return {revision,...preview,previewId:preview.canApply?pending.id:null,issues:A.paginate(after,args)};
    }
    expect(args);
    if(name==='wiu_apply'){
      if(!args.previewId||!pending||args.previewId!==pending.id)throw Error('Missing or expired preview. Validate again.');
      if(pending.shared&&!args.confirmShared)throw Error('Review all shared instance paths and set confirmShared:true');
      past.push(active);future.length=0;
      const {project,warnings}=pending;
      return {...change({...active,project}),...(warnings?.length?{warnings}:{})};
    }
    if(name==='wiu_history'){
      const [src,dest]=args.action==='undo'?[past,future]:[future,past];
      if(!src.length)throw Error('History empty');
      dest.push(active);return change(src.pop());
    }
    if(name==='wiu_export')return write(args.format,active,args.architectureMode);
    throw Error('Unknown tool');
  }
  return {call};
}
module.exports={session,storage,list};
