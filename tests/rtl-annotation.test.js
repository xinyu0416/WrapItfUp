'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const H=require('../src/history');
function legacy(){
  let p=W.normalize(C.newProject());
  for(const name of ['CPU','RAM','DMA'])p=X.add(p,name).project;
  const [a,b,c]=p.instances;
  for(const dest of [b,c]){
    const sketch=X.sketch(p,a.id,dest.id,'req 32b');
    p=X.connect(sketch.project,sketch.id).project;
  }
  const [first,second]=F.draw(D.model(p,N.index(p)),p,{layer:'all'}).scene.edges;
  p.workbook.wireStyles={[first.key]:{width:64,reverse:true},[second.key]:{width:24}};
  p.workbook.graphAutoR99={autoSize:{active:true,manual:{}}};
  return {p,id:first.key,other:second.key};
}
test('reset only the selected legacy annotation, retaining arrow style, fanout and metadata through undo',()=>{
  const {p,id}=legacy(),before=structuredClone(p),wanted=structuredClone(p);
  delete wanted.workbook.wireStyles[id].width;
  const q=X.useRTLWidth(p,id).project;
  assert.deepEqual(q,wanted);assert.deepEqual(p,before);
  assert.deepEqual(H.apply(q,{patch:H.changes(p,q)},true),p);
  assert.throws(()=>X.useRTLWidth(q,id));
  assert.throws(()=>X.useRTLWidth(p,'missing'));
  assert.throws(()=>X.useRTLWidth({...p,readOnlyDiagram:true},id));
  assert.deepEqual(p,before);assert.deepEqual(q,wanted);
});
test('reject cross-branch or electrical writes during annotation removal',t=>{
  const {p,id,other}=legacy(),copy=structuredClone,before=copy(p);
  for(const edit of [q=>delete q.workbook.wireStyles[other].width,
    q=>{q.workbook.wireStyles[id].reverse=false;},q=>{q.nets[0].range='[63:0]';},
    q=>{q.workbook.graphAutoR99.autoSize.active=false;}]){
    const spy=t.mock.method(globalThis,'structuredClone',value=>{
      const out=copy(value);if(value===p)edit(out);return out;
    });
    try{assert.throws(()=>X.useRTLWidth(p,id),/Unexpected command write/);}
    finally{spy.mock.restore();}
    assert.deepEqual(p,before);
  }
});
