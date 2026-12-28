'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/learn169'),X=require('../src/architecture-actions'),T=require('../src/rtl-top-import');
test('practice canvases are independent and drawing progress follows the current undo snapshot',()=>{
  const p=L.seed('draw'),next=L.seed('draw');
  assert.notEqual(p.workbook.projectId,next.workbook.projectId);
  assert.equal(L.progress('draw',p),'first');
  const a=X.add(p,'cpu'),b=X.add(a.project,'ram');
  assert.equal(L.progress('draw',a.project),'second');
  assert.equal(L.progress('draw',b.project),'connect');
  const s=X.sketch(b.project,a.id,b.id,'data 32b');
  assert.equal(L.progress('draw',s.project),'done');
  assert.equal(L.progress('draw',X.connect(s.project,s.id).project),'done');
  assert.equal(L.progress('draw',X.remove(s.project,{sketches:[s.id]}).project),'connect');
  assert.equal(L.progress('draw',b.project),'connect');
  assert.equal(L.progress('draw',p),'first');
});
test('a Top port connected to a single block does not complete the two-block lesson',()=>{
  const a=X.add(L.seed('draw')),b=X.add(a.project),pin=X.top(b.project,'clk');
  const s=X.sketch(pin.project,pin.id,a.id,'clk');
  assert.equal(L.progress('draw',s.project),'connect');
  assert.equal(L.progress('draw',X.connect(s.project,s.id).project),'connect');
});
test('only applying the RTL makes the sample complete, never opening a preview or drawing a placeholder',()=>{
  const p=L.seed('import');
  const preview=T.previewIntake(p,[{name:'sender.v',role:'rtl',text:L.rtl}]);
  assert.equal(L.progress('import',p),'import');
  assert.equal(L.progress('import',X.add(p,'sender').project),'import');
  const restored=T.restore(preview,'demo_top');
  assert.equal(L.progress('import',restored),'done');
  assert.equal(restored.instances.length,2);
  assert.equal(restored.connections.length,2);
});
test('the image lesson stays locked until a successful clipboard write',()=>{
  const p=L.seed('copy');
  assert.equal(L.progress('draw',p),'done');
  assert.equal(L.progress('copy',p,false),'copy');
  assert.equal(L.progress('copy',p,true),'done');
});

