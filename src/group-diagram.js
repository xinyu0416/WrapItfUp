/* Group is a compact detail level of the Top drawing. Shared ordering and routing,
 * original electrical endpoints, and view-only visibility/labels stay separate. */
(function(root){'use strict';
  const tr=(zh,en)=>/^en/i.test(root.document?.documentElement?.lang||'')?en:zh;
  const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
  const core=dep('WIUCore','assembly-core'),Top=dep('WIUTopScene','graph-scene'),Fast=dep('WIUFastRouting','routing-fast-r130'),WG=dep('WIUWireGeometry','wire-geometry'),Spacing=dep('WIURoutingSpacingR98','routing-spacing-r98'),Quality=dep('WIURoutingQualityR98','routing-quality-r98'),Corner=dep('WIUCornerUntangleR100','corner-untangle-r100');
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const intersects=(a,b)=>!a||!b||Math.max(a[0],b[0])<=Math.min(a[1],b[1]);
  const palette=['#176d70','#465d9c','#9b5732','#685193','#3c7154','#95546e'];
  const colorFor=name=>palette[Array.from(name).reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0)%palette.length];
  const textWidth=(text,size=16)=>Array.from(String(text)).reduce((n,c)=>n+size*(c.codePointAt(0)>255?1:.62),0);
  const segments=points=>points.slice(1).map((b,i)=>[points[i].x,points[i].y,b.x,b.y]);
  const overlap=(a,b,p=0)=>a.x<b.x+b.width+p&&a.x+a.width>b.x-p&&a.y<b.y+b.height+p&&a.y+a.height>b.y-p;
  const box=(label)=>({x:label.x-label.width/2,y:label.y-label.height/2,width:label.width,height:label.height});
  const Compact=dep('WIUGroupCompact','group-compact');
  const Bindings=dep('WIUDiagramBindings','diagram-bindings');
  const cache=new WeakMap();
  function model(project, index) {
    const layout=project.readOnlyDiagram&&index.viewLayout||Top.create(project,{layoutOnly:true});
    const pairs = new Map(), signatures = new Map();
    const groups = new Map();
    const nodes = new Map();
    const audit=Bindings.inspect(project,index);
    const {nets:netByName,context}=audit;
    for (const e of index.ends) {
      const unnamed = !e.group || e.group === '—';
      const owner = e.top ? ['top'] : ['instance', e.instance];
      const point=layout.points[e.key];if(!point)continue;
      // Display names are not identities. Opposite sides and distinct group IDs
      // must remain separate even when their text matches.
      const side=point.outerSide||point.side;
      const key=unnamed?JSON.stringify([...owner,'@ungrouped',side,null]):JSON.stringify([...owner,point.group||point.side,e.group]);
      if (!groups.has(key)) groups.set(key, {key, owner: JSON.stringify(owner), instance: e.instanceName, name: unnamed?tr('未分組','Ungrouped'):e.group, unnamed, side, members:[], legacyKey:unnamed?key:JSON.stringify([...owner,e.group])});
      groups.get(key).members.push({key:e.key, pin:e.pin, direction:e.direction, role:e.role, range:e.range, expr:e.top?e.net.name:e.expr});
      nodes.set(e.key, groups.get(key));
    }
    // Snapshot the intended group pairs from the electrical paths, independently
    // of which ones can be projected and routed in a particular view.
    audit.interfaces=new Map();
    for(const r of audit.paths){
      const a=nodes.get(r.from.key),b=nodes.get(r.to.key);
      if(!a||!b){
        audit.problems.add(r.from.detail.instanceName+'.'+r.from.detail.pin+' → '+r.to.detail.instanceName+'.'+r.to.detail.pin+' · '+r.net+tr(' 缺少圖面接腳',' missing drawing endpoint'));
        continue;
      }
      r.interfaceId=r.logic?JSON.stringify(['logic',a.key,b.key,r.to.key,r.expression]):JSON.stringify([a.key,b.key].sort());
      audit.interfaces.set(r.interfaceId,[a.owner,b.owner]);
    }
    function connect({from,to,net:name,duplex,logic,expression,interfaceId:key},pathId) {
      const a = nodes.get(from.key), b = nodes.get(to.key);
      if (!key)return;
      if (!pairs.has(key)) pairs.set(key, {key, a, b, forward:false, reverse:false, nets:new Set(), members:[]});
      const edge = pairs.get(key);
      if(logic){edge.logic=true;edge.expression=expression;}
      if (duplex || edge.a === a) edge.forward = true;
      if (duplex || (edge.b === a && edge.a !== a)) edge.reverse = true;
      edge.nets.add(name);
      // Sharing requires exactly the same source pin(s), net(s) and driven
      // bit intervals. Labels, widths and clock styling alone prove nothing.
      if(!signatures.has(key))signatures.set(key,new Set());
      const span=from.bits&&to.bits?[Math.max(from.bits[0],to.bits[0]),Math.min(from.bits[1],to.bits[1])]:from.bits||to.bits;
      signatures.get(key).add(JSON.stringify([from.key,name,span]));
      let slice;
      if(span){
        let asc=false;
        try { const r=core.parseRange(netByName.get(name)?.range,context);asc=r.msb<r.lsb; } catch {}
        slice='['+(span[0]===span[1]?span[0]:asc?span.join(':'):span[1]+':'+span[0])+']';
      }
      let member=edge.members.find(m=>m.from.key===from.key&&m.to.key===to.key&&m.net===name&&m.span===slice);
      if(!member){
        member={from:from.detail,to:to.detail,net:name,...(span?{span:slice,bitCount:span[1]-span[0]+1}:{}),
          ...(logic?{logic:true,expression}:{}),bindingIds:[from.i,to.i].filter(i=>i!==null),pathIds:[]};
        edge.members.push(member);
      }
      member.pathIds.push(pathId);
    }
    audit.paths.forEach(connect);
    const edges = [...pairs.values()];
    for(const edge of edges)if(!edge.logic&&edge.forward&&!edge.reverse&&edge.members.every(m=>m.from.role==='source'&&m.to.role==='sink')){
      edge.sourceBundle=JSON.stringify(['source',edge.a.key,[...signatures.get(edge.key)].sort()]);
    }
    const active = new Set(edges.flatMap(e => [e.a.key,e.b.key]));
    const visibleGroups = [...groups.values()].filter(g=>active.has(g.key));
    const owners=layout.placed.map(b=>({key:JSON.stringify(['instance',b.instance.id]),name:b.instance.name,instanceId:b.instance.id,module:b.module.name,shape:b.shape||'box'}));
    const topGroups=[...groups.values()].filter(g=>g.owner===JSON.stringify(['top']));
    const title=dep('WIUArchitectureActions','architecture-actions')?.drawingTitle?.(project)??project.top;
    return {title, groups:visibleGroups, topGroups, edges, nodes:owners, layout,audit};
  }


  // Independent source-to-load paths may meet a second time, making a
  // misleading loop. Keep only the last contact before each destination,
  // reusing an existing source path. This can only remove occupied tracks.
  function joinBranches(scene){
    const trees=new Map(),ctx=Quality.contextFor(scene);
    for(const edge of scene.edges){
      if(!edge.sharedFanout)continue;
      const tree=trees.get(edge.net)||[];
      const path=Quality.ptsOf(edge);
      let joined=path;
      for(let i=path.length-2;i>0;i--){
        const axis=path[i].x===path[i+1].x?'y':'x',cross=axis==='x'?'y':'x';
        let remaining=Infinity;
        for(const prior of tree)for(let k=0;k<prior.length-1;k++){
          const a=prior[k],b=prior[k+1];
          if(a[axis]!==b[axis])continue;
          const tap={...path[i],[axis]:a[axis]};
          if((tap[cross]-a[cross])*(tap[cross]-b[cross])>0||
             (tap[axis]-path[i][axis])*(tap[axis]-path[i+1][axis])>0)continue;
          const distance=Math.abs(tap[axis]-path[i+1][axis]);
          if(distance>=remaining)continue;
          const candidate=Quality.clean([...prior.slice(0,k+1),tap,...path.slice(i+1)]);
          if(Quality.valid(candidate,edge,scene,ctx)){joined=candidate;remaining=distance;}
        }
        if(joined!==path)break;
      }
      if(joined!==path)edge.points=segments(joined);
      tree.push(joined);trees.set(edge.net,tree);
    }
  }
  // Two branches taking an identical turn have only two directions there.
  // Paint a dot only where a third leg actually departs from the trunk.
  function isJunction(mark,segments){
    const {x,y,net}=mark,eps=.001;
    const directions=new Set();
    for(const s of segments){
      if(s.net!==net||s.box.l>x+eps||s.box.r<x-eps||s.box.t>y+eps||s.box.b<y-eps)continue;
      if(s.box.l<x-eps)directions.add('left');
      if(s.box.r>x+eps)directions.add('right');
      if(s.box.t<y-eps)directions.add('up');
      if(s.box.b>y+eps)directions.add('down');
    }
    return directions.size>=3;
  }
  function scene(data,hidden=new Set(),state={}){
    const cacheKey=JSON.stringify([[...hidden].sort(),state.labels||{},state.compactNodes||{},state.compactSpacing||1,!!state.showWireLabels]);
    let memo=cache.get(data);if(memo?.key===cacheKey)return memo.scene;
    const layout=Compact.project(data,state),boundary=layout.boundary,nodes=layout.nodes;
    const visible=data.edges.filter(e=>![e.a,e.b].some(g=>hidden.has(g.key)||hidden.has(g.legacyKey)));
    const groups=data.groups.filter(g=>!hidden.has(g.key)&&!hidden.has(g.legacyKey));
    const allPorts=layout.ports,byEndpoint=new Map(),warnings=[];
    const fast=visible.length>36||nodes.length>15;const visibleKeys=new Set(visible.map(e=>e.key)),groupKeys=new Set(groups.map(g=>g.key));
    const ports=[];
    for(const port of allPorts){
      if(!groupKeys.has(port.key))continue;
      const bundleKeys=port.bundleKeys.filter(key=>visibleKeys.has(key));
      if(!bundleKeys.length)continue;
      const attachment={...port,bundleKeys,bundleKey:bundleKeys[0]};
      ports.push(attachment);
      for(const key of bundleKeys)byEndpoint.set(port.key+'::'+key,attachment);
    }
    const points=Object.fromEntries(ports.map(p=>[p.endpointKey,{...p,key:p.endpointKey}]));
    const limits={minX:boundary.left+30,maxX:boundary.right-30,minY:boundary.headerBottom+30,maxY:boundary.bottom-30};
    const router=Fast.router(nodes,limits),routed=[],edges=[];
    const ranked=visible.map(e=>({e,a:byEndpoint.get(e.a.key+'::'+e.key),b:byEndpoint.get(e.b.key+'::'+e.key)})).filter(e=>e.a&&e.b)
      .sort((a,b)=>Number(b.a.bundleKeys.length>1)-Number(a.a.bundleKeys.length>1)||Math.abs(a.a.x-a.b.x)+Math.abs(a.a.y-a.b.y)-Math.abs(b.a.x-b.b.x)-Math.abs(b.a.y-b.b.y)||a.e.key.localeCompare(b.e.key));
    for(const [serial,{e,a,b}]of ranked.entries()){
      const geometry={sharedFanout:a.bundleKeys.length>1,net:a.bundleKeys.length>1?a.endpointKey:e.key,routeKey:e.key,source:a.endpointKey,target:b.endpointKey,color:colorFor(e.a.name),weight:2.3};
      const accepted=fast?undefined:path=>routed.every(other=>Spacing.scan({points,edges:[other,{...geometry,points:segments(path)}]},{limit:0}).count===0);
      let path=router.route(a,b,geometry.net,serial,accepted);
      for(let trial=1;!path&&trial<=(fast?2:12);trial++){path=router.route({...a,escapeLength:40+32*(trial%4)},{...b,escapeLength:40+32*Math.floor(trial/4)},geometry.net,serial+trial,accepted);}
      if(!path){path=router.route(a,b,geometry.net,serial);if(!path)warnings.push({kind:'route',key:e.key});}
      if(!path){
        // Never draw a fictitious path through a block. The endpoint pair remains
        // in the issue list and can be inspected even when space is insufficient.
        edges.push({...e,...geometry,points:[],blocked:true});continue;
      }
      routed.push({...geometry,points:segments(path)});edges.push({...e,...geometry,points:path});
    }
    // The same Top quality pass applies its 28-unit escape/moat and painted
    // horizontal/vertical spacing rules. Bound interactive work in time as well
    // as route count; diagnostics remain visible if available space is too small.
    const routingScene={placed:nodes,points,edges:routed,items:[],topBoundary:{...boundary,lanes:null},canvasBounds:{height:layout.height}};
    const deadline=root.WIURoutingDeadline;root.WIURoutingDeadline=Math.min(deadline||Infinity,Date.now()+(fast?50:180));
    try{if(visible.length<130){Quality.improve(routingScene,{limit:fast?8:48});Quality.repairSpacing(routingScene,{passes:fast?1:3,maxRoutes:fast?12:48});
      Corner.repairs(routingScene,{maxFixes:fast?2:6});}}finally{root.WIURoutingDeadline=deadline;}
    if(routed.length>1&&routed.length<=320)dep('WIUTrackAllocator','route-tracks')?.distribute(routingScene,Quality);
    joinBranches(routingScene);
    // Route identity remains per destination even when branches share ink.
    const indices=new Map(routed.map((r,i)=>[r.routeKey,i]));
    for(const edge of edges){const r=routed[indices.get(edge.routeKey)];if(r)edge.points=Quality.ptsOf(r);}
    const geometry=WG.analyze(routed,new Map(Object.entries(points)),nodes);
    const spacing=Spacing.scan({edges:routed,points});
    for(const issue of spacing.issues)warnings.push({kind:'spacing',key:routed[issue.edgeA].routeKey});
    warnings.push(...geometry.issues.map(i=>({...i,kind:'crossing',key:routed[i.edgeIndices?.[0]]?.routeKey})));
    const stroke=WG.paintedStrokeIndex(geometry.renderPaths,routed),labels=[];
    const labelFree=(label,edge)=>{
      const r=box(label);return r.x>boundary.left+12&&r.x+r.width<boundary.right-12&&r.y>boundary.headerBottom+8&&r.y+r.height<boundary.bottom-8
        &&!nodes.some(n=>overlap(r,n,10))&&!labels.some(l=>overlap(r,box(l),8))
        &&!stroke({l:r.x-4,r:r.x+r.width+4,t:r.y-4,b:r.y+r.height+4});
    };
    for(const edge of edges){
      if(!edge.points.length)continue;
      edge.renderPoints=geometry.renderPaths[indices.get(edge.routeKey)];
      const name=edge.logic?tr('邏輯 · ','Logic · ')+edge.members[0].to.pin:edge.a.name===edge.b.name?edge.a.name:edge.a.name+' / '+edge.b.name;
      const base={text:name,width:textWidth(name)+14,height:26};let label=null;
      if(!edge.logic&&!state.showWireLabels&&!state.labels?.[edge.key])continue;
      const saved=state.labels?.[edge.key];
      if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)){const candidate={...base,...saved};if(labelFree(candidate,edge))label=candidate;else warnings.push({kind:'label',key:edge.key});}
      const segs=segments(edge.points).sort((a,b)=>Math.hypot(b[2]-b[0],b[3]-b[1])-Math.hypot(a[2]-a[0],a[3]-a[1]));
      for(const [x1,y1,x2,y2]of segs){if(label)break;const horizontal=y1===y2;
        for(const f of [.5,.3,.7]){if(label)break;for(const gap of [24,-24,44,-44]){
          const candidate={...base,x:x1+(x2-x1)*f+(horizontal?0:(gap<0?-1:1)*(base.width/2+Math.abs(gap))),y:y1+(y2-y1)*f+(horizontal?gap:0)};
          if(labelFree(candidate,edge)){label=candidate;break;}
        }}
      }
      if(label){edge.label=label;labels.push(label);}else if(saved)warnings.push({kind:'label',key:edge.key});
    }
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)if(overlap(nodes[i],nodes[j]))warnings.push({kind:'overlap',keys:[nodes[i].key,nodes[j].key]});
    const branchSegments=new Map();
    for(const segment of geometry.segments)if(routed[segment.edgeIndex].sharedFanout){
      if(!branchSegments.has(segment.net))branchSegments.set(segment.net,[]);
      branchSegments.get(segment.net).push(segment);
    }
    const junctions=geometry.marks.filter(m=>m.kind==='junction'&&isJunction(m,branchSegments.get(m.net)||[]));
    const result={nodes,ports,groups,edges,warnings,junctions,topBoundary:{...boundary},bridgePlan:geometry.marks.filter(m=>m.kind==='bridge'),crossingSummary:{...geometry.summary,junctions:junctions.length},spacing,viewBox:{x:0,y:0,width:layout.width,height:layout.height}};
    cache.set(data,{key:cacheKey,scene:result});return result;
  }
  function arrow(point,neighbor,color){
    const dx=point.x-neighbor.x,dy=point.y-neighbor.y,total=Math.hypot(dx,dy)||1,ux=dx/total,uy=dy/total;
    return `<path d="M${point.x} ${point.y}L${point.x-ux*10-uy*4.5} ${point.y-uy*10+ux*4.5}L${point.x-ux*10+uy*4.5} ${point.y-uy*10-ux*4.5}Z" fill="${color}"/>`;
  }
  function draw(data,hidden=new Set(),state={},options={}){
    const geometry=scene(data,hidden,state),{nodes,ports,edges,topBoundary:b,viewBox:{x,y,width,height}}=geometry;
    const interactive=!!options.interactive,selection=options.selection||{},selected=(kind,key)=>selection.kind===kind&&selection.key===key;
    const output=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}" role="img" aria-label="${escape(data.title)} ${tr('分組接線圖','Grouped connections')}" font-family="Arial, Microsoft JhengHei, sans-serif"><title>${escape(data.title)} · ${tr('分組接線圖','Grouped connections')}</title><rect width="${width}" height="${height}" fill="white"/><rect data-top-boundary="" x="${b.left}" y="18" width="${b.right-b.left}" height="${b.bottom-18}" fill="white" stroke="#354b58" stroke-width="1.7"/><rect x="${b.left}" y="18" width="${b.right-b.left}" height="${b.headerBottom-18}" fill="#f0ecf4"/><text x="${b.left+20}" y="43" fill="#243b43" font-size="20" font-weight="700"${interactive?' data-arch-title=""':''}>${escape(data.title||(interactive?tr("未命名","Untitled"):""))}</text>`];
    for(const node of nodes){const active=selected('node',node.key);
      output.push(`<g${interactive?' data-arch-node="'+escape(node.key)+'" tabindex="0" role="button" aria-label="'+escape(tr('移動方塊 ','Move block ')+node.name)+'"':''}><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" fill="${active?'#edf7f5':'#fff'}" stroke="${active?'#087f78':'#354b58'}" stroke-width="${active?2.5:1.4}"/><rect x="${node.x}" y="${node.y+(node.headerOffset||0)}" width="${node.width}" height="54" fill="#f0ecf4"/><text x="${node.x+16}" y="${node.y+(node.headerOffset||0)+20}" font-size="17" font-weight="600" fill="#243b43">${escape(node.module)}</text><text x="${node.x+16}" y="${node.y+(node.headerOffset||0)+41}" font-size="12" fill="#52656c">${escape(node.name)}</text></g>`);
    }
    for(const edge of edges){if(!edge.points.length)continue;
      const path=(edge.renderPoints||edge.points.map(p=>[p.x,p.y])).map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(''),active=selected('edge',edge.key)||selected('label',edge.key)||selection.contact===edge.source;
      output.push(`<g${interactive?' data-arch-edge="'+escape(edge.key)+'"':''}><title>${escape(edge.a.instance+' / '+edge.a.name+(edge.forward&&edge.reverse?' ↔ ':edge.forward?' → ':' ← ')+edge.b.instance+' / '+edge.b.name+' · '+edge.nets.size+tr(' 條線',' wires'))}</title>`);
      if(interactive)output.push(`<path d="${path}" fill="none" stroke="transparent" stroke-width="16" pointer-events="stroke"/>`);
      output.push(`<path d="${path}" fill="none" stroke="${edge.color}" stroke-width="${active?3.4:2.3}" stroke-linejoin="round"${edge.logic?' stroke-dasharray="9 4 2 4"':''}${interactive?' data-group-wire="'+(active?'selected':'normal')+'"':''} pointer-events="none"/>`);
      if(edge.forward)output.push(arrow(edge.points.at(-1),edge.points.at(-2),edge.color));if(edge.reverse)output.push(arrow(edge.points[0],edge.points[1],edge.color));output.push('</g>');
    }
    for(const j of geometry.junctions){
      if(interactive)output.push(`<circle data-arch-junction="${escape(j.net)}" cx="${j.x}" cy="${j.y}" r="9" fill="none" pointer-events="all"/>`);
      output.push(`<circle data-group-junction="" cx="${j.x}" cy="${j.y}" r="4.2" fill="${j.color}" pointer-events="none"/>`);
    }
    const named=new Set();
    for(const port of ports){
      const active=selected('port',port.key)&&(!selection.contact||selection.contact===port.endpointKey),a=interactive?' data-arch-port="'+escape(port.key)+'" data-arch-contact="'+escape(port.endpointKey)+'" role="button" tabindex="0" aria-label="'+escape(port.instanceName+' / '+port.name)+'"':'';
      output.push(`<g${a}><title>${escape(port.instanceName+' / '+port.name)}</title><circle cx="${port.x}" cy="${port.y}" r="10" fill="none" pointer-events="all"/><circle cx="${port.x}" cy="${port.y}" r="${active?5:3.3}" fill="white" stroke="${colorFor(port.name)}" stroke-width="1.5"/>`);
      if(!named.has(port.key)){
        const top=JSON.parse(port.owner)[0]==='top',physicalSide=port.physicalSide||port.side,horizontal=['top','bottom'].includes(physicalSide),direction=physicalSide==='left'?1:-1;
        const tx=horizontal?port.groupCenter:port.x+(top?-1:1)*direction*16,ty=horizontal?port.y+(port.side==='top'?22:-16):port.groupCenter+5;
        const anchor=horizontal?'middle':(top?-1:1)*direction>0?'start':'end';
        output.push(`<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="16" font-weight="600" fill="${colorFor(port.name)}" pointer-events="${interactive?'all':'none'}">${escape(port.name)}</text>`);named.add(port.key);
      }output.push('</g>');
    }
    for(const edge of edges){const l=edge.label;if(!l)continue;
      output.push(`<g${interactive?' data-arch-label="'+escape(edge.key)+'" tabindex="0" role="button" aria-label="'+escape(tr('移動 '+l.text+' 標籤','Move '+l.text+' label'))+'"':''}><rect x="${l.x-l.width/2}" y="${l.y-l.height/2}" width="${l.width}" height="${l.height}" rx="3" fill="white"/><text x="${l.x}" y="${l.y}" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="600" fill="${edge.color}">${escape(l.text)}</text></g>`);
    }
    output.push('</svg>');return {svg:output.join(''),count:edges.length,width,height,scene:geometry};
  }
  function quality(s){return {blocks:s.warnings.filter(w=>w.kind==='overlap').length,spacing:s.spacing.count,overlaps:s.crossingSummary.overlaps,unresolved:s.crossingSummary.unresolved,blocked:s.edges.filter(e=>!e.points.length).length,labels:s.warnings.filter(w=>w.kind==='label').length,attachments:s.warnings.filter(w=>w.kind==='attachments').length};}
  function score(s){const q=quality(s);return (q.blocks+q.blocked)*10000+q.overlaps*1000+q.spacing*100+q.unresolved*10+q.labels+q.attachments;}
const bundleCache=new WeakMap();
 const shapes=['box','horizontal','vertical'];
 function segmentsOf(points){
   return points.slice(1).map((p,i)=>{
     const {x,y}=points[i],dx=p.x-x,dy=p.y-y;
     return {x,y,dx,dy,len:Math.abs(dx)+Math.abs(dy),rect:{x:Math.min(x,p.x),y:Math.min(y,p.y),width:Math.abs(dx),height:Math.abs(dy)}};
   });
 }
 function setLayout(state,key,patch){
   const layout=state.architecture||={},value={...layout[key]};
   if(patch.shape){
     if(!shapes.includes(patch.shape))throw Error('Invalid block shape');
     delete value.width;delete value.height;value.shape=patch.shape;
   }
   for(const k of ['x','y','width','height'])if(Number.isFinite(patch[k]))value[k]=Math.round(patch[k]);
   state.architecture={...layout,[key]:value};
   return value;
 }
 function subset(data,keys){
   const edges=data.edges.filter(e=>keys.has(e.key));
   const used=new Set(edges.flatMap(e=>[e.a.key,e.b.key]));
   const groups=data.groups.filter(g=>used.has(g.key));
   const owners=new Set(groups.map(g=>g.owner));
   const nodes=data.nodes.filter(n=>owners.has(n.key));
   const ids=new Set(nodes.map(n=>n.instanceId));
   return {...data,edges,groups,nodes,layout:{...data.layout,placed:data.layout.placed.filter(b=>ids.has(b.instance.id))}};
 }
 function architecture(p){
   const state=p.workbook.groupDiagram||{};
   return blockMap(model(p,dep('WIUNetReview','net-review-r132').index(p)),new Set(state.hiddenGroups),null,null,false,state);
 }
 function blockMap(data,hide,focus,selection,interactive,state={}){
   const top='["top"]', all=new Map(), byNode=new Map(data.nodes.map((n,i)=>[n.key,{...n,index:i,links:[],outer:[],local:[],ports:{left:[],right:[]}}]));
   const shown=g=>!hide.has(g.key)&&!hide.has(g.legacyKey);
   for(const e of data.edges){
     const a=e.a.owner,b=e.b.owner;
     if(!shown(e.a)||!shown(e.b)||focus&&a!==focus&&b!==focus)continue;
     const key=JSON.stringify(['bundle',...[a,b].sort(),...(e.logic&&a!==top&&b!==top?['logic']:[])]);
     if(!all.has(key)){
       const make=g=>({...g,name:g.owner===top?'Top':tr('所有群組','All groups')});
       all.set(key,{key,a:make(e.a),b:make(e.b),nets:new Set(),members:[],forward:false,reverse:false,groups:new Set()});
     }
     const edge=all.get(key);
     edge.forward||=edge.a.owner===a?e.forward:e.reverse;
     edge.reverse||=edge.a.owner===a?e.reverse:e.forward;
     if(e.logic)edge.logic=true;
     edge.groups.add(e.key);for(const n of e.nets)edge.nets.add(n);
     for(const m of e.members)edge.members.push({...m,interfaceKey:e.key});
   }
   const edges=[...all.values()], links=[];
   for(const e of edges){
     const a=byNode.get(e.a.owner),b=byNode.get(e.b.owner);
     if(a===b){a?.local.push(e);continue;}
     if(!a||!b){(a||b)?.outer.push(e);continue;}
     a.links.push(e);b.links.push(e);links.push(e);
   }
   const nodes=[...byNode.values()].filter(n=>!focus||n.key===focus||n.links.length);
   // The focus view owns its geometry. The overview keeps global slots when filtered.
   const compact=!!focus;
   const inView=new Set(nodes);
   const order=data.layout.placed.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
   const allNodes=order.map(b=>byNode.get(JSON.stringify(['instance',b.instance.id]))).filter(n=>n&&(!compact||inView.has(n)));
   const degree=new Map(allNodes.map(n=>[n.key,new Set()]));
   for(const e of data.edges){
     const a=e.a.owner,b=e.b.owner;
     if(a!==b&&degree.has(a)&&degree.has(b)){degree.get(a).add(b);degree.get(b).add(a);}
   }
   const size=allNodes.length,columns=Math.max(1,Math.ceil(Math.sqrt(size*1.16)));
   const rows=Math.ceil(size/columns);
   const colWidths=[],rowHeights=[];
   const spoke=compact&&size>=3&&size<=7,peers=allNodes.filter(n=>n.key!==focus);
   const left=Math.ceil(peers.length/2);
   const slot=n=>{
     if(n.key===focus)return [1,0];
     const index=peers.indexOf(n);
     return index<left?[0,index]:[2,index-left];
   };
   for(const [i,n] of allNodes.entries()){
     const pref=state.architecture?.[n.key]||{};
     const shape=shapes.includes(pref.shape)?pref.shape:n.shape==='bar'?'horizontal':'box';
     const [col,row]=spoke?slot(n):[Math.floor(i/rows),i%rows];
     const minWidth=Math.max(202,Math.ceil(textWidth(n.name,17))+32);
     const baseH=Math.max(96,36+degree.get(n.key).size*15);
     const minHeight=Math.max(80,baseH-20);
     const w=shape==='horizontal'?Math.max(406,minWidth):Math.max(236,minWidth);
     const h=shape==='vertical'?Math.max(314,minWidth+50,baseH):shape==='horizontal'?minHeight:baseH;
     const limit=(v,d,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(v,max)):d;
     Object.assign(n,{shape,col,row,minWidth,minHeight,width:limit(pref.width,w,minWidth,6000),
       height:limit(pref.height,h,minHeight,6000),topCount:n.outer[0]?.nets.size||0});
     colWidths[col]=Math.max(n.width,colWidths[col]||0);
     rowHeights[row]=Math.max(n.height,rowHeights[row]||0);
   }
   const offset=(arr,end,gap)=>arr.slice(0,end).reduce((v,n)=>v+n+gap,0);
   for(const n of allNodes){
     const pref=state.architecture?.[n.key]||{};
     const x=80+offset(colWidths,n.col,spoke?208:144)+(colWidths[n.col]-n.width)/2;
     const stack=spoke?(n.col===1?1:n.col===0?left:peers.length-left):rowHeights.length;
     const base=spoke?(offset(rowHeights,rowHeights.length,88)-offset(rowHeights,stack,88))/2:0;
     const y=100+base+offset(rowHeights,n.row,spoke?88:118)+(rowHeights[n.row]-n.height)/2;
     n.x=Number.isFinite(pref.x)?Math.max(48,Math.min(pref.x,100000)):Math.round(x);
     n.y=Number.isFinite(pref.y)?Math.max(68,Math.min(pref.y,100000)):Math.round(y);
     n.cx=n.x+n.width/2;n.cy=n.y+n.height/2;
     n.ports={left:[],right:[],top:[],bottom:[]};
   }
   const width=Math.max(420,...nodes.map(n=>n.x+n.width+80)),height=Math.max(240,...nodes.map(n=>n.y+n.height+80));
   const warnings=[];
   for(const [i,a] of nodes.entries())for(const b of nodes.slice(i+1))if(overlap(a,b,2))
     warnings.push({kind:'overlap',keys:[a.key,b.key],message:a.name+' / '+b.name});
   for(const e of links){
     const a=byNode.get(e.a.owner),b=byNode.get(e.b.owner);
     const dx=b.cx-a.cx,dy=b.cy-a.cy;
     const gapX=Math.abs(dx)-(a.width+b.width)/2,gapY=Math.abs(dy)-(a.height+b.height)/2;
     const side=gapX>=64&&(gapY<64||Math.abs(dx)>2*Math.abs(dy))||gapY<64&&gapX>gapY
       ?(dx>0?'right':'left'):(dy>0?'bottom':'top');
     a.ports[side].push({other:b,e,end:'start'});
     b.ports[{left:'right',right:'left',top:'bottom',bottom:'top'}[side]].push({other:a,e,end:'end'});
   }
   for(const n of nodes)for(const [side,list] of Object.entries(n.ports)){
     const vertical=side==='top'||side==='bottom';
     const axis=vertical?'cx':'cy';
     list.sort((a,b)=>a.other[axis]-b.other[axis]);
     list.forEach(({e,end},i)=>{
       const d=(i-(list.length-1)/2)*Math.min(vertical?42:22,((vertical?n.width:n.height)-26)/Math.max(1,list.length-1));
       e[end]={x:vertical?n.cx+d:n.x+(side==='right'?n.width:0),
         y:vertical?n.y+(side==='bottom'?n.height:0):n.cy+d,side};
     });
   }
   const selected=selection||{},segments=[],router=Fast.router(nodes,{minX:10,minY:38,maxX:width-10,maxY:height-10});
   const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escape(data.title)+' '+tr('架構圖','Architecture')+'" font-family="Arial,Microsoft JhengHei,sans-serif"><rect width="100%" height="100%" fill="white"/><text x="18" y="26" font-size="18" font-weight="700" fill="#305263"'+(interactive?' data-arch-title=""':'')+'>'+escape(data.title||(interactive?tr('未命名','Untitled'):''))+(focus?' · '+escape(byNode.get(focus)?.name)+tr(' / 直接接線',' / Direct connections'):'')+(data.title||interactive||focus?' · ':'')+nodes.length+tr(' 個方塊',' blocks')+'</text>'];
   const attrs=(e)=>interactive?' data-arch-edge="'+escape(e.key)+'" tabindex="0" role="button" aria-label="'+escape(e.a.instance+' / '+e.b.instance+' · '+e.nets.size+tr(' 條線',' wires'))+'"':'';
   const labels=[],traces=[];
   // A selection changes styling only. Reuse the solved paths and badges.
   const identity=JSON.stringify([focus,[...hide].sort(),state.architecture||{}]);
   const prior=bundleCache.get(data),reusable=prior?.identity===identity&&prior.routes.size===links.length;
   const routes=reusable?prior.routes:new Map();
   for(const [serial,e] of links.entries()){
     let a=e.start,b=e.end,points=reusable?routes.get(e.key)?.points:router.route(a,b,e.key,serial);
     if(reusable&&points){a=e.start=points[0];b=e.end=points.at(-1);}
     if(!points){
       // A dragged neighbor can block the original escape. Search unused
       // anchors on the other faces before reporting an inaccessible link.
       const alternatives=(n,first)=>{
         const list=[first];
         for(const side of ['left','right','top','bottom']){
           const vertical=side==='top'||side==='bottom';
           for(const f of [.5,.24,.76]){
             const x=vertical?n.x+n.width*f:n.x+(side==='right'?n.width:0);
             const y=vertical?n.y+(side==='bottom'?n.height:0):n.y+n.height*f;
             if(n.links.some(link=>[link.start,link.end].some(pt=>Math.hypot(pt.x-x,pt.y-y)<15)))continue;
             list.push({x,y,side});
             break;
           }
         }
         return list;
       };
       const left=alternatives(byNode.get(e.a.owner),a),right=alternatives(byNode.get(e.b.owner),b);
       search:for(const p of left)for(const q of right){
         if(p===a&&q===b)continue;
         points=router.route(p,q,e.key,serial);
         if(points){a=e.start=p;b=e.end=q;break search;}
       }
     }
     if(!points){warnings.push({kind:'route',key:e.key});continue;}
     const active=selected.key===e.key||[e.a.owner,e.b.owner].includes(selected.key);
     const color=active?'#1555b2':e.forward&&e.reverse?'#78549c':'#237572';
     const path=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join('');
     const title=e.a.instance+(e.forward&&e.reverse?' ↔ ':e.forward?' → ':' ← ')+e.b.instance+' · '+e.nets.size+tr(' 條線',' wires');
     traces.push({e,a,b,points,active,path,title,color,legs:segmentsOf(points)});
   }
   for(const {e,a,b,points,active,path,title,color,legs} of traces){
     let badge=reusable?routes.get(e.key)?.badge||'':'';
     // Prefer a clear straight segment and never cover a crossing with a count.
     if(!reusable)for(const l of legs.sort((a,b)=>b.len-a.len)){
       if(badge||l.len<62)break;
       for(const t of [.5,.3,.7]){
         const x=l.x+l.dx*t,y=l.y+l.dy*t;
         const one=e.nets.size===1?[...e.nets][0]:'';
         const value=e.logic?tr('邏輯','Logic'):one && textWidth(one,14)+48<l.len ? one : e.nets.size+tr(' 條線',' wires');
         const w=Math.ceil(textWidth(value,14))+16;
         if(w+24>l.len||x-w/2<0||x+w/2>width)continue;
         const r={x:x-w/2,y:y-12,width:w,height:24};
         if([...nodes,...labels].some(n=>overlap(n,r,10))||traces.some(tr=>tr.e!==e&&tr.legs.some(s=>overlap(s.rect,r,4))))continue;
         labels.push(r);
         badge='<rect x="'+r.x+'" y="'+r.y+'" width="'+w+'" height="24" rx="7" fill="white" stroke="'+color+'"/><text x="'+x+'" y="'+(y+5)+'" font-size="14" text-anchor="middle" font-weight="600" fill="'+color+'">'+escape(value)+'</text>';
         break;
       }
     }
     if(!reusable)routes.set(e.key,{points,badge:badge.replaceAll(color,'@COLOR')});
     if(reusable)badge=badge.replaceAll('@COLOR',color);
     const item='<g'+attrs(e)+(selected.key&&!active?' opacity="0.35"':'')+'><title>'+escape(title)+'</title><path fill="none" stroke="transparent" stroke-width="18" d="'+path+'"/><path fill="none" stroke="white" stroke-width="6" d="'+path+'"/><path fill="none" stroke="'+color+'" stroke-linejoin="round" '+(e.logic?'stroke-dasharray="9 4 2 4" ':'')+'stroke-width="'+(active?4:2.5)+'" d="'+path+'" data-group-wire="'+(active?'selected':'normal')+'"/>'+(e.forward?arrow(b,points.at(-2),color):'')+(e.reverse?arrow(a,points[1],color):'')+badge+'</g>';
     segments.push({active,item});
   }
   bundleCache.set(data,{identity,routes});
   out.push(...segments.sort((a,b)=>Number(a.active)-Number(b.active)).map(x=>x.item));
   for(const n of nodes){
     const active=(interactive&&!selected.key&&n.key===focus)||selected.key===n.key||edges.some(e=>e.key===selected.key&&[e.a.owner,e.b.owner].includes(n.key));
     const a=interactive?' data-arch-node="'+escape(n.key)+'" tabindex="0" role="button" aria-label="'+escape(n.name)+'"':'';
     const ext=n.outer[0],w=n.width;
     const label=n.links.length?tr('相連 '+n.links.length+' 顆',n.links.length+' linked'):ext?tr('對外介面','Top pins'):tr('無可見連線','No links');
     let counts='<text x="'+(n.x+14)+'" y="'+(n.cy+22)+'" fill="#355765" font-size="14">'+label+'</text>';
     if(ext){
       const dir=ext.forward&&ext.reverse?'↔':(ext.a.owner===top)===!!ext.forward?'→':'←';
       const io=(ext.logic?tr('含邏輯 ','Logic '):'')+(dir==='→'?tr('Top 輸入','Top in'):dir==='←'?tr('Top 輸出','Top out'):'Top I/O ·')+' '+ext.nets.size;
       counts+='<g'+attrs(ext)+'><title>'+escape('Top '+dir+' '+n.name+' · '+ext.nets.size+tr(' 條線',' wires'))+'</title><rect x="'+(n.x+w-106)+'" y="'+(n.cy+3)+'" width="91" height="26" rx="6" fill="'+(selected.key===ext.key?'#b4d5ff':'#dceeed')+'"/><text x="'+(n.x+w-60)+'" y="'+(n.cy+21)+'" font-size="12" text-anchor="middle" fill="#174e4d">'+escape(io)+'</text></g>';
     }
     const handle=interactive?'<g data-arch-resize="'+escape(n.key)+'"><title>'+tr('拖曳調整大小','Drag to resize')+'</title><rect x="'+(n.x+w-18)+'" y="'+(n.y+n.height-18)+'" width="21" height="21" fill="transparent"/><path d="M'+(n.x+w-15)+' '+(n.y+n.height-4)+'l11 -11 m0 6l-5 5" fill="none" stroke="#678592" stroke-width="2"/></g>':'';
     out.push('<g'+a+'><title>'+escape(n.name+' · '+n.module)+'</title><rect x="'+n.x+'" y="'+n.y+'" width="'+w+'" height="'+n.height+'" rx="8" fill="'+(active?'#e9f2ff':'#f6fafb')+'" stroke="'+(active?'#215caa':'#587986')+'" stroke-width="'+(active?3:1.8)+'"/><text x="'+(n.x+14)+'" y="'+(n.cy-8)+'" font-weight="700" font-size="17" fill="#173847">'+escape(n.name)+'</text><g data-map-caption="">'+counts+'</g>'+handle+'</g>');
   }
   out.push('</svg>');
   return {svg:out.join(''),count:edges.length,width,height,scene:{map:true,nodes,ports:[],edges,warnings,viewBox:{x:0,y:0,width,height}}};
 }
function shortLabel(name,width,index){
   const room=Math.max(1,Math.floor((width-8)/7.6));
   const short=name.replace(/_inst(?=_|$)/i,'').replace(/^u_/i,'');
   if(name.length<=room)return name;
   const lane=short.match(/(?:^|_)([a-zA-Z]+)_(\d+)$/);
   if(lane&&room<=5)return lane[1].slice(0,Math.max(2,room-lane[2].length))+lane[2];
   if(room<=3)return short.replace(/_/g,'').slice(0,3);
   if(lane&&room<12&&lane[1].length+lane[2].length<=room+3)return lane[1]+' '+lane[2];
   if(short.length<=room+Math.min(5,Math.floor(room*.34)))return short;
   const parts=short.split('_'),tail=parts.at(-1),num=short.match(/\d+$/)?.[0]||'';
   const head=parts.length>1&&num===tail?parts.at(-2):parts.at(-1);
   if(num&&head!==tail&&head.length+num.length+1<=room+3)return head+' '+num;if(num&&tail!==num&&tail.length<=room)return tail;
   if(num&&room>num.length)return head.replace(/\d+$/,'').slice(0,room-num.length)+num;
   if(room<4)return '#'+(index+1);const concise=parts.slice(1).join('_');if(parts.length>2&&concise.length<=room+2)return concise;if(tail.length>=4&&tail.length<=room)return tail;
   return short.slice(0,room-3)+'…'+short.slice(-2);
 }
  const api={model,scene,draw,quality,score,blockMap,shortLabel,setLayout,architecture,subset,coverage:Bindings.coverage};root.WIUGroupDiagram=api;if(typeof module==='object')module.exports=api;
})(globalThis);
