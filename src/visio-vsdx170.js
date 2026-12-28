/* Native, macro-free Visio drawing. The SVG scene is shared with the
   browser/MCP exporters. ShapeSheet lengths are stored in inches, not px.
   Part names/relations: [MS-VSDX] 2.3.3.3, .8, .9. No masters or assets. */
(function(root){
  'use strict';
  const D='http://schemas.microsoft.com/office/visio/2012/main';
  const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const OPC='http://schemas.openxmlformats.org/package/2006/';
  const VR='http://schemas.microsoft.com/visio/2010/relationships/';
  const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const px=96;
  function xml(s){
    return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/gu,'\ufffd')
      .replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  }
  function num(v){
    if(!Number.isFinite(v))throw Error('Invalid Visio coordinate');
    return String(+v.toFixed(10));
  }
  const cell=(name,value,formula,unit)=>'<Cell N="'+name+'" V="'+xml(typeof value==='number'?num(value):value)+'"'+
    (formula?' F="'+xml(formula)+'"':'')+(unit?' U="'+unit+'"':'')+'/>';
  const length=(name,pixels,formula,unit)=>cell(name,pixels/px,formula,unit);
  const row=(i,body,type)=>'<Row IX="'+i+'"'+(type?' T="'+type+'"':'')+'>'+body+'</Row>';
  const section=(name,body)=>'<Section N="'+name+'">'+body+'</Section>';
  const rootPart=(tag,inside)=>XML+'<'+tag+' xmlns="'+D+'" xmlns:r="'+R+'" xml:space="preserve">'+inside+'</'+tag+'>';
  const color=(v,fallback='#000000')=>/^#[\da-f]{6}$/i.test(v)?v.toUpperCase():fallback;
  const painted=value=>!!value&&!['none','transparent'].includes(value);
  const offset=(term,d)=>term+(Math.abs(d)<1e-7?'':(d<0?'-':'+')+num(Math.abs(d)/px)+' IN');
  function relative(name,d,span){
    if(Math.abs(span)<1e-7)return;
    if(Math.abs(d)<1e-7)return '0';
    if(Math.abs(d-span)<1e-7)return name;
    return name+'*'+num(d/span);
  }
  function pattern(s){
    if(!painted(s.stroke)||s.strokeWidth===0)return 0;
    const d=String(s.dash||'').trim().split(/[ ,]+/).map(Number);
    if(!d[0])return 1;
    if(d.length>2)return d[2]<=3?4:7; // dash-dot, long/short
    if(d[0]<=3)return 3;
    if(d[0]>=14)return 16; // sketch
    return d[0]<=5?9:2;
  }
  function style(s){
    const line=pattern(s);
    return length('LineWeight',s.strokeWidth??1,null,'PT')+cell('LineColor',color(s.stroke))+
      cell('LinePattern',line)+cell('LineCap',0)+cell('LineColorTrans',0)+
      cell('FillForegnd',color(s.fill,'#FFFFFF'))+cell('FillPattern',painted(s.fill)?1:0)+
      cell('FillForegndTrans',0)+cell('ShdwPattern',0)+
      (s.rx?length('Rounding',s.rx):'')+
      (s.startArrow?cell('BeginArrow',4)+cell('BeginArrowSize',2):'')+
      (s.endArrow?cell('EndArrow',4)+cell('EndArrowSize',2):'');
  }
  // The line is a genuine 1-D object. Its local origin is Begin. Signed
  // dimensions handle west/south routes without flipping or rotating the text.
  function position(s,box,parent){
    const {x,y,w,h}=box,one=s.type==='connector';
    const base=length('PinX',x+w/2-parent.x,one?'(BeginX+EndX)*0.5':null)+
      length('PinY',parent.bottom-y+h/2,one?'(BeginY+EndY)*0.5':null)+
      length('Width',w,one?'GUARD(EndX-BeginX)':null)+length('Height',h,one?'GUARD(EndY-BeginY)':null)+
      length('LocPinX',w/2,'Width*0.5')+length('LocPinY',h/2,'Height*0.5')+
      cell('Angle',0,one?'GUARD(0 deg)':null)+cell('FlipX',0)+cell('FlipY',0);
    if(one)return base+cell('ObjType',2)+cell('GlueType',4)+cell('ShapeRouteStyle',1)+cell('ConFixedCode',1);
    return base+cell('ObjType',s.type==='block'||s.role==='pin'?1:4);
  }
  function outline(s,box){
    const {x,y,w,h}=box;
    const header=cell('NoFill',painted(s.fill)?0:1)+cell('NoLine',pattern(s)?0:1)+cell('NoShow',0);
    let body='';
    if(s.type==='ellipse'){
      body=row(1,length('X',w/2,'Width*0.5')+length('Y',h/2,'Height*0.5')+
        length('A',w,'Width')+length('B',h/2,'Height*0.5')+
        length('C',w/2,'Width*0.5')+length('D',h,'Height'),'Ellipse');
    }else{
      const one=s.type==='connector';
      const points=s.points?.length?s.points.map(pt=>[pt.x-x,y-pt.y]):[[0,0],[w,0],[w,h],[0,h],[0,0]];
      if(s.closed&&points[0].some((v,i)=>v!==points.at(-1)[i]))points.push(points[0]);
      const axis=(name,value,size,i)=>{
        if(one){
          if(i===0)return '0';
          if(i===points.length-1)return name;
          // Keep the first/last orthogonal run on its respective endpoint.
          if(Math.abs(size)<1e-7&&i===points.length-2)return offset(name,value);
        }
        return relative(name,value,size);
      };
      body=points.map(([dx,dy],i)=>row(i+1,length('X',dx,axis('Width',dx,w,i))+
        length('Y',dy,axis('Height',dy,h,i)),i?'LineTo':'MoveTo')).join('');
    }
    return '<Section N="Geometry" IX="0">'+header+body+'</Section>';
  }
  // Connection rows use zero-based IX. Formula and ToCell references are
  // one-based. ToPart uses visConnectionPoint + row IX. A pair of matching
  // PAR(PNT()) formulas follows the port even after its shape moves/rotates.
  function glue(scene){
    const byId=new Map(scene.shapes.map(s=>[s.id,s]));
    const ports=new Map(),ends=new Map(),records=[];
    for(const edge of scene.connectors){
      if(!edge.points||edge.points.length<2)throw Error('Missing Visio route '+edge.id);
      let cells='';
      for(const start of [true,false]){
        const target=byId.get(start?edge.from:edge.to);
        if(!target||target.owner)throw Error('Missing Visio endpoint '+edge.id);
        const pt=start?edge.points[0]:edge.points.at(-1),kind=start?'Begin':'End';
        if(!ports.has(target.id))ports.set(target.id,[]);
        const rows=ports.get(target.id),i=rows.length;
        const dx=pt.x-target.x,dy=target.y+target.height-pt.y;
        rows.push(row(i,length('X',dx,relative('Width',dx,target.width))+
          length('Y',dy,relative('Height',dy,target.height))+
          cell('DirX',0)+cell('DirY',0)+cell('Type',0),'Connection'));
        const to='Sheet.'+target.id+'!Connections.';
        const formula='PAR(PNT('+to+'X'+(i+1)+','+to+'Y'+(i+1)+'))';
        cells+=length(kind+'X',pt.x,formula)+length(kind+'Y',scene.height-pt.y,formula);
        records.push('<Connect FromSheet="'+edge.id+'" FromCell="'+kind+'X" FromPart="'+(start?9:12)+
          '" ToSheet="'+target.id+'" ToCell="Connections.X'+(i+1)+'" ToPart="'+(100+i)+'"/>');
      }
      ends.set(edge.id,cells);
    }
    return {ends,ports,records};
  }
  // One native text block per shape or connector, with paragraph and
  // character runs. Text and its owner move together. Extra room avoids
  // unintended wrapping when Calibri has a different advance from the SVG.
  function typography(s,box){
    if(!s.text&&!s.textLines?.length)return {cells:'',sections:'',text:''};
    const lines=s.textLines?.length?s.textLines:String(s.text).split(/\r?\n/).map(text=>({text}));
    const size=l=>l.fontSize||s.fontSize||14;
    const measure=l=>[...l.text].reduce((sum,c)=>sum+(c.codePointAt(0)>255?1.04:
      /[iIlt .,:']/u.test(c)?0.36:/[MW@]/u.test(c)?0.96:0.655),0)*size(l);
    const edge=s.type==='connector';
    const margin=edge?6:2;
    const width=Math.max(...lines.map(measure),edge?0:s.width-margin)+margin;
    const lineHeight=lines.map((l,i)=>{
      const delta=i?l.textY-lines[i-1].textY:lines[1]?.textY-l.textY;
      return Number.isFinite(delta)&&delta>0?delta:size(l)*1.2;
    });
    const height=lineHeight.reduce((a,b)=>a+b,0)+(edge?2:0);
    const {x,y,w,h}=box;
    const centerX=(s.textX??x+w/2)-x,centerY=y-(s.textY??(y-h/2));
    const align=({left:0,center:1,right:2})[s.align]??1;
    const dx=align===0&&Number.isFinite(s.textLeft)?s.textLeft-x+width/2:
      align===2&&Number.isFinite(s.textRight)?s.textRight-x-width/2:
      centerX+((s.width&&align!==1)?(1-align)*(width-s.width)/2:0);
    const anchor=(axis,d,span)=>edge?offset(axis+'*0.5',d-span/2):relative(axis,d,span);
    const cells=length('TxtPinX',dx,anchor('Width',dx,w))+length('TxtPinY',centerY,anchor('Height',centerY,h))+
      length('TxtWidth',width)+length('TxtHeight',height)+length('TxtLocPinX',width/2,'TxtWidth*0.5')+
      length('TxtLocPinY',height/2,'TxtHeight*0.5')+cell('TxtAngle',0)+cell('VerticalAlign',1)+
      cell('LeftMargin',0)+cell('RightMargin',0)+cell('TopMargin',0)+cell('BottomMargin',0);
    const chars=lines.map((l,i)=>row(i,cell('Font','Calibri')+cell('AsianFont','Microsoft JhengHei')+
      cell('ComplexScriptFont','Calibri')+cell('Color',color(l.color||s.color))+
      cell('Style',(l.bold??s.bold)?1:0)+length('Size',size(l),null,'PT'))).join('');
    const paras=lines.map((l,i)=>row(i,cell('HorzAlign',align)+cell('IndFirst',0)+cell('IndLeft',0)+
      cell('IndRight',0)+cell('SpBefore',0)+cell('SpAfter',0)+length('SpLine',lineHeight[i],null,'PT'))).join('');
    const text='<Text>'+lines.map((l,i)=>'<cp IX="'+i+'"/><pp IX="'+i+'"/>'+xml(l.text)).join('\n')+'</Text>';
    // Only a label sitting *on* its wire needs a knockout. A second
    // geometry follows the native text box as the endpoints move.
    let mask='';
    if(edge&&painted(s.textFill)){
      const rect=[[0,0],[1,0],[1,1],[0,1],[0,0]].map(([u,v],i)=>row(i+1,
        length('X',dx+(u-.5)*width,'TxtPinX-TxtLocPinX'+(u?'+TxtWidth':''))+
        length('Y',centerY+(v-.5)*height,'TxtPinY-TxtLocPinY'+(v?'+TxtHeight':'')),
        i?'LineTo':'MoveTo')).join('');
      mask='<Section N="Geometry" IX="1">'+cell('NoFill',0)+cell('NoLine',1)+cell('NoShow',0)+rect+'</Section>';
    }
    return {cells,sections:section('Character',chars)+section('Paragraph',paras),text,mask};
  }
  function pageContents(scene){
    const all=[...scene.shapes,...scene.connectors].sort((a,b)=>a.id-b.id);
    const valid=new Set(),children=new Map();
    for(const s of all){
      if(!Number.isSafeInteger(s.id)||s.id<1||valid.has(s.id))throw Error('Invalid or duplicate Visio shape ID');
      valid.add(s.id);
      if(s.owner!=null){
        if(!children.has(s.owner))children.set(s.owner,[]);
        children.get(s.owner).push(s);
      }
    }
    // A group with IsTextEditTarget=0 edits its topmost child. Put each
    // line in its own text shape and stack the block title last. Keep the
    // connection points on the group itself. Do not modify the source scene.
    let id=Math.max(0,...valid);
    const titles=new Set();
    for(const owner of [...all]){
      if(owner.type!=='block'||!children.has(owner.id)||!owner.textLines?.length)continue;
      titles.add(owner.id);
      const [name,...details]=owner.textLines;
      for(const line of [...details,name]){
        const height=line.fontSize*1.25;
        const child={...line,id:++id,type:line===name?'caption':'subtitle',owner:owner.id,
          x:owner.x,y:line.textY-height/2,width:owner.width,height,
          stroke:'none',fill:'none',align:owner.align,textLeft:owner.textLeft,textRight:owner.textRight};
        children.get(owner.id).push(child);all.push(child);
      }
    }
    const {ports,ends,records}=glue(scene);
    let count=0;
    function shape(s,parent){
      count++;
      const one=s.type==='connector',pts=s.points;
      const box=one?{x:pts[0].x,y:pts[0].y,w:pts.at(-1).x-pts[0].x,h:pts[0].y-pts.at(-1).y}:
        {x:s.x,y:s.y+s.height,w:s.width,h:s.height};
      const text=typography(titles.has(s.id)?{}:s,box);
      const group=children.get(s.id);
      const members=group?'<Shapes>'+group.map(k=>shape(k,{x:box.x,bottom:box.y})).join('')+'</Shapes>':'';
      const connections=ports.has(s.id)?section('Connection',ports.get(s.id).join('')):'';
      const kind=s.type[0].toUpperCase()+s.type.slice(1);
      return '<Shape ID="'+s.id+'" NameU="'+kind+'.'+s.id+'" Type="'+(group?'Group':'Shape')+'" LineStyle="0" FillStyle="0" TextStyle="0">'+
        position(s,box,parent)+(ends.get(s.id)||'')+style(text.mask?{...s,fill:s.textFill}:s)+text.cells+
        (group?cell('DisplayMode',1)+cell('SelectMode',1)+cell('IsTextEditTarget',titles.has(s.id)?0:1):'')+
        text.sections+connections+outline(s,box)+(text.mask||'')+members+text.text+'</Shape>';
    }
    const shapes=all.filter(s=>s.owner==null).map(s=>shape(s,{x:0,bottom:scene.height})).join('');
    if(count!==all.length)throw Error('Missing Visio group');
    return rootPart('PageContents','<Shapes>'+shapes+'</Shapes>'+(records.length?'<Connects>'+records.join('')+'</Connects>':''));
  }
  function documentPart(){
    return rootPart('VisioDocument',
      '<DocumentSettings TopPage="0" DefaultTextStyle="0" DefaultLineStyle="0" DefaultFillStyle="0" DefaultGuideStyle="0"><GlueSettings>9</GlueSettings></DocumentSettings>'+
      '<Colors><ColorEntry IX="0" RGB="#000000"/><ColorEntry IX="1" RGB="#FFFFFF"/></Colors>'+
      '<FaceNames><FaceName NameU="Calibri"/><FaceName NameU="Microsoft JhengHei"/></FaceNames>'+
      '<StyleSheets><StyleSheet ID="0" NameU="No Style" Name="No Style">'+
      cell('EnableLineProps',1)+cell('EnableFillProps',1)+cell('EnableTextProps',1)+
      cell('LinePattern',1)+cell('LineColor','#000000')+cell('FillPattern',1)+cell('FillForegnd','#FFFFFF')+
      section('Character',row(0,cell('Font','Calibri')+cell('AsianFont','Microsoft JhengHei')+
        cell('Size',1/6,null,'PT')+cell('Color','#000000')))+
      section('Paragraph',row(0,cell('HorzAlign',1)))+'</StyleSheet></StyleSheets>');
  }
  function pageName(name,index,seen){
    const base=String(name||'').replace(/[\x00-\x1f\\:?*[\]/]/g,'_').trim().slice(0,100)||'Page-'+(index+1);
    let n=2,label=base;
    while(seen.has(label.toLowerCase()))label=base+' ('+(n++)+')';
    seen.add(label.toLowerCase());
    return xml(label);
  }
  function pageRecord(scene,index,name){
    if(!(scene.width>0&&scene.height>0))throw Error('Invalid Visio page dimensions');
    return '<Page ID="'+index+'" NameU="Page-'+(index+1)+'" Name="'+name+'" IsCustomName="1">'+
      '<PageSheet LineStyle="0" FillStyle="0" TextStyle="0">'+
      length('PageWidth',scene.width,null,'IN')+length('PageHeight',scene.height,null,'IN')+
      cell('PageScale',1,null,'IN')+cell('DrawingScale',1,null,'IN')+
      cell('DrawingSizeType',0)+cell('DrawingScaleType',0)+cell('InhibitSnap',0)+
      cell('PageLockReplace',0)+cell('PageLockDuplicate',0)+cell('PageShapeSplit',1)+
      cell('LineJumpCode',0)+cell('DrawingResizeType',0)+
      '</PageSheet><Rel r:id="rId'+(index+1)+'"/></Page>';
  }
  function rels(items){
    return XML+'<Relationships xmlns="'+OPC+'relationships">'+items.map(([kind,target],i)=>
      '<Relationship Id="rId'+(i+1)+'" Type="'+VR+kind+'" Target="'+target+'"/>').join('')+'</Relationships>';
  }
  function exportVSDX(pages){
    if(!Array.isArray(pages)||!pages.length)throw Error('No Visio pages to export');
    const Scene=root.WIUVisioScene||require('./visio-scene170');
    const Bundle=root.WIUBundle||require('./assembly-bundle');
    const parts=[],overrides=[],pageIndex=[],links=[],seen=new Set();
    function add(path,text,type){
      parts.push({path,text});
      if(type)overrides.push('<Override PartName="/'+path+'" ContentType="application/vnd.ms-visio.'+type+'+xml"/>');
    }
    add('_rels/.rels',rels([['document','visio/document.xml']]));
    add('visio/document.xml',documentPart(),'drawing.main');
    add('visio/_rels/document.xml.rels',rels([['pages','pages/pages.xml']]));
    pages.forEach(({svg,name},i)=>{
      const scene=Scene.parse(svg),filename='page'+(i+1)+'.xml';
      pageIndex.push(pageRecord(scene,i,pageName(name,i,seen)));
      links.push(['page',filename]);
      add('visio/pages/'+filename,pageContents(scene),'page');
    });
    add('visio/pages/pages.xml',rootPart('Pages',pageIndex.join('')),'pages');
    add('visio/pages/_rels/pages.xml.rels',rels(links));
    add('[Content_Types].xml',XML+'<Types xmlns="'+OPC+'content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+overrides.join('')+'</Types>');
    return Bundle.zip(parts);
  }
  root.WIUVisioVSDX={export:exportVSDX};
  if(typeof module==='object'&&module.exports)module.exports=root.WIUVisioVSDX;
})(globalThis);
