'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const blank=()=>W.normalize(C.newProject());
const layoutKey=layer=>JSON.stringify(['flow','',layer,false,false]);
function draw(p,layer='all',interactive=false){
  const layout=p.workbook.groupDiagram?.bundleLayouts?.[layoutKey(layer)]?.architecture;
  return F.draw(D.model(p,N.index(p)),p,{layout,layer,interactive});
}
const xy=scene=>Object.fromEntries(scene.nodes.map(n=>[n.instanceId,[n.x,n.y]]));
function edit(p,res,anchor,layer='all'){
  const snapshot=JSON.stringify(p);
  F.refreshFixed(res.project,p,{anchor,layer});
  assert.equal(JSON.stringify(p),snapshot,'an edit must not change its undo snapshot');
  const scene=draw(res.project,layer).scene,now=xy(scene);
  assert.deepEqual(scene.warnings,[]);
  for(const [id,point] of Object.entries(xy(draw(p,layer).scene))){
    if(now[id])assert.deepEqual(now[id],point,'moved '+id);
  }
  return res.project;
}
function six(){
  let p=blank();
  const ids=[];
  for(const name of ['CPU Cluster','NPU','DMA','系統匯流排','DDR Controller','SRAM']){
    const block=X.add(p,name);
    p=edit(p,block);
    ids.push(block.id);
  }
  return {project:p,ids};
}
test('r170: five links, rename, delete, duplicate and project round-trip preserve six first placements',()=>{
  const {project,ids}=six();
  let p=project;
  const links=[[0,3,'AXI 256b'],[1,3,'AXI 128b'],[2,3,'AXI 64b'],[3,4,'DDR 256b'],[3,5,'irq']];
  for(const [i,j,label] of links)p=edit(p,X.sketch(p,ids[i],ids[j],label));
  assert.equal(draw(p).scene.routes.length,5);
  assert.equal(draw(p).scene.references.length,0);
  const saved=W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
  assert.deepEqual(xy(draw(saved).scene),xy(draw(project).scene));
  p=edit(saved,X.label(saved,ids[0],'CPU Cluster and Shared Coherent Last Level Cache (LLC)'));
  p=edit(p,X.remove(p,{blocks:[ids[5]]}));
  p=edit(p,X.copy(p,ids[2]),ids[2]);
  const added=X.add(p,'uart'),updated=edit(p,added,ids[4]);
  const points=xy(draw(updated).scene);
  assert.ok(points[added.id][0]>points[ids[4]][0]);
});
test('r170: adding parallel lanes does not grow either endpoint through its neighbour',()=>{
  const {project,ids}=six();
  let p=project;
  for(let i=0;i<5;i++)p=edit(p,X.sketch(p,ids[0],ids[1],'AXI '+i+' 64b'));
  const {scene}=draw(p);
  assert.equal(scene.routes.length,5);
  assert.ok(scene.nodes[0].y+scene.nodes[0].height<scene.nodes[4].y);
});
test('r170: first edit of a file without any layout captures its previous automatic placement',()=>{
  const a=X.add(blank(),'cpu'),b=X.add(a.project,'bus'),c=X.add(b.project,'memory');
  const p=c.project,after=edit(p,X.sketch(p,a.id,c.id,'read'),'','path');
  assert.deepEqual(xy(draw(p,'path').scene),xy(draw(after,'path').scene));
});
test('r170: unset width, explicit 1b, editable placeholder and localized SVG are distinct',()=>{
  const a=X.add(blank(),'cpu'),b=X.add(a.project,'ram'),s=X.sketch(b.project,a.id,b.id,'irq');
  const p=s.project;
  const clean=draw(p),interactive=draw(p,'all',true);
  assert.match(interactive.svg,/data-arch-title=.*未命名/);
  assert.doesNotMatch(clean.svg,/未命名|wrapper_top|1b|Top  \/|data-arch-title/);
  assert.equal(clean.scene.edges[0].width,null);
  assert.deepEqual(clean.scene.viewBox,interactive.scene.viewBox);
  const named=X.title(p,'AI 加速器 v2').project;
  assert.match(draw(named).svg,/>AI 加速器 v2</);
  assert.match(draw(X.sketch(p,a.id,b.id,'irq 1b',s.id).project).svg,/>1b</);
  const prev=globalThis.document;
  try{
    globalThis.document={documentElement:{lang:'en'}};
    const preview=draw(p,'all',true).svg;
    assert.match(preview,/Untitled/);
    assert.doesNotMatch(preview,/>Sketch</);
    assert.doesNotMatch(preview,/[\u4e00-\u9fff]/);
  }finally{
    if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
  }
});
