'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
function drawing(){
  let p=W.normalize(C.newProject());
  const ids=[];
  for(const label of ['CPU','DMA','RAM','DSP']){
    const added=X.add(p,label);
    p=added.project;
    ids.push(added.id);
  }
  return {p,ids};
}

test('a named frame round-trips without changing layout, block identities or the undo snapshot',()=>{
  const {p,ids:[a,b,c,d]}=drawing();
  p.workbook.groupDiagram={architecture:{[a]:{x:170,y:82}}};
  const before=JSON.stringify(p);
  const first=X.addFrame(p,[a,b,a],'  核心 / 0  '),second=X.addFrame(first.project,[c,d],'Memory');
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(first.project.workbook.frames,[{id:first.id,name:'核心 / 0',blocks:[a,b]}]);
  const reopened=reload(second.project),original=JSON.stringify(reopened);
  assert.deepEqual(reopened.workbook.frames,second.project.workbook.frames);
  const removed=X.removeFrame(reopened,first.id);
  assert.equal(removed.id,first.id);
  assert.equal(JSON.stringify(reopened),original);
  assert.deepEqual(removed.project.workbook.frames,[{id:second.id,name:'Memory',blocks:[c,d]}]);
  assert.deepEqual(removed.project.instances,p.instances);
  assert.deepEqual(removed.project.workbook.groupDiagram,p.workbook.groupDiagram);
});

test('a frame accepts only distinct existing blocks, without overlap or nesting',()=>{
  const {p,ids:[a,b,c]}=drawing();
  assert.throws(()=>X.addFrame(p,[a,a],'A'),/至少兩個/);
  assert.throws(()=>X.addFrame(p,[a,b],'   '),/外框名稱/);
  assert.throws(()=>X.addFrame(p,[a,'top:clk'],'A'),/找不到選取/);
  const first=X.addFrame(p,[a,b],'A'),before=JSON.stringify(first.project);
  assert.throws(()=>X.addFrame(first.project,[first.id,c],'Nested'),/找不到選取/);
  assert.throws(()=>X.addFrame(first.project,[a,c],'Overlap'),/其他外框/);
  assert.throws(()=>X.removeFrame(first.project,'unknown'),/找不到外框/);
  assert.equal(JSON.stringify(first.project),before);
  assert.equal(p.workbook.frames,undefined);
});

test('block removal prunes empty frames in both the drawing and module workflows',()=>{
  const {p,ids:[a,b]}=drawing(),framed=X.addFrame(p,[a,b],'Core').project;
  const single=X.remove(framed,{blocks:[a]}).project;
  assert.deepEqual(reload(single).workbook.frames[0].blocks,[b]);
  assert.deepEqual(X.remove(single,{blocks:[b]}).project.workbook.frames,[]);
  assert.deepEqual(X.remove(framed,{blocks:[a,b]}).project.workbook.frames,[]);
  const copy=reload(framed);
  W.removeInstanceWithLayout(copy,b);
  assert.deepEqual(copy.workbook.frames[0].blocks,[a]);
  W.removeInstanceWithLayout(copy,a);
  assert.deepEqual(copy.workbook.frames,[]);
  assert.deepEqual(framed.workbook.frames[0].blocks,[a,b]);
});

test('bidirectional is a reversible drawing attribute even when pins are completed in a batch',()=>{
  const {p,ids:[a,b,c]}=drawing(),first=X.sketch(p,a,b,'data 64b',undefined,true,true);
  const changed=X.updateSketch(first.project,first.id,{label:'資料 A'}).project;
  assert.equal(changed.workbook.sketchLinks[0].bidirectional,true);
  const cleared=X.updateSketch(changed,first.id,{bidirectional:false}).project;
  assert.equal(cleared.workbook.sketchLinks[0].bidirectional,undefined);
  assert.throws(()=>X.updateSketch(changed,first.id,{bidirectional:'false'}),/true/);
  assert.throws(()=>X.sketch(p,a,b,'data 64b',undefined,true,1),/true/);
  const second=X.sketch(cleared,b,c,'irq 1b'),ids=[first.id,second.id];
  const oneWay=X.connectMany(second.project,ids).project;
  const heads=X.updateSketch(second.project,first.id,{bidirectional:true}).project;
  const framed=X.addFrame(heads,[a,b],'Processing').project;
  const completed=reload(X.connectMany(framed,ids).project);
  const net=completed.nets.find(n=>n.name==='data');
  assert.deepEqual(completed.workbook.wireStyles,{[net.id]:{bidirectional:true}});
  assert.equal(completed.workbook.sketchLinks.length,0);
  assert.deepEqual(completed.workbook.frames,framed.workbook.frames);
  assert.equal(C.exportVerilog(completed),C.exportVerilog(oneWay));
  assert.doesNotMatch(C.exportVerilog(completed),/inout|Processing/);
});
