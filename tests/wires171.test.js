'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
const draw=p=>F.draw(D.model(p,N.index(p)),p,{layer:'all'});
const wire=p=>draw(p).scene.edges[0];
const sketch=p=>p.workbook.sketchLinks[0];
function diagram(){
  const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM');
  return X.sketch(b.project,a.id,b.id,'irq').project;
}
test('drawing label, reverse and two heads keep sketch identity, missing width and undo snapshots',()=>{
  const p=diagram(),edge=wire(p),before=JSON.stringify(p),s=sketch(p);
  const q=X.wireEdit(p,edge,{label:'中斷 / IRQ 8b'}).project;
  const reversed=reload(X.wireReverse(q,edge).project);
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(sketch(reversed),{...s,label:'中斷 / IRQ 8b',from:s.to,to:s.from});
  const both=X.wireBoth(reversed,edge).project;
  assert.equal(sketch(both).bidirectional,true);
  assert.ok(wire(both).forward&&wire(both).reverse);
  const changed=X.sketch(both,s.to,s.from,'CPU Bus 64b',s.id,true).project;
  assert.equal(sketch(changed).bidirectional,true);
  assert.equal(sketch(changed).name,'irq');
  assert.equal(sketch(changed).width,64);
  assert.equal(X.wireData(X.wireBoth(changed,edge).project,edge).bidirectional,false);
  assert.throws(()=>X.wireEdit(p,edge,{width:'-1'}),/位寬/);
  assert.throws(()=>X.wireBoth({...p,readOnlyDiagram:true},edge),/唯讀/);
  assert.equal(X.remove(both,{edges:[edge]}).project.workbook.sketchLinks.length,0);
});

test('completing a two-headed sketch preserves the drawing only, including after reopening',()=>{
  const p=diagram(),s=sketch(p),edge=wire(p);
  const q=X.wireEdit(X.wireBoth(p,edge).project,edge,{label:'請求 / 回應',width:'16'}).project;
  const physical=reload(X.connect(q,s.id).project),rtl=C.exportVerilog(physical);
  assert.equal(X.wireData(physical,wire(physical)).bidirectional,true);
  assert.match(rtl,/\[15:0\]\s+irq/);
  assert.doesNotMatch(rtl,/inout|請求/);
  const reversed=X.wireReverse(physical,wire(physical)).project;
  assert.equal(X.wireData(reversed,wire(reversed)).reverse,true);
  assert.equal(X.wireData(reversed,wire(reversed)).bidirectional,false);
  const branch=wire(reversed),before=structuredClone(reversed);
  assert.throws(()=>X.wireEdit(reversed,branch,{label:'IRQ • 參考',width:'32b'}),/接腳/);
  assert.deepEqual(reversed,before);
  const old=X.wireEdit(reversed,branch,{label:'IRQ • 參考'}).project;
  old.workbook.wireStyles[branch.key].width=32;  // r173 annotation
  const renamed=reload(old);
  assert.equal(X.wireData(renamed,wire(renamed)).width,16);
  assert.equal(wire(renamed).width,16);
  assert.match(draw(renamed).svg,/標示 32b · RTL 16b/);
  assert.equal(renamed.workbook.wireStyles[branch.key].width,32);
  assert.equal(wire(renamed).label,'IRQ • 參考');
  assert.equal(C.exportVerilog(renamed),rtl);
  const cleared=X.useRTLWidth(renamed,branch.key).project;
  const expected=structuredClone(renamed);
  delete expected.workbook.wireStyles[branch.key].width;
  assert.deepEqual(cleared,expected);
  assert.doesNotMatch(draw(cleared).svg,/標示 32b/);
  assert.equal(X.wireData(cleared,wire(cleared)).width,16);
  assert.equal(X.remove(cleared,{edges:[wire(cleared)]}).project.workbook.wireStyles,undefined);
});

test('a displayed wire edit affects only the selected branch of an RTL fanout',()=>{
  const p=diagram(),s=sketch(p);
  const source=X.connect(X.wireBoth(p,wire(p)).project,s.id,'','',32);
  const dma=X.add(source.project,'DMA');
  const newWire=X.sketch(dma.project,s.from,dma.id,'irq 32b');
  const initial=X.connect(newWire.project,newWire.id).project;
  const rtl=C.exportVerilog(initial),[a,b]=draw(initial).scene.edges;
  assert.ok(a.reverse&&a.forward&&b.reverse&&b.forward);
  const one=reload(X.wireBoth(initial,a).project);
  assert.equal(X.wireData(one,a).bidirectional,false);
  assert.equal(X.wireData(one,b).bidirectional,true);
  const legacy=X.wireEdit(X.wireReverse(one,a).project,a,{label:'局部'}).project;
  legacy.workbook.wireStyles[a.key].width=1;
  const edited=reload(legacy);
  const [changed,untouched]=draw(edited).scene.edges;
  assert.equal(changed.label,'局部');
  assert.equal(changed.width,32);
  assert.match(draw(edited).svg,/標示 1b · RTL 32b/);
  assert.deepEqual(X.useRTLWidth(edited,a.key).project.workbook.wireStyles[b.key],edited.workbook.wireStyles[b.key]);
  assert.ok(changed.reverse&&!changed.forward);
  assert.equal(untouched.label,b.label);
  assert.equal(untouched.width,32);
  assert.ok(untouched.reverse&&untouched.forward);
  assert.equal(C.exportVerilog(edited),rtl);
});

test('reversing an external sketch respects other users of the same pin',()=>{
  const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM'),c=X.top(b.project,'clk');
  const p=X.sketch(c.project,c.id,a.id,'clk').project,edge=wire(p);
  assert.equal(X.wireReverse(p,edge).project.nets[0].direction,'output');
  const shared=X.sketch(p,c.id,b.id,'clk').project;
  assert.throws(()=>X.wireReverse(shared,edge),/方向/);
  assert.equal(shared.nets[0].direction,'input');
});
