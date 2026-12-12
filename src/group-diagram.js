/* Group is a compact detail level of the Top drawing. Shared ordering and routing,
 * original electrical endpoints, and view-only visibility/labels stay separate. */
(function(root){'use strict';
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
  const cache=new WeakMap();
  function model(project, index) {
    const layout=Top.create(project,{layoutOnly:true});
    const pairs = new Map(), signatures = new Map();
    const groups = new Map();
    const nodes = new Map();
    const effective = core.projectView(project);
    const netByName = new Map(effective.nets.map(net => [net.name, net]));
    const parameters = Array.isArray(effective.parameters) ? effective.parameters
      : Object.entries(effective.parameters || {}).map(([name, value]) => ({name, value}));
    const context = core.resolveParameters({parameters}, {}).context;
    const endpoints = new Map();
    function directRefs(expr) {
      if (netByName.has(expr)) return [{name:expr, bits:null}];
      if (!expr) return [];
      try {
        const ast = core.parseExpression(core.expandDefines(expr, project));
        const wiring = n => ['ref','select','literal'].includes(n.kind)
          || (['concat','repeat'].includes(n.kind) && n.parts.every(wiring));
        if (!wiring(ast)) return [];
        return core.expressionInfo(ast, netByName, context).refs.map(r => ({name:r.name, bits:[r.low,r.high]}));
      } catch { return []; }
    }
    for (const e of index.ends) {
      const unnamed = !e.group || e.group === '—';
      const owner = e.top ? ['top'] : ['instance', e.instance];
      const point=layout.points[e.key];if(!point)continue;
      // Display names are not identities. Opposite sides and distinct group IDs
      // must remain separate even when their text matches.
      const side=point.outerSide||point.side;
      const key=unnamed?JSON.stringify([...owner,'@ungrouped',side,null]):JSON.stringify([...owner,point.group||point.side,e.group]);
      if (!groups.has(key)) groups.set(key, {key, owner: JSON.stringify(owner), instance: e.instanceName, name: unnamed?'未分組':e.group, unnamed, side, members:[], legacyKey:unnamed?key:JSON.stringify([...owner,e.group])});
      groups.get(key).members.push({key:e.key, pin:e.pin, direction:e.direction, role:e.role, range:e.range, expr:e.top?e.net.name:e.expr});
      nodes.set(e.key, groups.get(key));
      for (const ref of directRefs(e.top ? e.net.name : e.expr)) {
        if (!endpoints.has(ref.name)) endpoints.set(ref.name, {drivers:[], loads:[]});
        const record = endpoints.get(ref.name);
        const endpoint = {key:e.key, role:e.role, bits:ref.bits, detail:e};
        if (e.role !== 'sink') record.drivers.push(endpoint);
        if (e.role !== 'source') record.loads.push(endpoint);
      }
    }
    function connect(from, to, name, duplex) {
      const a = nodes.get(from.key), b = nodes.get(to.key);
      if (!a || !b || from.key === to.key || !intersects(from.bits, to.bits)) return;
      const key = JSON.stringify([a.key, b.key].sort());
      if (!pairs.has(key)) pairs.set(key, {key, a, b, forward:false, reverse:false, nets:new Set(), members:[]});
      const edge = pairs.get(key);
      if (duplex || edge.a === a) edge.forward = true;
      if (duplex || (edge.b === a && edge.a !== a)) edge.reverse = true;
      edge.nets.add(name);
      // Sharing requires exactly the same source pin(s), net(s) and driven
      // bit intervals. Labels, widths and clock styling alone prove nothing.
      if(!signatures.has(key))signatures.set(key,new Set());
      const span=from.bits&&to.bits?[Math.max(from.bits[0],to.bits[0]),Math.min(from.bits[1],to.bits[1])]:from.bits||to.bits;
      signatures.get(key).add(JSON.stringify([from.key,name,span]));
      if (!edge.members.some(m=>m.from.key===from.key&&m.to.key===to.key&&m.net===name)) edge.members.push({from:from.detail,to:to.detail,net:name});
    }
    // Follow whole-net aliases of identical bit ranges only. Logic expressions
    // and slicing assigns have intermediate semantics and no direct group edge.
    const aliases = new Map(), ambiguous = new Set();
    for (const assign of effective.assigns) {
      const source = netByName.get(assign.expr.trim()), dest = netByName.get(assign.target.trim());
      if (!source || !dest || String(source.range||'').trim() !== String(dest.range||'').trim()) continue;
      if (aliases.has(dest.name)) ambiguous.add(dest.name);
      aliases.set(dest.name, source.name);
    }
    for (const net of effective.nets) {
      const sinks = endpoints.get(net.name)?.loads;
      if (!sinks?.length) continue;
      let source = net.name;
      const seen = new Set();
      while (!seen.has(source)) {
        seen.add(source);
        for (const driver of endpoints.get(source)?.drivers || []) {
          for (const sink of sinks) connect(driver, sink, net.name, driver.role === 'inout' && sink.role === 'inout');
        }
        if (!aliases.has(source) || ambiguous.has(source)) break;
        source = aliases.get(source);
      }
    }
    const edges = [...pairs.values()];
    for(const edge of edges)if(edge.forward&&!edge.reverse&&edge.members.every(m=>m.from.role==='source'&&m.to.role==='sink')){
      edge.sourceBundle=JSON.stringify(['source',edge.a.key,[...signatures.get(edge.key)].sort()]);
    }
    const active = new Set(edges.flatMap(e => [e.a.key,e.b.key]));
    const visibleGroups = [...groups.values()].filter(g=>active.has(g.key));
    const owners=layout.placed.map(b=>({key:JSON.stringify(['instance',b.instance.id]),name:b.instance.name,instanceId:b.instance.id,module:b.module.name,shape:b.shape||'box'}));
    return {title:project.top, groups:visibleGroups, edges, nodes:owners, layout};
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
      const name=edge.a.name===edge.b.name?edge.a.name:edge.a.name+' / '+edge.b.name;
      const base={text:name,width:textWidth(name)+14,height:26};let label=null;
      if(!state.showWireLabels&&!state.labels?.[edge.key])continue;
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
    const output=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}" role="img" aria-label="${escape(data.title)} Group 接線圖" font-family="Arial, Microsoft JhengHei, sans-serif"><title>${escape(data.title)} · Group 接線圖</title><rect width="${width}" height="${height}" fill="white"/><rect data-top-boundary="" x="${b.left}" y="18" width="${b.right-b.left}" height="${b.bottom-18}" fill="white" stroke="#354b58" stroke-width="1.7"/><rect x="${b.left}" y="18" width="${b.right-b.left}" height="${b.headerBottom-18}" fill="#f0ecf4"/><text x="${b.left+20}" y="43" fill="#243b43" font-size="20" font-weight="700">${escape(data.title)}</text>`];
    for(const node of nodes){const active=selected('node',node.key);
      output.push(`<g${interactive?' data-arch-node="'+escape(node.key)+'" tabindex="0" role="button" aria-label="'+escape('移動模組 '+node.name)+'"':''}><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" fill="${active?'#edf7f5':'#fff'}" stroke="${active?'#087f78':'#354b58'}" stroke-width="${active?2.5:1.4}"/><rect x="${node.x}" y="${node.y+(node.headerOffset||0)}" width="${node.width}" height="54" fill="#f0ecf4"/><text x="${node.x+16}" y="${node.y+(node.headerOffset||0)+20}" font-size="17" font-weight="600" fill="#243b43">${escape(node.module)}</text><text x="${node.x+16}" y="${node.y+(node.headerOffset||0)+41}" font-size="12" fill="#52656c">${escape(node.name)}</text></g>`);
    }
    for(const edge of edges){if(!edge.points.length)continue;
      const path=(edge.renderPoints||edge.points.map(p=>[p.x,p.y])).map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(''),active=selected('edge',edge.key)||selected('label',edge.key)||selection.contact===edge.source;
      output.push(`<g${interactive?' data-arch-edge="'+escape(edge.key)+'"':''}><title>${escape(edge.a.instance+' / '+edge.a.name+(edge.forward&&edge.reverse?' ↔ ':edge.forward?' → ':' ← ')+edge.b.instance+' / '+edge.b.name+' · '+edge.nets.size+' nets')}</title>`);
      if(interactive)output.push(`<path d="${path}" fill="none" stroke="transparent" stroke-width="16" pointer-events="stroke"/>`);
      output.push(`<path d="${path}" fill="none" stroke="${edge.color}" stroke-width="${active?3.4:2.3}" stroke-linejoin="round"${interactive?' data-group-wire="'+(active?'selected':'normal')+'"':''} pointer-events="none"/>`);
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
      output.push(`<g${interactive?' data-arch-label="'+escape(edge.key)+'" tabindex="0" role="button" aria-label="'+escape('移動 '+l.text+' 標籤')+'"':''}><rect x="${l.x-l.width/2}" y="${l.y-l.height/2}" width="${l.width}" height="${l.height}" rx="3" fill="white"/><text x="${l.x}" y="${l.y}" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="600" fill="${edge.color}">${escape(l.text)}</text></g>`);
    }
    output.push('</svg>');return {svg:output.join(''),count:edges.length,width,height,scene:geometry};
  }
  function quality(s){return {blocks:s.warnings.filter(w=>w.kind==='overlap').length,spacing:s.spacing.count,overlaps:s.crossingSummary.overlaps,unresolved:s.crossingSummary.unresolved,blocked:s.edges.filter(e=>!e.points.length).length,labels:s.warnings.filter(w=>w.kind==='label').length,attachments:s.warnings.filter(w=>w.kind==='attachments').length};}
  function score(s){const q=quality(s);return (q.blocks+q.blocked)*10000+q.overlaps*1000+q.spacing*100+q.unresolved*10+q.labels+q.attachments;}
function blockMap(data,hide,focus,selection,interactive){
   const top='["top"]', all=new Map(), byNode=new Map(data.nodes.map((n,i)=>[n.key,{...n,index:i,links:[],outer:[],local:[],ports:{left:[],right:[]}}]));
   const shown=g=>!hide.has(g.key)&&!hide.has(g.legacyKey);
   for(const e of data.edges){
     const a=e.a.owner,b=e.b.owner;
     if(!shown(e.a)||!shown(e.b)||focus&&a!==focus&&b!==focus)continue;
     const key=JSON.stringify(['bundle',...[a,b].sort()]);
     if(!all.has(key)){
       const make=g=>({...g,name:g.owner===top?'Top':'所有群組'});
       all.set(key,{key,a:make(e.a),b:make(e.b),nets:new Set(),members:[],forward:false,reverse:false,groups:new Set()});
     }
     const edge=all.get(key);
     edge.forward||=edge.a.owner===a?e.forward:e.reverse;
     edge.reverse||=edge.a.owner===a?e.reverse:e.forward;
     edge.groups.add(e.key);for(const n of e.nets)edge.nets.add(n);
     for(const m of e.members)edge.members.push(m);
   }
   const edges=[...all.values()], links=[];
   for(const e of edges){
     const a=byNode.get(e.a.owner),b=byNode.get(e.b.owner);
     if(a===b){a?.local.push(e);continue;}
     if(!a||!b){(a||b)?.outer.push(e);continue;}
     a.links.push(e);b.links.push(e);links.push(e);
   }
   const nodes=[...byNode.values()].filter(n=>!focus||n.key===focus||n.links.length);
   const positions=new Map(data.layout.placed.map(b=>[b.instance.id,b]));
   const groups=[];
   for(const n of nodes.slice().sort((a,b)=>positions.get(a.instanceId).x-positions.get(b.instanceId).x||a.index-b.index)){
     const pos=positions.get(n.instanceId);
     let col=groups.at(-1);
     if(!col||pos.x>=col.right-1){
       col={right:pos.x+pos.width,list:[]};groups.push(col);
     }
     col.right=Math.min(col.right,pos.x+pos.width);n.column=groups.length-1;col.list.push(n);
   }
   for(const e of links){
     const a=byNode.get(e.a.owner),b=byNode.get(e.b.owner);
     const s=a.column===b.column?(a.column===0?'left':'right'):a.column<b.column?'right':'left',t=a.column===b.column?s:s==='right'?'left':'right';
     a.ports[s].push({other:b,e,end:'start'});b.ports[t].push({other:a,e,end:'end'});
   }
   const maxDegree=Math.max(1,...nodes.flatMap(n=>[n.ports.left.length,n.ports.right.length]));
   const gap=nodes.length>20||maxDegree>=6?22:150;
   const w=nodes.length>20||maxDegree>=6?236:264;
   let width=90,height=0;
   for(const {list} of groups){
     list.sort((a,b)=>positions.get(a.instanceId).y-positions.get(b.instanceId).y||a.index-b.index);
     let y=0;for(const n of list){
       n.width=w;n.height=Math.max(94,22+Math.max(n.ports.left.length,n.ports.right.length)*16);n.y=y;n.x=width;
       y+=n.height+gap;
     }
     height=Math.max(height,y-gap);const rightDegree=Math.max(...list.map(n=>n.ports.right.length),...(groups[list[0].column+1]?.list||[]).map(n=>n.ports.left.length));width+=w+Math.max(nodes.length>20?80:114,22+rightDegree*16);
   }
   width+=8;
   for(const {list} of groups){
     const dy=68+(height-(list.at(-1).y+list.at(-1).height))/2;
     for(const n of list)n.y+=dy;
   }
   height+=136;
   for(const n of nodes)for(const side of ['left','right']){
     const list=n.ports[side];
     list.sort((a,b)=>a.other.y-b.other.y||a.other.x-b.other.x);
     list.forEach(({e,end,other},i)=>{
       e[end]={x:n.x+(side==='left'?0:n.width),y:n.y+n.height/2+(i-(list.length-1)/2)*16,side};
     });
   }
   const selected=selection||{},warnings=[],segments=[],router=Fast.router(nodes,{minX:12,minY:38,maxX:width-12,maxY:height-12});
   const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+escape(data.title)+' 實例總覽" font-family="Arial,Microsoft JhengHei,sans-serif"><rect width="100%" height="100%" fill="white"/><text x="18" y="26" font-size="18" font-weight="700" fill="#305263">'+escape(data.title)+' · '+nodes.length+' instances</text>'];
   const attrs=(e)=>interactive?' data-arch-edge="'+escape(e.key)+'" tabindex="0" role="button" aria-label="'+escape(e.a.instance+' / '+e.b.instance+' · '+e.nets.size+' nets')+'"':'';
   for(const [serial,e] of links.entries()){
     const a=e.start,b=e.end;
     let points;
     const near=Math.abs(byNode.get(e.a.owner).column-byNode.get(e.b.owner).column)===1;
     if(near){
       const L=a.x<b.x?a:b,R=a.x<b.x?b:a;
       const l=byNode.get((a.x<b.x?e.a:e.b).owner),r=byNode.get((a.x<b.x?e.b:e.a).owner);
       const list=l.ports.right.length>=r.ports.left.length?l.ports.right:r.ports.left,idx=list.findIndex(p=>p.e===e),reverse=l.ports.right.length>=r.ports.left.length?R.y>L.y:L.y>R.y;
       const q=(idx-(list.length-1)/2)*(reverse?-1:1)*(list===l.ports.right?1:-1);
       const x=(L.x+R.x)/2+q*Math.min(14,(R.x-L.x-28)/Math.max(1,list.length));
       points=a.y===b.y?[a,b]:[a,{x,y:a.y},{x,y:b.y},b];
       router.remember(points,e.key);
     }else points=router.route(a,b,e.key,serial);
     if(!points){warnings.push({kind:'route',key:e.key});continue;}
     const active=selected.key===e.key||[e.a.owner,e.b.owner].includes(selected.key),color=active?'#1253ae':'#387c7b';
     const path=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join('');
     const title=e.a.instance+(e.forward&&e.reverse?' ↔ ':e.forward?' → ':' ← ')+e.b.instance+' · '+e.nets.size+' nets';
     const item='<g'+attrs(e)+'><title>'+escape(title)+'</title><path fill="none" stroke="transparent" stroke-width="20" d="'+path+'"/><path fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="'+(active?4:2.5)+'" d="'+path+'" data-group-wire="'+(active?'selected':'normal')+'"/>'+(e.forward?arrow(b,points.at(-2),color):'')+(e.reverse?arrow(a,points[1],color):'')+(near&&a.y===b.y?'<text x="'+((a.x+b.x)/2)+'" y="'+(a.y-7)+'" text-anchor="middle" class="r149-link-count" font-size="16" fill="#205353">'+e.nets.size+'</text>':'')+'</g>';
     segments.push({active,item});
   }
   out.push(...segments.sort((a,b)=>Number(a.active)-Number(b.active)).map(x=>x.item));
   for(const n of nodes){
     const active=selected.key===n.key||edges.some(e=>e.key===selected.key&&[e.a.owner,e.b.owner].includes(n.key));
     const cap=Math.floor((w-24)/10),txt=n.name.length>cap?n.name.slice(0,cap-6)+'…'+n.name.slice(-5):n.name;
     const a=interactive?' data-arch-node="'+escape(n.key)+'" tabindex="0" role="button" aria-label="'+escape(n.name)+'"':'';
     let counts='<text x="'+(n.x+13)+'" y="'+(n.y+n.height/2+20)+'" fill="#355765" font-size="15">'+n.links.length+' 相鄰</text>';
     const ext=n.outer[0];
     if(ext)counts+='<g'+attrs(ext)+'><title>'+escape('Top ↔ '+n.name+' · '+ext.nets.size+' nets')+'</title><rect x="'+(n.x+w-95)+'" y="'+(n.y+n.height/2+2)+'" width="81" height="26" rx="5" fill="'+(selected.key===ext.key?'#b4d5ff':'#e0eceb')+'"/><text x="'+(n.x+w-55)+'" y="'+(n.y+n.height/2+20)+'" font-size="15" text-anchor="middle" fill="#174e4d">Top '+ext.nets.size+'</text></g>';
     out.push('<g'+a+'><title>'+escape(n.name+' · '+n.module)+'</title><rect x="'+n.x+'" y="'+n.y+'" width="'+w+'" height="'+n.height+'" rx="5" fill="'+(active?'#e9f2ff':'#f5f9fa')+'" stroke="'+(active?'#215caa':'#527582')+'" stroke-width="'+(active?3:2)+'"/><text x="'+(n.x+13)+'" y="'+(n.y+n.height/2-8)+'" font-weight="700" font-size="17" fill="#173847">'+escape(txt)+'</text><g data-map-caption="">'+counts+'</g></g>');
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
  const api={model,scene,draw,quality,score,blockMap,shortLabel};root.WIUGroupDiagram=api;if(typeof module==='object')module.exports=api;
})(globalThis);
