'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const I=require('../src/inspector169'),T=require('../src/rtl-top-import');
const empty=()=>W.normalize(C.newProject());
const inspector=(p,locked=false)=>I.create({project:()=>p,readOnly:()=>locked,shell:{addEventListener(){}}});

test('right pane edits a module definition and all copies without discarding other pins',()=>{
  const a=X.add(empty(),'CPU Core'),copy=X.copy(a.project,a.id),p=copy.project;
  const m=p.modules[0];
  const request=I.updatePin(p,m.id,'',{name:'req',direction:'output',bits:'32b'});
  assert.equal(m.ports.length,0);
  const ack=I.updatePin(request.project,m.id,'',{name:'ack'});
  const next=I.updatePin(ack.project,m.id,request.id,{name:'data',bits:'[0:15]',direction:'input'}).project;
  const saved=W.read(JSON.parse(JSON.stringify(W.envelope(next)))).project;
  assert.equal(saved.instances.length,2);
  assert.deepEqual(saved.modules[0].ports.map(x=>[x.name,x.range,x.direction]),[['data','[0:15]','input'],['ack','','input']]);
  assert.match(saved.rtlSources[0].text,/input wire \[0:15\] data/);
  assert.match(inspector(saved).html({instanceId:copy.id}),/同步更新 2 個 cpu_core 方塊/);
  assert.throws(()=>I.updatePin(saved,m.id,ack.id,{name:'data'}),/已使用/);
  assert.throws(()=>I.updatePin(saved,m.id,ack.id,{name:'a ? b'}),/識別字/);
  assert.throws(()=>I.updatePin(saved,m.id,ack.id,{bits:'0'}),/正整數/);
  assert.throws(()=>I.updatePin(saved,m.id,ack.id,{bits:'[NOT_DEFINED:0]'}),/無法解析/);
});

test('Top changes update draft references, preserve direction and patch real RTL connections',()=>{
  const a=X.add(empty(),'CPU'),t=I.updatePin(a.project,'top','',{name:'din',bits:32});
  assert.equal(t.project.nets[0].diagramPin,true);
  const s=X.sketch(t.project,'top:'+t.id,a.id,'');
  assert.throws(()=>I.updatePin(s.project,'top',t.id,{direction:'output'}),/草圖線/);
  const renamed=I.updatePin(s.project,'top',t.id,{name:'din32',bits:16}).project;
  const draft=renamed.workbook.sketchLinks[0];
  assert.deepEqual([draft.name,draft.width],['din32',16]);
  const wired=X.connect(renamed,s.id).project;
  const changed=I.updatePin(wired,'top',t.id,{name:'data_i'}).project;
  assert.match(C.exportVerilog(changed),/\.din32\(data_i\)/);
  assert.equal(changed.nets[0].id,t.id);
  assert.match(inspector(changed).html(null,null,{top:true,id:t.id}),/aria-current="true"/);
});

test('instance parameters are resolved for display; renaming keeps the HDL expression and body',()=>{
  const text='module unit #(parameter W=8)(input wire [W-1:0] d,output wire [W-1:0] q); assign q = d; endmodule\n'+
    'module wrap(input wire [63:0] data,output wire [63:0] out);unit #(.W(64)) u_cpu(.d(data),.q(out));endmodule';
  const files=[{name:'wrapper.v',role:'rtl',text}];
  const p=W.normalize(T.restore(T.previewIntake(empty(),files),'wrap'));
  const m=p.modules[0],n={instanceId:p.instances[0].id};
  const html=inspector(p).html(n);
  assert.match(html,/value="64"[^>]*data-expression="\[W-1:0\]"/);
  const next=I.updatePin(p,m.id,m.ports[0].id,{name:'data_i'},n.instanceId).project;
  assert.match(next.rtlSources[0].text,/input wire \[W-1:0\] data_i/);
  assert.match(next.rtlSources[0].text,/assign q = data_i;/);
  assert.match(C.exportVerilog(next),/\.data_i\(data\)/);
  assert.doesNotMatch(inspector(p,true).html(n),/<input|<select|<button/);
  assert.throws(()=>I.updatePin({...p,readOnlyDiagram:{}},m.id,'',{name:'no'}),/只可檢視/);
});
