'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
// To reproduce on a previous checkout, set WIU_ROOT to its absolute directory.
const from=path.resolve(process.env.WIU_ROOT||path.join(__dirname,'..'));
const load=relative=>require(path.join(from,relative));
const C=load('src/assembly-core'),W=load('src/workbook'),X=load('src/architecture-actions');
const T=load('src/rtl-top-import'),{batch}=load('mcp/drawing170'),{session,storage}=load('mcp/session');
const blank=()=>W.normalize(C.newProject());
const request=(block,name)=>({op:'renameBlock',block,name});
function imported(){
  const text='module src(output wire q); endmodule\nmodule dst(input wire d); endmodule\n'+
    'module chip; wire a; src u_src(.q(a)); dst u_dst(.d(a)); endmodule';
  return T.restore(T.previewIntake(blank(),[{name:'chip.v',role:'rtl',text}]),'chip');
}
function expected(p,id,name){
  const copy=structuredClone(p);
  ((copy.workbook.displayNames||={}).blocks||={})[id]=name;
  return copy;
}
function aliasBoth(p,id,name){
  const before=structuredClone(p),wanted=expected(p,id,name);
  const web=X.label(p,id,name).project;
  const mcp=batch(p,[request(id,name)]);
  assert.deepEqual(p,before);
  assert.deepEqual(mcp.errors,[]);
  assert.deepEqual(web,wanted);
  assert.deepEqual(mcp.project.workbook.groupDiagram,before.workbook.groupDiagram,
    'MCP renameBlock changed workbook/groupDiagram');
  assert.deepEqual(mcp.project,web);
  return web;
}
test('case 3 - MCP and browser alias on imported RTL differ only at the chosen ID',t=>{
  const p=imported(),before=C.exportVerilog(p);
  const id=p.instances[0].id,name='DDR 介面';
  const edited=aliasBoth(p,id,name);
  assert.equal(C.exportVerilog(edited),before);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-import-alias-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const db=storage(tmp),{call}=session(db),file='chip.wiu.json';
  fs.writeFileSync(path.join(db.dir('imports'),file),JSON.stringify(W.envelope(p)));
  const opened=call('wiu_project',{action:'open',file});
  const out=call('wiu_apply',{revision:opened.revision,commands:[request(id,name)]});
  assert.equal(out.applied,1);
  const saved=call('wiu_export',{revision:out.revision,format:'project'});
  assert.deepEqual(JSON.parse(db.read('exports',saved.file)).project,W.envelope(edited).project);
});
test('first independent name seeds RTL, every subsequent alias is presentation only',()=>{
  const a=X.add(blank()),b=X.add(a.project,'CPU');
  const p=b.project,before=structuredClone(p);
  const web=X.label(p,a.id,'DDR Controller').project;
  const mcp=batch(p,[request(a.id,'DDR Controller')]);
  assert.deepEqual(p,before);
  assert.equal(web.instances[0].name,'ddr_controller_inst');
  assert.equal(web.instances[0].module,'ddr_controller');
  assert.equal(web.modules[0].name,'ddr_controller');
  assert.equal(web.rtlSources[0].name,'ddr_controller.v');
  assert.equal(web.rtlSources[0].text,W.skeleton(web.modules[0]));
  assert.deepEqual(web.instances[1],p.instances[1]);
  assert.deepEqual(web.modules[1],p.modules[1]);
  assert.deepEqual(web.rtlSources[1],p.rtlSources[1]);
  assert.deepEqual(mcp.errors,[]);
  assert.deepEqual(mcp.project,web);
  aliasBoth(web,a.id,'記憶體控制器');
});
test('shared module and reordered rows with identical headings keep the original target',()=>{
  const a=X.add(blank()),b=X.copy(a.project,a.id);
  const first=aliasBoth(b.project,a.id,'same');
  const p=aliasBoth(first,b.id,'same');
  p.instances.reverse();
  const x=aliasBoth(p,a.id,'A');
  assert.equal(x.workbook.displayNames.blocks[b.id],'same');
  assert.equal(batch(p,[request('same','wrong')]).errors[0].candidates.length,2);
});
test('pin display-only option edits just the heading, with read-only and hierarchy checks',()=>{
  const a=X.add(blank());
  const panel=X.label(a.project,a.id,'Generated Header',{aliasOnly:true});
  assert.deepEqual(panel.project,expected(a.project,a.id,'Generated Header'));
  const hierarchy={...a.project,hierarchy:{schema:2}};
  assert.deepEqual(X.label(hierarchy,a.id,'Pin title',{aliasOnly:true}).project,
    expected(hierarchy,a.id,'Pin title'));
  assert.equal(batch(hierarchy,[request(a.id,'not permitted')]).ok,false);
  assert.throws(()=>X.label({...hierarchy,readOnlyDiagram:true},a.id,'new',{aliasOnly:true}));
});
test('a connected initial block keeps pin properties, peer, route and real wire unchanged',()=>{
  const a=X.add(blank()),b=X.add(a.project),s=X.sketch(b.project,a.id,b.id,'AXI 128b');
  const p=X.connect(s.project,s.id).project;
  p.workbook.graphAutoR99={autoSize:{active:['keep'],manual:{[a.id]:true}}};
  const next=X.label(p,a.id,'Control Hub').project;
  assert.equal(next.instances[0].module,'control_hub');
  assert.deepEqual(next.modules[0].ports,p.modules[0].ports);
  assert.deepEqual(next.modules[1],p.modules[1]);
  assert.deepEqual(next.connections,p.connections);
  assert.deepEqual(next.nets,p.nets);
  assert.deepEqual(next.workbook.graphAutoR99,p.workbook.graphAutoR99);
  assert.deepEqual(batch(p,[request(a.id,'Control Hub')]).project,next);
});
test('expired ID, blank name, read-only mode and failed batches reject without side effects',()=>{
  const p=imported(),id=p.instances[0].id,before=structuredClone(p);
  assert.throws(()=>X.label(p,'gone','New'));
  assert.throws(()=>X.label(p,id,'  '));
  assert.throws(()=>X.label({...p,readOnlyDiagram:true},id,'New'));
  const corrupt=structuredClone(p);
  corrupt.instances[1].id=id;
  assert.throws(()=>X.label(corrupt,id,'ambiguous'));
  const r=batch(p,[request(id,'valid'),request('gone','invalid')]);
  assert.equal(r.ok,false);
  assert.deepEqual(r.project,before);
  assert.deepEqual(p,before);
});
test('reject stray writes to B or auto-size state independently during initial naming',t=>{
  const a=X.add(blank()),b=X.add(a.project);
  const p=b.project,before=structuredClone(p),original=W.renameModule;
  let wrongTarget=true;
  t.mock.method(W,'renameModule',(...args)=>{
    const next=original(...args);
    if(wrongTarget)next.instances[1].name='wrong_target';
    else next.workbook.graphAutoR99={autoSize:{active:true,manual:false}};
    return next;
  });
  assert.throws(()=>X.label(p,a.id,'New A'),/instances\/1\/name/);
  wrongTarget=false;
  assert.throws(()=>X.label(p,a.id,'New A'),/workbook\/graphAutoR99/);
  assert.deepEqual(p,before);
});
test('wiu_apply and history preserve entire project on alias, undo and redo',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-alias-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const db=storage(tmp),{call}=session(db);
  const snapshot=revision=>{
    const file=call('wiu_export',{revision,format:'project'}).file;
    return JSON.parse(db.read('exports',file)).project;
  };
  const made=call('wiu_apply',{revision:0,commands:[{op:'addBlock',name:'CPU'},{op:'addBlock',name:'RAM'}]});
  const id=made.changes[0].id,base=snapshot(1);
  assert.ok(base?.instances?.length===2);
  const done=call('wiu_apply',{revision:1,commands:[request(id,'CPU Core')]});
  assert.equal(done.applied,1);
  const after=snapshot(2);
  assert.deepEqual(after,expected(base,id,'CPU Core'));
  call('wiu_history',{action:'undo',revision:2});
  assert.deepEqual(snapshot(3),base);
  call('wiu_history',{action:'redo',revision:3});
  assert.deepEqual(snapshot(4),after);
});
