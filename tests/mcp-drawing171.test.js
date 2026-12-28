'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {session,storage,list}=require('../mcp/session');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const {batch}=require('../mcp/drawing170');
function open(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-frames-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const db=storage(dir),{call}=session(db);
  const read=(section,query)=>call('wiu_read',{section,...(query?{query}:{})});
  const apply=(revision,commands)=>call('wiu_apply',{revision,commands});
  const positions=()=>read('architecture').items.map(({id,x,y})=>({id,x,y}));
  return {apply,call,read,positions,db};
}
const block=name=>({op:'addBlock',name}),frame=(name,...blocks)=>({op:'addFrame',name,blocks});
const arrow=(wire,bidirectional)=>({op:'editWire',wire,bidirectional});
const names=['CPU Cluster','NPU','DMA','系統匯流排','DDR Controller','SRAM','DSP','PHY','中斷控制器'];
const paths=[[0,3,'AXI',128],[1,3,'AXI',256],[2,3,'搬移',32],[3,4,'DDR',64],[3,5,'SRAM',32],
  [6,7,'APB',32],[0,8,'irq_cpu'],[1,8,'irq_npu'],[2,8,'irq_dma'],[7,8,'irq']];
const drawing=[{op:'setTitle',title:'AI 加速器 v2'},...names.map(block),
  ...paths.map(([i,j,name,width],n)=>({op:'sketch',from:names[i],to:names[j],name,
    ...(width?{width}:{}),...([0,3].includes(n)?{bidirectional:true}:{})}))];

test('MCP draws two frames and two double-headed wires in one nine-block batch, then opens the same project',t=>{
  const {call,read,apply,positions}=open(t);
  assert.equal(list.length,11);
  const result=apply(0,[...drawing,frame('運算子系統',names[0],names[1]),frame('記憶體子系統',names[4],names[5])]);
  assert.equal(result.applied,22);assert.equal(result.revision,1);
  assert.equal(result.design.frameCount,2);
  assert.equal(read('summary').bidirectionalCount,2);
  assert.equal(read('sketches').total,10);
  const before=positions();assert.equal(before.length,9);
  const frames=read('frames').items;assert.deepEqual(frames[0].blockNames,names.slice(0,2));
  assert.equal(read('frames','SRAM').items[0].id,frames[1].id);
  const first=call('wiu_pair',{left:names[0],right:names[3]}).items[0];
  assert.equal(first.bidirectional,true);
  assert.equal(call('wiu_trace',{net:'DDR'}).items[0].bidirectional,true);
  const save=format=>call('wiu_export',{revision:1,format});
  const {svg}=save('architecture_svg');
  assert.match(svg,/運算子系統/);assert.match(svg,/記憶體子系統/);
  assert.equal((svg.match(/data-group-wire=/g)||[]).length,10);
  assert.equal((svg.match(/l[\d. -]+ l[\d. -]+ Z/g)||[]).length,12);
  assert.ok(save('vsdx').bytes>1000);
  const file=save('project').file;
  call('wiu_project',{action:'open',folder:'exports',file,revision:1});
  assert.deepEqual(read('frames').items,frames);
  assert.equal(read('nets').items.filter(w=>w.bidirectional).length,2);
  const update=apply(2,[arrow(first.id,false),{op:'removeFrame',frame:frames[0].id}]);
  assert.equal(update.design.bidirectionalCount,1);assert.equal(update.design.frameCount,1);
  assert.equal(read('sketches').items.find(w=>w.id===first.id).bidirectional,false);
  assert.deepEqual(positions(),before);
  assert.equal(call('wiu_history',{revision:3,action:'undo'}).design.frameCount,2);
  assert.deepEqual(read('frames').items,frames);
  assert.equal(read('summary').bidirectionalCount,2);
  assert.equal(call('wiu_history',{revision:4,action:'redo'}).design.frameCount,1);
  assert.equal(apply(5,[{op:'removeFrame',frame:'記憶體子系統'}]).design.frameCount,0);
  assert.deepEqual(positions(),before);
});

test('MCP frames respect existing coordinates and report all invalid names without partial edits',t=>{
  const {apply,read,positions}=open(t);
  apply(0,[{...block('CPU'),x:101,y:217},block('CPU'),block('GPU'),block('RAM')]);
  const before=positions();
  assert.equal(before[0].x,101);assert.equal(before[0].y,217);
  const bad=apply(1,[frame('X','CPU','absent'),frame('Y','RAM','RAM'),arrow('A',1),
    frame('OK','RAM','GPU')]);
  assert.deepEqual(bad.errors.map(e=>e.index),[0,1,2]);
  assert.equal(bad.errors[0].candidates.length,2);assert.match(bad.errors[0].message,/absent/);
  assert.equal(bad.applied,0);assert.equal(read('frames').total,0);
  const ok=apply(1,[frame('同名',before[0].id,'GPU'),frame('同名',before[1].id,'RAM')]);
  assert.equal(ok.applied,2);assert.deepEqual(positions(),before);
  const dup=apply(2,[{op:'removeFrame',frame:'同名'}]);
  assert.equal(dup.errors[0].candidates.length,2);
  assert.equal(read('frames').total,2);assert.deepEqual(positions(),before);
});

test('MCP edits arrows on a completed wire without changing the RTL or its width',t=>{
  const {db,call,apply,read}=open(t);
  let p=batch(W.normalize(C.newProject()),[block('TX'),block('RX'),
    {op:'sketch',from:'TX',to:'RX',name:'request',width:8,bidirectional:true}]).project;
  p=X.connect(p,p.workbook.sketchLinks[0].id).project;
  const file='wired.wiu.json',rtl=C.exportVerilog(p);
  fs.writeFileSync(path.join(db.dir('imports'),file),JSON.stringify(W.envelope(p)));
  call('wiu_project',{action:'open',folder:'imports',file,revision:0});
  const w=read('nets').items[0];assert.equal(w.bidirectional,true);
  for(const [revision,setting] of [[1,false],[2,true],[3,true]]){
    const update=apply(revision,[arrow(w.id,setting)]);
    assert.equal(update.ok,true);
    assert.equal(read('nets').items[0].bidirectional,setting);
    assert.equal(read('nets').items[0].width,8);
    assert.equal(call('wiu_trace',{net:w.name}).items.find(r=>r.kind==='net').bidirectional,setting);
    const saved=call('wiu_export',{revision:revision+1,format:'project'});
    const after=W.read(JSON.parse(db.read('exports',saved.file))).project;
    assert.equal(C.exportVerilog(after),rtl);
    const svg=call('wiu_export',{revision:revision+1,format:'architecture_svg'}).svg;
    assert.equal((svg.match(/l[\d. -]+ l[\d. -]+ Z/g)||[]).length,setting?2:1);
  }
});
