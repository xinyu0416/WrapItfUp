'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../src/agent-tools'),C=require('../src/assembly-core'),W=require('../src/workbook');
const X=require('../src/architecture-actions'),F=require('../src/architecture-flow');
const blank=()=>W.normalize(C.newProject());
const read=(p,section,opts={})=>A.inspect(p,'wiu_read',{section,...opts});
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
function drawing(){
  let p=X.title(blank(),'AI 加速器 v2').project;
  for(const name of ['CPU Core','NPU','DMA','系統匯流排','DDR Controller','SRAM','控制器','DSP','PHY'])
    p=X.add(p,name).project;
  for(const [a,b,label] of [[0,3,'AXI 128b'],[1,3,'AXI 256b'],[2,3,'搬移 32b'],[3,4,'DDR 64b'],
    [3,5,'SRAM 32b'],[3,6,'APB 32b'],[6,7,'go 1b'],[7,8,'valid 1b'],[8,7,'ready 1b'],[7,0,'irq']])
    p=X.sketch(p,p.instances[a].id,p.instances[b].id,label).project;
  return reload(p);
}
test('summary, paged wire reads, pair and trace include unbound sketches without inventing physical pins',()=>{
  const p=drawing(),before=JSON.stringify(p);
  const {title,nets,connections,sketchCount,physicalNets,physicalConnections,unfilledWidths}=A.inspect(p,'wiu_read');
  assert.deepEqual([title,nets,connections,sketchCount,physicalNets,physicalConnections,unfilledWidths],
    ['AI 加速器 v2',10,10,10,0,0,1]);
  const first=read(p,'nets',{limit:3});
  assert.equal(first.total,10);
  assert.equal(first.nextOffset,3);
  assert.equal(first.items[2].displayName,'搬移');
  assert.equal(first.items[2].to,'系統匯流排');
  const last=read(p,'sketches',{offset:9});
  assert.equal(last.nextOffset,null);
  const irq=last.items[0];
  assert.equal(irq.kind,'sketch');
  assert.equal(irq.width,null);
  assert.equal(irq.widthMissing,true);
  assert.equal(irq.from,'DSP');
  assert.equal(irq.to,'CPU Core');
  assert.deepEqual(A.inspect(p,'wiu_trace',{net:'irq'}).items,[irq]);
  const pair=A.inspect(p,'wiu_pair',{left:'系統匯流排',right:'CPU Core'});
  assert.equal(pair.links,1);
  assert.equal(pair.visiblePins,0);
  assert.equal(pair.items[0].width,128);
  assert.equal(pair.items[0].widthMissing,false);
  assert.equal(read(p,'instances',{query:'系統'}).items[0].neighbors,6);
  assert.equal(read(p,'sketches',{query:'系統'}).total,6);
  assert.equal(JSON.stringify(p),before);
});
test('architecture coordinates reflect persisted sketch layout, and bundles include the line name',()=>{
  let p=X.add(X.add(blank(),'DSP').project,'中斷控制器').project;
  const [source,sink]=p.instances;
  p=X.sketch(p,source.id,sink.id,'irq').project;
  F.refreshFixed(p);
  const layoutKey=JSON.stringify(['flow','','path',false,false]);
  const state=p.workbook.groupDiagram.bundleLayouts;
  state[layoutKey]||={architecture:{}};
  state[layoutKey].architecture[JSON.stringify(['instance',source.id])]={x:77,y:205,fixed:true};
  const arch=read(reload(p),'architecture');
  const row=arch.items.find(x=>x.id===source.id);
  assert.deepEqual([row.x,row.y,row.displayName,row.neighbors],[77,205,'DSP',1]);
  const bundle=read(p,'bundles').items[0];
  assert.deepEqual([bundle.displayName,bundle.width,bundle.nets,bundle.to],['irq',null,1,'中斷控制器']);
});
test('ambiguous display names return all candidates and IDs resolve them',()=>{
  const p=drawing();
  let wire;
  assert.throws(()=>A.inspect(p,'wiu_trace',{net:'AXI'}),e=>{
    wire=e.candidates[1];return e.candidates.length===2&&e.message.includes(wire.id);
  });
  assert.equal(A.inspect(p,'wiu_trace',{net:wire.id}).items[0].width,256);
  const q=X.label(p,p.instances[0].id,'NPU').project;
  assert.throws(()=>A.inspect(q,'wiu_pair',{left:'NPU',right:'系統匯流排'}),e=>
    e.candidates.length===2&&e.candidates.every(x=>x.displayName==='NPU'));
  assert.equal(A.inspect(q,'wiu_pair',{left:p.instances[0].id,right:'系統匯流排'}).items[0].width,128);
});
test('structural preview preserves sketches and IDs, resolves aliases, and keeps external references intact',()=>{
  const a=X.quick(blank(),'cpu data mem 32');
  const top=X.top(a.project,'clk 1b');
  const from=top.project.instances[0].id;
  const draft=X.sketch(top.project,top.id,from,'系統時脈');
  const p=X.label(draft.project,from,'CPU Core').project;
  const snapshot=JSON.stringify(p);
  const added=A.simulate(p,{commands:[{op:'addNet',name:'extra'}]}).next;
  assert.deepEqual(added.workbook.sketchLinks,p.workbook.sketchLinks);
  const renamed=A.simulate(p,{commands:[{op:'renameNet',name:'clk',to:'sys_clk'}]}).next;
  const q=reload(renamed),pending=read(q,'sketches').items[0];
  assert.deepEqual([pending.id,pending.name,pending.displayName,pending.width],[draft.id,'sys_clk','系統時脈',1]);
  assert.equal(read(q,'instances',{query:'CPU Core'}).items[0].neighbors,1);
  assert.equal(read(q,'pins',{instance:'CPU Core'}).items[0].displayName,'CPU Core');
  assert.equal(A.inspect(q,'wiu_pair',{left:'@top',right:'CPU Core'}).sketchCount,1);
  assert.equal(JSON.stringify(p),snapshot);
  assert.throws(()=>C.exportVerilog(q),/草圖/);
});
