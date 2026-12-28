'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const V=require('../src/visio-vsdx170'),S=require('../src/visio-scene170');
const {batch}=require('../mcp/drawing170');
const T=require('../src/rtl-top-import'),I=require('../src/import-review-r118');
const diagram=(p,interactive=false)=>F.draw(D.model(p,N.index(p)),p,{interactive,layer:'all'});
function physical(width=32){
  const a=X.add(W.normalize(C.newProject()),'CPU'),b=X.add(a.project,'RAM');
  const draft=X.sketch(b.project,a.id,b.id,'req '+width+'b');
  return X.connect(draft.project,draft.id).project;
}
test('old annotations are non-destructive comparisons, in both interactive and exported scenes',()=>{
  for(const scope of ['branch','net']){
    const p=physical(),e=diagram(p).scene.edges[0];
    const key=scope==='net'?p.nets.find(n=>n.name==='req').id:e.key;
    p.workbook.wireStyles={[key]:{width:64,reverse:true}};
    const before=structuredClone(p),rtl=C.exportVerilog(p),expected='標示 64b · RTL 32b';
    for(const interactive of [true,false]){
      const {scene,svg}=diagram(p,interactive),edge=scene.edges[0];
      assert.equal(edge.width,32);
      const info=F.realWidths(p,edge);
      assert.deepEqual(info.conflicts,[{key,width:64}]);
      assert.equal(info.text,expected);
      assert.ok(svg.includes(expected));
      assert.deepEqual(scene.warnings,[]);
      if(!interactive)assert.ok(S.parse(svg).connectors[0].text.includes(expected));
    }
    assert.equal(C.exportVerilog(p),rtl);
    assert.deepEqual(p,before);
  }
});
test('mixed AXI and APB widths stay on their actual members, without a representative width leaking to pins',()=>{
  const p=require('./fixtures/dual-fabric.cjs')(),model=D.model(p,N.index(p)),before=structuredClone(p);
  const {scene,svg}=F.draw(model,p,{layer:'path'});
  assert.equal(scene.routes.length,16);
  assert.deepEqual(scene.references,[]);
  for(const {edge:e} of scene.routes){
    const {rows,width,mixed,text}=F.realWidths(p,e);
    assert.ok(mixed);
    assert.equal(rows.length,e.members.length);
    const expected=e.members.map(m=>C.parseRange(p.nets.find(n=>n.name===m.net).range).width);
    assert.deepEqual(rows.map(r=>r.name),e.members.map(m=>m.net));
    assert.deepEqual(rows.map(r=>r.width),expected);
    assert.deepEqual(e.members.map(m=>m.rtlBits),expected);
    assert.equal(width,Math.max(...expected));
    assert.equal(text,width+'b');
    assert.ok(svg.includes('>'+text+'<'));
  }
  for(const interactive of [true,false]){
    const image=F.draw(model,p,{layer:'path',interactive}).svg;
    assert.doesNotMatch(image,/1(?:–|\/)\d+b|最大/);
    for(const label of ['32b','256b'])assert.ok(image.includes('>'+label+'<'));
  }
  const connectors=S.parse(svg).connectors.filter(c=>!c.isReturn);
  assert.deepEqual(connectors.map(c=>c.text.split('\n').at(-1)),scene.routes.map(({edge})=>edge.width+'b'));
  const archive=Buffer.from(V.export([{name:'Fabric',svg}])).toString('utf8');
  assert.doesNotMatch(archive,/1(?:–|\/)\d+b/);
  for(const label of ['32b','256b'])assert.ok(archive.includes(label));
  assert.deepEqual(p,before);
});
test('a recognized handshake has a bus width, independent mixed signals say maximum',()=>{
  for(const stream of [false,true]){
    const payload=stream?'data':'word',flag=stream?'valid':'req';
    const text=`module s(output wire [63:0] ${payload},output wire ${flag}${stream?',input wire ready':''});endmodule
      module d(input wire [63:0] ${payload},input wire ${flag}${stream?',output wire ready':''});endmodule
      module t();wire [63:0] ${payload};wire ${flag}${stream?',ready':''};
      s u_s(.${payload}(${payload}),.${flag}(${flag})${stream?',.ready(ready)':''});
      d u_d(.${payload}(${payload}),.${flag}(${flag})${stream?',.ready(ready)':''});endmodule`;
    const p=T.restore(I.intake(W.normalize(C.newProject()),[{name:'x.v',text,role:'rtl'}]),'t');
    const before=structuredClone(p),expect=stream?'64b':'最大 64b';
    for(const interactive of [true,false]){
      const {scene,svg}=diagram(p,interactive);
      assert.equal(scene.edges.length,1);
      const edge=scene.edges[0];
      assert.equal(edge.label,stream?'Stream':'2 條線');
      assert.equal(edge.widthInfo.text,expect);
      assert.deepEqual(edge.widthInfo.rows.map(r=>r.width).sort((a,b)=>a-b),stream?[1,1,64]:[1,64]);
      assert.ok(svg.includes('>'+expect+'<'));
      if(!interactive)assert.equal(S.parse(svg).connectors[0].text,edge.label+'\n'+expect);
    }
    assert.deepEqual(p,before);
  }
});
test('MCP physical resizing updates the same width in RTL, editable scene, export and Visio connector',()=>{
  const p=physical(128);
  for(const width of [64,1]){
    const result=batch(p,[{op:'editWire',wire:'req',width}]);
    assert.ok(result.ok,JSON.stringify(result.errors));
    const q=result.project,{svg}=diagram(q),edge=diagram(q,true).scene.edges[0];
    const info=F.realWidths(q,edge);
    assert.deepEqual(info.conflicts,[]);
    assert.equal(info.text,width+'b');
    assert.equal(edge.width,width);
    assert.equal(info.rows[0].width,width);
    assert.match(C.exportVerilog(q),width===1?/wire\s+req\s*;/:/\[63:0\]\s+req\s*;/);
    assert.ok(svg.includes('>'+width+'b<'));
    assert.ok(S.parse(svg).connectors[0].text.endsWith('\n'+width+'b'));
    const archive=Buffer.from(V.export([{name:'test',svg}]));
    assert.ok(archive.includes(width+'b'));
  }
});
test('a selected range uses the width of the actual slice, not the full driving bus',()=>{
  const text='module s(output wire [63:0] q);endmodule\nmodule d(input wire [7:0] d);endmodule\n'+
    'module t(); wire [63:0] q; s u_s(.q(q));d u_d(.d(q[15:8]));endmodule';
  const p=T.restore(I.intake(W.normalize(C.newProject()),[{name:'x.v',text,role:'rtl'}]),'t');
  const e=diagram(p).scene.edges[0],info=F.realWidths(p,e);
  assert.equal(info.rows[0].span,'[15:8]');
  assert.equal(info.rows[0].width,8);
  assert.equal(info.text,'8b');
});
test('a logical dependency keeps its source bits even if the expression produces one bit',()=>{
  const text='module s(output wire [63:0] q);endmodule\nmodule d(input wire en);endmodule\n'+
    'module t(); wire [63:0] q; s u_s(.q(q));d u_d(.en(q[15:8] == 8\'h00));endmodule';
  const p=T.restore(I.intake(W.normalize(C.newProject()),[{name:'x.v',text,role:'rtl'}]),'t');
  const edge=diagram(p).scene.edges[0];
  assert.equal(edge.logic,true);
  assert.equal(edge.width,8);
  assert.equal(edge.members[0].rtlBits,8);
});
