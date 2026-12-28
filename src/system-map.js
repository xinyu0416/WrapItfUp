
/* Reusable self-contained SVGs. All targets are references to the workbook.
 * Repeating a peer in different rows never creates another instance. */
(function(root){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const font='system-ui, Microsoft JhengHei, sans-serif',mono='Consolas, monospace';
const ink='#18344b',gray='#49657a',green='#006e65',divider='#bfd1db';
const themes=[
  ['#e2f3ef','#137065','#b2d7ce'],['#e6effb','#36598e','#bdcfeb'],
  ['#fff1d8','#875212','#e9d5b2'],['#eeeafa','#5c4a8c','#d6cbec'],
  ['#e4f3f8','#24627a','#b4d7e4']
];
const box=(x,y,w,h,fill,stroke='none',r=5,sw=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
function text(x,y,str,size=13,color=ink,weight=500,max=500,anchor='start',tech=false){
  const original=String(str);
  let n=0,label='';
  for(const ch of original){n+=ch.charCodeAt(0)>255?size:size*.64;if(n>max){label=label.slice(0,-1)+'…';break;}label+=ch;}
  return `<text x="${x}" y="${y}" font-family="${tech?mono:font}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}">${esc(label)}${label!==original?'<title>'+esc(original)+'</title>':''}</text>`;
}
const hit=(kind,id,title,body)=>`<g role="button" tabindex="0" data-sys="${kind}" data-key="${esc(id)}" aria-label="${esc(title)}"><title>${esc(title)}</title>${body}</g>`;
const frame=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block" class="sys-art">${body}</svg>`;
const treeNode=(name,path)=>({name,path,members:[],kids:new Map(),leaves:[]});
function group(rows,pathFor){
 const tree=treeNode('',''),byPath=new Map([['',tree]]);
 for(const row of rows){
   let n=tree;
   n.members.push(row);
   for(const part of pathFor(row).split('/').map(x=>x.trim()).filter(Boolean).slice(0,12)){
     const path=n.path?n.path+'/'+part:part;
     if(!n.kids.has(part)){const next=treeNode(part,path);n.kids.set(part,next);byPath.set(path,next);}
     n=n.kids.get(part);n.members.push(row);
   }
   n.leaves.push(row);
 }
 return {tree,byPath};
}
function map(node,{width,title,depth,folded,selected,header}){
 const W=Math.max(288,Math.round(width)),gap=14,x0=16;
 // Use the actual identifier lengths before adding another column.
 const leafW=rows=>Math.max(184,...rows.map(r=>Math.min(420,Math.ceil(51+Array.from(r.name||'').reduce((a,c)=>a+(c.charCodeAt(0)>255?13.5:8.64),0)))));
 const cols=Math.max(1,Math.floor((W-gap)/Math.max(221,leafW(node.members)+21)));
 const leaf=(row,x,y,w)=>{
  const active=selected===row.id,isBus=row.role==='bus',fill=active?'#def4ee':isBus?'#deebf6':'white';
  return hit('pick',row.id,row.name+' · '+row.module,
    box(x,y,w,34,fill,active?green:isBus?'#91adc4':divider,4,active?2:1)+
    (isBus?`<path d="M${x+10} ${y+14}h12m-12 6h12" stroke="#345d81" stroke-width="2"/>`:box(x+11,y+13,8,8,active?green:'#d2e5ee',active?green:'#617e94',1))+
    text(x+30,y+22,row.name,13.5,active?green:ink,600,w-41,'start',true));
 };
 function draw(n,x,y,w,d,theme,level){
   const [fill,fg,line]=themes[theme%themes.length],closed=d<=1||folded.has(n.path),focus=n.members.some(r=>r.id===selected);
   const hh=level?35:43;
   let cy=y+hh+8,inside='';
   if(closed){
     const labels=[...n.kids.keys()],parts=labels.length?labels:[...new Set(n.leaves.map(i=>i.module))];
     const caption=parts.slice(0,3).join(' · ')+(parts.length>3?'  +'+(parts.length-3):'');
     inside=hit('scope',n.path,'進入 '+n.path,box(x+3,cy-7,w-6,29,'#ffffff','none',2)+text(x+12,cy+11,caption,12,gray,500,w-42)+text(x+w-20,cy+12,'›',18,fg,600));
     cy+=21;
   }else{
     for(const child of n.kids.values()){
       const sub=draw(child,x+9,cy,w-18,d-1,theme,level+1);inside+=sub.svg;cy+=sub.h+7;
     }
     const c=Math.max(1,Math.floor((w-11)/leafW(n.leaves))),cw=(w-18-(c-1)*7)/c;
     n.leaves.forEach((r,i)=>{inside+=leaf(r,x+9+i%c*(cw+7),cy+41*Math.floor(i/c),cw);});
     cy+=41*Math.ceil(n.leaves.length/c);
   }
   const height=cy-y+2;
   const op=hit('fold',n.path,(closed?'展開 ':'收合 ')+n.path,box(x+5,y+6,26,hh-12,'#ffffff',line,4)+text(x+18,y+hh/2+5,closed?'+':'−',16,fg,600,24,'middle'));
   const head=hit('scope',n.path,'進入 '+n.path+' · '+n.members.length+' 顆實例',
     box(x+33,y+1,w-36,hh-2,level?'#f2f7fa':fill,'none',3)+
     text(x+39,y+hh/2+5,n.name,level?13:15,level?ink:fg,700,w-91)+
     text(x+w-12,y+hh/2+5,n.members.length+'  ›',13,level?gray:fg,600,51,'end'));
   return {h:height,svg:box(x,y,w,height,'#fbfdff',focus?green:level?divider:line,6,focus?1.8:1)+box(x+1,y+1,w-2,hh,level?'#f2f7fa':fill,'none',5)+head+op+inside};
 }
 let s='',y=63;
 const groups=[...node.kids.values()];
 for(let i=0;i<groups.length;){
   const nm=Math.min(cols,groups.length-i),w=(W-x0*2-(nm-1)*gap)/nm;
   let height=0;
   for(let k=0;k<nm;k++){
     const a=draw(groups[i+k],x0+k*(w+gap),y,w,depth,i+k,0);
     height=Math.max(height,a.h);s+=a.svg;
   }
   y+=height+gap;i+=nm;
 }
 const count=Math.max(1,Math.floor((W-x0)/Math.max(205,leafW(node.leaves)))),lw=(W-x0*2-(count-1)*10)/count;
 node.leaves.forEach((row,i)=>{s+=leaf(row,x0+(lw+10)*(i%count),y+Math.floor(i/count)*44,lw)});
 const h=y+Math.ceil(node.leaves.length/count)*44+4;
 return frame(W,h,box(1,1,W-2,h-2,'white','#c6d6de',8)+box(2,2,W-4,46,'#f2f7fa','none',6)+
  text(16,30,title,17,ink,700,W-180)+text(W-15,29,header||node.members.length+' 個實例',13,gray,550,155,'end')+s);
}
// A single incident interface per row keeps clock fan-out and return signals legible.
function fan({width,focus,links,byId,chosen,caption,role,domain}){
 if(width<600)return narrow({width,head:focus.name,subtitle:role+' · '+(domain||focus.module),action:'back-info',key:'',rows:links.map(l=>{
   const peer=byId.get(l.a===focus.id?l.b:l.a);
   return {action:'link',key:l.id,title:caption(l),active:chosen===l.id,open:'peer',target:peer.id,name:peer.name,sub:peer.module,
     f:l.signals.filter(s=>s.from===focus.id||s.duplex).length,b:l.signals.filter(s=>s.to===focus.id||s.duplex).length};
 })});
 const W=Math.max(600,Math.round(width)),cw=Math.max(145,Math.min(234,W*.265)),x2=W-cw-12,x1=cw+12;
 const gap=x2-x1,mid=W/2,hh=82,H=links.length*hh+18;
 let body=box(12,10,cw,H-20,'#ecf5f5',green,6,1.5);
 body+=text(24,34,role,12,green,700,cw-24)+text(24,54,focus.name,14,ink,700,cw-24,'start',true);
 if(H>104)body+=text(24,75,domain||focus.module,12,gray,500,cw-24);
 links.forEach((l,i)=>{
   const peer=byId.get(l.a===focus.id?l.b:l.a),active=chosen===l.id;
   const y=10+i*hh,cy=y+hh/2;
   const forward=l.signals.filter(s=>s.from===focus.id||s.duplex).length;
   const back=l.signals.filter(s=>s.to===focus.id||s.duplex).length;
   const color=active?green:gray;
   const lane=(right,ly,c,n)=>{
     const e=right?x2:x1,dir=right?1:-1;
     return `<path d="M${x1+(right?0:7)} ${ly} H${x2-(right?7:0)}" fill="none" stroke="${c}" stroke-width="${l.layer==='bus'||l.signals.some(s=>s.width>1)?2.6:1.5}" ${right?'':'stroke-dasharray="6 3"'}/><path d="M${e} ${ly}l${-dir*9} -4v8z" fill="${c}"/>`;
   };
   let line=box(x1+2,y+3,gap-4,hh-8,active?'#e0f5ef':'white',active?'#a9d5ce':'none',6);
   line+=text(mid,cy-11,caption(l),13,color,650,gap-22,'middle');
   if(forward)line+=lane(true,cy+(back?-1:2),color,forward);
   if(back)line+=lane(false,cy+(forward?8:2),'#415f95',back);
   const counts=l.signals.some(s=>s.duplex)?'雙向 · '+l.signals.length:[forward?'→ '+forward:'',back?'← '+back:''].filter(Boolean).join('    ');
   line+=text(mid,cy+28,counts,13,gray,600,gap-22,'middle',true);
   body+=hit('link',l.id,caption(l)+' · '+peer.name,line);
   body+=hit('peer',peer.id,'追到 '+peer.name,box(x2,y+9,cw,hh-18,active?'#f0f9f8':'#f7fafc',active?green:divider)+
     text(x2+12,cy-2,peer.name,14,ink,650,cw-22,'start',true)+text(x2+12,cy+18,peer.module,12,gray,500,cw-22));
 });
 return frame(W,H,body);
}

 // On small screens let the common endpoint occupy the top row instead
 // of scaling an entire desktop diagram down to unreadable type.
 function narrow({width,head,subtitle,action,key,rows}){
    const w=Math.max(285,Math.floor(width)),split=Math.floor(w*.51);
    let svg=hit(action,key,head,box(1,1,w-2,52,'#dff1ed',green)+text(12,22,head,15,green,650,w-25)+text(12,41,subtitle,12,ink,500,w-25));
    for(const [i,row] of rows.entries()){
       const y=63+70*i,fg=row.active?green:ink;
       const arrow=(reverse,dy)=>`<path d="M${reverse?13:5} ${y+dy} H${reverse?split:split-8}" fill="none" stroke="${reverse?'#375d88':green}" stroke-width="2" ${reverse?'stroke-dasharray="5 3"':''}/><path d="M${reverse?5:split} ${y+dy}l${reverse?8:-8} -4v8z" fill="${reverse?'#375d88':green}"/>`;
       svg+=hit(row.action,row.key,row.title,box(1,y,split-2,62,row.active?'#e6f4ee':'white',row.active?green:divider)+text(split/2,y+17,row.title,12,fg,600,split-14,'middle')+
         (row.f?arrow(false,27):'')+(row.b?arrow(true,34):'')+text(split/2,y+53,[row.f?'→ '+row.f:'',row.b?'← '+row.b:''].join('  '),12,gray,550,split-14,'middle'));
       svg+=hit(row.open,row.target,row.name,box(split,y,w-split-1,62,row.active?'#e9f2ff':'white',row.active?green:divider)+text(split+9,y+26,row.name,13,ink,650,w-split-16)+text(split+9,y+45,row.sub,12,gray,500,w-split-16));
    }
    return frame(w,64+70*rows.length,svg);
 }


const api={group,map,fan,esc,narrow};
root.WIUSystemMap=api;if(typeof module==='object')module.exports=api;
})(globalThis);
