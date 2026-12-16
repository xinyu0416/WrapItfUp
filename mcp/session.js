'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {randomUUID,createHash}=require('node:crypto');
const A=require('../src/agent-tools'), {obj,str,arr,one,tool,check}=A;
const C=require('../src/assembly-core'), W=require('../src/workbook'), H=require('../src/hierarchy');
const B=require('../src/assembly-bundle'), G=require('../src/graph-scene'), Atlas=require('../src/page-atlas');
const demo=require('../src/hierarchy-demo');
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
const formats=['project','rtl','rtl_zip','org','svg','architecture_svg','atlas_vbs'];
const list=[...A.tools,
  tool('wiu_project','List imports/exports, open a .wiu.json, load the four-port demo, or create a new interface-only design. Switching requires current revision and clears session undo. Export work first.',
    obj({action:one('list','open','demo','create'),revision,file:str('Basename from list'),folder:one('imports','exports'),design,...A.page},['action']),false),
  tool('wiu_apply','Commit exactly the latest successful wiu_validate preview once. Review changes first. Shared edits require confirmShared:true. Original file stays untouched.',
    obj({revision,previewId:str('Token from wiu_validate'),confirmShared:{type:'boolean'}},['revision','previewId']),false),
  tool('wiu_history','Undo or redo one complete batch in this session.',obj({revision,action:one('undo','redo')},['revision','action']),false),
  tool('wiu_export','Write a new file under exports. project includes workbook data, rtl is Top only, rtl_zip is the hierarchical source bundle, org is single-level only. svg is the detailed wiring drawing. architecture_svg uses the saved overview. atlas_vbs embeds the workbook. No external tools run.',
    obj({revision,format:one(...formats)},['revision','format']),false),
  tool('wiu_artifact','Read a chunk of this session’s export by artifactId. Offset is in bytes. Concatenate decoded base64 chunks in order.',
    obj({artifactId:str('From wiu_export'),offset:{type:'integer',minimum:0}},['artifactId']))
];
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
  let active=null,revision=0,pending=null;
  function state(){
    return {revision,canUndo:!!past.length,canRedo:!!future.length,design:active?A.summary(active.project):null};
  }
  function expect(a){if(a.revision!==revision)throw Error('Stale revision. Read current state first.');}
  function change(next){
    active=next;pending=null;revision++;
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
  function write(format){
    const p=active.project;
    let bytes,ext,notes=[];
    switch(format){
      case 'project':
        ext='wiu.json';bytes=JSON.stringify(W.envelope(p,active.workspace,active.origin));break;
      case 'rtl':
        if(p.hierarchy&&H.report(p).problems.some(x=>x.severity==='error'))throw Error('Fix hierarchy errors before exporting');
        ext='v';bytes=C.exportVerilog(p);notes.push('Top only. Dependencies are separate.');break;
      case 'rtl_zip':
        if(!p.hierarchy)throw Error('Use rtl for single-level designs');
        ext='zip';bytes=B.zip(H.files(p));notes.push('Check stubs and include paths before simulation.');break;
      case 'org':
        if(p.hierarchy)throw Error('Use rtl_zip for hierarchical projects. No implicit flattening.');
        ext='org';bytes=C.exportOrg(p);notes.push('External generator not run.');break;
      case 'architecture_svg':{
        const view=require('../src/group-diagram').architecture(p);
        ext='svg';bytes=view.svg;notes.push('Overview only. Layout warnings: '+view.scene.warnings.length);break;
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
    const artifactId=randomUUID(),file='wiu_'+String(p.top).replace(/[^a-zA-Z0-9_]/g,'_').slice(0,55)+'_r'+revision+'_'+artifactId.slice(0,10)+'.'+ext;
    const dest=path.join(store.dir('exports'),file);
    fs.writeFileSync(dest,data,{flag:'wx',mode:0o600});
    const sha256=createHash('sha256').update(data).digest('hex');
    artifacts.set(artifactId,{file,sha256});
    return {revision,artifactId,file,location:dest,bytes:data.length,sha256,notes};
  }
  function call(name,args={}){
    const t=list.find(x=>x.name===name);
    if(!t)throw Error('Unknown tool');
    if(name==='wiu_validate'&&args?.commands)pending=null;
    check(t.inputSchema,args);
    if(name==='wiu_discover')return {...A.inspect(null,name,args),...state(),
      start:{demo:{action:'demo'},create:{action:'create',design:example}},
      editing:'Validate commands → check changes and affectedPaths → apply with previewId and revision → export project to persist. History lasts for this session only.',formats};
    if(name==='wiu_project')return project(args);
    if(name==='wiu_artifact'){
      const record=artifacts.get(args.artifactId);
      if(!record)throw Error('Unknown artifact');
      const b=store.read('exports',record.file),n=args.offset||0;
      if(createHash('sha256').update(b).digest('hex')!==record.sha256||n>b.length)throw Error('File changed or offset invalid');
      const chunk=b.subarray(n,n+24576);
      return {offset:n,base64:chunk.toString('base64'),nextOffset:n+chunk.length<b.length?n+chunk.length:null};
    }
    if(!active)throw Error('First call wiu_project with action demo, open or create');
    if(name==='wiu_read'||name==='wiu_trace'||name==='wiu_pair')return {revision,...A.inspect(active.project,name,args)};
    if(name==='wiu_validate'){
      const {preview,next,after}=A.simulate(active.project,args);
      if(preview.canApply)pending={id:randomUUID(),project:next,shared:preview.affectedCount>1};
      return {revision,...preview,previewId:preview.canApply?pending.id:null,issues:A.paginate(after,args)};
    }
    expect(args);
    if(name==='wiu_apply'){
      if(!pending||args.previewId!==pending.id)throw Error('Missing or expired preview. Validate again.');
      if(pending.shared&&!args.confirmShared)throw Error('Review all shared instance paths and set confirmShared:true');
      past.push(active);future.length=0;
      return change({...active,project:pending.project});
    }
    if(name==='wiu_history'){
      const [src,dest]=args.action==='undo'?[past,future]:[future,past];
      if(!src.length)throw Error('History empty');
      dest.push(active);return change(src.pop());
    }
    if(name==='wiu_export')return write(args.format);
    throw Error('Unknown tool');
  }
  return {call};
}
module.exports={session,storage,list};
