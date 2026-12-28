'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../src/workbook'),C=require('../src/assembly-core');
const I=require('../src/import-review-r118'),T=require('../src/rtl-top-import');
const N=require('../src/net-review-r132'),D=require('../src/group-diagram'),F=require('../src/architecture-flow');
function stream({fixed=false,renamed=false,width=64}={}){
  const [v,r,d]=renamed?['v','r','d']:['st_valid','st_ready','st_data'];
  const range=w=>fixed?'['+(width-1)+':0]':'['+w+'-1:0]';
  const param=w=>width===64?'':'#(.'+w+'('+width+'))';
  const text=`module a #(parameter DATA_W=64)(input wire clk, output wire st_valid, input wire st_ready, output wire ${range('DATA_W')} st_data); endmodule
module b #(parameter W=64)(input wire clk, input wire wr_valid, output wire wr_ready, input wire ${range('W')} wr_data); endmodule
module tp(input wire clk);
  wire ${v}, ${r}; wire [${width-1}:0] ${d};
  a ${param('DATA_W')} u_a(.clk(clk), .st_valid(${v}), .st_ready(${r}), .st_data(${d}));
  b ${param('W')} u_b(.clk(clk), .wr_valid(${v}), .wr_ready(${r}), .wr_data(${d}));
endmodule`;
  const plan=I.intake(W.normalize(C.newProject()),[{text,name:'tp.v',role:'rtl'}]);
  const p=T.restore(plan,'tp');
  return {p,m:D.model(p,N.index(p))};
}
test('parameterized streams, instance overrides and short net aliases preserve the forward path and return',()=>{
  for(const width of [64,128]){
    const render=opts=>{
      const {p,m}=stream({width,...opts}),before=C.exportVerilog(p);
      const {scene:s,svg}=F.draw(m,p,{layer:'path'});
      assert.equal(s.edges.length,1);
      const [e]=s.edges;
      assert.equal(e.label,'st');
      assert.equal(e.members.length,3);
      assert.equal(e.width,width);
      assert.equal(e.master,JSON.stringify(['instance',p.instances[0].id]));
      assert.ok(e.forward&&e.reverse);
      assert.ok(svg.includes(width+'b'));
      assert.match(svg,/stroke-dasharray="5 4"/);
      assert.equal(C.exportVerilog(p),before);
      return svg;
    };
    assert.equal(render({fixed:true}),render({}));
    render({renamed:true});
  }
});
test('an unknown payload width does not change valid / ready direction',()=>{
  const {p,m}=stream({renamed:true});
  for(const edge of m.edges)for(const pair of edge.members)if(pair.net==='d'){
    pair.from.width=null;
    pair.to.width=null;
    delete pair.bitCount;
  }
  const {scene:s,svg}=F.draw(m,p,{layer:'path'});
  assert.equal(s.edges.length,1);
  assert.equal(s.edges[0].width,null);
  assert.equal(s.edges[0].master,JSON.stringify(['instance',p.instances[0].id]));
  assert.match(svg,/位寬未知/);
  assert.match(svg,/stroke-dasharray="5 4"/);
});
test('14-block SoC keeps buses visible, shows the number of excluded blocks in exports and isolates timing',()=>{
  const p=require('./fixtures/dual-fabric.cjs')(),before=C.exportVerilog(p),m=D.model(p,N.index(p));
  const {scene:s,svg,width,height}=F.draw(m,p,{layer:'path'});
  assert.equal(s.nodes.length,9);
  assert.equal(s.count,32);
  assert.equal(s.total,73);
  assert.equal(s.hiddenNodes,5);
  assert.match(svg,/未顯示 5 個方塊/);
  assert.equal(s.routes.length,16);
  assert.equal(s.warnings.length,0);
  assert.ok(width/height>1.5);
  const all=F.draw(m,p,{layer:'all'});
  assert.equal(all.scene.nodes.length,14);
  assert.equal(all.scene.count,73);
  assert.equal(all.scene.warnings.length,0);
  assert.ok(all.scene.references.length<=5);
  assert.equal(all.scene.routes.filter(r=>r.edge.type==='bus').length,16);
  assert.ok(all.scene.services.some(n=>n.name==='u_crg'));
  assert.ok(all.width/all.height>1.5);
  assert.doesNotMatch(all.svg,/未顯示/);
  assert.equal(C.exportVerilog(p),before);
});

