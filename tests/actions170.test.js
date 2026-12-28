'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const H=require('../src/history'),T=require('../src/rtl-top-import'),Table=require('../src/sketch-table170');
const blank=()=>W.normalize(C.newProject());
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
const lines=p=>p.workbook.sketchLinks;

function drawing(){
  let p=X.title(blank(),'AI 加速器 v2').project;
  const blocks=[];
  for(const label of ['CPU Cluster','NPU','DMA','系統匯流排','DDR Controller','SRAM','控制器','DSP','PHY']){
    const block=X.add(p,label);
    p=block.project;blocks.push(block.id);
  }
  for(const [a,b,label] of [[0,3,'AXI 128b'],[1,3,'AXI 256b'],[2,3,'搬移 32b'],[3,4,'DDR 64b'],
    [3,5,'SRAM 32b'],[3,6,'APB 32b'],[6,7,'go 1b'],[7,8,'valid 1b'],[8,7,'ready 1b'],[7,0,'irq']]){
    p=X.sketch(p,blocks[a],blocks[b],label).project;
  }
  return reload(p);
}

test('AI title, RTL Top name, manual overrides and safe filenames are independent',()=>{
  const fresh=blank();
  assert.equal(X.drawingTitle(fresh),'');
  const p=drawing();
  assert.equal(X.drawingTitle(p),'AI 加速器 v2');
  assert.equal(X.filename(p),'AI 加速器 v2');
  assert.equal(p.top,'ai_v2');
  assert.equal(X.isImported(p),false);
  const next=X.title(p,'DMA').project;
  assert.ok(C.validName(next.top));
  assert.ok(!next.modules.some(m=>m.name===next.top));
  assert.equal(X.title(next,'VPU L3').project.top,'vpu_l3');
  next.workbook.manualTopName=true;
  const changed=X.title(next,'VPU Core / 2:4?').project;
  assert.equal(changed.top,next.top);
  assert.equal(X.filename(changed),'VPU Core _ 2_4_');
  assert.equal(X.filename(X.title(p,'CON').project),'_CON');
  assert.ok(C.validName(X.title(p,'module').project.top));
  assert.equal(X.drawingTitle(reload(X.title(next,'').project)),'');
});

test('imported RTL is unchanged by title edits even when named wrapper_top',()=>{
  const text='module src(output wire q); endmodule\nmodule dst(input wire d); endmodule\n'+
    'module wrapper_top; wire a; src u_src(.q(a)); dst u_dst(.d(a)); endmodule';
  const p=T.restore(T.previewIntake(blank(),[{name:'chip.v',role:'rtl',text}]),'wrapper_top');
  assert.ok(X.isImported(p));
  assert.equal(X.drawingTitle(p),'wrapper_top');
  const renamed=reload(X.title(p,'測試晶片 2.0').project);
  assert.equal(X.drawingTitle(renamed),'測試晶片 2.0');
  assert.equal(C.exportVerilog(renamed),C.exportVerilog(p));
  assert.deepEqual(renamed.rtlSources,p.rtlSources);
});

test('unknown width survives reload and stays separate from explicit 1b and stored r169 widths',()=>{
  const a=X.add(blank()),b=X.add(a.project);
  const s=X.sketch(b.project,a.id,b.id,'irq');
  const p=reload(s.project);
  assert.equal(lines(p)[0].width,null);
  assert.equal(lines(X.sketch(p,a.id,b.id,'IRQ 1b').project)[1].width,1);
  assert.throws(()=>X.connect(p,s.id),/位寬未填/);
  assert.throws(()=>X.connect(p,s.id,null,null,0),/正整數/);
  assert.match(C.exportVerilog(X.connect(p,s.id,'','',1).project),/wire irq/);
  assert.equal(lines(p)[0].width,null);
  lines(p)[0].width=1; // r169 persisted default
  const old=reload(p);
  assert.equal(lines(old)[0].width,1);
  assert.match(C.exportVerilog(X.connect(old,s.id).project),/wire irq/);
});

test('inline table edits keep RTL names stable and reject invalid or mismatched widths',()=>{
  const p=drawing(),id=lines(p)[9].id;
  const data=Table.rows(p);
  assert.equal(data.length,10);
  assert.deepEqual([data[0].from,data[0].to,data[0].label,data[0].width],['CPU Cluster','系統匯流排','AXI',128]);
  assert.equal(data[9].width,null);
  for(const width of ['-1','1.1','0','x','2 3'])assert.throws(()=>X.updateSketch(p,id,{width}),/正整數/);
  const q=reload(X.updateSketch(p,id,{label:'irq / done',width:'[7:0]'}).project);
  assert.deepEqual([Table.rows(q)[9].label,Table.rows(q)[9].width,Table.rows(q)[9].rtl],['irq / done',8,'irq']);
  assert.equal(lines(X.updateSketch(q,id,{width:''}).project)[9].width,null);
  const pin=X.top(p,'clk 1b');
  const s=X.sketch(pin.project,pin.id,p.instances[0].id,'clk');
  assert.equal(Table.rows(s.project).at(-1).from,'Top / clk');
  assert.throws(()=>X.updateSketch(s.project,s.id,{width:2}),/相同位寬/);
});

test('ten sketches convert as one undoable transaction, or fail without modifying the original',()=>{
  const p=drawing(),ids=lines(p).map(s=>s.id),before=JSON.stringify(p);
  assert.throws(()=>X.connectMany(p,ids),/位寬未填/);
  assert.throws(()=>X.connectMany(p,[ids[0],'missing']),/找不到/);
  assert.equal(JSON.stringify(p),before);
  const some=X.connectMany(p,ids.slice(0,3));
  assert.equal(some.count,3);
  assert.equal(some.project.connections.length,6);
  assert.equal(lines(some.project).length,7);
  assert.throws(()=>C.exportVerilog(some.project),/草圖/);
  const ready=X.updateSketch(p,ids[9],{width:1}).project;
  const all=X.connectMany(ready,ids);
  assert.equal(all.count,10);
  assert.equal(lines(all.project).length,0);
  assert.equal(all.project.nets.length,10);
  assert.equal(all.project.connections.length,20);
  assert.match(C.exportVerilog(reload(all.project)),/module ai_v2\b/);
  const step={patch:H.changes(ready,all.project)};
  const restored=H.apply(all.project,step,true);
  assert.equal(lines(restored).length,10);
  assert.equal(restored.connections.length,0);
  assert.deepEqual(H.apply(restored,step,false),all.project);
  assert.equal(JSON.stringify(p),before);
  const edited=reload(ready);
  edited.rtlSources[8].text+='// manual edit';
  const original=JSON.stringify(edited);
  assert.throws(()=>X.connectMany(edited,ids),error=>error.linkId===ids[7]&&/既有接腳/.test(error.message));
  assert.equal(JSON.stringify(edited),original);
});
