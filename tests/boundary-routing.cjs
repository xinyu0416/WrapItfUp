'use strict';
// Run with node tests/boundary-routing.cjs /path/to/soc_full.v
const fs=require('node:fs'),assert=require('node:assert/strict');
const W=require('../src/workbook'),C=require('../src/assembly-core'),I=require('../src/import-review-r118');
const T=require('../src/rtl-top-import'),P=require('../src/drawing-pages170');
const text=fs.readFileSync(process.argv[2],'utf8');
const p=T.restore(I.intake(W.normalize(C.newProject()),[{text,name:'soc_full.v',role:'rtl'}]),'npu_soc_top');
function crosses(a,b){
  if(!!a.width===!!b.width)return false;
  const [h,v]=a.width?[a,b]:[b,a];
  return h.x<v.x&&v.x<h.x+h.width&&v.y<h.y&&h.y<v.y+v.height;
}
for(const layer of ['path','all']){
  const s=P.checked(p,{layer}).scene;
  const r=s.boundaryRoutes.find(t=>t.node.name.startsWith('u_ddr0')&&t.edge.outerDirection==='output');
  const apb=s.routes.filter(t=>/apb/i.test(t.edge.label)&&[t.edge.a,t.edge.b].some(b=>/u_npu/.test(b.instance)));
  assert.equal(apb.length,4);
  const hits=apb.filter(a=>a.parts.some(x=>r.parts.some(y=>crosses(x,y))));
  console.log(layer,r.points,'NPU APB crossings',hits.length);
  assert.equal(hits.length,0);
  assert.ok(r.points[0].y>r.node.y+r.node.height);
  const routes=s.routes.concat(s.boundaryRoutes);
  let count=0;
  for(const [i,a] of routes.entries())for(const b of routes.slice(0,i))
    for(const x of a.parts)for(const y of b.parts)if(crosses(x,y))count++;
  assert.ok(count<=(layer==='path'?3:13),layer+' had '+count+' crossings');
  if(layer==='path'){
    const other=s.boundaryRoutes.find(t=>t.node.name.startsWith('u_ddr1')&&t.edge.outerDirection==='output');
    assert.ok(!r.parts.some(a=>other.parts.some(b=>crosses(a,b))));
  }
}
