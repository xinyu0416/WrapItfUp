'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const {batch,commandSchema}=require('../mcp/drawing170');
const {checked}=require('../src/drawing-pages170');
const blank=()=>W.normalize(C.newProject());
const addBlock=(name,x,y)=>x===undefined?{op:'addBlock',name}:{op:'addBlock',name,x,y};
const sketch=(from,to,name,width=null)=>({op:'sketch',from,to,name,width});
const ok=(p,ops)=>{
  const prev=JSON.stringify(p),r=batch(p,ops);
  assert.deepEqual(r.errors,[]);assert.equal(r.ok,true);
  assert.equal(JSON.stringify(p),prev);
  assert.equal(r.changes.length,ops.length);
  return r.project;
};
const points=p=>Object.fromEntries(checked(p).scene.nodes.map(n=>[n.instanceId,[n.x,n.y]]));
const roundtrip=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;

test('one batch builds all nine blocks, ten sketches and a Unicode title on the browser canvas',()=>{
  const names=['CPU Cluster','NPU','DMA','系統匯流排','DDR Controller','SRAM','控制器','DSP','PHY'];
  const links=[[0,3,'AXI',128],[1,3,'AXI',256],[2,3,'搬移',32],[3,4,'DDR',64],[3,5,'SRAM',32],
    [3,6,'APB',32],[6,7,'go',1],[7,8,'valid',1],[8,7,'ready',1],[7,0,'irq']];
  const p=ok(blank(),[{op:'setTitle',title:'AI 加速器 v2'},...names.map(n=>addBlock(n)),
    ...links.map(([a,b,label,width])=>sketch(names[a],names[b],label,width))]);
  const saved=roundtrip(p),out=checked(saved);
  assert.equal(out.scene.nodes.length,9);assert.equal(out.scene.routes.length,10);
  assert.equal(out.scene.references.length,0);
  assert.equal(saved.workbook.sketchLinks.at(-1).width,null);
  assert.match(out.svg,/AI 加速器 v2/);
  assert.deepEqual(points(saved),points(p));
  const cli=ok(saved,[addBlock('UART'),sketch('UART','CPU Cluster','debug')]);
  const pos=points(cli);
  for(const [id,xy] of Object.entries(points(saved)))assert.deepEqual(pos[id],xy);
  const web=X.label(cli,cli.instances.at(-1).id,'UART TX').project;
  const again=ok(roundtrip(web),[{op:'renameBlock',block:'UART TX',name:'UART RX'}]);
  assert.equal(again.workbook.sketchLinks.length,11);
  assert.match(checked(again).svg,/UART RX/);
});
test('lookup by display label, real instance name, ID, and external port; edit and remove on one page',()=>{
  const a=ok(blank(),[addBlock('CPU Core',95,132),addBlock('RAM'),sketch('CPU Core','RAM','irq'),
    {op:'addPin',name:'Clock input',direction:'input',width:1},sketch('Clock input','CPU Core','clk')]);
  const [cpu,ram]=a.instances;
  assert.deepEqual(points(a)[cpu.id],[95,132]);
  const b=ok(a,[{op:'renameBlock',block:cpu.name,name:'CPU 主機'},
    {op:'editWire',wire:'irq',name:'irq / ack',width:4}]);
  const edge=b.workbook.sketchLinks[0];
  assert.equal(edge.label,'irq / ack');assert.equal(edge.width,4);
  const c=ok(b,[{op:'editWire',wire:edge.id,width:null}]);
  assert.equal(c.workbook.sketchLinks[0].width,null);
  const d=ok(c,[{op:'deleteWire',wire:'irq / ack'},{op:'deleteBlock',block:ram.id}]);
  assert.equal(d.instances.length,1);assert.equal(d.workbook.sketchLinks.length,1);
  assert.equal(d.workbook.sketchLinks[0].from,'top:'+d.nets[0].id);
  assert.deepEqual(points(d)[cpu.id],[95,132]);
});
test('completed wires retain legal RTL and matching pin widths after edits to owned interfaces',()=>{
  const p=ok(blank(),[addBlock('cpu'),addBlock('ram'),sketch('cpu','ram','req',32)]);
  const wire=X.connect(p,p.workbook.sketchLinks[0].id).project;
  const after=ok(wire,[{op:'editWire',wire:'req',name:'命令',width:64}]);
  assert.equal(after.nets[0].range,'[63:0]');
  assert.equal(after.nets[0].name,'req');
  assert.ok(after.modules.every(m=>m.ports[0].range==='[63:0]'));
  assert.match(checked(after).svg,/命令/);
  assert.deepEqual(C.validate(after).filter(e=>e.severity==='error'),[]);
  assert.match(C.exportVerilog(after),/\[63:0\] req/);
  const gone=ok(after,[{op:'deleteWire',wire:'命令'}]);
  assert.equal(gone.nets.length,0);assert.equal(gone.connections.length,0);
});
test('ambiguous labels return IDs and errors are aggregated across schema, positions and endpoints',()=>{
  const original=ok(blank(),[addBlock('CPU'),addBlock('CPU')]);
  const prev=JSON.stringify(original);
  const r=batch(original,[sketch('CPU','unknown','bad'),{op:'editWire',wire:'missing',width:1},
    {op:'renameBlock',block:'irrelevant'},addBlock('A',1400,1500),addBlock('B',1400,1500)],
    [{index:2,op:'renameBlock',message:'name required'}]);
  assert.equal(r.ok,false);assert.equal(r.project,original);
  assert.equal(JSON.stringify(original),prev);assert.deepEqual(r.changes,[]);
  assert.deepEqual(r.errors.map(e=>e.index),[0,1,2,3,4]);
  assert.deepEqual(r.errors[0].candidates.map(c=>c.id),original.instances.map(i=>i.id));
  assert.match(r.errors[0].message,/unknown/);
  assert.deepEqual(commandSchema.oneOf.map(spec=>spec.properties.op.const).sort(),
    ['addBlock','addPin','sketch','renameBlock','editWire','deleteBlock','deleteWire','setTitle','addFrame','removeFrame'].sort());
});
