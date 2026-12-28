/* Read only the SVG dialect emitted by the local architecture renderers.
   All geometry is in page pixels, measured from the top left of the viewBox.
   No browser DOM or network access is needed. */
(function(root){
'use strict';
function invalid(detail='SVG'){
  const en=/^en/i.test(root.document?.documentElement?.lang||'');
  throw Error(en?'Cannot convert this drawing to Visio. Check '+detail+'.':'無法轉換這張圖，請檢查 '+detail+'。');
}
const number=n=>n!=null&&String(n).trim()&&Number.isFinite(+n)&&Math.abs(+n)<1e8?+n:invalid();
const unescape=s=>s.replace(/&(amp|lt|gt|quot|apos|#x[0-9a-f]+|#\d+);/gi,(_,k)=>
  k.startsWith('#')?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1)):
  ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[k]);
function color(value){
  if(!value||value==='none'||value==='transparent')return 'none';
  if(value==='white')return '#FFFFFF';
  if(value==='black')return '#000000';
  if(/^#[a-f\d]{3}$/i.test(value))value=value.replace(/[a-f\d]/gi,c=>c+c);
  if(!/^#[a-f\d]{6}$/i.test(value))invalid();
  return value.toUpperCase();
}
function paths(d){
  const token=/[MLHVZ]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/ig;
  if(!d||d.replace(token,'').replace(/[\s,]/g,''))invalid();
  const seq=d.match(token)||[],parts=[];
  let i=0,x=0,y=0,cmd='',path;
  while(i<seq.length){
    if(/^[a-z]$/i.test(seq[i]))cmd=seq[i++];
    const op=cmd.toUpperCase(),relative=cmd!==op;
    if(op==='Z'){
      if(!path||path.points.length<3)invalid();
      path.closed=true;({x,y}=path.points[0]);cmd='';path=null;
      continue;
    }
    if(op==='M'){
      path={closed:false,points:[]};parts.push(path);cmd=relative?'l':'L';
    }else if(!path||!op)invalid();
    if(op!=='V')x=number(seq[i++])+(relative?x:0);
    if(op!=='H')y=number(seq[i++])+(relative?y:0);
    path.points.push({x,y});
  }
  if(!parts.length||parts.some(p=>p.points.length<2))invalid();
  return parts;
}
function bounds(points){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y};
}
function glyphWidth(value,size){
  return [...value].reduce((w,c)=>w+(c.codePointAt(0)>255?1:.59)*size,0);
}
function label(a,text,left,top){
  const fontSize=number(a['font-size']??16);
  const align=({middle:'center',end:'right'})[a['text-anchor']]||'left';
  const advance=glyphWidth(text,fontSize);
  const textX=number(a.x??0)-left+(align==='left'?advance/2:align==='right'?-advance/2:0);
  const textY=number(a.y??0)-top-(a['dominant-baseline']==='middle'?0:fontSize*.34);
  const width=advance+6,height=fontSize*1.3;
  return {type:'text',text,textX,textY,textLeft:textX-advance/2,textRight:textX+advance/2,
    fontSize,bold:a['font-weight']==='bold'||+a['font-weight']>=600,
    align,color:color(a.fill||'black'),x:textX-width/2,y:textY-height/2,width,height,fill:'none',stroke:'none'};
}
function read(svg){
  const stack=[],groups=[],drawn=[],attrs=new Map();
  let page,left,top;
  function put(s,a,g){
    // Reserve the low ShapeSheet IDs before any owner or endpoint is assigned.
    s.id=drawn.length+5;drawn.push(s);attrs.set(s,a);g.parts.push(s);
  }
  function primitive(kind,a,g){
    const fill=color(a.fill??'black'),stroke=color(a.stroke);
    const style={fill,stroke,strokeWidth:number(a['stroke-width']??1),dash:a['stroke-dasharray']||''};
    if(fill==='none'&&stroke==='none')return;
    if(kind==='rect'){
      const width=a.width==='100%'?page.width:number(a.width),height=a.height==='100%'?page.height:number(a.height);
      const x=number(a.x??left)-left,y=number(a.y??top)-top;
      if(width<0||height<0)invalid();
      put({type:'rect',x,y,width,height,rx:number(a.rx??0),...style},a,g);
    }else if(kind==='circle'||kind==='ellipse'){
      const rx=number(a.rx??a.r),ry=number(a.ry??a.r);
      put({type:'ellipse',x:number(a.cx)-left-rx,y:number(a.cy)-top-ry,width:2*rx,height:2*ry,...style},a,g);
    }else{
      const d=kind==='path'?a.d:kind==='line'?'M'+[a.x1,a.y1,a.x2,a.y2].map(number).join(' '):
        'M'+a.points+(kind==='polygon'?'Z':'');
      for(const sub of paths(d)){
        const points=sub.points.map(p=>({x:p.x-left,y:p.y-top}));
        put({type:'path',points,closed:sub.closed,...style,...bounds(points),fill:sub.closed?fill:'none'},a,g);
      }
    }
  }
  function close(kind){
    const obj=stack.pop();
    if(!obj||obj.kind!==kind)invalid();
    if(kind==='title')obj.g.title=obj.text;
    if(kind==='text'&&obj.text)put(label(obj.a,obj.text,left,top),obj.a,obj.g);
  }
  for(const chunk of String(svg).trim().replace(/^<\?xml[^>]*\?>/,'').matchAll(/<[^>]*>|[^<]+|</g)){
    const raw=chunk[0],parent=stack.at(-1);
    if(raw[0]!=='<'){
      if(parent?.kind==='text'||parent?.kind==='title')parent.text+=unescape(raw);
      else if(raw.trim())invalid();
      continue;
    }
    const tag=/^<(\/?)(svg|g|title|rect|path|text|circle|ellipse|line|polygon|polyline)\b([^>]*?)(\/?)>$/.exec(raw);
    if(!tag)invalid();
    const [,end,kind,tail,empty]=tag;
    if(end){if(tail.trim())invalid();close(kind);continue;}
    const a=Object.create(null);
    const rest=tail.replace(/\s+([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,(_,k,d,s)=>{
      if(/^(on|transform$|style$)|href$/i.test(k)||Object.hasOwn(a,k))invalid();
      a[k]=unescape(d??s);return '';
    });
    if(rest.trim())invalid();
    if(kind==='svg'){
      if(page||!a.viewBox)invalid();
      const box=a.viewBox.trim().split(/[\s,]+/).map(number);
      if(box.length!==4||box[2]<=0||box[3]<=0)invalid();
      [left,top]=box;page={width:box[2],height:box[3]};
    }else if(!parent||!['g','svg'].includes(parent.kind))invalid();
    let g=parent?.g;
    if(kind==='svg'||kind==='g'){
      const child={parent:g,title:'',parts:[],children:[],a};
      if(g)g.children.push(child);groups.push(child);g=child;
    }else if(kind!=='text'&&kind!=='title')primitive(kind,a,g);
    stack.push({kind,g,a,text:''});
    if(empty)close(kind);
  }
  if(!page||stack.length||!drawn.length)invalid();
  return {page,groups,drawn,attrs};
}
function attach(owner,labels){
  if(!labels.length)return;
  const first=labels[0],last=labels.at(-1);
  owner.textLines=labels.map(({text,color,fontSize,bold,textX,textY})=>({text,color,fontSize,bold,textX,textY}));
  Object.assign(owner,{text:labels.map(t=>t.text).join('\n'),textX:first.textX,textY:(first.textY+last.textY)/2,
    textLeft:first.textLeft,textRight:first.textRight,
    align:first.align,fontSize:first.fontSize,bold:first.bold,color:first.color});
}
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.1;
function distance(pt,box){
  const {x,y,width:w,height:h}=box;
  const dx=Math.max(0,x-pt.x,pt.x-x-w),dy=Math.max(0,y-pt.y,pt.y-y-h);
  return dx||dy?Math.hypot(dx,dy):Math.min(pt.x-x,x+w-pt.x,pt.y-y,y+h-pt.y);
}
function along(p,path){
  let min=Infinity;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    const dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    min=Math.min(min,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));
  }
  return min;
}
function parse(svg){
  const {page,groups,drawn,attrs}=read(svg);
  const consumed=new Set(),targets=[],wires=[],connectors=[],captions=[];
  const isLabel=t=>t.type==='text',isBox=t=>t.type==='rect';
  // A separate label group follows the wire groups in the main renderer.
  // Keep groups in drawing order. Duplicate names are legal and do not
  // supply identity. Geometry, not a parsed label, determines both ends.
  for(const g of groups){
    const {parts,children,title}=g;
    const rects=parts.filter(isBox),texts=parts.filter(isLabel);
    const lines=parts.filter(p=>p.type==='path'&&!p.closed&&p.stroke!=='none'&&p.stroke!=='#FFFFFF');
    const border=rects.find(p=>p.stroke!=='none');
    const wire=lines.find(l=>Object.hasOwn(attrs.get(l),'data-group-wire'))||
      (g.parent&&title&&!border?lines[0]:null);
    if(wire){
      const back=lines.find(l=>l!==wire&&l.dash==='5 4');
      const tips=parts.filter(p=>p.type==='path'&&p.closed&&p.points.length===3);
      for(const primitive of parts)consumed.add(primitive);
      wires.push({wire,back,tips,title,labels:texts,background:rects.at(-1)?.fill});
      continue;
    }
    if(border&&Object.hasOwn(g.a,'data-wiu-enclosure')){
      border.type='enclosure';
      attach(border,texts);texts.forEach(t=>consumed.add(t));
      continue;
    }
    if(border){
      if(!g.parent||Object.hasOwn(attrs.get(border),'data-top-boundary')||
          Object.hasOwn(g.a,'data-arch-frame')){
        border.role='frame';targets.push(border);continue;
      }
      const nested=children.flatMap(t=>t.parts.filter(isLabel));
      const isPin=texts.length>=2&&/^(IN|OUT)$/.test(texts[0].text)&&border.strokeWidth===1.2;
      if(isPin){
        border.role='pin';targets.push(border);
        attach(border,[{...texts[1],text:texts.map(t=>t.text).join('  '),textX:border.x+border.width/2,align:'center'}]);
        texts.forEach(t=>consumed.add(t));
        continue;
      }
      if(!texts.length&&!nested.length)continue;
      border.type='block';targets.push(border);
      const labels=texts.length?texts:nested;
      const rows=labels.filter(t=>Math.abs(t.textX-labels[0].textX)<3||t===labels[0]||
        Math.abs(t.x-labels[0].x)<3);
      attach(border,rows);
      rows.forEach(t=>consumed.add(t));
      // The block must own its header text. Do not cover that text with
      // a second opaque header rectangle on top of the editable shape.
      for(const r of rects)if(r!==border){
        if(r.width>=border.width-3&&r.height<border.height&&r.y<=border.y+1){
          const cut=r.y+r.height;
          [border.fill,r.fill]=[r.fill,border.fill];
          r.y=cut;r.height=border.y+border.height-cut-1;
          r.x=border.x+1;r.width=border.width-2;
          if(r.height<=0)consumed.add(r);
        }else if(r.x<=border.x+1&&r.height>=border.height-2){
          const cut=r.x+r.width;
          [border.fill,r.fill]=[r.fill,border.fill];
          r.x=cut;r.width=border.x+border.width-cut-1;
          if(r.width<=0)consumed.add(r);
        }else if(rows.some(t=>t.textY>=r.y&&t.textY<=r.y+r.height)){
          consumed.add(r);
        }
      }
      continue;
    }
    if(g.parent&&texts.length&&texts[0].align==='center'&&
      (title||attrs.get(texts[0])['dominant-baseline']==='middle')){
      captions.push({title,labels:texts,rects});
    }
  }
  for(const c of captions){
    const center={x:c.labels[0].textX,y:c.labels[0].textY};
    let slot,minimum=Infinity;
    for(const w of wires){
      if(w.labels.length||c.title&&c.title!==w.title)continue;
      const delta=along(center,w.wire.points);
      if(delta<minimum){minimum=delta;slot=w;}
    }
    if(!slot)continue;
    slot.labels=c.labels;slot.background=c.rects[0]?.fill;
    for(const p of [...c.labels,...c.rects])consumed.add(p);
  }
  function bind(point,title){
    let nearest,dist=Infinity;
    for(const b of targets){
      const error=distance(point,b);
      if(error<dist||error===dist&&nearest?.role==='frame'){nearest=b;dist=error;}
    }
    // A missing block must never silently become a free-floating line.
    if(!nearest||dist>12)invalid(title||'wire');
    return nearest.id;
  }
  for(const {wire,back,tips,title,labels,background} of wires){
    const from=bind(wire.points[0],title),to=bind(wire.points.at(-1),title);
    for(const line of back?[wire,back]:[wire]){
      const {id,points,stroke,strokeWidth,dash}=line;
      const arrow=p=>tips.some(t=>near(t.points[0],p)&&t.fill===stroke);
      const connector={id,type:'connector',from,to,points,stroke,strokeWidth,dash,
        startArrow:arrow(points[0]),endArrow:arrow(points.at(-1)),isReturn:line===back,text:''};
      if(line===wire&&labels.length){
        attach(connector,labels);
        connector.textFill=background||'none';
      }
      connectors.push(connector);
    }
  }
  const shapes=drawn.filter(p=>!consumed.has(p));
  const blocks=targets.filter(t=>t.type==='block');
  for(const s of shapes){
    if(targets.includes(s))continue;
    const owner=blocks.find(n=>s.x>=n.x&&s.y>=n.y&&s.x+s.width<=n.x+n.width&&s.y+s.height<=n.y+n.height);
    if(owner)s.owner=owner.id;
  }
  return {...page,shapes,connectors};
}
const api={parse};
root.WIUVisioScene=api;
if(typeof module==='object')module.exports=api;
})(globalThis);
