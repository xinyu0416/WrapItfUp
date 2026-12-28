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
  assert.equal(parts.size,9);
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
      const points=shapes.get(to).match(/<Section N="Connection">([^]*?)<\/Section>/);
      assert.ok(points&&points[1].includes('<Row IX="'+ix+'" T="Connection">'));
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

test('native Visio has a drawing window, local parts and no image fallback',()=>{
  const zip=Buffer.from(V.export([{name:'CPU',svg:drawing()}]));
  const parts=unpack(zip);
  assert.deepEqual([...parts.keys()].slice(0,7),['[Content_Types].xml','_rels/.rels','visio/document.xml',
    'visio/_rels/document.xml.rels','visio/windows.xml','visio/pages/pages.xml','visio/pages/_rels/pages.xml.rels']);
  let central=zip.readUInt32LE(zip.length-6);
  for(const key of parts.keys()){
    const local=zip.readUInt32LE(central+42);
    assert.equal(zip.readUInt16LE(central+8),0,key);
    assert.equal(zip.readUInt16LE(local+6),0,key);
    central+=46+zip.readUInt16LE(central+28)+zip.readUInt16LE(central+30)+zip.readUInt16LE(central+32);
  }
  assert.equal(central,zip.length-22);
  const page=parts.get('visio/pages/page1.xml');
  assert.doesNotMatch(page,/ForeignData|\*-/);
  assert.match(page,/<Row IX="1" T="MoveTo">/);
  assert.match(page,/<Connects>/);
});
test('picture export keeps all pages and uses Office image relationships only for the PNGs',async()=>{
  const svg=drawing(),png=Uint8Array.from([137,80,78,71,13,10,26,10,0xff]);
  const zip=Buffer.from(await V.picture([{name:'Top',svg},{name:'子圖',svg}],async src=>{
    assert.equal(src,svg);return new Blob([png],{type:'image/png'});
  }));
  let pos=0;
  const parts=new Map();
  while(zip.readUInt32LE(pos)===0x04034b50){
    const nameEnd=pos+30+zip.readUInt16LE(pos+26),name=zip.toString('utf8',pos+30,nameEnd);
    const start=nameEnd+zip.readUInt16LE(pos+28);pos=start+zip.readUInt32LE(pos+18);
    parts.set(name,zip.subarray(start,pos));
  }
  assert.equal(parts.size,12);
  assert.match(String(parts.get('visio/pages/pages.xml')),/Name="子圖"/);
  assert.match(String(parts.get('[Content_Types].xml')),/ContentType="image\/png"/);
  for(const n of [1,2]){
    assert.deepEqual(parts.get('visio/media/image'+n+'.png'),Buffer.from(png));
    const rels=String(parts.get('visio/pages/_rels/page'+n+'.xml.rels'));
    assert.ok(rels.includes('officeDocument/2006/relationships/image" Target="../media/image'+n+'.png"'));
    const page=String(parts.get('visio/pages/page'+n+'.xml'));
    assert.match(page,/<ForeignData ForeignType="Bitmap" CompressionType="PNG"><Rel r:id="rId1"\/>/);
    assert.doesNotMatch(page,/<Connect |<Text>/);
  }
  await assert.rejects(V.picture([{name:'x',svg}],async()=>{throw Error('raster failed')}),/raster failed/);
});

test('a named boundary label is above one continuous native arrow, with two glue records',()=>{
  const h=require('../src/hierarchy'),p=h.view(require('../src/hierarchy-demo').create(),['p0']);
  const {svg}=require('../src/drawing-pages170').checked(p,{layer:'path'});
  const scene=S.parse(svg),page=unpack(V.export([{name:'p0',svg}])).get('visio/pages/page1.xml');
  const boundary=scene.connectors.filter(e=>scene.shapes.find(s=>s.id===e.from)?.role==='frame');
  assert.equal(boundary.length,4);
  for(const e of boundary){
    const body=page.split('<Shape ID="'+e.id+'"')[1].split('</Shape>')[0];
    assert.equal((body.match(/<Section N="Geometry"/g)||[]).length,1);
    assert.equal((body.match(/T="MoveTo"/g)||[]).length,1);
    assert.equal((body.match(/T="LineTo"/g)||[]).length,e.points.length-1);
    assert.equal(body.includes('N="BeginArrow"'),e.startArrow);
    assert.equal(body.includes('N="EndArrow"'),e.endArrow);
    const textY=Number(body.match(/N="TxtPinY" V="([^"]+)"/)[1])*96;
    assert.ok(textY>6,'Top caption must clear the line in Visio');
    assert.equal(page.split('<Connect FromSheet="'+e.id+'"').length-1,2);
  }
});

test('desktop Visio native sheets have complete connection points, shape identifiers and a window for the first page',()=>{
  const P=require('../src/drawing-pages170');
  const list=P.hierarchy(require('../src/hierarchy-demo').create());
  assert.ok(list.length>=2);
  const parts=unpack(V.export(list));
  assert.match(parts.get('[Content_Types].xml'),/PartName="\/visio\/windows.xml" ContentType="application\/vnd.ms-visio.windows\+xml"/);
  assert.match(parts.get('visio/_rels/document.xml.rels'),/relationships\/windows" Target="windows.xml"/);
  assert.match(parts.get('visio/windows.xml'),/<Window [^>]*WindowType="Drawing"[^>]*Page="0"/);
  assert.match(parts.get('visio/document.xml'),/<DocumentSheet NameU="TheDoc"/);
  assert.equal(parts.get('visio/pages/pages.xml').split('<PageSheet LineStyle="0" FillStyle="0" TextStyle="0">').length-1,list.length);
  let contacts=0;
  for(let i=1;i<=list.length;i++){
    const page=parts.get('visio/pages/page'+i+'.xml');
    const ids=new Set();
    for(const [,id,attrs] of page.matchAll(/<Shape ID="(\d+)"([^>]*)>/g)){
      assert.ok(Number(id)>=5&&!ids.has(id));ids.add(id);
      assert.equal(attrs.match(/ NameU="([^"]+)"/)[1],attrs.match(/ Name="([^"]+)"/)[1]);
    }
    assert.ok(ids.size>0);
    let count=0;
    for(const [,body] of page.matchAll(/<Section N="Connection">([^]*?)<\/Section>/g)){
      const rows=[...body.matchAll(/<Row IX="(\d+)" T="Connection">([^]*?)<\/Row>/g)];
      assert.ok(rows.length);
      rows.forEach(([,ix,fields],n)=>{
        assert.equal(+ix,n);
        assert.deepEqual([...fields.matchAll(/<Cell N="([^"]+)"/g)].map(m=>m[1]),['X','Y','DirX','DirY','Type','AutoGen','Prompt']);
      });
      count+=rows.length;
    }
    for(const [,from,to] of page.matchAll(/<Connect FromSheet="(\d+)"[^>]* ToSheet="(\d+)"/g))assert.ok(ids.has(from)&&ids.has(to));
    assert.equal(count,page.split('<Connect ').length-1);
    assert.equal(count,2*S.parse(list[i-1].svg).connectors.length);
    contacts+=count;
    assert.doesNotMatch(page,/ForeignData|F="GUARD\(0 deg\)"|\d\s+(?:deg|IN)\b| U="PT"/);
  }
  assert.ok(contacts>0);
});
