'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const P=require('../src/drawing-pages170'),{batch}=require('../mcp/drawing170');
const {session,storage}=require('../mcp/session');
const blank=()=>W.normalize(C.newProject()), model=p=>D.model(p,N.index(p));
const scene=p=>P.render(p,model(p)).out.scene;
const reload=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;
const positions=s=>Object.fromEntries(s.nodes.map(n=>[n.title,[n.x,n.y]]));
const block=name=>({op:'addBlock',name}),at=(name,x,y)=>({...block(name),x,y});
const frame=(name,...blocks)=>({op:'addFrame',name,blocks});
const names=['CPU Cluster','NPU','DMA','系統匯流排','DDR Controller','SRAM','UART','DSP','中斷控制器'];
const edges=[[0,3,'AXI',128],[1,3,'AXI',256],[2,3,'搬移',32],[3,4,'DDR',64],[3,5,'SRAM',32],
  [6,7,'APB',32],[0,8,'irq_cpu'],[1,8,'irq_npu'],[2,8,'irq_dma'],[7,8,'irq']];
const diagram=[...names.map(block),...edges.map(([a,b,name,width],i)=>({op:'sketch',from:names[a],to:names[b],name,
  ...(width?{width}:{}),bidirectional:i===0||i===3}))];
const intersect=(a,b)=>a.x<b.x+b.width&&a.y<b.y+b.height&&b.x<a.x+a.width&&b.y<a.y+a.height;
function clean(s,expected){
  assert.deepEqual(s.frames.map(f=>f.name),Object.keys(expected));
  for(const f of s.frames){
    const inside=s.nodes.filter(n=>intersect(n,f));
    assert.deepEqual(inside.map(n=>n.title).sort(),[...expected[f.name]].sort());
    assert.ok(inside.every(n=>n.x>=f.x&&n.y>=f.y&&n.x+n.width<=f.x+f.width&&n.y+n.height<=f.y+f.height));
    assert.ok(!s.frames.some(g=>g!==f&&intersect(g,f)));
  }
  assert.deepEqual(F.frameConflicts(s),[]);
}

test('MCP first layout keeps 9 blocks, both frames and all ten connectors in view',()=>{
  const groups={'運算子系統':names.slice(0,3),'記憶體子系統':names.slice(4,6)};
  const result=batch(blank(),[...diagram,...Object.entries(groups).map(([name,ids])=>frame(name,...ids))]);
  assert.equal(result.ok,true);
  assert.deepEqual(result.warnings||[],[]);
  const s=scene(reload(result.project));
  clean(s,groups);
  assert.equal(s.nodes.length,9);assert.equal(s.routes.length,10);
  assert.equal(s.references.length,0);assert.deepEqual(s.warnings,[]);
  for(const [a,b] of edges)assert.ok(positions(s)[names[a]][0]<positions(s)[names[b]][0]);
});

test('manual frames and reopening keep old positions until explicitly arranged',()=>{
  const labels=['CPU','NPU','DMA','匯流排','DDR','SRAM'];
  let p=blank();
  for(const name of labels){
    const before=p;
    p=X.add(p,name).project;
    F.refreshFixed(p,before);
  }
  const original=positions(scene(p));
  const framed=X.addFrame(p,[p.instances[0].id,p.instances[5].id],'Core').project;
  const reopened=reload(framed);
  assert.deepEqual(positions(scene(reopened)),original);
  assert.ok(F.frameConflicts(scene(reopened))[0].outsiders.length>0);
  const record=reopened.workbook.groupDiagram.bundleLayouts[JSON.stringify(['flow','','all',false,false])];
  record.architecture=F.arrangedLayout(model(reopened),reopened);
  clean(scene(reload(reopened)),{Core:['CPU','SRAM']});
  assert.deepEqual(positions(scene(framed)),original);
  const fresh=batch(blank(),[...labels.map(block),frame('Core','CPU','SRAM'),frame('Other','NPU','DDR')]);
  clean(scene(fresh.project),{Core:['CPU','SRAM'],Other:['NPU','DDR']});
});

test('MCP commits explicit positions, names non-members, and can repair the frame with resetLayout',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wiu-layout-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {call}=session(storage(dir));
  const read=()=>call('wiu_read',{section:'architecture'}).items.map(n=>[n.displayName,n.x,n.y]);
  const res=call('wiu_apply',{revision:0,commands:[
    at('CPU',100,100),at('RAM',1400,100),at('DMA',500,100),at('中斷控制器',900,100),frame('Core','CPU','RAM')]});
  assert.equal(res.applied,5);
  assert.equal(res.warnings[0].frame,'Core');
  assert.deepEqual(res.warnings[0].blocks,['DMA','中斷控制器']);
  assert.deepEqual(read(),[['CPU',100,100],['RAM',1400,100],['DMA',500,100],['中斷控制器',900,100]]);
  function layout(revision,cmd){
    const {previewId}=call('wiu_validate',{commands:[cmd]});
    return call('wiu_apply',{revision,previewId});
  }
  const adjusted=layout(1,{op:'layoutBlock',instance:'DMA',y:350});
  assert.deepEqual(adjusted.warnings[0].blocks,['中斷控制器']);
  assert.deepEqual(read()[2],['DMA',500,350]);
  assert.deepEqual(layout(2,{op:'resetLayout'}).warnings||[],[]);
  call('wiu_history',{revision:3,action:'undo'});
  assert.deepEqual(read()[2],['DMA',500,350]);
});

test('unpositioned blocks respect explicit anchors and unrelated frames',()=>{
  const first=batch(blank(),[at('A',100,100),at('B',1100,100),block('C'),frame('Core','A','B')]);
  const before=positions(scene(first.project));
  assert.deepEqual(before.A,[100,100]);assert.deepEqual(before.B,[1100,100]);
  clean(scene(first.project),{Core:['A','B']});
  const next=batch(first.project,[block('D'),block('E'),frame('Pair','D','E')]);
  const s=scene(next.project);
  clean(s,{Core:['A','B'],Pair:['D','E']});
  for(const [name,xy] of Object.entries(before))assert.deepEqual(positions(s)[name],xy);
});

test('without frames automatic placement uses the original rendering unchanged',()=>{
  const p=batch(blank(),diagram).project,data=model(p);
  const expected=F.draw(data,p,{layer:'all'}).scene;
  assert.deepEqual(F.arrangedLayout(data,p),F.freeze({},expected));
});
