
/* A projection keyed by functional root. Internal interfaces are counted
 * separately from the interfaces that cross a boundary. No extra netlist. */
(function(root){
'use strict';
const esc=root.WIUSystemMap?.esc||(typeof require==='function'&&require('./system-map').esc);
const topKey='t';
// A group boundary can aggregate multiple physical pairs. Never pick one by guess.
function singlePair(links){
 const first=links[0];
 if(!first||first.a===first.b)return null;
 const {a,b}=first;
 return links.every(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a))?first:null;
}
function summarize(data,layers){
  const nodes=new Map(),owner=new Map(),pairs=new Map(),selected=new Set(layers);
  const add=(k,name,r)=>{
    if(!nodes.has(k))nodes.set(k,{id:k,name,rows:[],edges:[],internal:[],adj:new Set(),bus:0});
    const n=nodes.get(k);n.rows.push(r);owner.set(r.id,k);if(r.role==='bus')n.bus++;
  };
  for(const r of data.rows){
    const part=r.paths.split('/')[0];
    add(part?'g'+part:'i'+r.id,part||r.name,r);
  }
  add(topKey,'Top I/O',data.top);
  for(const l of data.links.links){
    if(!selected.has(l.layer))continue;
    const a=owner.get(l.a),b=owner.get(l.b);
    if(!a||!b)continue;
    if(a===b){nodes.get(a).internal.push(l);continue;}
    const k=JSON.stringify([a,b].sort());
    if(!pairs.has(k)){
      const link={id:k,a,b,forward:0,reverse:0,links:[],types:new Map()};
      pairs.set(k,link);
      for(const [id,other] of [[a,b],[b,a]]){
        const n=nodes.get(id);n.edges.push(link);
        if(other!==topKey)n.adj.add(other);
      }
    }
    const edge=pairs.get(k);edge.links.push(l);
    const t=l.protocol==='Signal'?l.layer:l.protocol;
    edge.types.set(t,(edge.types.get(t)||0)+1);
    for(const s of l.signals){
      if(s.duplex||owner.get(s.from)===edge.a)edge.forward++;
      if(s.duplex||owner.get(s.from)===edge.b)edge.reverse++;
    }
  }
  for(const n of nodes.values())n.edges.sort((a,b)=>Number(a.a===topKey||a.b===topKey)-Number(b.a===topKey||b.b===topKey));
  const best=[...nodes.values()].filter(n=>n.id!==topKey).sort((a,b)=>b.adj.size-a.adj.size||b.edges.length-a.edges.length||b.bus-a.bus)[0];
  return {owner,nodes,pairs,best};
}
function picture({model,center,width,selected,labels}){
  const n=model.nodes.get(center);
  if(width<665){
    const narrow=root.WIUSystemMap?.narrow||require('./system-map').narrow;
    return narrow({width,head:n.name,subtitle:n.id===topKey?'Top 對外接腳':n.rows.length+' 顆實例 · 進入階層 ›',action:'root-open',key:n.id,
      rows:n.edges.map(e=>{
        const other=model.nodes.get(e.a===center?e.b:e.a);
        return {action:'boundary',key:e.id,title:[...e.types.keys()].map(k=>labels[k]||k).join(' / ')+' ×'+e.links.length,
          f:e.a===center?e.forward:e.reverse,b:e.a===center?e.reverse:e.forward,active:e.id===selected,open:'focus-group',target:other.id,
          name:other.name,sub:other.id===topKey?'對外接腳':other.rows.length+' 顆實例'};
      })});
  }
  const sides=[[],[]];
  for(const e of n.edges)sides[e.a===center?1:0].push(e);
  // Keep the connector corridor short even when all endpoints are sinks.
  if(n.edges.length>2&&Math.abs(sides[0].length-sides[1].length)>2){
    const left=sides[0].length>sides[1].length;
    while(Math.abs(sides[0].length-sides[1].length)>1)sides[left?1:0].push(sides[left?0:1].pop());
  }
  const w=Math.max(665,Math.floor(width)),rows=Math.max(2,...sides.map(s=>s.length)),step=115,h=rows*step+36;
  const sideW=Math.min(200,Math.round(w*.218)),hubW=Math.min(230,Math.round(w*.221)),x=(w-hubW)/2;
  const txt=(x,y,str,size,color,bold,lim)=>{
    const v=String(str),chars=Array.from(v);let cost=0,label='';
    for(const ch of chars){cost+=ch.codePointAt(0)>255?size:size*(/[il._]/.test(ch)?.36:/[MW]/.test(ch)?.91:.62);if(cost>lim){label=label.slice(0,-1)+'…';break;}label+=ch;}
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${bold?650:500}">${esc(label)}${label!==v?`<title>${esc(v)}</title>`:''}</text>`;
  };
  const box=(x,y,w,h,bg,border,r=6)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${bg}" stroke="${border}" stroke-width="1.4"/>`;
  const hit=(action,key,title,s)=>`<g data-sys="${action}" data-key="${esc(key)}" role="button" tabindex="0" aria-label="${esc(title)}"><title>${esc(title)}</title>${s}</g>`;
  const line=(x0,x1,y,reverse,colour,bus)=>{
    const z=reverse?x0:x1,d=reverse?1:-1;
    return `<path d="M${x0+(reverse?7:0)} ${y}H${x1-(reverse?0:7)}" stroke="${colour}" stroke-width="${bus?2.8:1.65}" ${reverse?'stroke-dasharray="6 3"':''}/><path d="M${z} ${y}l${d*9} -5v10z" fill="${colour}"/>`;
  };
  const node=(item,x,y,w,h,main,active)=>{
    const bg=main?'#d9f2ec':active?'#e7f1ff':'#fff',stroke=main?'#0c786a':active?'#3966a3':'#8ba5b8';
    const mid=x+w/2,cy=y+h/2;
    const count=item.id===topKey?'對外接腳':item.id.startsWith('i')?item.rows[0].module:item.rows.length+' 顆實例';
    const read=item.id===topKey?'查看外部訊號':main?'進入階層':'置於中央';
    return hit(main?'root-open':'focus-group',item.id,read+' · '+item.name,box(x,y,w,h,bg,stroke)+
     txt(mid,cy-10,item.name,item.name.length>13?13:main?16:15,main?'#005e55':'#1b3a56',true,w-14)+
     txt(mid,cy+13,count,12,'#37596d',false,w-12)+
     (main?txt(mid,cy+41,(item.id===topKey?'焦點':'進入階層 ›'),12,'#006a60',true,w-10):''));
  };
  let s=node(n,x,18,hubW,h-36,true,true);
  sides.forEach((list,right)=>list.forEach((e,i)=>{
    const peer=model.nodes.get(e.a===center?e.b:e.a);
    const y=18+(i+.5)*(h-36)/list.length;
    const x0=right?x+hubW:12+sideW,x1=right?w-12-sideW:x,mid=(x0+x1)/2,len=x1-x0;
    const flip=right?e.a!==center:e.a===center,f=flip?e.reverse:e.forward,b=flip?e.forward:e.reverse;
    const active=e.id===selected;
    const types=[...e.types].map(([k,v])=>(labels[k]||k)+' ×'+v);
    const title=types.join(', '),bus=e.types.has('AXI')||e.types.has('APB');
    s+=node(peer,right?w-12-sideW:12,y-36,sideW,72,false,active);
    s+=hit('boundary',e.id,title,box(x0+2,y-40,len-4,80,active?'#e6f2ff':'#fff',active?'#8eb6dc':'none')+
      txt(mid,y-13,e.links.length===1&&e.links[0].signals.length===1&&e.links[0].signals[0].name?.length*7.6<len-8?e.links[0].signals[0].name:types.length===1?types[0]:types.length===2?[...e.types.keys()].map(t=>labels[t]||t).join(' / '):types[0]+' +'+(types.length-1),12,active?'#134f88':'#294962',true,len-8)+
      (f?line(x0,x1,y+(b?-2:1),false,'#007469',bus):'')+
      (b?line(x0,x1,y+(f?6:1),true,'#3c5f96',bus):'')+
      txt(mid,y+26,[f?'→ '+f:'',b?'← '+b:''].filter(Boolean).join('   ')+(len>=132?' 路徑':''),12,'#3a5a74',false,len-4));
  }));
  return `<svg class="sys-art" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" text-anchor="middle" font-family="system-ui, Microsoft JhengHei, sans-serif">${box(1,1,w-2,h-2,'#fff','#d5e0e9',8)}${s}</svg>`;
}
const api={summarize,picture,singlePair};root.WIUSystemTopology=api;if(typeof module==='object')module.exports=api;
})(globalThis);
