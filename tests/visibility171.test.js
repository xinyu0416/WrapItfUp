'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const F=require('../src/architecture-flow'),Pages=require('../src/drawing-pages170'),R=require('../src/net-review-r132');

test('hand-drawn controller and four IRQ paths survive completion, rename and save',()=>{
 let p=W.normalize(C.newProject());
 for(const name of ['CPU','NPU','DMA','系統匯流排','DDR','SRAM','DSP','PHY','中斷控制器'])p=X.add(p,name).project;
 const ids=p.instances.map(b=>b.id);
 for(const [a,b,label] of [[0,3,'AXI 128b'],[1,3,'AXI 256b'],[2,3,'搬移 32b'],[3,4,'DDR 64b'],[3,5,'SRAM 32b'],[6,7,'APB 32b'],
 [0,8,'irq_cpu'],[1,8,'irq_npu'],[2,8,'irq_dma'],[7,8,'irq']])p=X.sketch(p,ids[a],ids[b],label).project;
 const inspect=q=>{
   assert.equal(F.defaultLayer(q),'all');
   const out=Pages.checked(q);
   assert.equal(out.scene.nodes.length,9);assert.equal(out.scene.routes.length,10);
   assert.match(out.svg,/中斷控制器/);assert.match(out.svg,/irq_cpu/);assert.deepEqual(out.scene.warnings,[]);
 };
 inspect(p);
 for(const s of p.workbook.sketchLinks.slice(6))p=X.updateSketch(p,s.id,{width:1}).project;
 inspect(p);
 const wired=X.connectMany(p,p.workbook.sketchLinks.map(s=>s.id)).project;
 inspect(wired);assert.equal(p.workbook.sketchLinks.length,10);
 const saved=W.read(W.envelope(X.label(wired,ids[4],'DDR RAM').project)).project;
 inspect(saved);
 const rtl=C.exportVerilog(saved);
 assert.match(rtl,/\/\/ 中斷控制器\n\w+ \w+ \(/);
 assert.match(rtl,/\/\/ 系統匯流排\n\w+ \w+ \(/);
 assert.ok(R.index(saved).net('irq_cpu').loads.some(e=>R.endpointHTML(e).includes('中斷控制器</b>')));
 assert.equal(F.defaultLayer({...p,readOnlyDiagram:{}}),'path');
});
