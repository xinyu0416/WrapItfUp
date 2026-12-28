'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const from=path.resolve(process.env.WIU_ROOT||path.join(__dirname,'..'));
const load=name=>require(path.join(from,name));
const C=load('src/assembly-core'),W=load('src/workbook'),X=load('src/architecture-actions');
const {batch}=load('mcp/drawing170'),{storage,session}=load('mcp/session');
const edit=(wire,patch)=>({op:'editWire',wire,...patch});
const link=(p,id)=>p.workbook.sketchLinks.find(s=>s.id===id);
function fixture(){
  const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM');
  const t=X.sketch(b.project,a.id,b.id,'req'),u=X.sketch(t.project,a.id,b.id,'ack 8b');
  const p=X.rtl(u.project,'sketch',t.id,'req_pending').project;
  p.workbook.graphAutoR99={autoSize:{active:true,manual:{[a.id]:true}}};
  p.workbook.sketchLinks.reverse();
  return {p,id:t.id,peer:u.id};
}
function expected(p,id,patch){
  const out=structuredClone(p);
  Object.assign(link(out,id),patch);
  return out;
}
test('sketch label uses the stable ID only, without seeding layouts, RTL names or widths',()=>{
  const {p,id}=fixture(),s=link(p,id),label='傳輸 / AXI';
  s.bidirectional=true;
  s.metadata={untouched:true};
  const original=structuredClone(p),wanted=expected(p,id,{label});
  assert.deepEqual(X.updateSketch(p,id,{label}).project,wanted);
  assert.deepEqual(X.wireEdit(p,{sketch:id},{label}).project,wanted);
  const mcp=batch(p,[edit('req',{name:label})]);
  assert.deepEqual(mcp.errors,[]);
  assert.deepEqual(mcp.project.workbook.groupDiagram,p.workbook.groupDiagram);
  assert.deepEqual(mcp.project,wanted);
  assert.deepEqual(X.sketch(p,s.from,s.to,label,id,true).project,wanted);
  assert.deepEqual(p,original);
  assert.deepEqual(X.updateSketch(p,id,{label:''}).project,expected(p,id,{label:''}));
});
test('sketch label rejects ambiguous IDs, missing IDs, collisions and unexpected keys',()=>{
  const {p,id,peer}=fixture(),bad=structuredClone(p),before=structuredClone(p);
  link(bad,peer).id=id;
  const rename=(project,id,label)=>X.updateSketch(project,id,{label});
  assert.throws(()=>rename(p,'stale','test'));
  assert.throws(()=>rename(p,id,'ack'));
  assert.throws(()=>rename({...p,readOnlyDiagram:true},id,'read-only'));
  assert.throws(()=>rename({...p,hierarchy:{}},id,'hierarchy'));
  assert.throws(()=>rename(bad,id,'ambiguous'));
  assert.throws(()=>X.updateSketch(p,id,{label:'name',from:peer}));
  const failed=batch(p,[edit(id,{name:'new'}),edit(peer,{name:'new'})]);
  assert.equal(failed.ok,false);
  assert.deepEqual(failed.project,before);
  assert.deepEqual(p,before);
});
function checkBoundary(t,patch){
  const {p,id,peer}=fixture(),before=structuredClone(p),copy=structuredClone;
  const violations=[
    q=>{link(q,peer).label='B';},
    q=>{link(q,peer).width=7;},
    q=>{link(q,id).name='different_rtl';},
    q=>{q.workbook.graphAutoR99.autoSize.active=false;},
    q=>{q.workbook.groupDiagram={};}
  ];
  if(patch.label===undefined)violations.push(q=>{link(q,id).label='injected';});
  if(patch.width===undefined)violations.push(q=>{link(q,id).width=999;});
  for(const change of violations){
    const spy=t.mock.method(globalThis,'structuredClone',value=>{
      const q=copy(value);
      if(q.workbook?.sketchLinks)change(q);
      return q;
    });
    assert.throws(()=>X.updateSketch(p,id,patch),/超出允許範圍/);
    spy.mock.restore();
    assert.deepEqual(p,before);
  }
}
test('sketch label rejects any unintended write to the copy before returning it',t=>checkBoundary(t,{label:'new'}));
function history(t,cmd,patch){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-sketch-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {p,id}=fixture(),db=storage(dir),{call}=session(db),file='diagram.wiu.json';
  fs.writeFileSync(path.join(db.dir('imports'),file),JSON.stringify(W.envelope(p)));
  const snapshot=revision=>JSON.parse(db.read('exports',call('wiu_export',{revision,format:'project'}).file)).project;
  const {revision}=call('wiu_project',{action:'open',file}),base=snapshot(revision);
  const saved=call('wiu_apply',{revision,commands:[edit(id,cmd)]});
  assert.equal(saved.applied,1);
  const after=snapshot(saved.revision);
  assert.deepEqual(after,expected(base,id,patch));
  const undone=call('wiu_history',{action:'undo',revision:saved.revision});
  assert.deepEqual(snapshot(undone.revision),base);
  const redone=call('wiu_history',{action:'redo',revision:undone.revision});
  assert.deepEqual(snapshot(redone.revision),after);
}
test('MCP sketch label undo/redo restores the entire project including auto-size metadata',t=>{
  history(t,{name:'傳輸'},{label:'傳輸'});
});
test('sketch width writes only the selected width, including explicit 1b, clearing and no value',()=>{
  const {p,id}=fixture(),before=structuredClone(p);
  assert.strictEqual(X.updateSketch(p,id,{width:''}).project,p);
  for(const [raw,width] of [['1b',1],['128',128],['[63:0]',64]]){
    const wanted=expected(p,id,{width});
    assert.deepEqual(X.updateSketch(p,id,{width:raw}).project,wanted);
    assert.deepEqual(X.wireEdit(p,{sketch:id},{width:raw}).project,wanted);
    assert.deepEqual(batch(p,[edit(id,{width})]).project,wanted);
    assert.deepEqual(X.updateSketch(wanted,id,{width:''}).project,before);
    assert.deepEqual(batch(wanted,[edit(id,{width:null})]).project,before);
  }
  const ambiguous=structuredClone(p);
  ambiguous.workbook.sketchLinks[0].id=id;
  assert.throws(()=>X.updateSketch(ambiguous,id,{width:32}));
  assert.deepEqual(p,before);
});
test('combined entry is atomic and separate name and width inputs never reinterpret one another',()=>{
  const {p,id}=fixture(),s=link(p,id),before=structuredClone(p);
  const submit=text=>X.sketch(p,s.from,s.to,text,id,true);
  const wanted=expected(p,id,{label:'AXI',width:128});
  const result=submit('AXI 128b');
  assert.strictEqual(result.command,X.updateSketch);
  assert.deepEqual(result.project,wanted);
  assert.deepEqual(X.wireEdit(p,{sketch:id},{label:'AXI',width:'128b'}).project,wanted);
  assert.deepEqual(batch(p,[edit(id,{name:'AXI',width:128})]).project,wanted);
  assert.deepEqual(X.updateSketch(p,id,{label:'AXI 128b'}).project,expected(p,id,{label:'AXI 128b'}));
  for(const invalid of ['abc','-1','0','-2b','0.5b','[foo:0]','18446744073709551616b']){
    assert.throws(()=>X.updateSketch(p,id,{label:'AXI',width:invalid}),/位寬/);
  }
  for(const invalid of ['AXI 0b','AXI -2b','AXI 0.5b','AXI [foo:0]']){
    assert.throws(()=>submit(invalid),/位寬/);
    assert.throws(()=>X.sketch(p,s.from,s.to,invalid,undefined,true),/位寬/);
  }
  const failed=batch(p,[edit(id,{name:'AXI',width:0})]);
  assert.equal(failed.ok,false);
  assert.deepEqual(failed.project,before);
  assert.deepEqual(p,before);
});
test('invalid Top pin widths cannot persist the proposed label',()=>{
  const a=X.add(W.normalize(C.newProject()),'CPU'),pin=X.top(a.project,'d 32b');
  const {project:p,id}=X.sketch(pin.project,pin.id,a.id,'payload'),before=structuredClone(p);
  for(const width of [null,4]){
    assert.throws(()=>X.updateSketch(p,id,{label:'different',width}),/相同位寬/);
    const result=batch(p,[edit(id,{name:'different',width})]);
    assert.equal(result.ok,false);
    assert.deepEqual(result.project,before);
  }
  assert.deepEqual(p,before);
});
test('sketch width rejects out-of-bounds writes',t=>checkBoundary(t,{width:128}));
test('combined edit rejects out-of-bounds writes',t=>checkBoundary(t,{width:128,label:'AXI'}));
test('MCP sketch width undo/redo restores the entire project',t=>history(t,{width:1},{width:1}));
test('MCP combined sketch applies and undoes both fields in a single revision',t=>{
  history(t,{name:'AXI',width:128},{label:'AXI',width:128});
});
test('MCP electrical width still protects expressions, copied definitions, imported pins and prior annotations',()=>{
  const T=load('src/rtl-top-import'),blank=()=>W.normalize(C.newProject());
  const a=X.add(blank(),'TX'),b=X.add(a.project,'RX'),s=X.sketch(b.project,a.id,b.id,'req 32b');
  const p=X.connect(s.project,s.id).project;
  p.workbook.wireStyles={[p.nets[0].id]:{width:12,bidirectional:true}};
  const before=structuredClone(p),change=edit('req',{width:64}),result=batch(p,[change]);
  assert.deepEqual(result.errors,[]);
  assert.match(C.exportVerilog(result.project),/\[63:0\] req/);
  assert.deepEqual(result.project.workbook.wireStyles,before.workbook.wireStyles);
  assert.deepEqual(p,before);
  const copy=X.copy(p,a.id).project,expr=structuredClone(p);
  expr.connections[1].expr='~req';
  const text='module src(output wire [31:0] q); endmodule\nmodule dst(input wire [31:0] d); endmodule\n'+
    'module chip; wire [31:0] req; src u_src(.q(req)); dst u_dst(.d(req)); endmodule';
  const imported=T.restore(T.previewIntake(blank(),[{name:'chip.v',role:'rtl',text}]),'chip');
  for(const [q,reason] of [[copy,/other copies/],[expr,/expressions/],[imported,/imported RTL/]]){
    const original=structuredClone(q),failure=batch(q,[edit('req',{name:'alias'}),change]);
    assert.equal(failure.ok,false);
    assert.match(failure.errors[0].message,reason);
    assert.deepEqual(failure.project,original);
    assert.deepEqual(q,original);
  }
});
