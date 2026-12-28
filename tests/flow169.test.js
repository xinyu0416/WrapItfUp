'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const N=require('../src/net-review-r132'),D=require('../src/group-diagram'),F=require('../src/architecture-flow');
const fabric=require('./fixtures/dual-fabric.cjs');
const empty=()=>W.normalize(C.newProject());
const model=p=>D.model(p,N.index(p));
const render=(p,layout={},opts={})=>F.draw(model(p),p,{layer:'path',layout,interactive:true,...opts});
const positions=scene=>scene.nodes.map(n=>[n.title,n.x,n.y,n.width,n.height]);
const saved=p=>W.read(JSON.parse(JSON.stringify(W.envelope(p)))).project;

test('display names survive saving and wiring, while identifiers and RTL remain independent',()=>{
  const a=X.add(empty(),'DDR 控制器'),b=X.add(a.project,'CPU Core'),s=X.sketch(b.project,a.id,b.id,'AXI4 Stream [127:0]');
  const draft=saved(s.project);
  const real=X.connect(draft,s.id).project;
  for(const p of [draft,saved(real)]){
    const {scene,svg}=render(p);
    assert.deepEqual(scene.nodes.map(n=>n.title),['DDR 控制器','CPU Core']);
    assert.equal(scene.routes[0].edge.label,'AXI4 Stream');assert.equal(scene.routes[0].edge.width,128);
    assert.match(svg,/>128b</);
    assert.doesNotMatch(svg,/>邏輯<|>回傳<|Blocks \d|Pins \d|b = max width/);
    assert.deepEqual(scene.warnings,[]);
  }
  const edge=render(real).scene.edges[0],rtl=C.exportVerilog(real);
  const labelled=X.renameEdge(real,edge.key,'req/ack <&>').project;
  assert.match(render(labelled).svg,/req\/ack &lt;&amp;&gt;/);
  assert.equal(C.exportVerilog(labelled),rtl);
  assert.match(rtl,/\/\/ DDR 控制器\nddr ddr_inst \(/);
  assert.doesNotMatch(rtl.replace(/^\/\/.*$/gm,''),/控制器|CPU Core|AXI4 Stream/);
});

test('empty draft label, multi-selection and export contain only visible styles',()=>{
  const a=X.add(empty(),'A'),b=X.add(a.project,'B'),p=X.sketch(b.project,a.id,b.id,'').project;
  const {scene}=render(p);
  const {svg}=render(p,{}, {selection:{keys:[...scene.nodes,scene.edges[0]].map(n=>n.key)}});
  assert.equal((svg.match(/fill="#fff3df"/g)||[]).length,2);
  assert.match(svg,/stroke="#bd440b"/);
  assert.equal(scene.routes[0].chosen.empty,true);
  const image=render(p,{}, {interactive:false}).svg;
  assert.doesNotMatch(image,/>草圖</);
  assert.doesNotMatch(image,/data-arch-|>1b<|>邏輯<|>回傳<|Blocks |Pins |b = max/);
});

test('Top pins remain at the frame and are distinct targets after connecting real pins',()=>{
  const input=X.top(empty(),'輸入 32b');
  assert.match(render(input.project).svg,/data-arch-frame=/);
  const a=X.add(input.project,'CPU'),o=X.top(a.project,'ack','output');
  const s=X.sketch(o.project,input.id,a.id,''),t=X.sketch(s.project,a.id,o.id,'');
  const wired=X.connect(X.connect(t.project,t.id).project,s.id).project;
  for(const p of [t.project,saved(wired)]){
    const {scene,svg}=render(p);
    const [left,right]=scene.portals;
    assert.equal(left.key,input.id);assert.equal(right.key,o.id);
    assert.ok(left.x<=scene.viewBox.x+40);
    assert.ok(right.x+right.width>=scene.viewBox.x+scene.viewBox.width-40);
    assert.equal(scene.ports.length,0);
    assert.equal((svg.match(/data-arch-top=/g)||[]).length,2);
    assert.equal(scene.routes.length,2);
    assert.deepEqual(scene.warnings,[]);
    assert.doesNotMatch(render(p,{}, {interactive:false}).svg,/data-arch-/);
  }
  let p=wired;
  for(const name of ['data_0','data_1']){
    const pin=X.top(p,name+' 16b'),link=X.sketch(pin.project,pin.id,a.id,'');
    p=X.connect(link.project,link.id).project;
  }
  const {scene}=render(p);
  assert.equal(scene.portals.length,4);
  assert.equal(scene.routes.length,4);
  assert.deepEqual(D.coverage(model(p),scene),{total:4,shown:4,problems:[]});
});

test('drag one node, add and wire two more nodes without moving the existing ones',()=>{
  const a=X.add(empty(),'cpu'),b=X.add(a.project,'ram'),c=X.add(b.project,'uart');
  const p=c.project,key=JSON.stringify(['flow','','path',false,false]);
  const start=render(p).scene,layout=F.freeze({},start);
  layout[start.nodes[2].key].y+=195;
  (p.workbook.groupDiagram||={}).bundleLayouts={[key]:{architecture:layout}};
  const current=q=>render(q,q.workbook.groupDiagram.bundleLayouts[key].architecture).scene;
  let last=positions(current(p)),next=p;
  for(const name of ['dma','decoder']){
    const d=X.add(next,name);
    F.refreshFixed(d.project);
    const added=current(d.project);
    assert.deepEqual(added.warnings,[]);assert.deepEqual(positions(added).slice(0,last.length),last);
    last=positions(added);
    next=X.sketch(d.project,d.id,b.id,name+' ready').project;
    F.refreshFixed(next);
    assert.deepEqual(positions(current(saved(next))),last);
    assert.deepEqual(current(next).warnings,[]);
  }
});

test('freezing an auto-stretched fabric retains its hubs, coverage and hidden notices',()=>{
  const p=fabric();
  for(const layer of ['all','path']){
    const before=render(p,{}, {layer}).scene;
    const {scene,svg}=render(p,F.freeze({},before), {layer,interactive:false});
    assert.deepEqual(positions(scene),positions(before));
    assert.equal(scene.references.length,before.references.length);
    assert.deepEqual(scene.warnings,[]);
    assert.deepEqual(D.coverage(model(p),scene),D.coverage(model(p),before));
    if(layer==='path')assert.match(svg,/未顯示/);
  }
});
