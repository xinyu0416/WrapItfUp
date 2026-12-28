'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const V=require('../src/drawing-visio'),A=require('../src/architecture-flow'),D=require('../src/group-diagram'),N=require('../src/net-review-r132');
const MapView=require('../src/system-map'),dense=require('./fixtures/dense-top.cjs');
const script=(svg,title)=>{
  const b=V.export(svg,title);
  assert.ok(b instanceof Uint8Array);
  assert.deepEqual([...b.slice(0,2)],[255,254]);
  const source=new TextDecoder('utf-16le').decode(b);
  assert.match(source,/^Option Explicit\r\n/);
  assert.equal((source.match(/^Set shp = page\./gm)||[]).length,+source.match(/If page.Shapes.Count <> (\d+)/)[1]);
  assert.equal((source.match(/^shp.Text = labelText/gm)||[]).length,(svg.match(/<text /g)||[]).length);
  assert.doesNotMatch(source,/\.SaveAs|FileSystemObject|WScript\.Shell|\.Run\s|\.Import\b/i);
  return source;
};
test('presentation export preserves Top labels, wires, native arrow outlines and Traditional Chinese',()=>{
  const p=dense(3,2);
  p.top='Top_晶片';
  for(const pin of p.modules[0].ports)pin.group='資料';
  for(const n of p.nets)if(n.direction!=='wire')n.group='介面';
  const m=D.model(p,N.index(p)),{svg}=A.draw(m,p),source=script(svg,p.top);
  assert.match(source,/CreateObject\("Visio.Application"\)/);
  assert.match(source,/Top_晶片/);assert.doesNotMatch(source,/TOP (?:IN|OUT)\b/);
  // Two boundary arrows and two internal arrows, including their actual edge labels.
  assert.equal((source.match(/^stage = "WIU_Arrow/gm)||[]).length,4);
  assert.equal((source.match(/介面\s+8b/g)||[]).length,2);
  assert.match(source,/介面/);assert.match(source,/WIU_Arrow/);
  assert.match(source,/DrawRectangle/);assert.match(source,/DrawLine/);
  assert.match(source,/Geometry1.X1/);assert.match(source,/Microsoft JhengHei/);
});
test('system and narrow pages retain shared groups, dashed returns and the visible shortened caption',()=>{
  const rows=[{name:'記憶體',id:'u',role:'bus',module:'fabric'}];
  const tree=MapView.group(rows,()=>'晶片/匯流排').tree;
  const map=MapView.map(tree,{width:940,title:'資料路徑',depth:3,folded:new Set()});
  const hierarchy=script(map,'系統');
  assert.match(hierarchy,/記憶體/);
  assert.equal((hierarchy.match(/DrawLine\(/g)||[]).length,2);
  for(const width of [390,1280]){
    const svg=MapView.fan({width,focus:{name:'處理器',module:'cpu',id:1},
      links:[{a:1,b:2,id:'test',layer:'bus',signals:[{from:1,to:2,width:32},{from:2,to:1,width:32}]}],
      byId:new Map([[2,{name:'記憶體',module:'ram',id:2}]]),caption:()=> '介面'.repeat(120),role:'IP'});
    const s=script(svg,'系統');
    assert.match(s,/LinePattern"\).FormulaU = "2"/);
    assert.match(s,/…/);assert.ok(!s.includes('介面'.repeat(120)));
    assert.equal((s.match(/^stage = "WIU_Arrow/gm)||[]).length,2);
  }
});
test('malformed diagrams fail explicitly and project strings cannot introduce script lines',()=>{
  for(const bad of ['','<svg></svg>','<svg viewBox="0 0 2 3"><rect width="3" height="2" fill="red"/></svg>',
    '<svg viewBox="0 0 2 3"><path d="M0 0Q1 2 3 4" stroke="#fff"/></svg>',
    '<svg viewBox="0 0 2 3"><script>broken</script></svg>'])assert.throws(()=>V.export(bad,'Top'));
  const s=script('<svg viewBox="-4 -2 45 50"><text x="0" y="0">&quot;&#10;MsgBox &quot;quoted&quot; '+ '超長'.repeat(1000) +'</text></svg>','"\r\nMsgBox "caption"\r\n');
  assert.doesNotMatch(s,/^MsgBox "(quoted|caption)"/m);
  assert.match(s,/labelText = """ MsgBox ""quoted""/);
  assert.ok(s.split('\r\n').every(line=>line.length<900));
});

