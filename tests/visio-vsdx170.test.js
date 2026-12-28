'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/assembly-core'),W=require('../src/workbook'),X=require('../src/architecture-actions');
const D=require('../src/group-diagram'),N=require('../src/net-review-r132'),F=require('../src/architecture-flow');
const V=require('../src/visio-vsdx170'),S=require('../src/visio-scene170'),B=require('../src/assembly-bundle');

function drawing(){
  let p=X.title(W.normalize(C.newProject()),'AI 加速器 v2').project;
  for(const n of ['CPU Core','DDR 控制器','A & B <DMA>'])p=X.add(p,n).project;
  const [a,b,c]=p.instances;
  p=X.sketch(p,a.id,b.id,'irq').project;
  p=X.sketch(p,c.id,b.id,'AXI 128b').project;
  return F.draw(D.model(p,N.index(p)),p,{layer:'all'}).svg;
}
// Read the stored ZIP entries independently of the package writer.
function unpack(data){
  const zip=Buffer.from(data),parts=new Map();
  let at=0;
  while(zip.readUInt32LE(at)===0x04034b50){
    assert.equal(zip.readUInt16LE(at+8),0);
    const size=zip.readUInt32LE(at+18),n=zip.readUInt16LE(at+26),extra=zip.readUInt16LE(at+28);
    const name=zip.toString('utf8',at+30,at+30+n);
    assert.ok(!parts.has(name));
    at+=30+n+extra;
    const doc=zip.toString('utf8',at,at+size);
    assert.match(doc,/^<\?xml /);
    assert.doesNotMatch(doc,/NaN|Infinity|undefined/);
    parts.set(name,doc);
    at+=size;
  }
  assert.equal(zip.readUInt32LE(at),0x02014b50);
  assert.equal(zip.readUInt16LE(zip.length-12),parts.size);
  return parts;
}
test('OPC package has only native XML parts, one page per selection and local relationships',()=>{
  const svg=drawing(),list=[{name:'主圖 & 1',svg},{name:'主圖 & 1',svg}];
  const zip=V.export(list);
  assert.ok(zip instanceof Uint8Array);
  assert.deepEqual(zip,V.export(list));
  const parts=unpack(zip);
  assert.equal(parts.size,8);
  assert.match(parts.get('[Content_Types].xml'),/application\/vnd\.ms-visio\.drawing\.main\+xml/);
  assert.match(parts.get('_rels/.rels'),/Target="visio\/document\.xml"/);
  assert.match(parts.get('visio/_rels/document.xml.rels'),/Target="pages\/pages\.xml"/);
  const pages=parts.get('visio/pages/pages.xml');
  assert.match(pages,/Name="主圖 &amp; 1"/);
  assert.match(pages,/Name="主圖 &amp; 1 \(2\)"/);
  for(const i of [1,2]){
    assert.match(pages,new RegExp('Rel r:id="rId'+i+'"'));
    assert.match(parts.get('visio/pages/_rels/pages.xml.rels'),new RegExp('Id="rId'+i+'".*?Target="page'+i+'.xml"'));
    assert.ok(parts.has('visio/pages/page'+i+'.xml'));
  }
  const scene=S.parse(svg);
  for(const [prop,size] of [['PageWidth',scene.width],['PageHeight',scene.height]]){
    const raw=pages.match(new RegExp('N="'+prop+'" V="([^"]+)"'))[1];
    assert.ok(Math.abs(Number(raw)*96-size)<1e-6);
  }
  for(const path of ['[Content_Types].xml.bak','other/[Content_Types].xml','../[Content_Types].xml','a[1].xml']){
    assert.throws(()=>B.zip([{path,text:'bad'}]));
  }
  assert.throws(()=>B.safePath('[Content_Types].xml'));
  assert.throws(()=>V.export([]));
  assert.throws(()=>V.export([{svg:'<svg><image href="external.png"/></svg>'}]));
});
test('each connector owns editable text and formulas for both ends, including a shared target',()=>{
  const svg=drawing(),scene=S.parse(svg),parts=unpack(V.export([{name:'AI',svg}]));
  const page=parts.get('visio/pages/page1.xml'),document=parts.get('visio/document.xml');
  for(const face of ['Microsoft JhengHei','Calibri'])assert.ok(document.includes('FaceName NameU="'+face+'"'));
  assert.match(page,/N="AsianFont" V="Microsoft JhengHei"/);
  assert.match(page,/N="Font" V="Calibri"/);
  assert.match(page,/AI 加速器 v2/);
  assert.match(page,/A &amp; B &lt;DMA&gt;/);
  assert.match(page,/DDR 控制器/);
  assert.match(page,/128b/);
  assert.doesNotMatch(page,/>1b</);
  const shapes=new Map([...page.matchAll(/<Shape ID="(\d+)"([^]*?)<\/Shape>/g)].map(m=>[+m[1],m[2]]));
  assert.equal(shapes.size,scene.shapes.length+scene.connectors.length);
  assert.equal((page.match(/NameU="Block\./g)||[]).length,3);
  assert.equal((page.match(/<Connect /g)||[]).length,4);
  const counters=new Map();
  for(const edge of scene.connectors){
    const body=shapes.get(edge.id);
    assert.ok(body.includes('NameU="Connector.'+edge.id+'"'));
    assert.ok(body.includes('N="LineColor" V="'+edge.stroke+'"'));
    assert.match(body,/N="LinePattern" V="1"/);
    assert.match(body,/N="EndArrow" V="4"/);
    assert.match(body,/N="Width" V="[^"]+" F="GUARD\(EndX-BeginX\)"/);
    for(const text of edge.text.split('\n'))assert.ok(body.includes(text));
    assert.equal((body.match(/T="LineTo"/g)||[]).length,edge.points.length-1);
    for(const [kind,fromPart,to] of [['Begin',9,edge.from],['End',12,edge.to]]){
      const ix=counters.get(to)||0;
      counters.set(to,ix+1);
      assert.ok(shapes.get(to).includes('<Row IX="'+ix+'" T="Connection">'));
      const reference='PAR(PNT(Sheet.'+to+'!Connections.X'+(ix+1)+',Sheet.'+to+'!Connections.Y'+(ix+1)+'))';
      for(const axis of ['X','Y'])assert.ok(body.split('<Cell N="'+kind+axis+'"')[1].split('/>')[0].includes('F="'+reference+'"'));
      assert.ok(page.includes('<Connect FromSheet="'+edge.id+'" FromCell="'+kind+'X" FromPart="'+fromPart+
        '" ToSheet="'+to+'" ToCell="Connections.X'+(ix+1)+'" ToPart="'+(100+ix)+'"/>'));
    }
  }
  assert.ok([...counters.values()].includes(2));
});

test('r171: a grouped block keeps its editable title on the uppermost child, with no text background cells',()=>{
  const P=require('../src/drawing-pages170');
  const p=W.read(require('../examples/review166/Cluster14.wiu.json')).project;
  const svg=P.checked(p).svg;
  const xml=unpack(V.export([{name:'Cluster',svg}])).get('visio/pages/page1.xml');
  assert.doesNotMatch(xml,/TextBkgnd/);
  const groups=[...xml.matchAll(/<Shape ID="\d+" NameU="Block\.\d+" Type="Group"([^]*?)<\/Shapes><\/Shape>/g)];
  assert.ok(groups.length>=3);
  for(const [,body] of groups){
    const [root,members]=body.split('<Shapes>');
    assert.doesNotMatch(root,/<Text>/);
    assert.match(root,/N="IsTextEditTarget" V="0"/);
    assert.match(members.split('<Shape ID=').at(-1),/NameU="Caption\.\d+"[^]*?<Text>[^]*?<\/Text>/);
  }
});
test('r171: enclosure is behind the blocks and a two-headed wire is one glued shape',()=>{
  let p=W.normalize(C.newProject());
  for(const name of ['CPU','NPU'])p=X.add(p,name).project;
  const ids=p.instances.map(i=>i.id);
  p=X.sketch(p,...ids,'AXI 256b',undefined,false,true).project;
  p=X.addFrame(p,ids,'運算子系統').project;
  const svg=require('../src/drawing-pages170').checked(p).svg;
  assert.doesNotMatch(svg,/草圖|Sketch|stroke-dasharray|#963667/);
  const xml=unpack(V.export([{name:'CPU',svg}])).get('visio/pages/page1.xml');
  assert.match(xml,/NameU="Enclosure\.\d+"[^]*?運算子系統[^]*?NameU="Block\./);
  assert.equal((xml.match(/<Connect /g)||[]).length,2);
  assert.match(xml,/N="BeginArrow" V="4"/);
  assert.match(xml,/N="EndArrow" V="4"/);
  assert.doesNotMatch(xml,/TextBkgnd|草圖/);
});
