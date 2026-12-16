'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./fixtures/dense-top.cjs'),G=require('../src/graph-scene');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),W=require('../src/workbook');
const Core=require('../src/assembly-core'),A=require('../src/agent-tools');
const Layout=require('../src/instance-layout'),Channels=require('../src/channel-layout');

test('overview sizes and positions round trip independently of wiring and generated sources',()=>{
  const p=fixture(4,6),original=JSON.stringify(p),name=p.instances[0].name;
  const commands=[{op:'layoutBlock',instance:name,shape:'horizontal',x:123,y:124,width:464,height:110}];
  const plan=A.simulate(p,{commands});
  assert.equal(JSON.stringify(p),original);assert(plan.preview.layoutOnly);
  const restored=W.read(JSON.parse(JSON.stringify(W.envelope(plan.next,{},'user')))).project;
  const node=D.architecture(restored).scene.nodes[0];
  assert.deepEqual([node.x,node.y,node.width,node.height,node.shape],[123,124,464,110,'horizontal']);
  assert.deepEqual(restored.workbook.graphPositions,p.workbook.graphPositions);
  assert.deepEqual(restored.connections,p.connections);
  assert.equal(Core.exportVerilog(restored),Core.exportVerilog(p));
  assert.equal(Core.exportOrg(restored),Core.exportOrg(p));
  const vertical=A.simulate(restored,{commands:[{op:'layoutBlock',instance:name,shape:'vertical'}]});
  const n=D.architecture(vertical.next).scene.nodes[0];assert(n.height>n.width);
  assert.equal(n.x,123);assert.equal(n.y,124);
  const reset=A.simulate(restored,{commands:[{op:'resetLayout'}]});
  assert.equal(D.architecture(reset.next).svg,D.architecture(p).svg);
});

test('bundle drilldown keeps exactly the requested interface and all its endpoint pairs',()=>{
  const p=fixture(4,8);
  for(const port of p.modules[0].ports)port.group=port.name.endsWith('0')?'Status':'Data';
  const m=D.model(p,N.index(p)),view=D.blockMap(m,new Set(),null,null,true);
  assert.match(view.svg,/data-arch-resize/);
  assert.doesNotMatch(D.architecture(p).svg,/data-arch-resize|data-arch-node/);
  const link=view.scene.edges.find(e=>e.a.instance===p.instances[0].name&&e.b.instance===p.instances[1].name);
  assert.equal(link.groups.size,2);
  for(const key of link.groups){
    const sub=D.subset(m,new Set([key])),detail=D.draw(sub);
    assert.equal(detail.count,1);assert.equal(detail.scene.nodes.length,2);
    assert.deepEqual(detail.scene.edges[0].members.map(m=>m.net),link.members.filter(m=>m.interfaceKey===key).map(m=>m.net));
  }
});

test('dense block channels separate nets, including a horizontal bar, after workbook reload',()=>{
  const mode=global.WIUInteractiveRouting;
  try{
    global.WIUInteractiveRouting=true;
    for(const bars of [[],['u2'],['u2','u1']]){
      const p=fixture(4,22);
      for(const id of bars)Layout.set(p,id,{shape:'bar'},G.create(p,{fast:true}).placed);
      const before=G.create(p,{full:true}),initial=JSON.stringify(p);
      const result=Channels.candidate(p,before,G);
      assert.equal(before.crossingSummary.overlaps,0);assert.equal(before.routeQualityR98.summary.finalInvalid,0);
      assert.equal(JSON.stringify(p),initial);
      const reload=W.read(JSON.parse(JSON.stringify(W.envelope(result.project,{},'user')))).project;
      for(const s of [result.scene,G.create(reload,{full:true})]){
        assert.equal(s.edges.length,110);
        assert.equal(s.crossingSummary.overlaps,0);assert.equal(s.crossingSummary.unresolved,0);
        assert.equal(s.routeQualityR98.summary.parallelSpacing.count,0);
        assert.equal(s.routeQualityR98.summary.finalInvalid,0);
      }
      assert.equal(Core.exportVerilog(reload),Core.exportVerilog(p));
      p.workbook.layoutLocks=['u2'];
      assert.equal(Channels.candidate(p,before,G),null);
    }
  }finally{global.WIUInteractiveRouting=mode;}
});

test('interface edits are validated against coordinates and allowed shapes',()=>{
 const p=fixture(2,2);
 for(const patch of [{x:-1},{y:3},{width:1},{shape:'other'},{x:1.5},{op:'resetLayout',instance:'none'}]){
   assert.throws(()=>A.inspect(p,'wiu_validate',{commands:[{op:'layoutBlock',instance:p.instances[0].name,...patch}]}));
 }
});
