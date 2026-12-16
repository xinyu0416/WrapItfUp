/* A reviewable alternative for congested orthogonal diagrams. Side corridors carry
   pin escapes. Disjoint net spans may reuse the same horizontal channel. */
(function(root){
  'use strict';
  const pitchX=20,pitchY=36,clear=56;
  function candidate(project,before,graph,separateBars=false){
    if(before.style.route!=='orthogonal'||
       project.workbook.layoutLocks?.length||!before.edges.length)return null;
    const p={...project,workbook:{...project.workbook,graphPositions:{},wireRoutes:{}}};
    const netAt=new Map();
    for(const e of before.edges)for(const key of [e.source,e.target]){
      if(!netAt.has(key))netAt.set(key,new Set());
      netAt.get(key).add(e.net);
    }
    const points=Object.values(before.points);
    const outerCount=side=>points.filter(pt=>pt.outerSide===side).reduce((n,pt)=>Math.max(n,pt.index+1),0);
    const outer={pitch:pitchX,start:56,left:outerCount('left'),right:outerCount('right')};
    const snapshot={...graph.snapshotScene(p,before),routes:{},placed:{},inputPositions:{},inputManualRoutes:{},
      autoSize:{topLanes:outer,extraRight:0,extraBottom:0}};
    let x=before.topBoundary.left+outer.left*pitchX+2*clear;
    const access=new Map(),blocks=[...before.placed].sort((a,b)=>a.x-b.x||a.y-b.y);
    // Stack disjoint blocks with a common origin and reserve separate
    // escape columns, so the drawing does not pay for the same body twice.
    const columns=[],bars=blocks.filter(b=>b.shape==='bar'),barIds=new Set(bars.map(b=>b.instance.id));
    for(const b of blocks.filter(b=>b.shape!=='bar')){
      const sides={};
      for(const side of ['left','right']){
        sides[side]=points.filter(pt=>pt.instance===b.instance.id&&pt.side===side&&netAt.has(pt.key)).sort((a,b)=>b.y-a.y);
      }
      let col=columns.at(-1);
      if(!col||col.origin!==b.x||col.bottom+70>b.y){
        col={origin:b.x,width:0,left:[],right:[],items:[]};columns.push(col);
      }
      col.bottom=b.y+b.height;col.width=Math.max(col.width,b.width);col.items.push(b);
      col.left.push(...sides.left);col.right.push(...sides.right);
    }
    const place=(b,x,y)=>p.workbook.graphPositions[b.instance.id]=snapshot.placed[b.instance.id]={x,y};
    for(const col of columns){
      const bx=Math.ceil(x+col.left.length*pitchX+clear);
      for(const b of col.items)place(b,bx,Math.max(128,b.y));
      for(const side of ['left','right'])col[side].forEach((pt,index)=>{
        const offset=clear+index*pitchX;
        access.set(pt.key,side==='left'?bx-offset:bx+col.width+offset);
      });
      x=bx+col.width+col.right.length*pitchX+2*clear;
      snapshot.autoSize.extraRight=col.right.length*pitchX+2*clear;
    }
    let barX=Math.ceil(separateBars?x+clear:before.topBoundary.left+outer.left*pitchX+2*clear);
    for(const b of bars){
      place(b,barX,before.topBoundary.bottom+80);
      barX+=Math.ceil(b.width+2*clear);
    }
    snapshot.inputPositions=p.workbook.graphPositions;
    p.workbook.graphAutoR99=snapshot;
    let placed=graph.create(p,{fast:true});
    for(const pt of Object.values(placed.points))if(pt.outerSide)access.set(pt.key,pt.trackX);
    const barPins=new Set();
    if(bars.length)for(const pt of Object.values(placed.points)){
      if(!barIds.has(pt.instance)||!netAt.has(pt.key))continue;
      if(pt.side!=='top')return null;
      barPins.add(pt.key);access.set(pt.key,pt.x);
    }
    // Two logical names at one physical Top input can share only its initial pad escape.
    const splitSources={};
    for(const [key,names] of netAt){
      if(names.size===1)continue;
      if(names.size!==2||!placed.points[key]?.outerSide||placed.edges.some(e=>e.target===key))return null;
      splitSources[key]=[...names][1];
    }
    const escapeX=(edge,key)=>{
      const pt=placed.points[key];
      return splitSources[key]===edge.net?pt.x+(pt.side==='right'?28:-28):access.get(key);
    };
    const ids=new Map(p.nets.map(n=>[n.name,n.id]));
    snapshot.autoSize.splitSourceIds=Object.fromEntries(Object.entries(splitSources).map(([key,name])=>[key,ids.get(name)]));
    const spans=new Map();
    for(const edge of placed.edges){
      const a=escapeX(edge,edge.source),b=escapeX(edge,edge.target);
      if(!Number.isFinite(a)||!Number.isFinite(b))return null;
      const s=spans.get(edge.net)||{name:edge.net,left:Infinity,right:-Infinity};
      s.left=Math.min(s.left,a,b);s.right=Math.max(s.right,a,b);spans.set(edge.net,s);
    }
    const bottomTracks=new Set([...barPins].flatMap(k=>[...netAt.get(k)]));
    const firstY=placed.topBoundary.bottom+clear;
    const pins=placed.edges.flatMap(e=>[e.source,e.target].map(key=>{
      const pin=placed.points[key],track=escapeX(e,key);
      return {key,net:e.net,left:Math.min(pin.x,track),right:Math.max(pin.x,track),y:pin.y};
    }));
    const planned=[...spans.values()];
    const axisY=placed.topBoundary.headerBottom+clear;
    const rows=new Map(),near=(a,b,gap)=>a.left<=b.right+gap&&a.right>=b.left-gap;
    // Prefer the nearest available row. A row may pass through gaps between
    // blocks, provided it clears pad escapes, elbows and other horizontal wires.
    const ys=new Map();
    for(const pin of pins){if(!ys.has(pin.net))ys.set(pin.net,[]);ys.get(pin.net).push(pin.y);}
    for(const s of planned.sort((a,b)=>(b.right-b.left)-(a.right-a.left)||a.left-b.left)){
      if(bottomTracks.has(s.name))continue;
      const avoid=placed.placed.filter(b=>near(s,{left:b.x,right:b.x+b.width},34))
        .map(b=>[b.y-35,b.y+b.height+35]);
      for(const pin of pins)if(pin.net!==s.name&&near(s,pin,34))avoid.push([pin.y-34,pin.y+34]);
      const locations=ys.get(s.name).sort((a,b)=>a-b),mid=locations[Math.floor(locations.length/2)];
      const wanted=Math.max(0,Math.round((mid-axisY)/pitchY));
      for(let delta=0;;delta++){
        const alternatives=delta?[wanted-delta,wanted+delta]:[wanted];
        const lane=alternatives.find(k=>k>=0&&!avoid.some(([lo,hi])=>axisY+k*pitchY>=lo&&axisY+k*pitchY<=hi)
          &&!(rows.get(k)||[]).some(used=>near(s,used,pitchY)));
        if(lane===undefined)continue;
        if(!rows.has(lane))rows.set(lane,[]);
        rows.get(lane).push(s);s.y=axisY+lane*pitchY;break;
      }
    }
    if(bars.length){
      // In the free band above the bar each vertical from the upper
      // blocks must end before a nearby bar pin begins its ascent.
      const band=planned.filter(s=>bottomTracks.has(s.name));
      const rank=new Map();
      for(const s of band)rank.set(s.name,{s,prior:new Set(),level:0});
      for(const e of placed.edges)for(const key of [e.source,e.target]){
        if(barPins.has(key)||!rank.has(e.net))continue;
        for(const k of barPins)if(Math.abs(escapeX(e,key)-access.get(k))<24)
          for(const target of netAt.get(k))if(target!==e.net)rank.get(target).prior.add(e.net);
      }
      const start=Math.max(placed.topBoundary.headerBottom+80,
        ...placed.placed.filter(b=>b.shape!=='bar').map(b=>b.y+b.height+80),
        ...pins.filter(pin=>!barPins.has(pin.key)).map(p=>p.y+64),
        ...planned.map(s=>(s.y||0)+64));
      const lanes=[];
      while(rank.size){
        const ready=[...rank.values()].filter(r=>!r.prior.size).sort((a,b)=>a.s.left-b.s.left);
        // A cycle means ordinary escape columns also intersect bar pins in
        // the reverse order. Retry once in a separate horizontal band.
        if(!ready.length)return separateBars?null:candidate(project,before,graph,true);
        for(const {s,level} of ready){
          let k=level;
          while(lanes[k]?.some(t=>near(s,t,40)))k++;
          (lanes[k]||=[]).push(s);s.y=start+k*pitchY;rank.delete(s.name);
          for(const r of rank.values())if(r.prior.delete(s.name))r.level=Math.max(r.level,k+1);
        }
      }
      for(const b of bars)place(b,snapshot.placed[b.instance.id].x,start+lanes.length*pitchY+60);
      placed=graph.create(p,{fast:true});
    }
    const fallback=()=>{
      const ends=[];
      for(const s of planned.sort((a,b)=>a.left-b.left||a.right-b.right)){
        let lane=ends.findIndex(end=>s.left-end>pitchY);
        if(lane<0)lane=ends.length;
        ends[lane]=s.right;s.y=firstY+lane*pitchY;
      }
    };
    const build=()=>{
      snapshot.autoSize={...snapshot.autoSize,extraBottom:Math.max(0,Math.max(...planned.map(s=>s.y))+clear-placed.topBoundary.bottom)};
      for(const edge of placed.edges){
        const a=placed.points[edge.source],b=placed.points[edge.target],ax=escapeX(edge,edge.source),bx=escapeX(edge,edge.target),y=spans.get(edge.net).y;
        const pts=[{x:a.x,y:a.y},{x:ax,y:a.y},{x:ax,y},{x:bx,y},{x:bx,y:b.y},{x:b.x,y:b.y}];
        snapshot.routes[edge.routeKey]={source:edge.source,target:edge.target,points:pts.filter((v,i)=>!i||v.x!==pts[i-1].x||v.y!==pts[i-1].y).map(p=>[p.x,p.y]),manual:false};
      }
      return {project:p,scene:graph.create(p,{full:true})};
    };
    const compact=build(),q=compact.scene.routeQualityR98?.summary,c=compact.scene.crossingSummary;
    if(q&&!q.finalInvalid&&!q.parallelSpacing?.count&&!c.unresolved&&!c.overlaps)return compact;
    if(bars.length)return compact;
    fallback();
    return build();
  }
  const api={candidate};root.WIUChannelLayout=api;if(typeof module==='object')module.exports=api;
})(globalThis);
