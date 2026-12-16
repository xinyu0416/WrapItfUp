/* Read-only two-owner wiring projection. Electrical edits use graph-wiring.plan. */
(function(root){'use strict';
 const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
 const C=dep('WIUCore','assembly-core'),R=dep('WIUNetReview','net-review-r132'),G=dep('WIUGraphWiring','graph-wiring');
 const TOP='@top',PAGE=64,owner=e=>e.top?TOP:e.instance;
 const intersects=(a,b)=>!a||!b||Math.max(a[0],b[0])<=Math.min(a[1],b[1]);
 function objects(p){return [{id:TOP,name:p.top,label:'Top 對外介面 · '+p.top,top:true},...p.instances.map(i=>({id:i.id,name:i.name,label:i.name+' · '+i.module,module:i.module}))];}
 function selection(p,value={}){const available=objects(p),valid=id=>available.some(o=>o.id===id);const left=valid(value.left)?value.left:TOP;const right=valid(value.right)&&value.right!==left?value.right:available.find(o=>o.id!==left)?.id||'';return {left,right};}
 function create(p,index=R.index(p)){
  const effective=C.projectView(p),netMap=new Map(effective.nets.map(n=>[n.name,n]));
  const parameters=Array.isArray(effective.parameters)?effective.parameters:Object.entries(effective.parameters||{}).map(([name,value])=>({name,value}));
  const context=C.resolveParameters({parameters},{}).context,byNet=new Map(),aliases=new Map(),ambiguous=new Set();
  const directRefs=expr=>{if(netMap.has(expr))return [{name:expr,bits:null}];if(!expr)return [];try{const ast=C.parseExpression(C.expandDefines(expr,p));const direct=n=>['ref','select','literal'].includes(n.kind)||(['concat','repeat'].includes(n.kind)&&n.parts.every(direct));if(!direct(ast))return [];return C.expressionInfo(ast,netMap,context).refs.map(r=>({name:r.name,bits:[r.low,r.high]}));}catch{return [];}};
  for(const e of index.ends)for(const ref of directRefs(e.top?e.net.name:e.expr)){
   if(!byNet.has(ref.name))byNet.set(ref.name,{drivers:[],loads:[]});const n=byNet.get(ref.name),entry={e,bits:ref.bits};
   if(e.role!=='sink')n.drivers.push(entry);if(e.role!=='source')n.loads.push(entry);
  }
  for(const a of effective.assigns){const source=netMap.get(a.expr.trim()),dest=netMap.get(a.target.trim());if(!source||!dest||String(source.range||'').trim()!==String(dest.range||'').trim())continue;if(aliases.has(dest.name))ambiguous.add(dest.name);aliases.set(dest.name,source.name);}
  function between(left,right){
   const owners=new Set([left,right]),seen=new Set(),links=[];
   for(const net of effective.nets){const loads=byNet.get(net.name)?.loads;if(!loads?.length)continue;let source=net.name;const visited=new Set();
    while(!visited.has(source)){
     visited.add(source);
     for(const driver of byNet.get(source)?.drivers||[])for(const load of loads){
      const from=driver.e,to=load.e;if(from.key===to.key||(!owners.has(owner(from))&&!owners.has(owner(to)))||!intersects(driver.bits,load.bits))continue;
      const duplex=from.role==='inout'&&to.role==='inout',pair=duplex?[from.key,to.key].sort():[from.key,to.key],key=JSON.stringify([net.name,...pair]);
      if(seen.has(key))continue;seen.add(key);links.push({key,net:net.name,from,to,duplex,alias:source!==net.name});
     }
     if(!aliases.has(source)||ambiguous.has(source))break;source=aliases.get(source);
    }
   }
   const local=links.filter(e=>(owner(e.from)===left&&owner(e.to)===right)||(owner(e.from)===right&&owner(e.to)===left));
   const localKeys=new Set(local.map(e=>e.key));
   const peers=new Map(index.ends.filter(e=>owners.has(owner(e))).map(e=>[e.key,[]]));
   for(const link of links){for(const e of [link.from,link.to])if(peers.has(e.key)){const other=e===link.from?link.to:link.from;peers.get(e.key).push({other,net:link.net,local:localKeys.has(link.key)});}}
   const stats=e=>{const entries=peers.get(e.key)||[],unique=rows=>[...new Map(rows.map(r=>[r.other.key+'|'+r.net,r])).values()];const external=unique(entries.filter(r=>!r.local));const assigned=index.peers(e.key).filter(r=>r.assign);return {local:unique(entries.filter(r=>r.local)),external,assigned};};
   return {left:index.ends.filter(e=>owner(e)===left),right:index.ends.filter(e=>owner(e)===right),links:local,stats};
  }
  return {ends:index.ends,byKey:index.byKey,objects:objects(p),between};
 }
 // Never hide every pin on a new connection.
 function localPins(pair){
  if(!pair.links.length)return {left:pair.left,right:pair.right,hidden:0};
  const keys=new Set();
  for(const {from,to} of pair.links){keys.add(from.key);keys.add(to.key);}
  const left=pair.left.filter(e=>keys.has(e.key)),right=pair.right.filter(e=>keys.has(e.key));
  return {left,right,hidden:pair.left.length+pair.right.length-left.length-right.length};
 }
 // Use an existing group filter only if it keeps every link between these two objects.
 function commonGroup(pair,side){
  const pins=pair[side].filter(e=>pair.stats(e).local.length);
  const g=pins[0]?.group;
  return g&&g!=='—'&&pins.every(e=>e.group===g)&&pair[side].some(e=>e.group!==g)?g:'';
 }
 function rows(ends,filter={},start,limit=PAGE){
  const query=String(filter.query||'').trim().toLowerCase();
  const matches=ends.filter(e=>(!query||[e.pin,e.group,e.expr,e.range].some(s=>String(s||'').toLowerCase().includes(query)))&&(!filter.group||e.group===filter.group)&&(!filter.unbound||(e.top?true:e.expr==null))&&(!filter.compatible||!start||!G.compatibility(start,e)));
  const pages=Math.max(1,Math.ceil(matches.length/limit)),page=Math.max(0,Math.min(pages-1,Math.floor(Number(filter.page)||0)));
  return {total:matches.length,pages,page,items:matches.slice(page*limit,(page+1)*limit)};
 }

 // Diagram geometry is a local projection. The owner's side, order, groups and spacer
 // rows come from the same workbook used by the full drawing, never from direction.
 const W=dep('WIUWorkbook','workbook'),WG=dep('WIUWireGeometry','wire-geometry');
 const wide=s=>Array.from(String(s||'')).reduce((n,c)=>n+(c.codePointAt(0)>255?15:9),0);
 function block(p,id,items){
  const top=id===TOP,inst=top?null:p.instances.find(i=>i.id===id);
  const mod=top?W.moduleOf(p,'top'):p.modules.find(m=>m.name===inst?.module);
  const cfg=top?{}:p.workbook.instanceLayouts?.[id]||{},bar=cfg.shape==='bar';
  const name=top?p.top:inst?.name||id,params=Object.entries(inst?.parameters||{});
  const description=top?'Top 對外接腳':(inst?.module||'')+(params.length?' · 覆寫 '+params.map(([k,v])=>k+'='+v).join(', '):mod?.parameters?.length?' · 使用預設值':'');
  const pins=[],map=new Map(items.map(e=>[e.pin,e])),d=!mod?null:top?W.makeDiagram(p,mod.id):dep('WIUGraphLayout','graph-layout').instanceDiagram(p,inst,mod);
  const widths={left:0,right:0},lengths={left:0,right:0,top:0,bottom:0};
  for(const col of ['left','right']){
   let gap=0,group='';
   for(const s of d?.signals[col]||[]){
    if(!s.name?.trim()){gap++;continue;}
    const e=map.get(s.name);if(!e)continue;
    const side=bar?(cfg.pinSides?.[e.port.id]==='bottom'?'bottom':'top'):col;
    const clock=s.waveType==='clock',bits=e.width===1?'':e.width===null?'?':String(e.width);
    const label=group!==e.group&&e.group!=='—'?e.group:'';group=e.group;
    const w=Math.min(302,Math.max(127,wide(s.name)+wide(bits)+49+(clock?24:0),wide(label)+34));
    widths[col]=Math.max(widths[col],w);
    if(!bar)lengths[side]+=gap*.5;
    pins.push({e,side,clock,bits,heading:bar&&group!=='—'?group:label,row:lengths[side]++,labelWidth:w});gap=0;
   }
  }
  const width=bar?Math.max(580,Math.max(lengths.top,lengths.bottom)*Math.max(156,...pins.map(t=>t.labelWidth))+36)
   :Math.max(250,widths.left+widths.right+22,Math.min(495,wide(name)+44));
  return {id,name,description,pins,widths,lengths,top,bar,width};
 }
 function diagram(p,pair,selection,filters={}){
  const nodes=['left','right'].map(side=>block(p,selection[side],filters[side]||pair[side]));
  const outer=nodes.find(b=>b.top),children=nodes.filter(n=>!n.top),bars=nodes.filter(n=>n.bar),boxes=children.filter(n=>!n.bar);
  // Make room for readable names in a focused two-group review. Pad sides,
  // relative order, and the routing rules stay the same.
  const groupReview=!outer&&!bars.length&&nodes.every((b,i)=>b.pins.length<=12&&
    selection[i?'rightFilter':'leftFilter']?.group);
  if(groupReview)for(const b of boxes)b.width=Math.ceil(b.width*1.5);
  const at=new Map();
  for(const n of nodes)for(const t of n.pins){
   // Zone 0/2 = left/right gutter; zone 1 = central aisle.
   t.zone=n.bar?-1:n.top||boxes.length===1?(t.side==='left'?0:2):boxes.indexOf(n)+(t.side==='right'?1:0);
   at.set(t.e.key,t);
  }
  const links=pair.links.filter(l=>at.has(l.from.key)&&at.has(l.to.key));
  // Same-corridor lines take a short direct path; other links use separate
  // wraparound lanes below the blocks. Assign lanes once, independently of focus.
  const stagger=links.some(l=>{const a=at.get(l.from.key),b=at.get(l.to.key);return a.zone===b.zone&&a.zone>=0&&a.row!==b.row;});
  const pitch=stagger?76:56;
  const tracks=[[],[],[]],horizontal=[0,0,0];
  function allocate(zone,a,b,net){
   const lo=Math.min(a,b),hi=Math.max(a,b),lanes=tracks[zone];
   let index=lanes.findIndex(lane=>lane.every(r=>r.net===net||lo>r.hi+1||hi+1<r.lo));
   if(index<0){index=lanes.length;lanes.push([]);}lanes[index].push({lo,hi,net});return index;
  }
  for(const [i,b] of nodes.entries()){
   for(const t of b.pins)if(!b.bar)t.y=147+pitch*t.row+(stagger&&i?38:0);
   b.height=b.bar?174:Math.max(162,...b.pins.map(t=>t.y-33));
  }
  const plans=links.map(link=>{
   const a=at.get(link.from.key),b=at.get(link.to.key);
   if(a.zone>=0&&a.zone===b.zone){
    return {link,a,b,same:true,lane:a.y===b.y?null:allocate(a.zone,a.row,b.row,link.net)};
   }
   const lane=t=>t.zone<0?null:allocate(t.zone,t.row,Infinity,link.net);
   const barEnd=[a,b].find(t=>t.zone<0),band=bars.length===2?1:barEnd?.side==='bottom'?2:1;
   return {link,a,b,l:lane(a),r:lane(b),band,track:horizontal[band]++};
  });
  const gutters=tracks.map((lanes,i)=>Math.max(i===1?225:92,84+lanes.length*23));
  if(bars.length===2)gutters[0]=Math.max(gutters[0],78+23*plans.length);
  const x0=outer?outer.widths.left+18:18,x1=x0+gutters[0],x2=x1+boxes.reduce((s,b)=>s+b.width,0)+(boxes.length===2?gutters[1]:0);
  const boardWidth=Math.max(x2-x1,...bars.map(n=>n.width)),right=x1+boardWidth+gutters[2];
  const centers=[x0+gutters[0]/2,x1+(boxes[0]?.width||0)+gutters[1]/2,right-gutters[2]/2];
  const laneX=(zone,i)=>centers[zone]+(i-(tracks[zone].length-1)/2)*23;
  const base=Math.max(230,...nodes.filter(n=>!n.bar).map(b=>b.height+74)),sep=horizontal[1]*38;
  const betweenBars=bars.length===2?68+sep:0;
  const barTop=(bars.length===2?85:base)+52+sep,barBottom=barTop+bars.length*174+betweenBars;
  const bottom=bars.length?barBottom+52+(bars.length===2?sep:horizontal[2]*38):base+34+sep;
  for(const b of nodes){
   if(b.top){b.x=x0;b.y=13;b.width=right-x0;b.height=bottom-13;}
   else if(b.bar){b.x=x1;b.y=barTop+bars.indexOf(b)*(174+betweenBars);b.width=boardWidth;}
   else{b.x=boxes.indexOf(b)?x1+boxes[0].width+gutters[1]:x1+(boxes.length===1?(boardWidth-b.width)/2:0);b.y=73;}
   for(const t of b.pins){
    t.x=b.x+(t.side==='left'?0:b.width);
    if(b.bar){
     t.x=b.x+Math.round((t.row+.5)*b.width/b.lengths[t.side]);
     t.y=b.y+(t.side==='top'?0:b.height);
    }
    t.toward=(b.top?1:-1)*(t.side==='left'?1:-1);
   }
  }
  const edges=plans.map(({link,a,b,same,lane,l,r,band,track})=>{
   const coords=[[a.x,a.y]],add=(x,y)=>coords.push([x,y]);
   if(same){
    if(lane!==null){const x=laneX(a.zone,lane);add(x,a.y);add(x,b.y);}
   }else{
    const y=(band===2?barBottom:base)+34+track*38;
    if(bars.length===2){
     const middle=barTop+174+34+track*38,outerLane=x0+38+track*23;
     const first=nodes[0].pins.includes(a)?a:b,second=first===a?b:a;
     const oneY=first.side==='top'?barTop-35-track*38:middle,otherY=second.side==='top'?middle:barBottom+35+track*38;
     const ay=a===first?oneY:otherY,by=a===first?otherY:oneY;
     add(a.x,ay);if(ay!==by){add(outerLane,ay);add(outerLane,by);}add(b.x,by);
    }else{
     for(const [pin,i] of [[a,l],[b,r]]){
      if(pin.zone<0){add(pin.x,y);continue;}
      const x=laneX(pin.zone,i);if(pin===a){add(x,pin.y);add(x,y);}else{add(x,y);add(x,pin.y);}
     }
    }
   }
   add(b.x,b.y);
   const points=WG.cleanSegments(coords.slice(1).map((xy,i)=>[...coords[i],...xy]));
   return {link,source:link.from.key,target:link.to.key,net:link.net,weight:link.from.width>1?2.6:1.7,points};
  });
  // Bound the shared crossing solver's work on pathological fan-outs. Always draw
  // all visible electrical links, and explicitly signal deferred bridge checks.
  const dense=edges.reduce((n,e)=>n+e.points.length,0)>300;
  const geo=dense?null:WG.analyze(edges,at,children);
  for(const [i,e] of edges.entries())e.path=geo?.renderPaths[i]||[e.points[0].slice(0,2),...e.points.map(s=>s.slice(2))];
  return {groupReview:!!groupReview,width:right+18+(outer?.widths.right||0),height:bottom+16,nodes,at,edges,dense,summary:geo?.summary,marks:geo?.marks||[],outer};
 }
 const api={TOP,PAGE,owner,objects,selection,create,commonGroup,localPins,rows,diagram};root.WIUPairWiring=api;if(typeof module==='object')module.exports=api;
})(globalThis);
