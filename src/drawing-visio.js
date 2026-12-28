/* Editable presentation artwork. Use the same ShapeSheet primitives as the
 * native netlist exporter. No file I/O in the script: the new drawing is
 * left open in Visio and the reviewer decides how and where to save it.
 * Coordinates are diagram units. They are not electrical connection points. */
(function(root){
'use strict';
const bad=()=>{throw new Error('無法轉換這張圖的 SVG 格式。請重新產生圖面。');};
const numeric=x=>x!==undefined&&x!==''&&Number.isFinite(+x)&&Math.abs(+x)<1e8?+x:bad();
const num=x=>String(+numeric(x).toFixed(7));
const unescape=s=>s.replace(/&(apos|quot|lt|gt|amp|#x[a-f\d]+|#\d+);/gi,(_,k)=>
  k[0]==='#'?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1)):
  ({apos:"'",quot:'"',lt:'<',gt:'>',amp:'&'})[k]);
const safe=s=>String(s).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g,' ');
const quote=s=>'"'+safe(s).replace(/"/g,'""')+'"';
function color(s){
  if(!s||s==='none'||s==='transparent')return '';
  if(s==='white')s='#ffffff';
  if(/^#[0-9a-f]{3}$/i.test(s))s=s.replace(/[0-9a-f]/ig,c=>c+c);
  if(!/^#[0-9a-f]{6}$/i.test(s))bad();
  return 'RGB('+s.slice(1).match(/../g).map(t=>parseInt(t,16)).join(',')+')';
}
// Parse only the small SVG dialect produced by our three local renderers.
// No imported XML, active elements, stylesheets or external resources.
function read(svg){
  let view,base={},objects=[],stack=[];
  function close(kind){
    const item=stack.pop();
    if(!item||item.kind!==kind)bad();
    if(kind==='text')objects.push(item);
  }
  for(const m of String(svg).trim().matchAll(/<[^>]*>|[^<]+|</g)){
    const raw=m[0];
    if(raw[0]!=='<'){
      if(stack.at(-1)?.kind==='text')stack.at(-1).text+=unescape(raw);
      else if(stack.at(-1)?.kind!=='title'&&raw.trim())bad();
      continue;
    }
    const tag=/^<(\/?)(svg|g|title|rect|path|text)\b([^>]*?)(\/?)>$/.exec(raw);
    if(!tag)bad();
    const [,end,kind,tail,empty]=tag;
    if(end){if(tail.trim())bad();close(kind);continue;}
    const a=Object.create(null);
    const rest=tail.replace(/\s+([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,(_,k,d,s)=>{
      a[k]=unescape(d??s);return '';
    });
    if(rest.trim()||a.transform||Object.keys(a).some(k=>/^on/i.test(k)))bad();
    if(kind==='svg'){
      if(view||!a.viewBox)bad();
      view=a.viewBox.trim().split(/[\s,]+/).map(numeric);
      if(view.length!==4||view[2]<=0||view[3]<=0)bad();
      base=a;
    }else if(!stack.length)bad();
    const obj={kind,a,text:''};
    stack.push(obj);
    if(kind==='rect'||kind==='path')objects.push(obj);
    if(empty)close(kind);
  }
  if(!view||stack.length||!objects.length)bad();
  return {view,objects,base};
}
// The renderers only emit straight segments and closed polygonal arrow tips.
function paths(d){
  if(!d)bad();
  const token=/[MmLlHhVvZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/ig;
  if(d.replace(token,'').replace(/[\s,]/g,''))bad();
  const seq=d.match(token)||[],res=[];
  let i=0,x=0,y=0,cmd='',points=null;
  const next=()=>numeric(seq[i++]);
  while(i<seq.length){
    if(/^[a-z]$/i.test(seq[i]))cmd=seq[i++];
    const op=cmd.toUpperCase(),relative=cmd!==op;
    if(op==='Z'){
      if(!points||points.length<3)bad();
      [x,y]=points[0];points.push([x,y]);cmd='';points=null;continue;
    }
    if(op==='M'){res.push(points=[]);cmd=relative?'l':'L';}
    else if(!points||!op)bad();
    if(op!=='V')x=next()+(relative?x:0);
    if(op!=='H')y=next()+(relative?y:0);
    points.push([x,y]);
  }
  if(!res.length||res.some(p=>p.length<2))bad();
  return res;
}
function utf16(s){
  const b=new Uint8Array(s.length*2+2);
  b[0]=255;b[1]=254;
  for(let i=0;i<s.length;i++){const n=s.charCodeAt(i);b[2*i+2]=n&255;b[2*i+3]=n>>8;}
  return b;
}
function exportDrawing(svg,topName){
  const {view:[left,top,width,height],objects,base}=read(svg);
  const scale=Math.max(96,width/100,height/100);
  const X=x=>num((x-left)/scale),Y=y=>num((top+height-y)/scale);
  const pt=n=>num(n*72/scale)+' pt';
  const lines=[
    'Option Explicit',
    "' WrapItfUp | Presentation artwork, editable Visio shapes. No automatic wiring or save.",
    'Dim app, doc, page, shp, stage, failure, caption, labelText',
    'caption = '+quote('WrapItfUp · '+safe(topName||'Top').slice(0,128)),
    'stage = "Open Microsoft Visio"',
    'On Error Resume Next',
    'BuildDrawing',
    'If Err.Number <> 0 Then',
    '  failure = Err.Description',
    '  Err.Clear',
    '  If IsObject(app) Then app.ScreenUpdating = True',
    '  MsgBox "圖面未完成，請勿使用部分結果。" & vbCrLf & stage & vbCrLf & failure, vbCritical, caption',
    '  WScript.Quit 1',
    'End If',
    'On Error GoTo 0',
    'Sub BuildDrawing()',
    'Set app = CreateObject("Visio.Application")',
    'app.Visible = True',
    'Set doc = app.Documents.Add("")',
    'Set page = doc.Pages.Item(1)',
    'app.ScreenUpdating = False',
    'stage = "Set page size"',
    'page.PageSheet.CellsU("PageWidth").FormulaU = '+quote(num(width/scale)+' in'),
    'page.PageSheet.CellsU("PageHeight").FormulaU = '+quote(num(height/scale)+' in')
  ];
  const add=(...rows)=>lines.push(...rows);
  const cell=(name,v)=>add('shp.CellsU('+quote(name)+').FormulaU = '+quote(v));
  let count=0;
  function begin(kind,draw){
    const name='WIU_'+kind+'_'+(++count);
    add('stage = '+quote(name),'Set shp = page.'+draw,'shp.NameU = '+quote(name));
  }
  function rectangle(kind,x,y,w,h){
    if(w<=0||h<=0)bad();
    begin(kind,'DrawRectangle('+[X(x),Y(y+h),X(x+w),Y(y)].join(', ')+')');
  }
  function linework(ps,filled){
    if(ps.length===2){
      begin('Line','DrawLine('+ps.flatMap(([x,y])=>[X(x),Y(y)]).join(', ')+')');return;
    }
    // VBScript cannot create the typed Double array required by DrawPolyline.
    // Replace the box outline with scaled MoveTo / LineTo rows instead.
    const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
    const w=Math.max(.01,Math.max(...xs)-x),h=Math.max(.01,Math.max(...ys)-y);
    rectangle(filled?'Arrow':'Route',x,y,w,h);
    add('shp.DeleteSection 10','shp.AddSection 10','shp.AddRow 10, 0, 137');
    for(const [j,[px,py]] of ps.entries()){
      add('shp.AddRow 10, '+(j+1)+', '+(j?139:138));
      cell('Geometry1.X'+(j+1),'Width*'+num((px-x)/w));
      cell('Geometry1.Y'+(j+1),'Height*'+num((y+h-py)/h));
    }
    cell('Geometry1.NoFill',filled?'FALSE':'TRUE');
  }
  function paint(a,fill,stroke){
    cell('LinePattern',stroke?(a['stroke-dasharray']?'2':'1'):'0');
    if(stroke){cell('LineColor',stroke);cell('LineWeight',pt(numeric(a['stroke-width']??1)));}
    cell('FillPattern',fill?'1':'0');
    if(fill)cell('FillForegnd',fill);
    cell('ShdwPattern','0');
  }
  function label(a,text){
    const size=numeric(a['font-size']??14),anchor=a['text-anchor']||base['text-anchor']||'start';
    const align=anchor==='middle'?1:anchor==='end'?2:0;
    const w=Math.max(size,[...text].reduce((n,c)=>n+size*(c.charCodeAt(0)>255?1:.64),0));
    rectangle('Text',numeric(a.x)-w*align/2,numeric(a.y)-size*1.05,w,size*1.44);
    paint(a,'','');
    // Keep long identifiers on one line without exceeding the VBS line limit.
    const chunks=safe(text).match(/.{1,360}/gu);
    add('labelText = '+quote(chunks[0]));
    for(const part of chunks.slice(1))add('labelText = labelText & '+quote(part));
    add('shp.Text = labelText');
    const mono=/consolas|monospace/i.test(a['font-family']||base['font-family']||'');
    cell('Char.Font',mono?'FONT("Consolas")':'FONT("Segoe UI")');
    cell('Char.AsianFont','FONT("Microsoft JhengHei")');
    cell('Char.Size',pt(size));cell('Char.Style',Number(a['font-weight'])>=600?'1':'0');
    cell('Char.Color',color(a.fill||'#132f46'));
    for(const side of ['Left','Right','Top','Bottom'])cell(side+'Margin','0 in');
    cell('Para.HorzAlign',String(align));cell('VerticalAlign','1');
    cell('TxtWidth','MAX(Width,TEXTWIDTH(TheText)+0.02 in)');
    cell('TxtPinX',['0','Width/2','Width'][align]);
    cell('TxtLocPinX',['0','TxtWidth/2','TxtWidth'][align]);
  }
  for(const {kind,a,text} of objects){
    if(kind==='text'){if(text.trim())label(a,text);continue;}
    if(a['data-arch-resize']!==undefined)continue;
    const fill=color(a.fill),stroke=color(a.stroke);
    if(!fill&&!stroke)continue;
    if(kind==='rect'){
      rectangle('Box',numeric(a.x??0),numeric(a.y??0),numeric(a.width),numeric(a.height));
      paint(a,fill,stroke);
      if(+a.rx>0)cell('Rounding',num(numeric(a.rx)/scale)+' in');
    }else for(const points of paths(a.d)){
      linework(points,!!fill);paint(a,fill,stroke);
    }
  }
  if(!count)bad();
  add('stage = "Verify drawing"',
    'If page.Shapes.Count <> '+count+' Then Err.Raise 513, "WrapItfUp", "Shape count mismatch"',
    'app.ScreenUpdating = True','app.ActiveWindow.DeselectAll',
    'MsgBox "圖面已建立，請在 Visio 另存新檔。框、文字、連線與箭頭可分別編輯。", vbInformation, caption',
    'End Sub','');
  return utf16(lines.join('\r\n'));
}
const api={export:exportDrawing};
root.WIUDrawingVisio=api;
if(typeof module==='object')module.exports=api;
})(globalThis);
