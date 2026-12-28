'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),A=require('../src/assembly-actions');
const T=require('../src/rtl-top-import'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const blank=()=>W.normalize(C.newProject());
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
const scene=p=>F.draw(D.model(p,N.index(p)),p,{layer:'all'}).scene;
function imported(){
  const text='module src(output wire q); endmodule\nmodule dst(input wire d); endmodule\n'+
    'module chip; wire a; src u_src(.q(a)); dst u_dst(.d(a)); endmodule';
  return T.restore(T.previewIntake(blank(),[{name:'chip.v',role:'rtl',text}]),'chip');
}
test('display labels and automatic RTL names survive save, reload and conversion',()=>{
  const a=X.add(blank(),'DDR 控制器'),b=X.add(a.project,'CPU Core');
  const s=X.sketch(b.project,a.id,b.id,'AXI4 Stream 128b');
  const loaded=reload(s.project);
  assert.deepEqual(loaded.workbook.displayNames.blocks,{[a.id]:'DDR 控制器',[b.id]:'CPU Core'});
  const l=loaded.workbook.sketchLinks[0];
  assert.deepEqual([l.label,l.width,l.name],['AXI4 Stream',128,'axi4_stream']);
  assert.throws(()=>C.exportVerilog(loaded),/草圖/);
  const p=reload(X.connect(loaded,s.id).project);
  assert.equal(p.workbook.displayNames.nets[p.nets[0].id],'AXI4 Stream');
  assert.equal(p.workbook.sketchLinks.length,0);
  assert.ok([...p.modules,...p.instances,...p.nets].every(t=>C.validName(t.name)));
  assert.match(C.exportVerilog(p),/wire \[127:0\] axi4_stream/);
  assert.match(C.exportVerilog(p),/\/\/ DDR 控制器\nddr ddr_inst \(/);
  assert.doesNotMatch(C.exportVerilog(p).replace(/^\/\/.*$/gm,''),/控制器|CPU Core|AXI4 Stream/);
});
test('generated identifiers handle punctuation, collisions, reserved words and non-ASCII',()=>{
  let p=blank();
  const labels=['中斷控制器','DDR Controller','cpu-core','CPU Core','input','DDR Controller','56 MHz'];
  for(const name of labels)p=X.add(p,name).project;
  assert.deepEqual(p.instances.map(i=>p.workbook.displayNames.blocks[i.id]),labels);
  assert.equal(p.modules[0].name,'block1');
  assert.equal(p.modules[1].name,'ddr_controller');
  assert.equal(p.modules[2].name,'cpu_core');
  assert.equal(new Set(p.modules.map(m=>m.name)).size,p.modules.length);
  assert.ok([...p.modules,...p.instances].every(n=>C.validName(n.name)));
});
test('unnamed sketches, ranges, slash and trailing numbers retain their meaning',()=>{
  const a=X.add(blank()),b=X.add(a.project);
  let p=b.project;
  for(const [text,label,width] of [['','',null],['','',null],['req/ack','req/ack',null],['AXI 4','AXI 4',null],
    ['Bus name [127:0]','Bus name',128],['response [0:31]','response',32],['256b','',256]]){
    p=X.sketch(p,a.id,b.id,text,undefined,true).project;
    const s=p.workbook.sketchLinks.at(-1);
    assert.equal(s.label??s.name,label);assert.equal(s.width,width);
    assert.ok(C.validName(s.name));
  }
  const loaded=reload(p),names=loaded.workbook.sketchLinks.map(l=>l.name);
  assert.equal(names.length,7);
  assert.equal(new Set(names).size,7);
  assert.throws(()=>X.sketch(p,a.id,b.id,'bus 0b'),/正整數/);
});
test('changing a diagram name never changes imported RTL, shared sources or explicit RTL choices',()=>{
  const p=imported(),before=C.exportVerilog(p),id=p.instances[0].id;
  const alias=X.label(p,id,'u front-end').project;
  const wire=X.renameNet(alias,p.nets[0].id,'request / grant').project;
  const edge=X.renameEdge(wire,scene(wire).edges[0].key,'資料匯流排').project;
  assert.equal(C.exportVerilog(reload(edge)),before);
  const r=X.rtl(edge,'block',id,'src0').project;
  const next=X.rtl(r,'net',p.nets[0].id,'a0').project;
  assert.deepEqual(next.rtlSources,p.rtlSources);
  assert.equal(next.workbook.displayNames.blocks[id],'u front-end');
  assert.match(C.exportVerilog(next),/src src0 \(/);
  assert.match(C.exportVerilog(next),/\.q\(a0\)/);
  assert.equal(C.exportVerilog(X.label(next,id,'記憶體').project),C.exportVerilog(next));
  assert.throws(()=>X.rtl(p,'block',id,'module'),/Verilog/);
  assert.throws(()=>X.rtl(p,'block',id,'u_dst'),/已使用/);
  assert.equal(C.exportVerilog(p),before);
});
test('explicit draft RTL name remains separate after visual rename and connection',()=>{
  const a=X.add(blank()),b=X.add(a.project);
  const s=X.sketch(b.project,a.id,b.id,'request 16b');
  const renamed=X.rtl(s.project,'sketch',s.id,'req16').project;
  const changed=X.sketch(renamed,a.id,b.id,'SEND / 用戶',s.id,true).project;
  const connected=X.connect(changed,s.id).project;
  assert.equal(connected.workbook.displayNames.nets[connected.nets[0].id],'SEND / 用戶');
  assert.match(C.exportVerilog(connected),/wire \[15:0\] req16/);
});
test('Top pin infers direction on first use, inherits width and connects with one child pin',()=>{
  const a=X.add(blank(),'cpu'),input=X.top(a.project,'clk');
  const s=X.sketch(input.project,input.id,a.id,'');
  const p=X.connect(s.project,s.id,null,'clk_i').project;
  const out=X.top(p,'data 32b'),d=X.sketch(out.project,a.id,out.id,'payload');
  assert.equal(d.project.nets.at(-1).direction,'output');
  assert.equal(d.project.workbook.sketchLinks[0].width,32);
  assert.equal(out.project.nets.at(-1).direction,'input');
  assert.throws(()=>X.sketch(d.project,out.id,a.id,'x'),/方向/);
  assert.throws(()=>X.sketch(d.project,input.id,out.id,'x'),/方塊/);
  assert.throws(()=>X.sketch(out.project,a.id,out.id,'x 4b'),/位寬/);
  const next=X.connect(reload(d.project),d.id,'data_o').project;
  const rtl=C.exportVerilog(next);
  assert.match(rtl,/input clk;/);
  assert.match(rtl,/output \[31:0\] data;/);
  assert.match(rtl,/\.clk_i\(clk\)/);
  assert.match(rtl,/\.data_o\(data\)/);
  assert.equal(next.workbook.sketchLinks.length,0);
  assert.throws(()=>X.sketch(next,a.id,input.id,''),/方向/);
});
test('Top pin rename and deletion preserve unrelated sketches',()=>{
  const a=X.add(blank()),b=X.add(a.project),pin=X.top(b.project,'data in [0:7]');
  const first=X.sketch(pin.project,pin.id,a.id,'in');
  const both=X.sketch(first.project,a.id,b.id,'next').project;
  assert.equal(both.nets[0].range,'[0:7]');
  const r=X.rtl(both,'net',pin.id,'rx_data').project;
  assert.equal(r.workbook.sketchLinks[0].name,'rx_data');
  const result=X.remove(r,{pins:[pin.id]});
  assert.deepEqual(result.project.nets,[]);
  assert.equal(result.lineCount,1);
  assert.equal(result.project.workbook.sketchLinks[0].name,'next');
  assert.equal(both.workbook.sketchLinks.length,2);
});

test('deleting a sketch then multiple blocks is atomic and preserves previous undo snapshots',()=>{
  const a=X.add(blank(),'CPU'),b=X.add(a.project,'memory'),c=X.add(b.project,'DMA');
  const first=X.sketch(c.project,a.id,b.id,'data 32b'),second=X.sketch(first.project,b.id,c.id,'done');
  const p=second.project,snapshot=JSON.stringify(p);
  const only=X.remove(p,{sketches:[first.id]});
  assert.equal(only.lineCount,1);
  assert.equal(only.project.instances.length,3);
  assert.deepEqual(only.project.workbook.sketchLinks.map(s=>s.id),[second.id]);
  const both=X.remove(p,{blocks:new Set([a.id,b.id]),sketches:[first.id]});
  assert.equal(both.lineCount,2);assert.equal(both.blockCount,2);
  const saved=reload(both.project);
  assert.deepEqual(saved.instances.map(i=>i.id),[c.id]);
  assert.equal(saved.modules.length,1);
  assert.equal(saved.rtlSources.length,1);
  assert.deepEqual(saved.workbook.displayNames.blocks,{[c.id]:'DMA'});
  assert.equal(saved.workbook.sketchLinks.length,0);
  assert.equal(JSON.stringify(p),snapshot);
  assert.throws(()=>X.remove({...p,readOnlyDiagram:true},{blocks:[a.id]}),/唯讀/);
  assert.throws(()=>X.remove({...p,hierarchy:{}},{blocks:[a.id]}),/階層/);
});
test('last generated block retires its own definition only, keeping copies and edited or imported files',()=>{
  const cpu=X.add(blank(),'CPU Core'),copy=X.copy(cpu.project,cpu.id);
  const one=X.remove(copy.project,{blocks:[cpu.id]}).project;
  assert.equal(one.modules.length,1);
  assert.equal(one.instances[0].id,copy.id);
  assert.equal(one.instances[0].module,one.modules[0].name);
  const none=X.remove(one,{blocks:[copy.id]}).project;
  assert.equal(none.modules.length,0);
  assert.equal(none.rtlSources.length,0);
  const changed=reload(one);changed.rtlSources[0].text+='\n// user edits';
  const safe=X.remove(changed,{blocks:[copy.id]}).project;
  assert.deepEqual(safe.rtlSources,changed.rtlSources);
  assert.equal(safe.modules.length,1);
  const chip=imported();
  const remain=X.remove(chip,{blocks:chip.instances.map(i=>i.id)}).project;
  assert.deepEqual(remain.rtlSources,chip.rtlSources);
  assert.equal(remain.modules.length,chip.modules.length);
  assert.equal(remain.instances.length,0);
});
test('delete a selected branch and then the last branch of a physical signal',()=>{
  const cpu=X.quick(blank(),'cpu req ram 1');
  const p=X.quick(cpu.project,'cpu req intc 1').project;
  const all=scene(p).edges,hit=all.find(e=>e.members.some(m=>m.to.instance===p.instances[1].id));
  const result=X.remove(p,{edges:[hit],allEdges:all});
  assert.equal(result.lineCount,1);
  assert.deepEqual(result.project.connections.map(c=>c.instance),[p.instances[0].id,p.instances[2].id]);
  assert.equal(result.project.nets.length,1);
  const after=scene(result.project).edges;
  assert.equal(after.length,1);
  const next=X.remove(result.project,{edges:after,allEdges:after});
  assert.equal(next.lineCount,1);
  assert.equal(next.project.connections.length,0);
  assert.equal(next.project.nets.length,0);
  const removed=X.remove(p,{blocks:[p.instances[0].id],allEdges:all});
  assert.equal(removed.lineCount,2);
  assert.equal(removed.project.connections.length,0);
  assert.equal(removed.project.nets.length,0);
  assert.equal(p.connections.length,3);
  assert.equal(p.nets.length,1);
});
test('deleting an imported wire opens the correct pin even when its name differs from the wire',()=>{
  const p=imported(),all=scene(p).edges;
  assert.equal(all.length,1);
  const result=X.remove(p,{edges:all,allEdges:all});
  assert.equal(result.lineCount,1);
  assert.equal(result.project.connections.length,0);
  assert.equal(result.project.nets.length,0);
  assert.deepEqual(result.project.rtlSources,p.rtlSources);
  assert.deepEqual(result.project.instances,p.instances);
  assert.equal(C.validate(result.project).filter(x=>x.code==='UNCONFIGURED_PIN').length,2);
});
test('disconnecting a Top output keeps other loads on a shared direct wire or assignment',()=>{
  for(const signal of ['out','internal']){
    const text='module src(output wire q); endmodule\nmodule dst(input wire d); endmodule\n'+
      'module chip(output wire out); '+(signal==='internal'?'wire internal; assign out = internal; ':'')+
      'src a(.q('+signal+')); dst b(.d('+signal+')); endmodule';
    const p=T.restore(T.previewIntake(blank(),[{name:'top.v',role:'rtl',text}]),'chip');
    const allEdges=scene(p).edges;
    const cut=X.remove(p,{edges:allEdges.filter(e=>e.io),allEdges});
    const q=reload(cut.project);
    assert.equal(cut.lineCount,1);
    assert.equal(q.assigns.length,0);
    assert.equal(q.connections.length,2);
    assert.equal(q.connections[0].expr,q.connections[1].expr);
    assert.notEqual(q.connections[0].expr,'out');
    assert.ok(q.nets.some(n=>n.name==='out'&&n.direction==='output'));
    assert.deepEqual(q.rtlSources,p.rtlSources);
    assert.deepEqual(scene(q).edges.map(e=>e.io),[false]);
  }
});
