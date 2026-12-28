'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const N=require('../src/net-review-r132'),D=require('../src/group-diagram'),F=require('../src/architecture-flow');
const draw=(p,interactive)=>F.draw(D.model(p,N.index(p)),p,{layer:'all',interactive});
test('only the interactive drawing exposes a width-specific target, independent of the name',()=>{
  const a=X.add(W.normalize(C.newProject()),'CPU Core'),b=X.add(a.project,'NPU Core');
  const wire=X.sketch(b.project,a.id,b.id,'AXI 128b'),p=wire.project;
  const {scene,svg}=draw(p,true);
  assert.match(svg,/data-arch-part="width"><text [^>]*>128b</);
  assert.match(svg,/data-arch-part="label"><text [^>]*>AXI</);
  assert.doesNotMatch(draw(p,false).svg,/data-arch-part/);
  const expected=structuredClone(p);
  expected.workbook.sketchLinks[0].width=64;
  for(const width of ['64','64b']){
    const actual=X.wireEdit(p,scene.edges[0],{width}).project;
    assert.deepEqual(actual,expected);
    assert.equal(W.read(W.envelope(actual)).project.workbook.sketchLinks[0].width,64);
  }
  const real=X.connect(p,wire.id).project;
  const updated=structuredClone(real);
  assert.throws(()=>X.wireEdit(updated,draw(updated,true).scene.edges[0],{width:'64'}),/接腳/);
  assert.deepEqual(updated,real);
  assert.equal(C.exportVerilog(real),C.exportVerilog(updated));
  assert.deepEqual(updated.connections,real.connections);
});
test('direction and width annotations of an external pin are not name targets',()=>{
  const a=X.add(W.normalize(C.newProject()),'CPU Core'),p=X.top(a.project,'data_i 32b').project;
  const {svg}=draw(p,true);
  assert.match(svg,/data-arch-part="note"><text [^>]*>IN</);
  assert.match(svg,/data-arch-part="note">\s*32b</);
  const raw=draw(p,false).svg;
  assert.doesNotMatch(raw,/data-arch-part|<tspan/);
  assert.match(raw,/>data_i\s+32b</);
});

