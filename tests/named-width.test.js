'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook');
const T=require('../src/rtl-top-import'),I=require('../src/import-review-r118');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const V=require('../src/visio-vsdx170');

function fixture(){
  const text=`module pipe(input wire [511:0] d,input wire use_d,output wire [7:0] q,output wire use_q);endmodule
    module sink(input wire [7:0] a,input wire use_a);endmodule
    module t(input wire [511:0] data_in,input wire select_in);
    wire [7:0] word; wire strobe;
    pipe p(.d(data_in),.use_d(select_in),.q(word),.use_q(strobe));
    sink s(.a(word),.use_a(strobe));endmodule`;
  const p=T.restore(I.intake(W.normalize(C.newProject()),[{name:'pipe.v',text,role:'rtl'}]),'t');
  for(const n of p.nets)if(n.direction==='input')n.group='P0 Response';
  for(const m of p.modules)for(const pin of m.ports)
    pin.group=m.name==='pipe'&&pin.direction==='input'?'Response':'Command';
  return p;
}

for(const lang of ['zh-Hant','en'])test('named Top and internal interfaces show one width, preserving member widths and annotations ('+lang+')',t=>{
  const old=global.document;
  global.document={documentElement:{lang}};
  t.after(()=>{if(old===undefined)delete global.document;else global.document=old;});
  const p=fixture(),before=structuredClone(p);
  const draw=interactive=>F.draw(D.model(p,N.index(p)),p,{interactive,layer:'all'});
  let key;
  for(const interactive of [true,false]){
    const {scene,svg}=draw(interactive);
    for(const [label,bits] of [['P0 Response',512],['Command',8]]){
      const e=scene.edges.find(e=>e.label===label);
      assert.ok(e,label);
      assert.deepEqual(e.widthInfo.rows.map(r=>r.width).sort((a,b)=>a-b),[1,bits]);
      assert.equal(e.widthInfo.text,bits+'b');
      assert.ok(svg.includes(bits+'b'));
      if(!e.io)key=e.key;
    }
    assert.doesNotMatch(svg,/最大|\bmax\s+\d+b/i);
    if(!interactive){
      const visio=Buffer.from(V.export([{name:'Named',svg}])).toString('utf8');
      assert.match(visio,/512b/);
      assert.doesNotMatch(visio,/最大|\bmax\s+\d+b/i);
    }
  }
  assert.deepEqual(p,before);
  p.workbook.wireStyles={[key]:{width:32}};
  const annotated=draw(false).scene.edges.find(e=>e.key===key).widthInfo;
  assert.equal(annotated.text,(lang==='en'?'Label ':'標示 ')+'32b · RTL 8b');
  assert.deepEqual(annotated.conflicts,[{key,width:32}]);
});

