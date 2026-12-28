/* Top structure artwork: one scene for the browser preview and native Visio.
 * Coordinates deliberately follow graph-layout/workbook-view. Viewport pan/zoom
 * and editor controls are not part of the exported drawing. */
(function(root){'use strict';
const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
const D=dep('WIUDiagramScene','diagram-scene'),W=dep('WIUWorkbook','workbook'),A=dep('WIUActions','assembly-actions'),G=dep('WIUGraphWiring','graph-wiring');
if(!root.WIUWorkbook)root.WIUWorkbook=W;
const L=dep('WIUGraphLayout','graph-layout'),Auto=dep('WIUTopAutoSizeR98','top-autosize-r98'),WG=dep('WIUWireGeometry','wire-geometry'),C=dep('WIUCore','assembly-core'),E=dep('WIUElectricalAudit','graph-electrical-audit'),RQ=dep('WIURoutingQualityR98','routing-quality-r98'),NR=dep('WIUNativeRoutingR92','native-routing-r92'),Corner=dep('WIUCornerUntangleR100','corner-untangle-r100');
const IL=dep('WIUInstanceLayout','instance-layout'),Tracks=dep('WIUTrackAllocator','route-tracks');
const Track=dep('WIUTrackSpaceR106','track-space-r106'),FastRoute=dep('WIUFastRouting','routing-fast-r130'),Viewport=dep('WIUSceneViewport','graph-viewport-r130');
const color=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#3e7662';
const identifier=s=>/^[A-Za-z_$][\w$]*$/.test(s||'');
const measure=(s,font)=>{const size=Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])||11;return Array.from(s).reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.64)*size,0);};
// Explicit lines give SVG and Visio identical appendix layout. Keep every
// character, and prefer boundaries between words before splitting long tokens.
function wrap(value,width,size){
 const lines=[],fits=s=>measure(s,size+'px')*1.14+12<=width;
 for(const paragraph of String(value).split(/\r\n|\r|\n/)){
  let rest=paragraph;if(!rest){lines.push('');continue;}
  while(rest){if(fits(rest)){lines.push(rest);break;}const chars=Array.from(rest);let n=1;while(n<chars.length&&fits(chars.slice(0,n+1).join('')))n++;
   let count=n;for(let i=n-1;i>=Math.floor(n*.55);i--)if(/\s/.test(chars[i])){count=i+1;break;}
   lines.push(chars.slice(0,count).join(''));rest=chars.slice(count).join('');
  }
 }
 return lines;
}
// A small Manhattan visibility grid keeps artwork wires out of block interiors.
// It is intentionally not an EDA router: shared channels may still overlap.
const WIRE_LABEL_PITCH=29;
function minQueue(){
 const heap=[];let serial=0;
 const less=(a,b)=>a.value.cost<b.value.cost||a.value.cost===b.value.cost&&a.order<b.order;
 return {get length(){return heap.length;},push(value){const entry={value,order:serial++};let i=heap.length;heap.push(entry);while(i){const p=(i-1)>>1;if(!less(entry,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=entry;},shift(){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&less(heap[c+1],heap[c]))c++;if(!less(heap[c],last))break;heap[i]=heap[c];i=c;}heap[i]=last;}return first.value;}};
}
function route(a,b,obstacles,serial,used=[],net='',protectedLabels=[],limits=null){
 const gap=40+(serial%5)*3,stub=40,aa=IL.escape(a,stub),bb=IL.escape(b,stub);
 let xs=[...new Set([aa.x,bb.x,...obstacles.flatMap(o=>[o.x-gap,o.x+o.width+gap])])].sort((a,b)=>a-b);
 // Occupied horizontal tracks suggest fresh candidate tracks at least one text-height away.
 // Cap the neighborhood: 145+ wires must not make a quadratic grid explode.
 const occupied=[];const nearby=[];
 for(const edge of used){if(edge.net===net)continue;for(const [x1,y1,x2,y2] of edge.points){
  const hor=Math.abs(y1-y2)<.1,ver=Math.abs(x1-x2)<.1;
  if(!hor&&!ver)continue;
  occupied.push({x1,y1,x2,y2,hor,ver});
  if(hor&&Math.abs(x2-x1)>=35){const distance=Math.min(Math.abs(y1-a.y),Math.abs(y1-b.y));if(distance<180)nearby.push({y:y1,d:distance});}
 }}
 // Expand vertical routing lanes so parallel nets do not all occupy the same x.
 const midX=(aa.x+bb.x)/2;
 const verticalLanes=[...new Set(occupied.filter(e=>e.ver).map(e=>e.x1))]
  .sort((x,y)=>Math.min(Math.abs(x-aa.x),Math.abs(x-bb.x),Math.abs(x-midX))-
                 Math.min(Math.abs(y-aa.x),Math.abs(y-bb.x),Math.abs(y-midX)))
  .slice(0,16).flatMap(x=>[x-28,x+28]);
 xs=[...new Set([...xs,...verticalLanes.filter(x=>x>(limits?.minX??60)&&x<(limits?.maxX??Infinity))])].sort((a,b)=>a-b);
 nearby.sort((x,y)=>x.d-y.d);
 const extra=nearby.slice(0,12).flatMap(v=>[v.y-WIRE_LABEL_PITCH,v.y+WIRE_LABEL_PITCH]).filter(y=>y>=82);
 const ys=[...new Set([aa.y,bb.y,...obstacles.flatMap(o=>[o.y-gap,o.y+o.height+gap]),...extra])].sort((a,b)=>a-b);
 const nearUsed=(x1,y1,x2,y2)=>{
  let cost=0,hor=Math.abs(y1-y2)<.1,ver=Math.abs(x1-x2)<.1;
  if(!hor&&!ver)return 0;
  const lo=Math.min(hor?x1:y1,hor?x2:y2),hi=Math.max(hor?x1:y1,hor?x2:y2);
  for(const seg of occupied){
    const {x1:u1,y1:v1,x2:u2,y2:v2,hor:otherHor,ver:otherVer}=seg;
    if(hor&&otherHor){const over=Math.min(hi,Math.max(u1,u2))-Math.max(lo,Math.min(u1,u2)),distance=Math.abs(y1-v1);if(over>0&&distance<WIRE_LABEL_PITCH)cost+=Math.min(over,250)*7*(1-distance/WIRE_LABEL_PITCH);}
    else if(ver&&otherVer){const over=Math.min(hi,Math.max(v1,v2))-Math.max(lo,Math.min(v1,v2)),distance=Math.abs(x1-u1);if(over>0&&distance<12)cost+=Math.min(over,180)*2*(1-distance/12);}
    else if((hor&&otherVer&&u1>lo&&u1<hi&&y1>Math.min(v1,v2)&&y1<Math.max(v1,v2))||(ver&&otherHor&&x1>Math.min(u1,u2)&&x1<Math.max(u1,u2)&&v1>lo&&v1<hi))cost+=85;
  }
  for(const label of protectedLabels){if(label.net===net)continue;
   if(hor&&y1>=label.y-6&&y1<=label.y+label.height+6&&hi>label.x-6&&lo<label.x+label.width+6)cost+=900;
   if(ver&&x1>=label.x-6&&x1<=label.x+label.width+6&&hi>label.y-6&&lo<label.y+label.height+6)cost+=900;
  }
  if(ver&&limits&&(x1<limits.minX+47||x1>limits.maxX-47))cost+=Math.abs(y2-y1)*2.5;
  return cost;
 };
 const inside=(x,y)=>obstacles.some(o=>x>o.x+1&&x<o.x+o.width-1&&y>o.y+1&&y<o.y+o.height-1);
 const clear=(x1,y1,x2,y2)=>!obstacles.some(o=>x1===x2?x1>o.x+1&&x1<o.x+o.width-1&&Math.max(y1,y2)>o.y+1&&Math.min(y1,y2)<o.y+o.height-1:y1>o.y+1&&y1<o.y+o.height-1&&Math.max(x1,x2)>o.x+1&&Math.min(x1,x2)<o.x+o.width-1);
 if(!clear(a.x,a.y,aa.x,aa.y)||!clear(bb.x,bb.y,b.x,b.y))return null;
 const start={ix:xs.indexOf(aa.x),iy:ys.indexOf(aa.y),dir:0,cost:0,parent:null},goal={ix:xs.indexOf(bb.x),iy:ys.indexOf(bb.y)},queue=minQueue(),best=new Map();queue.push(start);let last=null;
 while(queue.length){const p=queue.shift(),key=p.ix+','+p.iy+','+p.dir;if(best.has(key)&&best.get(key)<p.cost)continue;if(p.ix===goal.ix&&p.iy===goal.iy){last=p;break;}
  for(const [dx,dy,dir] of [[-1,0,1],[1,0,1],[0,-1,2],[0,1,2]]){const ix=p.ix+dx,iy=p.iy+dy;if(ix<0||iy<0||ix>=xs.length||iy>=ys.length||inside(xs[ix],ys[iy])||!clear(xs[p.ix],ys[p.iy],xs[ix],ys[iy]))continue;
   const cost=p.cost+Math.abs(xs[ix]-xs[p.ix])+Math.abs(ys[iy]-ys[p.iy])+(p.dir&&p.dir!==dir?16:0)+nearUsed(xs[p.ix],ys[p.iy],xs[ix],ys[iy]),key=ix+','+iy+','+dir;if(best.has(key)&&best.get(key)<=cost)continue;best.set(key,cost);queue.push({ix,iy,dir,cost,parent:p});
  }
 }
 if(!last)return null;const points=[];for(let n=last;n;n=n.parent)points.unshift({x:xs[n.ix],y:ys[n.iy]});points.unshift(a);points.push(b);
 const clean=[];for(const p of points){const n=clean.length;if(n&&clean[n-1].x===p.x&&clean[n-1].y===p.y)continue;if(n>1&&((clean[n-2].x===clean[n-1].x&&p.x===clean[n-1].x)||(clean[n-2].y===clean[n-1].y&&p.y===clean[n-1].y)))clean.pop();clean.push(p);}return clean;
}
// Compatibility entry point for the graph/geometry regression tests.
// The full analyzer is also used by both SVG and Visio exports.
function wireMarks(edges,pins,obstacles){return WG.analyze(edges,pins,obstacles).marks;}

// Spacing repair can slide one leg of a fanout away from the others while
// clearing a foreign wire. Rejoin simple parallel runs on a safe common lane.
// Keep every source/target edge intact for tracing, editing and exports.
function joinFanoutLanes(scene,bySource,ctx,spacing,waypoints){
 let moved=0;
 for(const group of bySource.values()){
  if(group.length<2||group.some(e=>e.manual||waypoints[e.routeKey]||e.bidirectional||e.selection!==group[0].selection))continue;
  const src=scene.points[group[0].source];
  if(!src||!['left','right'].includes(src.side))continue;
  // Only like-directed, two-bend paths can share a trunk without changing
  // the path around a Block. Opposite branches and straight leads stay put.
  const branches=group.filter(e=>e.points.length===3&&e.points[1][0]===e.points[1][2]);
  for(const sign of [-1,1]){
   const legs=branches.filter(e=>Math.sign(scene.points[e.target].y-src.y)===sign);
   if(legs.length<2)continue;
   const lanes=new Set(legs.map(e=>e.points[1][0]));
   const pitch=spacing.requiredGap(false)+2*Math.max(...legs.map(spacing.halfStroke));
   if(lanes.size===1||![...lanes].sort((a,b)=>a-b).some((x,i,xs)=>i&&x-xs[i-1]<pitch))continue;
   const foreign=spacing.index(scene.edges.filter(e=>e.net!==group[0].net).flatMap(e=>
    e.points.map(([x,y,u,v])=>({a:{x,y},b:{x:u,y:v},net:e.net,source:e.source,weight:e.weight}))));
   // Prefer the dedicated Top lane, then the longest existing branch. Bound
   // the search even when a clock has a large number of loads.
   const longest=legs.reduce((p,e)=>Math.abs(scene.points[e.target].y-src.y)>Math.abs(scene.points[p.target].y-src.y)?e:p);
   for(const x of new Set([src.trackX,longest.points[1][0],legs[0].points[1][0]])){
    if(!Number.isFinite(x))continue;
    const candidates=legs.map(e=>{
     const dst=scene.points[e.target];
     return [{x:src.x,y:src.y},{x,y:src.y},{x,y:dst.y},{x:dst.x,y:dst.y}];
    });
    if(!candidates.every((path,i)=>RQ.valid(path,legs[i],scene,ctx)&&!RQ.routeContact(path,legs[i],foreign,scene).count))continue;
    for(let i=0;i<legs.length;i++)if(RQ.applyRoute(scene,legs[i],candidates[i]))moved++;
    break;
   }
  }
 }
 return moved;
}
// r98: a complete scene is CPU-intensive for a dense top. All consumers
// (preview, diagnostics and export) reuse one immutable-by-contract scene
// for an identical serialized workbook. This is a bounded content cache,
// NOT a project reference cache: in-place edits invalidate automatically.
const sceneCache=new Map(), layoutCache=new Map();
function usedModules(p){const names=new Set(p.instances.map(i=>i.module));return p.modules.filter(m=>names.has(m.name));}
// Cache artwork inputs, not source files, unused module sheets or delivery state.
function sceneKey(p){
 const modules=usedModules(p).map(({id,name,ports,parameters})=>({id,name,ports,parameters}));
 const ids=new Set(['top',...modules.map(m=>m.id)]),wb=p.workbook||{};
 const diagrams=Object.fromEntries(Object.entries(wb.diagrams||{}).filter(([id])=>ids.has(id)));
 return JSON.stringify({top:p.top,parameters:p.parameters,modules,instances:p.instances,nets:p.nets,connections:p.connections,assigns:p.assigns,defineConfig:p.defineConfig,workbook:{diagrams,blockTitles:wb.displayNames?.blocks,...Object.fromEntries(['graphPositions','topPortY','wireRoutes','topStyle','graphAutoR99','instanceLayouts','routingSpace','routingCorridorPass','topPortSideCopies','wireLabels'].map(k=>[k,wb[k]]))}});
}
function peek(p){return sceneCache.get(sceneKey(p));}
function prime(p,scene){sceneCache.set(sceneKey(p),scene);while(sceneCache.size>4)sceneCache.delete(sceneCache.keys().next().value);return scene;}

// Geometry-only edits are explicitly excluded: graphPositions, topPortY,
// manual wireRoutes AND Top diagram port ordering cannot trigger expensive
// global automatic routing. Net/port additions still change the signature.
function topologySignature(p,{includeUnused=false}={}){
 const raw=JSON.stringify({instanceLayouts:p.workbook?.instanceLayouts,top:p.top,parameters:p.parameters,modules:(includeUnused?p.modules:usedModules(p)).map(m=>({id:m.id,name:m.name,ports:m.ports,parameters:m.parameters})),instances:p.instances,nets:p.nets,connections:p.connections,assigns:p.assigns,route:p.workbook?.topStyle?.route||'orthogonal'});
 let h1=2166136261,h2=0x9e3779b9;
 for(let i=0;i<raw.length;i++){const c=raw.charCodeAt(i);h1=Math.imul(h1^c,16777619);h2=Math.imul(h2^(c+i),2246822519);}
 return raw.length.toString(36)+':'+(h1>>>0).toString(36)+':'+(h2>>>0).toString(36);
}
// Only geometry-affecting interface IDs, names and endpoint bindings require
// rerouting. Direction / param default changes are electrically revalidated
// separately; they must not destroy the user's adjusted diagram.
function routeIdentity(p,options){
 const p2={...p,modules:p.modules.map(m=>({...m,ports:(m.ports||[]).map(v=>({id:v.id,name:v.name,groupId:v.groupId,side:v.side})),parameters:[]})),parameters:[],instances:p.instances.map(i=>({...i,parameters:{}}))};
 return topologySignature(p2,options);
}
function layoutIdentity(p,{ignoreTopNetNames=false,includeUnused=false}={}){
 // Port IDs keep their positions through label edits. nameBinding records
 // the generated/custom label and changes together with that label.
 const nets=p.nets.filter(n=>n.direction!=='wire').map(n=>ignoreTopNetNames?{...n,name:'',nameBinding:undefined}:n);
 return topologySignature({...p,connections:[],assigns:[],nets},{includeUnused});
}
function pendingFreeze(p){
 const f=p.workbook?.graphAutoR99;
 return f?.version===1&&f.pendingRouting&&f.routes&&f.placed&&(f.layoutIdentity===layoutIdentity(p)||f.layoutIdentity===layoutIdentity(p,{includeUnused:true}))?f:null;
}
function settlingFreeze(p){
 const f=p.workbook?.graphAutoR99;
 return f?.version===1&&f.settlingRouting&&f.routes&&f.placed&&(f.layoutIdentity===layoutIdentity(p)||f.layoutIdentity===layoutIdentity(p,{includeUnused:true}))?f:null;
}
function validFreeze(p){
 const f=p.workbook?.graphAutoR99;
 if(f?.version!==1||f.pendingRouting||f.settlingRouting||!f.routes||!f.placed)return null;
 if(f.routeIdentity===routeIdentity(p)||f.routeIdentity===routeIdentity(p,{includeUnused:true}))return f;
 // r102 snapshots remain readable. They get an identity when the graph is
 // next captured, without losing their exact hand-adjusted polylines.
 if(f.signature===topologySignature(p)||f.signature===topologySignature(p,{includeUnused:true}))return f;
 return null;
}
// A cached scene is a projection. Only a committed edit of placement or size
// can turn that projection into a user-authored layout. Do this inside the
// existing transaction so the history patch also owns the entire snapshot.
function recordResize(before,after){
 const a=before.workbook,b=after.workbook;
 if(!a||!b||before.instances.length!==after.instances.length)return false;
 // An arrangement/repair already supplied its own result. Do not relabel it.
 if(b.graphAutoR99&&JSON.stringify(a.graphAutoR99)!==JSON.stringify(b.graphAutoR99))return false;
 const changes=[];let resizedBlock=false;
 for(let i=0;i<after.instances.length;i++){
  const id=after.instances[i].id;
  if(before.instances[i].id!==id)return false;
  const old=a.graphPositions?.[id],pos=b.graphPositions?.[id];
  const moved=pos&&(pos.x!==old?.x||pos.y!==old?.y);
  const prev=a.instanceLayouts?.[id],next=b.instanceLayouts?.[id];
  const resized=next&&(next.width!==prev?.width||next.height!==prev?.height);
  if(resized)resizedBlock=true;
  if(moved||resized)changes.push({id,pos:moved?pos:null});
 }
 if(!resizedBlock)return false;
 const drawn=peek(before);
 if(!drawn||drawn.previewOnly)return false;
 // Use the actual displayed origins, not the pre-expansion input positions.
 // Freezing before the next paint prevents another automatic placement.
 const snapshot=snapshotScene(after,drawn);
 for(const {id,pos} of changes)if(pos)snapshot.placed[id]={x:pos.x,y:pos.y};
 snapshot.autoSize={...snapshot.autoSize,active:false,manual:true};
 b.graphAutoR99=snapshot;
 // Update endpoints using the same path adjustment as create(). No full
 // synchronous routing job is needed on pointer-up, even on dense designs.
 const layout=create(after,{layoutOnly:true});
 for(const route of Object.values(snapshot.routes)){
  const from=layout.points[route.source],to=layout.points[route.target];
  if(!from||!to)continue;
  const path=frozenPath(route,from,to);
  if(path)route.points=path.map(pt=>[pt.x,pt.y]);
 }
 return true;
}
// Electrical edits and Top label renames retain the drawing until arrange/export.
// A pending snapshot is never accepted as a fully routed geometry snapshot.
function deferConnections(before,after){
 if(before.workbook?.projectId!==after.workbook?.projectId)return false;
 const electrical=p=>JSON.stringify([p.connections,p.assigns,p.nets]);
 if(electrical(before)===electrical(after))return recordResize(before,after);
 if(JSON.stringify(before.workbook?.graphAutoR99)!==JSON.stringify(after.workbook?.graphAutoR99))return false;
 const prior=pendingFreeze(before)||validFreeze(before);
 if(!prior||layoutIdentity(before,{ignoreTopNetNames:true})!==layoutIdentity(after,{ignoreTopNetNames:true}))return false;
 const snapshot=JSON.parse(JSON.stringify(prior));
 snapshot.pendingRouting=true;snapshot.layoutIdentity=layoutIdentity(after);
 delete snapshot.lastRepair;
 after.workbook.graphAutoR99=snapshot;
 return true;
}
const ptsOf=e=>e.points.length?[[e.points[0][0],e.points[0][1]],...e.points.map(v=>[v[2],v[3]])]:[];
function compressed(points){const out=[];for(const p of points){
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
 if(out.length&&out.at(-1).x===p.x&&out.at(-1).y===p.y)continue;
 while(out.length>1&&(out.at(-2).x===out.at(-1).x&&out.at(-1).x===p.x||out.at(-2).y===out.at(-1).y&&out.at(-1).y===p.y))out.pop();out.push(p);
 }return out;}
function frozenLead(a,b,side){
 const lead=IL.escape({...a,side},40);
 const elbow=['top','bottom'].includes(side)?{x:b.x,y:lead.y}:{x:lead.x,y:b.y};
 return compressed([a,lead,elbow,b]);
}
function frozenPath(record,a,b){
 const old=(record?.points||[]).map(p=>({x:p[0],y:p[1]}));if(old.length<2)return null;
 const same=(u,v)=>Math.abs(u.x-v.x)<.001&&Math.abs(u.y-v.y)<.001;
 if(same(old[0],a)&&same(old.at(-1),b))return old;
 let path=old;
 if(!same(old[0],a)){
  const i=Math.min(2,old.length-1),lead=frozenLead(a,old[i],a.side);
  path=[...lead,...old.slice(i+1)];
 }
 if(!same(path.at(-1),b)){
  const i=Math.max(0,path.length-3),lead=frozenLead(b,path[i],b.side).reverse();
  path=[...path.slice(0,i),...lead];
 }
 path=compressed(path);
 return path.length>=2&&path.slice(1).every((p,i)=>p.x===path[i].x||p.y===path[i].y)?path:null;
}
function pendingPath(a,b){
 const first=IL.escape(a,40);
 const last=IL.escape(b,40),y=(first.y+last.y)/2;
 return compressed([a,first,{x:first.x,y},{x:last.x,y},last,b]);
}
function snapshotScene(project,scene){
 return {version:1,signature:topologySignature(project),routeIdentity:routeIdentity(project),
  placed:Object.fromEntries(scene.placed.map(b=>[b.instance.id,{x:b.x,y:b.y}])),
  inputPositions:JSON.parse(JSON.stringify(project.workbook?.graphPositions||{})),
  inputManualRoutes:JSON.parse(JSON.stringify(project.workbook?.wireRoutes||{})),
  routes:Object.fromEntries(scene.edges.map(e=>[e.routeKey,{source:e.source,target:e.target,points:ptsOf(e),manual:!!e.manual}])),autoSize:scene.autoSize};
}
// Move in the displayed coordinate system. Auto.plan consumes pre-spacing
// coordinates, so a displayed destination must never be fed to it again.
function moveBlock(project,id,x,y){
 const drawn=peek(project);
 const base=drawn&&!drawn.previewOnly?snapshotScene(project,drawn):null;
 L.move(project,id,x,y);
 if(!base)return;
 base.autoSize={...base.autoSize,manual:true,active:false};
 project.workbook.graphAutoR99=base;
 // Freeze the displayed origins before resolving the attached endpoints.
 // This uses the same path adjustment as a reopened diagram.
 const layout=create(project,{layoutOnly:true});
 for(const edge of Object.values(base.routes)){
  if(!edge.source.startsWith(id+'::')&&!edge.target.startsWith(id+'::'))continue;
  const a=layout.points[edge.source],b=layout.points[edge.target];
  const path=a&&b&&frozenPath(edge,a,b);
  if(path)edge.points=path.map(p=>[p.x,p.y]);
 }
 base.placed[id]={...project.workbook.graphPositions[id]};
 base.inputPositions[id]={...base.placed[id]};
}
// Saves and drafts are exact document copies. Only a background drawing job
// needs the completed visible routes transferred across the worker boundary.
function withDrawingSnapshot(project,{forWorker=false}={}){
 if(!forWorker)return project;
 const scene=peek(project);if(!scene||scene.previewOnly)return project;
 return {...project,workbook:{...project.workbook,graphAutoR99:snapshotScene(project,scene)}};
}
function layoutScore(x){
 const q=x.routeQualityR98?.summary;
 return 10000*(q?.finalInvalid||0)+1000*(q?.parallelSpacing?.count||0)+100*(x.crossingSummary?.overlaps||0)+(x.crossingSummary?.unresolved||0);
}
function spreadAutomatic(project,scene){
 const candidate=Track.expand(scene,snapshotScene(project,scene),Object.fromEntries(scene.placed.filter(b=>(project.workbook?.layoutLocks||[]).includes(b.instance.id)).map(b=>[b.instance.id,{x:b.x,y:b.y}])));
 if(!candidate)return null;
 const drawing=snap=>create({...project,workbook:{...project.workbook,graphAutoR99:snap}});
 const spread=drawing(candidate);
 if(!spread.routeQualityR98?.summary.parallelSpacing.count&&!spread.crossingSummary.unresolved&&!spread.crossingSummary.overlaps)return spread;
 // Exact corner coincidences still coincide under a monotonic map. Resolve
 // those locally, with the additional room available, before comparing layouts.
 const repaired=structuredClone(spread);
 const spacing=RQ.repairSpacing(repaired,{passes:3});
 const corners=Corner.repairs(repaired,{maxFixes:16});
 if(!spacing.moves&&!corners.fixed)return spread;
 const checked=drawing(snapshotScene(project,repaired));
 return layoutScore(checked)<layoutScore(spread)?checked:spread;
}
function expandSpace(project,scene){
 const locks=new Set(project.workbook?.layoutLocks||[]),pinned=Object.fromEntries(scene.placed.filter(b=>locks.has(b.instance.id)).map(b=>[b.instance.id,{x:b.x,y:b.y}]));
 return Track.expand(scene,snapshotScene(project,scene),pinned);
}
function capture(project){
 const pending=pendingFreeze(project);
 if(pending)return pending;
 const compatible=validFreeze(project);
 if(compatible)return {...compatible,routeIdentity:routeIdentity(project)};
 const scene=create(project);
 return scene.previewOnly?null:snapshotScene(project,scene);
}
// Entry lifecycle, deliberately separate from create(). A saved dirty flag or
// positive r103 repair counter is NOT proof that the present geometry is clean.
function prepare(project,{force=false}={}){
 if(peek(project)?.previewOnly)sceneCache.delete(sceneKey(project));
 const counts=s=>({jump:s.crossingSummary?.unresolved||0,overlap:s.crossingSummary?.overlaps||0,space:s.routeQualityR98?.summary?.parallelSpacing?.count||0,invalid:s.routeQualityR98?.summary?.finalInvalid||0});
 const score=c=>c.invalid*100000+c.overlap*1000+c.space+c.jump;
 const pending=pendingFreeze(project);let pendingScene,pendingCandidate;
 if(pending){
  if(!force)return {snapshot:pending,report:{pendingRouting:true},changed:false};
  pendingScene=create(project);
  // Complete newly connected paths against the existing drawing first. The
  // old routes temporarily act as fixed obstacles, then regain their original
  // manual/automatic status before the validated snapshot is recorded.
  const scene=JSON.parse(JSON.stringify(pendingScene)),manual=scene.edges.map(e=>!!e.manual);
  const wall=scene.items.find(i=>i.role==='top-boundary');
  if(wall)scene.canvasBounds.height=wall.y+wall.height+18;
  for(const edge of scene.edges)if(pending.routes[edge.routeKey])edge.manual=true;
  const context=RQ.contextFor(scene);
  const route=scene.edges.some(e=>!RQ.valid(RQ.ptsOf(e),e,scene,context))?RQ.improve(scene):null;
  const spacing=RQ.repairSpacing(scene,{passes:4}),corners=Corner.repairs(scene,{maxFixes:32});
  scene.edges.forEach((e,i)=>{e.manual=manual[i]&&e.manual;});
  const snapshot=snapshotScene(project,scene);
  const checked=create({...project,workbook:{...project.workbook,graphAutoR99:snapshot}});
  pendingCandidate={scene:checked,c:counts(checked),moved:(route?.summary.changed||0)+spacing.moves+corners.moves,deferred:corners.deferred};
  if(score(pendingCandidate.c)===0){
   const initial=counts(pendingScene),c=pendingCandidate.c;
   snapshot.repairVersion=106;
   snapshot.lastRepair={before:initial.jump,fixed:Math.max(0,initial.jump-c.jump),remaining:c.jump,spacingBefore:initial.space,spacingAfter:c.space,moved:pendingCandidate.moved,deferred:pendingCandidate.deferred};
   return {snapshot,report:snapshot.lastRepair,changed:true};
  }
  project=JSON.parse(JSON.stringify(project));
  delete project.workbook.graphAutoR99.pendingRouting;
  project.workbook.graphAutoR99.settlingRouting=true;
 }
 const original=create(project),previous=validFreeze(project);
 const initial=counts(original);
 // Saved r106 geometry belongs to the user, including later manual edits.
 // Reopening measures the actual drawing; only the repair command may move a track.
 const inspected=!force&&previous?.repairVersion===106;
 const originalResult={scene:original,c:initial,moved:0,deferred:[]};
 const local=s=>{
  const scene=JSON.parse(JSON.stringify(s));let c=counts(s);const SP=dep('WIURoutingSpacingR98','routing-spacing-r98');
  if(pending){const wall=scene.items.find(i=>i.role==='top-boundary');if(wall)scene.canvasBounds.height=wall.y+wall.height+18;}
  let moved=0,deferred=[];
  if(c.space){const r=RQ.repairSpacing(scene,{passes:4});moved=r.moves;}
  if(c.jump||moved){const r=Corner.repairs(scene,{maxFixes:32});c.jump=r.remaining;c.overlap=r.overlaps;moved+=r.moves;deferred=r.deferred;}
  c.space=SP.scan(scene,{limit:0}).count;
  const checked=pending?create({...project,workbook:{...project.workbook,graphAutoR99:snapshotScene(project,scene)}}):scene;
  if(pending)c=counts(checked);
  return {scene:checked,c,moved,deferred};
 };
 // An explicit solver must not replace an already safer pending preview with
 // a worse candidate. Both candidates keep the same electrical endpoints.
 const pendingCounts=pendingScene&&counts(pendingScene);
 let best=pendingCounts&&score(pendingCounts)<=score(initial)?{scene:pendingScene,c:pendingCounts,moved:0,deferred:[]}:originalResult;
 if(pendingCandidate&&score(pendingCandidate.c)<score(best.c))best=pendingCandidate;
 if(!inspected&&original.style.route==='orthogonal'&&(initial.space||initial.jump)&&(previous||original.autoSize?.trackSpace)){
  // Compare the old geometry before it is locally modified: inserting free space can
  // preserve many more existing paths than first individually moving those routes.
  const mayExpand=previous&&(force||previous.repairVersion!==106);
  const expanded=mayExpand?spreadAutomatic(project,original):null;
  const seed=expanded&&score(counts(expanded))<score(initial)?expanded:original;
  const seedCounts=counts(seed);
  const repaired=score(seedCounts)?local(seed):{scene:seed,c:seedCounts,moved:0,deferred:[]};
  if(score(repaired.c)<score(best.c))best=repaired;
  if(seed===original&&mayExpand&&best.moved&&score(best.c)>0){
   const retry=spreadAutomatic(project,best.scene);
   if(retry&&score(counts(retry))<score(best.c)){const r=local(retry);if(score(r.c)<score(best.c))best=r;}
  }
 }
 const {scene,c,moved,deferred}=best,snapshot=snapshotScene(project,scene);
 const before=pendingScene?counts(pendingScene):initial;
 snapshot.repairVersion=106;
 snapshot.lastRepair={before:before.jump,fixed:Math.max(0,before.jump-c.jump),remaining:c.jump,spacingBefore:before.space,spacingAfter:c.space,moved,deferred};
 return {snapshot,report:snapshot.lastRepair,changed:!!pending||best!==originalResult};
}

function create(project,{fast=false,full=false,layoutOnly=false}={}){
 const cacheKey=sceneKey(project);
 if(!layoutOnly&&sceneCache.has(cacheKey)&&!(full&&sceneCache.get(cacheKey).previewOnly)){
  const result=sceneCache.get(cacheKey);
  sceneCache.delete(cacheKey);sceneCache.set(cacheKey,result);
  return result;
 }
 if(layoutOnly&&layoutCache.has(cacheKey))return layoutCache.get(cacheKey);
 if(!fast&&!layoutOnly)root.WIURouteProgress?.({phase:'配置方塊與接腳'});
 const pending=pendingFreeze(project),settling=settlingFreeze(project),frozen=pending||settling||validFreeze(project);
 const automatic=!frozen||!!settling;
 const S=root.WIUDiagramStyle||(typeof require==='function'?require('./diagram-style'):null),style=S.settings(project),rawPlaced=L.layout(project),top=L.topPorts(project),ends=G.endpoints(project),endByKey=new Map(ends.map(e=>[e.key,e])),rows=A.pinRows(project),points=new Map(),items=[],edges=[],notes=[],groups=[],labels=[];
 const topDiagram=W.makeDiagram(project,'top'),topRows={},topGroups=[];
 const topParameterText=(project.parameters||[]).map(p=>(p.local?'localparam ':'parameter ')+(p.type?p.type+' ':'')+p.name+' = '+p.value).join('    ·    ');
 const topParameterLines=topParameterText?wrap(topParameterText,860,11):[];
 const headerBottom=66+topParameterLines.length*18;
 for(const side of ['left','right']){let previous=headerBottom-4,lastGroup='';topRows[side]=[];top[side].forEach((p,index)=>{if(!p)return;const sig=topDiagram.signals[side].find(s=>s.id===p.id),g=topDiagram.groups[side].find(g=>g.id===sig?.groupId),key=g?S.groupKey('top',side,g.id):'',changed=key!==lastGroup,y=Math.max(Math.max(project.workbook.topPortY?.[p.id]||112+index*48,headerBottom+42),previous+44+(changed?34:0));topRows[side].push({p,index,y,g,key});if(g){if(changed)topGroups.push({key,name:W.groupLabel(topDiagram,side,g.id),side,top:y-40,bottom:y+22,color:S.color(project,key,topDiagram.groups[side].indexOf(g),g.name,g.color),moduleId:'top',members:[]});const gg=topGroups.at(-1);gg.bottom=y+22;gg.members.push(p.name);}previous=y;lastGroup=key;});}
 const outer= Math.max(290,...project.nets.filter(n=>n.direction!=='wire').map(n=>measure(n.name,'12px')+42)),leftX=outer;
 const trackSpace=frozen?.autoSize?.trackSpace;
 if(trackSpace){
  const Y=v=>Track.mapped(trackSpace.y,v);
  for(const rows of Object.values(topRows))for(const row of rows)row.y=Y(row.y);
  for(const g of topGroups){g.top=Y(g.top+40)-40;g.bottom=Y(g.bottom-22)+22;}
 }
 const autoSize=frozen?{placed:rawPlaced.map(b=>{const initial=frozen.placed[b.instance.id],original=frozen.inputPositions?.[b.instance.id],current=project.workbook?.graphPositions?.[b.instance.id];const changed=JSON.stringify(current||null)!==JSON.stringify(original||null);return {...(trackSpace?Track.block(b,trackSpace):b),x:changed&&current?current.x:initial?.x??b.x,y:changed&&current?current.y:initial?.y??b.y};}),expansion:{...frozen.autoSize}}:rawPlaced.some(b=>b.shape==='bar')?{placed:rawPlaced,expansion:{active:false,changedInstances:0,widthAdded:0,heightAdded:0}}:Auto.plan(project,rawPlaced,{leftX,headerBottom}),placed=autoSize.placed;
 // Reserve distinct outer lanes before routing. Different Top nets must
 // never collapse onto the same generic 40-unit escape column.
 const topLanes=frozen?.autoSize?.topLanes||(!frozen&&!(project.workbook.layoutLocks||[]).length?{pitch:28,left:topRows.left.length,right:topRows.right.length}:null);
 if(topLanes){autoSize.expansion.topLanes=topLanes;if(!frozen&&placed.length){const dx=Math.max(0,leftX+120+topLanes.left*topLanes.pitch-Math.min(...placed.map(b=>b.x)));if(dx){for(const b of placed)b.x+=dx;autoSize.expansion.widthAdded=(autoSize.expansion.widthAdded||0)+dx;autoSize.expansion.changedInstances=placed.length;}}}
 // Keep reserved lanes for dense and previously saved drawings. Small new
 // graphs need only the corridor that actually carries the right-side pins.
 const trunkOrder=new Map();
 if(!frozen&&topLanes&&placed.length>=12&&project.connections.length>=500&&style.route==='orthogonal'&&!Object.keys(project.workbook?.graphPositions||{}).length&&!Object.keys(project.workbook?.wireRoutes||{}).length&&!placed.some(b=>b.shape==='bar')){
   const counts=new Map();for(const row of rows)if(row.expr&&row.port.direction==='input')counts.set(row.expr,(counts.get(row.expr)||0)+1);
   for(const row of topRows.left)if(row.p.direction==='input'&&(counts.get(row.p.name)||0)>=Math.max(6,placed.length*.35)&&trunkOrder.size<8)trunkOrder.set(row.p.name,trunkOrder.size);
   if(trunkOrder.size){
     const extra=trunkOrder.size*34+56;
     const columns=new Map();for(const b of placed){const items=columns.get(b.x)||[];items.push(b);columns.set(b.x,items);}
     for(const col of columns.values())col.sort((a,b)=>a.y-b.y).forEach((b,i)=>{b.y+=extra+i*92;});
     autoSize.expansion.highFanout=trunkOrder.size;autoSize.expansion.changedInstances=placed.length;
   }
 }
 // r149. Assign one track to each simultaneous forward connection
 // in adjacent columns. Only fresh automatic layouts may grow in width.
 const channelX=new Map();
 if(!frozen&&topLanes&&placed.length>=12&&project.connections.length>=500&&style.route==='orthogonal'&&!Object.keys(project.workbook?.graphPositions||{}).length&&!Object.keys(project.workbook?.wireRoutes||{}).length&&!placed.some(b=>b.shape==='bar')){
   const columns=[...new Set(placed.map(b=>b.x))].sort((a,b)=>a-b), byPin=new Map(),byNet=new Map(),bins=columns.map(()=>[]);
   for(const b of placed){
     const column=columns.indexOf(b.x);
     for(const side of ['left','right'])for(const pt of b.columns[side])if(pt)byPin.set(b.instance.id+'::'+pt.port.name,{column,y:b.y+pt.y,side});
   }
   for(const row of rows)if(row.port.direction==='output'&&row.expr&&byPin.has(row.key))byNet.set(row.expr,{...byPin.get(row.key),key:row.key});
   for(const row of rows)if(row.port.direction==='input'&&row.expr){
     const a=byNet.get(row.expr),b=byPin.get(row.key);
     if(a?.side==='right'&&b?.side==='left'&&a.column+1===b.column&&a.y!==b.y){
       bins[a.column].push({key:a.key+'\n'+row.key,a:a.y,b:b.y,lo:Math.min(a.y,b.y),hi:Math.max(a.y,b.y)});
     }
   }
   let dx=0;
   for(let i=0;i<columns.length;i++){
     const col=placed.filter(b=>b.x===columns[i]&&!b._shift149);
     for(const b of col){b.x+=dx;b._shift149=true;}
     if(!bins[i].length)continue;
     const left=Math.max(...col.map(b=>b.x+b.width)),next=columns[i+1]+dx;
     const allocate=list=>{
       const ends=[];
       for(const row of list.sort((a,b)=>a.lo-b.lo||a.hi-b.hi)){
         let track=ends.findIndex(y=>y+20<row.lo);
         if(track<0)track=ends.length;
         ends[track]=row.hi;row.track=track;
       }
       return ends.length;
     };
     const down=allocate(bins[i].filter(r=>r.b>r.a)),up=allocate(bins[i].filter(r=>r.b<r.a));
     const need=190+trunkOrder.size*26+18*(up+down);
     const extra=Math.max(0,need-(next-left));
     for(const r of bins[i])channelX.set(r.key,left+88+18*(r.b>r.a?up+down-1-r.track:r.track));
     dx+=extra;
   }
   for(const b of placed)delete b._shift149;
   if(dx){autoSize.expansion.widthAdded=(autoSize.expansion.widthAdded||0)+dx;autoSize.expansion.changedInstances=placed.length;}
 }
 if(!frozen&&topLanes&&project.connections.length>100&&placed.length<=12&&!Object.keys(project.workbook?.wireRoutes||{}).length){
   // Keep enough room for jump envelopes in the boundary lanes.
   topLanes.pitch=22;
   if(project.connections.length>400&&!placed.some(b=>b.shape==='bar')){
     const dy=Math.max(0,headerBottom+200-Math.min(...placed.map(b=>b.y)));
     for(const b of placed)b.y+=dy;
   }
 }
 const compactSide=!frozen&&topLanes&&placed.length<=5&&project.connections.length<=40
   &&!Object.keys(project.workbook.wireRoutes||{}).length&&!trackSpace;
 const gutter=frozen?.autoSize?.rightReserve??(compactSide?184:580);
 const rightReserve=Math.max(gutter,topLanes?120+topLanes.right*topLanes.pitch:0);
 if(compactSide)autoSize.expansion.rightReserve=rightReserve;
 const rightX=Math.max(leftX+1050,...placed.map(b=>b.x+b.width+rightReserve))+(autoSize.expansion.extraRight||0),width=rightX+outer+24,height=Math.max(500,...placed.map(b=>b.y+b.height+(b.barColumns?.bottom.length?140:70)),150+Math.max(top.left.length,top.right.length)*48,...Object.values(topRows).flat().map(r=>r.y+100))+(autoSize.expansion.extraBottom||0);
 const rawHeight=Math.max(500,...rawPlaced.map(b=>b.y+b.height+(b.barColumns?.bottom.length?140:70)),150+Math.max(top.left.length,top.right.length)*48,...Object.values(topRows).flat().map(r=>r.y+100));
 if(!frozen)autoSize.expansion.heightAdded=Math.max(0,height-rawHeight);
 if(!frozen)autoSize.expansion.active=(autoSize.expansion.changedInstances>0||autoSize.expansion.widthAdded>0||autoSize.expansion.heightAdded>0);
 const obstacles=placed.map(b=>({x:b.x,y:b.y,width:b.width,height:b.height}));
 const denseRouting=!!root.WIUInteractiveRouting&&project.connections.length>140;
 const quickRouter=(denseRouting||topLanes)?FastRoute.router(obstacles,{trunkOrder,channelX,minX:leftX+30,maxX:rightX-30,minY:headerBottom+30,maxY:height-48,leftLaneEnd:topLanes?leftX+64+topLanes.left*topLanes.pitch:null,rightLaneStart:topLanes?rightX-64-topLanes.right*topLanes.pitch:null}):null;
 const ink=style.monochrome?'#222222':'#392849',muted=style.monochrome?'#555555':'#615a67';
 const note=(label,value,kind='expression')=>notes.push({label,value:String(value),kind});
 const text=(value,x,y,align='start',options={})=>{const t=D.text(value,x,y,align,{size:12,color:ink,...options},measure);items.push(t);return t;};
 const line=(x1,y1,x2,y2,o={})=>items.push({type:'line',x1,y1,x2,y2,color:ink,weight:1,...o});
 const rect=(x,y,width,height,o={})=>items.push({type:'rect',x,y,width,height,color:ink,weight:1,...o});
 const glyph=(x,y,direction,side,color,key)=>{
  const [dx,dy]=IL.vector(side),sign=direction==='output'?1:-1;
  const shape=direction==='inout'?[[-7,0],[-3,-5],[3,-5],[7,0],[3,5],[-3,5]]:[[-7,-5],[1,-5],[7,0],[1,5],[-7,5]];
  const pts=shape.map(([along,across])=>[x+along*dx*sign-across*dy,y+along*dy*sign+across*dx]);
  items.push({type:'polygon',points:pts,color,fill:'#ffffff',weight:1.4,role:'directional-port',key});
 };
 const pinWidth=(port,key,x,y,side,color)=>{
  const label=D.pinWidthLabel(port.range,endByKey.get(key)?.width);if(!label)return;
  const [dx,dy]=IL.vector(side),cx=x+dx*25,cy=y+dy*25;
  line(x+dx*7,y+dy*7,x+dx*40,y+dy*40,{color,weight:1.7,role:'pin-width-lead',key});
  line(cx-4,cy+5,cx+4,cy-5,{color,weight:1.2,role:'bus-slash',key});
  text(label,cx,dy?cy+dy*15:cy-13,'middle',{size:10,color,role:'port-width',key});
 };
 rect(leftX,18,rightX-leftX,height-36,{fill:'#ffffff',weight:1.7,role:'top-boundary'});
 rect(leftX,18,rightX-leftX,headerBottom-18,{fill:style.monochrome?'#eeeeee':'#f0ecf4',role:'top-cap'});
 text(project.top,leftX+20,43,'start',{size:20,bold:true,role:'top-name'});
 topParameterLines.forEach((line,i)=>text(line,leftX+20,66+i*18,'start',{size:11,role:'top-parameter',color:muted}));
 const drawGroup=(g,gx,gy,gw,gh,cc)=>{const tw=measure(g.name,'12px')*1.14+28,center=gx+gw/2,ty=gy+11;
    const title=(xx,align='start',bg=false)=>{if(bg)rect(align==='middle'?xx-tw/2:xx-8,gy,tw,23,{fill:cc,color:cc,role:'group-header',group:g.key});text(g.name,xx,ty,align,{size:12,bold:true,color:bg?'#ffffff':cc,role:'group-name',group:g.key});};
    if(style.group==='06')title(gx+9,'start',true);
    if(style.group==='07'){line(gx,ty,gx+gw,ty,{color:cc});title(center,'middle',true);line(gx,gy+gh,gx+gw,gy+gh,{color:cc});}
    if(style.group==='10'||style.group==='13'){rect(gx,gy+11,gw,gh-11,{color:cc,dash:style.group==='13',role:'group-frame'});const tx=style.group==='10'?center:gx+12;rect(style.group==='10'?tx-tw/2:tx-7,gy,tw,24,{fill:'#ffffff',color:'#ffffff'});title(tx,style.group==='10'?'middle':'start');}
    if(style.group==='14'){rect(gx,gy,gw,24,{color:cc,fill:'#ffffff',role:'group-header'});rect(gx,gy,6,24,{fill:cc,color:cc});title(gx+16);}
    if(style.group==='15'){title(gx+9);line(gx,gy+23,gx+gw,gy+23,{color:cc});line(gx,gy+26,gx+gw,gy+26,{color:cc});line(gx,gy+gh,gx+gw,gy+gh,{color:cc});}
 };
 const paint=[];
 // Tag all artwork belonging to an instance: native Visio groups must move
 // Block, labels and port glyphs together, not just the backing rectangle.
 const paintFor=(owner,fn)=>paint.push(()=>{const start=items.length;fn();for(let j=start;j<items.length;j++)items[j].ownerInstance=owner;});
 for(const b of placed){const {instance:i,module:m,x,y,width:bw}=b;
  const alias=project.workbook?.displayNames?.blocks?.[i.id],heading=alias??m.name;
  const titleSize=alias?Math.min(17,17*(bw-34)/Math.max(1,measure(heading,'bold 17px')*1.1)):17;
  if(b.shape==='bar'){
   paintFor(i.id,()=>{
    rect(x,y,bw,b.height,{fill:'#ffffff',weight:1.4,role:'instance',instance:i.id});
    text(heading,x+18,y+25,'start',{size:titleSize,bold:true,role:'module-name'});text(i.name+' · 水平長條',x+18,y+45,'start',{size:11,color:muted,role:'instance-name'});
    b.parameterRows.forEach((r,j)=>text(r.text,x+18,y+68+j*21,'start',{size:11,color:muted,role:'instance-parameter',instance:i.id,parameter:r.name,source:r.source}));
    for(const g of b.barGroups){const gy=g.side==='top'?y+b.headerHeight:y+b.height-b.detailHeight+8;
     text(g.name+' · '+g.members.length+' pins',x+g.x+6,gy,'start',{size:12,bold:true,role:'bar-group-name'});
    }
   });
   for(const side of ['top','bottom'])for(const row of b.barColumns[side]){
    const p=row.port,key=i.id+'::'+p.name,e=endByKey.get(key),px=x+row.x,py=y+row.y,ly=y+row.labelY;
    points.set(key,{x:px,y:py+(side==='top'?-7:7),side,key,instance:i.id,row,group:i.id+'::bar::'+row.group,padX:px,padY:py});
    paintFor(i.id,()=>{
     glyph(px,py,p.direction,side,muted,key);
     pinWidth(p,key,px,py,side,muted);
     if(p.waveType==='clock')items.push(...D.clockMarker(px,py+(side==='top'?17:-17),{monochrome:style.monochrome,key}));
     if(!row.compact){line(px,py+(side==='top'?1:-1)*(p.waveType==='clock'?28:7),px,ly,{color:'#b7c5c3',weight:.6,dash:true,role:'pin-label-leader'});
      text(p.name,px-9,ly,'end',{size:12,role:'port-name',key});
     }
     if(e?.expr==null)text('○',px,py+(side==='top'?-18:18),'middle',{size:10,role:'unconfigured',key});else if(e.expr==='')text('×',px,py+(side==='top'?-18:18),'middle',{size:10,role:'open',key});
    });
    if(e?.expr==null)note(i.name+'.'+p.name,'未設定','unconfigured');else if(e.expr==='')note(i.name+'.'+p.name,'刻意留空（NC）','open');
   }
   continue;
  }
  paintFor(i.id,()=>{rect(x,y,bw,b.height,{fill:'#ffffff',weight:1.4,role:'instance',instance:i.id});rect(x,y,bw,54,{fill:style.monochrome?'#eeeeee':'#f0ecf4',role:'instance-header'});text(heading,x+16,y+20,'start',{size:titleSize,bold:true,role:'module-name'});text(i.name,x+16,y+41,'start',{size:11,color:muted,role:'instance-name'});});
  if(b.parameterRows.length)paintFor(i.id,()=>{
   b.parameterRows.forEach((r,j)=>text(r.text,x+16,y+70+j*21,'start',{size:11,color:r.error?(style.monochrome?'#222222':'#9b302b'):muted,role:'instance-parameter',instance:i.id,parameter:r.name,source:r.source}));
   line(x+12,y+54+b.parameterHeight,x+bw-12,y+54+b.parameterHeight,{color:style.monochrome?'#bbbbbb':'#ddd6e4'});
  });
  for(const g of b.groups){const gx=x+(g.side==='left'?10:bw/2+4),gw=bw/2-14,gy=y+g.y,gh=g.bottom-g.y+4,cc=g.color;groups.push({...g,instance:i.id,x:gx,y:gy,width:gw,height:gh});
   paintFor(i.id,()=>drawGroup(g,gx,gy,gw,gh,cc));
  }
  for(const side of ['left','right'])for(const row of b.columns[side]){if(!row)continue;const p=row.port,key=i.id+'::'+p.name,px=side==='left'?x:x+bw,py=y+row.y,align=side==='left'?'start':'end',lx=px+(side==='left'?1:-1)*(p.waveType==='clock'?34:17),g=b.groups.find(g=>g.side===side&&g.id===row.group),cc=g?.color||muted,e=endByKey.get(key);
   points.set(key,{x:px+(side==='left'?-7:7),y:py,side,key,instance:i.id,row,group:g?.key,padX:px});
   paintFor(i.id,()=>{glyph(px,py,p.direction,side,cc,key);pinWidth(p,key,px,py,side,cc);if(p.waveType==='clock')items.push(...D.clockMarker(px+(side==='left'?17:-17),py,{monochrome:style.monochrome,key}));text(p.name,lx,py,align,{size:12,role:'port-name',key});row.comment.forEach((c,k)=>text(c,lx,py+17+k*15,align,{size:10,color:muted,role:'port-comment',key}));if(e?.expr==null)text('○',px+(side==='left'?-13:13),py,'middle',{size:9,color:style.monochrome?'#555555':'#8c6f4e',role:'unconfigured',key});else if(e.expr==='')text('×',px+(side==='left'?-13:13),py,'middle',{size:10,role:'open',key});});
   if(e?.expr==null)note(i.name+'.'+p.name,'未設定','unconfigured');else if(e.expr==='')note(i.name+'.'+p.name,'刻意留空（NC）','open');if(e?.expr&&!identifier(e.expr))note(i.name+'.'+p.name,e.expr,'expression');
  }
 }
 // Keep external group titles next to the pin column even with short names.
 const titleWidth=Math.min(outer-24,Math.max(104,...topGroups.map(g=>Math.ceil(measure(g.name,'12px')*1.14+40)),
   ...Object.values(topRows).flat().map(r=>measure(r.p.name,'12px')+36)));
 for(const g of topGroups){groups.push(g);paint.push(()=>drawGroup(g,g.side==='left'?leftX-titleWidth-12:rightX+12,g.top,titleWidth,g.bottom-g.top,g.color));}
 for(const side of ['left','right'])topRows[side].forEach(({p,index,y,g,key:gkey})=>{const key='top::'+p.id,x=side==='left'?leftX:rightX,cc=g?S.color(project,gkey,topDiagram.groups[side].indexOf(g),g.name,g.color):muted;
  points.set(key,{x:x+(side==='left'?7:-7),y,side:side==='left'?'right':'left',outerSide:side,key,index,group:gkey,padX:x,splitNetId:frozen?.autoSize?.splitSourceIds?.[key],...(topLanes?{trackX:x+(side==='left'?1:-1)*((topLanes.start||48)+index*topLanes.pitch)}:{})});

  paint.push(()=>{glyph(x,y,p.direction,side,cc,key);pinWidth(p,key,x,y,side==='left'?'right':'left',cc);if(p.waveType==='clock')items.push(...D.clockMarker(x+(side==='left'?17:-17),y,{monochrome:style.monochrome,key}));text(p.name,x+(side==='left'?-18:18),y,side==='left'?'end':'start',{size:12,bold:true,role:'top-port-name',key});if(p.comment)text(p.comment,x+(side==='left'?-18:18),y+17,side==='left'?'end':'start',{size:10,color:muted,role:'port-comment',key});});
 });
 // Group mode uses this layout for physical sides and relative ordering.
 // Its compact projection has separate view coordinates. A layout-only cache
 // cannot masquerade as a finished scene or suppress full routing repairs.
 if(layoutOnly){
  const layout={layoutOnly:true,placed,points:Object.fromEntries(points),groups,topBoundary:{left:leftX,right:rightX,headerBottom,bottom:height-18,lanes:topLanes},width,height,style,autoSize:autoSize.expansion};
  layoutCache.set(cacheKey,layout);while(layoutCache.size>4)layoutCache.delete(layoutCache.keys().next().value);
  return layout;
 }
 const drawn=new Set(),named=new Set(),labelOverflow=[];
 const overlaps=(a,b,pad=7)=>a.x<b.x+b.width+pad&&a.x+a.width>b.x-pad&&a.y<b.y+b.height+pad&&a.y+a.height>b.y-pad;
 const routedWaypoints=project.workbook?.wireRoutes||{};
 const manualRoute=(a,b,waypoint)=>{
  const x=Number(waypoint?.x),y=Number(waypoint?.y);if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  const aa=IL.escape(a,40),bb=IL.escape(b,40);
  const candidates=[a,aa,{x,y:aa.y},{x,y},{x:bb.x,y},bb,b];
  const hit=candidates.slice(1).some((pt,j)=>{const q=candidates[j];return obstacles.some(o=>{
   if(pt.x===q.x)return pt.x>o.x+2&&pt.x<o.x+o.width-2&&Math.max(pt.y,q.y)>o.y+2&&Math.min(pt.y,q.y)<o.y+o.height-2;
   if(pt.y===q.y)return pt.y>o.y+2&&pt.y<o.y+o.height-2&&Math.max(pt.x,q.x)>o.x+2&&Math.min(pt.x,q.x)<o.x+o.width-2;
   return true;
  });});
  return hit?null:candidates.filter((pt,j)=>!j||pt.x!==candidates[j-1].x||pt.y!==candidates[j-1].y);
 };

 const connect=(source,target,net,bidirectional=false,selection='')=>{
  const a=points.get(source),b=points.get(target);if(!a||!b||source===target)return;const signature=source+'|'+target+'|'+net;if(drawn.has(signature))return;drawn.add(signature);
  const stableEndpoint=key=>{if(key.startsWith('top::'))return key;const split=key.indexOf('::');if(split<0)return key;const id=key.slice(0,split),portName=key.slice(split+2),instance=project.instances.find(i=>i.id===id),module=project.modules.find(m=>m.name===instance?.module),port=module?.ports.find(p=>p.name===portName);return id+'::'+(port?.id||portName);};
  const netId=project.nets.find(n=>n.name===net)?.id||net,routeKey=stableEndpoint(source)+'|'+stableEndpoint(target)+'|'+netId,manualSetting=routedWaypoints[routeKey];
  let path=frozen?.routes?.[routeKey]?frozenPath(frozen.routes[routeKey],a,b):pending||fast?pendingPath(a,b):quickRouter?quickRouter.route(a,b,net,edges.length):route(a,b,obstacles,edges.length,edges,net,labels,{minX:leftX+14,maxX:rightX-14}),routed=!!path,manual=!!frozen?.routes?.[routeKey]?.manual;
  if(manualSetting&&(!frozen||JSON.stringify(manualSetting)!==JSON.stringify(frozen.inputManualRoutes?.[routeKey]))){const test=manualRoute(a,b,manualSetting);if(test){path=test;manual=true;}else note(net,'已自動避開 Block；儲存的手動轉折路徑不安全','routing');}
  if(!fast&&style.route==='curve'&&!manual&&automatic){
   const dx=Math.max(60,Math.min(260,Math.abs(b.x-a.x)*.5)),c1=IL.escape(a,dx),c2=IL.escape(b,dx);
   const curve=Array.from({length:49},(_,j)=>{const t=j/48,s=1-t;return {x:s*s*s*a.x+3*s*s*t*c1.x+3*s*t*t*c2.x+t*t*t*b.x,y:s*s*s*a.y+3*s*s*t*c1.y+3*s*t*t*c2.y+t*t*t*b.y};});
   const crosses=curve.slice(1,-1).some(pt=>obstacles.some(o=>pt.x>o.x+2&&pt.x<o.x+o.width-2&&pt.y>o.y+2&&pt.y<o.y+o.height-2));
   const curveBox={minX:Math.min(a.x,b.x)-30,maxX:Math.max(a.x,b.x)+30,minY:Math.min(a.y,b.y)-80,maxY:Math.max(a.y,b.y)+80};
   const curveSamples=curve.filter((_,k)=>k%6===0||k===48);
   const curveCrowded=edges.some(e=>e.net!==net&&e.points.some(([x1,y1,x2,y2],k)=>k%6===0&&Math.max(x1,x2)>=curveBox.minX&&Math.min(x1,x2)<=curveBox.maxX&&Math.max(y1,y2)>=curveBox.minY&&Math.min(y1,y2)<=curveBox.maxY&&curveSamples.some(pt=>Math.hypot(pt.x-(x1+x2)/2,pt.y-(y1+y2)/2)<WIRE_LABEL_PITCH*.58)))||labels.some(l=>l.net!==net&&curveSamples.some(pt=>pt.x>l.x-9&&pt.x<l.x+l.width+9&&pt.y>l.y-9&&pt.y<l.y+l.height+9));
   if((!crosses&&!curveCrowded)||!path)path=curve;else{const smooth=[path[0]];for(let j=1;j<path.length-1;j++){const p=path[j],prev=path[j-1],next=path[j+1],r=Math.min(24,Math.hypot(p.x-prev.x,p.y-prev.y)/3,Math.hypot(next.x-p.x,next.y-p.y)/3),norm=(p,q,d)=>({x:p.x+(q.x-p.x)/Math.hypot(q.x-p.x,q.y-p.y)*d,y:p.y+(q.y-p.y)/Math.hypot(q.x-p.x,q.y-p.y)*d}),u=norm(p,prev,r),v=norm(p,next,r);smooth.push(u);for(let k=1;k<=8;k++){const t=k/8,s=1-t;smooth.push({x:s*s*u.x+2*s*t*p.x+t*t*v.x,y:s*s*u.y+2*s*t*p.y+t*t*v.y});}}smooth.push(path.at(-1));path=smooth;}
  }
  if(!path){path=[a,{x:(a.x+b.x)/2,y:a.y},{x:(a.x+b.x)/2,y:b.y},b];note(net,'通道不足；請移動 block','routing');}
  const cc=style.monochrome?'#444444':groups.find(g=>g.key===a.group||g.key===b.group)?.color||'#68778c';
  // Pad glyph already encodes port direction: never add electrical arrows.
  items.push({type:'path',points:path.map(p=>[p.x,p.y]),color:cc,weight:endByKey.get(source)?.width>1||endByKey.get(target)?.width>1?1.7:1.2,endArrow:false,startArrow:false,role:'connection',net,selection,source,target,routeKey,groupObject:'net:'+net});
  const segments=path.slice(1).map((p,j)=>[path[j].x,path[j].y,p.x,p.y]);
  const mid=path[Math.floor(path.length/2)],handle=manual&&manualSetting?{x:manualSetting.x,y:manualSetting.y}:{x:mid.x,y:mid.y};
  edges.push({source,target,net,selection,routeKey,bidirectional,points:segments,routed,manual,handle,color:cc});
  if(!fast&&edges.length%8===0)root.WIURouteProgress?.({phase:'計算避障路徑',done:edges.length});
  if(!fast&&!denseRouting&&style.showWireNames&&!named.has(net)){
   const value=net,primary=!named.has(net);
   named.add(net);
   const segmentsByLength=segments.slice().sort((a,b)=>Math.hypot(b[2]-b[0],b[3]-b[1])-Math.hypot(a[2]-a[0],a[3]-a[1]));
   const available=segmentsByLength.filter(v=>Math.hypot(v[2]-v[0],v[3]-v[1])>35);
   const horizontal=available.filter(v=>Math.abs(v[1]-v[3])<.1&&Math.abs(v[2]-v[0])>measure(value,'11px')*1.14+40);
   const spots=[...horizontal,...available].slice(0,36).flatMap(v=>{
    const middle={x:(v[0]+v[2])/2,y:(v[1]+v[3])/2};
    return [middle,{x:middle.x,y:middle.y-21},{x:middle.x,y:middle.y+21},{x:middle.x,y:middle.y-44},{x:middle.x,y:middle.y+44}];
   });
   let t=null;
   for(const pos of spots){const candidate=D.text(value,pos.x,pos.y,'middle',{size:11,color:cc,role:'net-label',net,groupObject:'net:'+net},measure);
    if(candidate.x<leftX+12||candidate.x+candidate.width>rightX-12||candidate.y<50||candidate.y+candidate.height>height-10)continue;
    if(obstacles.some(o=>overlaps(candidate,o,9))||labels.some(l=>overlaps(candidate,l,10)))continue;
    // Provisional router spacing hints only. Final labels clear every net after routing.
    const coversForeign=edges.some(edge=>edge.net!==net&&edge.points.some(([x1,y1,x2,y2])=>{
     const lx=candidate.x-6,rx=candidate.x+candidate.width+6,ty=candidate.y-6,by=candidate.y+candidate.height+6;
     if(Math.abs(x1-x2)<.1)return x1>=lx&&x1<=rx&&Math.max(y1,y2)>=ty&&Math.min(y1,y2)<=by;
     if(Math.abs(y1-y2)<.1)return y1>=ty&&y1<=by&&Math.max(x1,x2)>=lx&&Math.min(x1,x2)<=rx;
     return false;
    }));
    if(coversForeign)continue;
    t=candidate;break;
   }
   if(t){t.primary=primary;labels.push(t);}
   else labelOverflow.push({value,cc,net,primary,source,target,number:edges.length});
  }
 };
 const drivers=new Map(),aliases=new Map(),externalInputs=new Map(project.nets.filter(n=>n.direction==='input').map(n=>[n.name,'top::'+n.id]));
 const append=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value);};
 for(const row of rows)if(row.port.direction==='output'&&row.expr)append(drivers,row.expr,row.key);
 for(const assign of project.assigns||[])if(identifier(assign.expr))append(aliases,assign.target,assign.expr);
 const sourcesFor=(name,seen=new Set())=>{
  if(!identifier(name)||seen.has(name))return [];
  const visited=new Set(seen);visited.add(name);
  const direct=[...(drivers.get(name)||[])];
  if(externalInputs.has(name))direct.push(externalInputs.get(name));
  for(const alias of aliases.get(name)||[])direct.push(...sourcesFor(alias,visited));
  const unique=[...new Set(direct)];
  if(unique.length>1){note(name,'同一訊號有多個可能來源，請先修正 driver','electrical');return [];}
  return unique;
 };
 const effectiveProject=C.projectView(project),topContext=C.resolveParameters({parameters:effectiveProject.parameters||[]},{}).context;
 for(const r of rows){
  if(r.port.direction!=='input'||!r.expr)continue;
  let ref,expanded;try{expanded=C.expandDefines(r.expr,project);ref=C.parseExpression(expanded);}catch{continue;}
  if(!['ref','select'].includes(ref.kind))continue;
  if(ref.kind==='select')try{C.expressionInfo(ref,effectiveProject.nets,topContext);}catch{continue;}
  const selection=ref.kind==='select'?expanded.trim().slice(expanded.indexOf('[')).replace(/\s+/g,''):'';
  const sources=sourcesFor(ref.name);for(const source of sources)connect(source,r.key,ref.name,false,selection);
  if(!sources.length)note(r.instanceName+'.'+r.port.name,r.expr+'（未找到可直繪的驅動端）','unresolved');
  else if(selection){const at=notes.findIndex(n=>n.kind==='expression'&&n.label===r.instanceName+'.'+r.port.name);if(at>=0)notes.splice(at,1);}
 }
 for(const n of project.nets.filter(n=>n.direction==='output'))for(const source of sourcesFor(n.name))connect(source,'top::'+n.id,n.name);
 const inoutNames=new Set(rows.filter(r=>r.port.direction==='inout'&&identifier(r.expr)).map(r=>r.expr));
 for(const name of inoutNames){const pins=rows.filter(r=>r.port.direction==='inout'&&r.expr===name).map(r=>r.key),port=project.nets.find(n=>n.name===name&&n.direction==='inout');if(port)pins.unshift('top::'+port.id);for(let i=1;i<pins.length;i++)connect(pins[0],pins[i],name,true);}

 // Deterministic common-lead fanout for Top inputs feeding several instance
 // inputs. All branches share ONE entry and one vertical trunk outside the
 // leftmost Block; there are no parallel duplicate sources beside the pad.
 // Other nets retain their prior routes. This does not alter RTL bindings.
 const bySource=new Map();
 for(const e of edges){const key=e.net+'\u0000'+e.source;const a=bySource.get(key)||[];a.push(e);bySource.set(key,a);}
 const fanoutGroups=[...bySource.values()].filter(g=>g.length>1&&g[0].source.startsWith('top::')&&points.get(g[0].source)?.outerSide==='left').sort((a,b)=>a[0].net.localeCompare(b[0].net));
 const firstBlockX=Math.min(...placed.map(b=>b.x));
 const tapLabelGutter=Math.max(76,...edges.filter(e=>e.selection).map(e=>measure(e.selection,'11px')*1.14+88));
 for(let groupIndex=0;!frozen&&!quickRouter&&groupIndex<fanoutGroups.length;groupIndex++){
  const group=fanoutGroups[groupIndex],origin=points.get(group[0].source);
  const trunkX=Math.max(leftX+55,firstBlockX-tapLabelGutter-groupIndex*33);
  if(trunkX<=origin.x+24)continue;
  for(const edge of group){
   if(routedWaypoints[edge.routeKey])continue; // Respect manually edited paths.
   const sink=points.get(edge.target);if(!sink)continue;
   const lead=[origin,{x:trunkX,y:origin.y}],branch=[];
   if(sink.side==='left'&&sink.x<=firstBlockX+1){
    branch.push({x:trunkX,y:sink.y},sink);
   }else{
    const from={x:trunkX,y:origin.y,side:'right'};
    const path=route(from,sink,obstacles,0,edges.filter(e=>e!==edge&&e.net!==edge.net),edge.net,[],{minX:leftX+14,maxX:rightX-14});
    if(!path)continue;
    branch.push(...path.slice(1));
   }
   const pts=[];for(const pt of [...lead,...branch]){const n=pts.length;if(n&&pt.x===pts[n-1].x&&pt.y===pts[n-1].y)continue;
    if(n>1&&(pt.x===pts[n-1].x&&pt.x===pts[n-2].x||pt.y===pts[n-1].y&&pt.y===pts[n-2].y))pts.pop();pts.push(pt);}
   if(pts.length<2||pts.slice(1).some((pt,j)=>pt.x!==pts[j].x&&pt.y!==pts[j].y))continue;
   // Never replace the route with a path crossing any Block interior.
   if(pts.slice(1).some((pt,j)=>obstacles.some(o=>{const prev=pts[j];return pt.x===prev.x?pt.x>o.x+1&&pt.x<o.x+o.width-1&&Math.max(pt.y,prev.y)>o.y+1&&Math.min(pt.y,prev.y)<o.y+o.height-1:pt.y>o.y+1&&pt.y<o.y+o.height-1&&Math.max(pt.x,prev.x)>o.x+1&&Math.min(pt.x,prev.x)<o.x+o.width-1;})))continue;
   edge.points=pts.slice(1).map((pt,j)=>[pts[j].x,pts[j].y,pt.x,pt.y]);edge.sharedFanout=true;edge.sharedTrunkX=trunkX;edge.handle=pts[Math.floor(pts.length/2)];
   const visual=items.find(x=>x.role==='connection'&&x.routeKey===edge.routeKey);if(visual)visual.points=pts.map(pt=>[pt.x,pt.y]);
  }
 }
 for(const draw of paint)draw();
 // Resolve unsafe same-track occupancy BEFORE trying to position text.
 // Both scene and exporters subsequently use these identical routed points.
 if(!fast)root.WIURouteProgress?.({phase:'檢查與修復線距'});
 const routingScene={placed,points:Object.fromEntries(points),edges,items,topBoundary:{left:leftX,right:rightX,headerBottom,bottom:height-18,lanes:topLanes},canvasBounds:{height},width,height};
 const spacing=root.WIURoutingSpacingR98||(typeof require==='function'?require('./routing-spacing-r98'):null);
 const bounded=!!root.WIUInteractiveRouting&&edges.length>120;
 const routingResult=!fast&&style.route==='orthogonal'?(automatic&&!denseRouting?RQ.improve(routingScene,{limit:bounded?48:Infinity}):{summary:{changed:0,parallelSpacing:spacing.scan(routingScene,{limit:500}),finalInvalid:0,unresolved:0,mode:pending?'deferred':'manual'}}):null;
 // Apply the established r96 net-separation scorer only to geometries that
 // satisfy the r97 pad / bend safety validator. Browser and native export
 // subsequently consume the SAME finalized routes.
 let trackMoves=routingResult?.summary.changed||0;
 if(routingResult&&automatic){
  const context=RQ.contextFor(routingScene);
  // Dense mode skips the global repair pass. Retry only the connections
  // that missed their escape or intersected a keepout before allocating tracks.
  if(denseRouting&&!frozen){
    const unsafe=edges.filter(e=>!e.manual&&!RQ.valid(RQ.ptsOf(e),e,routingScene,context));
    if(unsafe.length)RQ.improve({...routingScene,edges:unsafe},{limit:32});
  }
  const separation={routes:[]}; // r98: r96 nudges don't enforce foreign-net 14px spacing
  for(const routed of separation.routes){
   const original=edges.find(e=>e.routeKey===routed.routeKey);
   if(!original||JSON.stringify(original.points)===JSON.stringify(routed.routePoints.slice(1).map((p,j)=>[routed.routePoints[j].x,routed.routePoints[j].y,p.x,p.y])))continue;
   original.points=routed.routePoints.slice(1).map((p,j)=>[routed.routePoints[j].x,routed.routePoints[j].y,p.x,p.y]);
   const visual=items.find(i=>i.role==='connection'&&i.routeKey===original.routeKey);
   if(visual)visual.points=routed.routePoints.map(p=>[p.x,p.y]);
   trackMoves++;
  }
  const repair=denseRouting?{moves:0}:RQ.repairSpacing(routingScene,{passes:bounded?1:6,maxRoutes:bounded?48:145});
  routingResult.summary.repairs=repair.moves;
  if(!frozen&&!denseRouting){
   routingResult.summary.joinedFanout=joinFanoutLanes(routingScene,bySource,context,spacing,routedWaypoints);
   trackMoves+=routingResult.summary.joinedFanout;
  }
  // r100: prioritize user-ready output: untangle corner-on-corner collisions
  // in the initial automatic solution, before labels, SVG and native Visio.
  const corner=denseRouting?{fixed:0}:Corner.repairs(routingScene,bounded?{maxFixes:8}:{});
  routingResult.summary.cornerRepairs=corner.fixed;
  trackMoves+=corner.fixed;
  if((!frozen||settling&&!Object.keys(frozen.routes).length)&&edges.length>1&&edges.length<=1800){
    routingResult.summary.redistributed=Tracks.distribute(routingScene,RQ);
    trackMoves+=routingResult.summary.redistributed;
  }
  // Strict final validation includes parallel spacing; conflicts are never counted as success.
  routingResult.summary.parallelSpacing= (root.WIURoutingSpacingR98||(typeof require==='function'?require('./routing-spacing-r98'):null)).scan(routingScene,{limit:500});
  routingResult.summary.finalBends=edges.reduce((n,e)=>n+RQ.countBends(RQ.ptsOf(e)),0);
  routingResult.summary.finalInvalid=edges.filter(e=>!RQ.valid(RQ.ptsOf(e),e,routingScene,context)).length;
  routingResult.summary.initialSearchFailures=routingResult.summary.unresolved;
  // Initial A* failures are NOT final violations if a later geometry-first
  // fallback and global spacing repair resolved every requirement.
  routingResult.summary.unresolved=routingResult.summary.finalInvalid+routingResult.summary.parallelSpacing.count;
  routingResult.summary.foreignOverlapsAfter=NR.overlapCount(edges.flatMap(e=>e.points.map(s=>({a:{x:s[0],y:s[1]},b:{x:s[2],y:s[3]},net:e.net}))));
 }
 // Frozen layout rendering must not start a solver. The load/repair action
 // runs prepare() explicitly and updates the shared snapshot before drawing.
 const autoLocalRepairs=0;
 if(routingResult&&!automatic){
   const context=RQ.contextFor(routingScene);
   routingResult.summary.finalInvalid=edges.filter(e=>!RQ.valid(RQ.ptsOf(e),e,routingScene,context)).length;
   routingResult.summary.unresolved=routingResult.summary.finalInvalid+routingResult.summary.parallelSpacing.count;
 }
 // A label's opaque backing must clear the final stroke, including every hump.
 if(!fast)root.WIURouteProgress?.({phase:'分析交叉與文字位置'});
 const geometry=fast?{renderPaths:edges.map(ptsOf),marks:[],summary:{overlaps:0,unresolved:0},issues:[]}:WG.analyze(edges,points,obstacles);
 // Place labels AFTER the final (possibly automatically spread) wire geometry.
 // Otherwise a label may stay in the old position after its route has moved.
 // One shared name per logical net; bit selections belong to their branch.
 const branchLabels=project.workbook?.wireLabels||[];
 const showNetLabels=style.showWireNames||edges.some(e=>e.selection);
 // Reserve the complete backing + border, not only the glyphs. Horizontal
 // labels fit halfway between rows on a 32-unit pitch. Vertical labels sit
 // beside the wire, so even long names never erase part of their own route.
 const painted=(!fast&&showNetLabels)||branchLabels.length?WG.paintedAreaIndex(geometry.renderPaths,edges):null;
 if(painted){
  for(const m of geometry.marks)if(m.kind==='junction')painted.reserve({l:m.x-4,r:m.x+4,t:m.y-4,b:m.y+4});
  for(const item of items){
   if(item.role==='directional-port'){
    const xs=item.points.map(p=>p[0]),ys=item.points.map(p=>p[1]);
    painted.reserve({l:Math.min(...xs)-1,r:Math.max(...xs)+1,t:Math.min(...ys)-1,b:Math.max(...ys)+1});
   }else if(item.role==='bus-slash'||item.role==='pin-width-lead'){
    painted.reserve({l:Math.min(item.x1,item.x2)-1,r:Math.max(item.x1,item.x2)+1,t:Math.min(item.y1,item.y2)-1,b:Math.max(item.y1,item.y2)+1});
   }else if(['instance','clock-pin','port-width','open','unconfigured'].includes(item.role)){
    painted.reserve({l:item.x-1,r:item.x+item.width+1,t:item.y-1,b:item.y+item.height+1});
   }
  }
 }
 function positionLabel(template,x,y,horizontal,annotation=false){
  const dx=template.width/2+10,dy=Math.ceil(template.height/2)+6;
  const offsets=horizontal?[[0,-dy],[0,dy],[0,-dy-6],[0,dy+6]]:[[dx,0],[-dx,0],[dx+8,0],[-dx-8,0]];
  if(annotation)offsets.push([dx,0],[-dx,0],[0,-dy],[0,dy],[0,-44],[0,44],[0,-72],[0,72]);
  for(const [ox,oy] of offsets){
   const left=x+ox-template.width/2,top=y+oy-template.height/2;
   const box={l:left-7,r:left+template.width+7,t:top-5,b:top+template.height+5};
   if(box.l<leftX+5||box.r>rightX-5||box.t<headerBottom+1||box.b>height-23||painted.touches(box))continue;
   painted.reserve(box);
   return {...template,x:left,y:top};
  }
  return null;
 }
 if(!fast&&showNetLabels){
  labels.length=0;labelOverflow.length=0;
  const requests=[],byNet=new Map(),nets=new Map(project.nets.map(n=>[n.name,n]));
  // A straight run in the curve renderer may consist of 48 short chords.
  // Merge collinear ones for candidate placement only, never for drawing.
  for(const edge of edges)append(byNet,edge.net,style.route==='curve'?{...edge,points:WG.cleanSegments(edge.points)}:edge);
  const shared=(s,t)=>{
   const h=Math.abs(s[1]-s[3])<.1,th=Math.abs(t[1]-t[3])<.1;
   if(h!==th||(!h&&(Math.abs(s[0]-s[2])>.1||Math.abs(t[0]-t[2])>.1))||Math.abs((h?s[1]:s[0])-(h?t[1]:t[0]))>.1)return null;
   const lo=Math.max(Math.min(s[h?0:1],s[h?2:3]),Math.min(t[h?0:1],t[h?2:3])),hi=Math.min(Math.max(s[h?0:1],s[h?2:3]),Math.max(t[h?0:1],t[h?2:3]));
   return hi-lo>.1?(h?[lo,s[1],hi,s[1]]:[s[0],lo,s[0],hi]):null;
  };
  for(const [net,same] of byNet){
   let range=nets.get(net)?.range||'';
   try{if(C.parseRange(C.expandDefines(range,project),topContext).width===1)range='';}catch{}
   if(style.showWireNames)requests.push({net,edges:same,value:net,primary:true,selection:''});
   for(const selection of new Set(same.map(e=>e.selection).filter(Boolean))){
    if(selection===range)continue;
    requests.push({net,edges:same.filter(e=>e.selection===selection),value:selection,primary:false,selection});
   }
  }
  for(const req of requests){
   const {net,value,primary,selection}=req,edge=req.edges[0],candidates=[];
   // Shared source lead comes first. A slice label must clear every differently
   // selected branch, so a label can never imply that the entire trunk is a slice.
   const different=selection?byNet.get(net).filter(e=>e.selection!==selection):[];
   for(const e of req.edges)for(const sg of (selection?e.points.slice().reverse():e.points)){
    let pieces=[sg];
    if(selection)for(const other of different)for(const segment of other.points){
     pieces=pieces.flatMap(piece=>{const overlap=shared(piece,segment);if(!overlap)return [piece];const h=Math.abs(piece[1]-piece[3])<.1,lo=Math.min(piece[h?0:1],piece[h?2:3]),hi=Math.max(piece[h?0:1],piece[h?2:3]),a=overlap[h?0:1],b=overlap[h?2:3],out=[];
      if(a-lo>1)out.push(h?[lo,piece[1],a,piece[1]]:[piece[0],lo,piece[0],a]);
      if(hi-b>1)out.push(h?[b,piece[1],hi,piece[1]]:[piece[0],b,piece[0],hi]);return out;});
    }
    for(const piece of pieces){let common=[piece];for(const sibling of req.edges.filter(x=>x!==e))common=common.flatMap(c=>sibling.points.map(t=>shared(c,t)).filter(Boolean));
     for(const c of common)candidates.push({sg:c,shared:req.edges.length>1});candidates.push({sg:piece,shared:false});}
   }
   const unique=[...new Map(candidates.slice().sort((a,b)=>Number(a.shared)-Number(b.shared)).map(c=>[c.sg.join(','),c])).values()].filter(c=>Math.hypot(c.sg[2]-c.sg[0],c.sg[3]-c.sg[1])>20);
   // Separate taps need a range at each receiving branch. Deduplicate a slice
   // only when those receivers actually share an exclusive sliced segment.
   if(selection&&req.edges.length>1&&!unique.some(c=>c.shared)){for(const e of req.edges)requests.push({...req,edges:[e]});continue;}
   unique.sort((a,b)=>Number(b.shared)-Number(a.shared)||Number(Math.abs(b.sg[1]-b.sg[3])<.1)-Number(Math.abs(a.sg[1]-a.sg[3])<.1)||Math.hypot(b.sg[2]-b.sg[0],b.sg[3]-b.sg[1])-Math.hypot(a.sg[2]-a.sg[0],a.sg[3]-a.sg[1]));
   const template=D.text(value,0,0,'middle',{size:11,color:edge.color||ink,role:'net-label',net,selection,primary,targets:req.edges.map(e=>e.target),groupObject:'net:'+net},measure);
   let selected=null;
   for(const {sg} of unique){
    const horizontal=Math.abs(sg[1]-sg[3])<.1;
    for(const ratio of [.5,.3,.7]){
     const x=sg[0]+(sg[2]-sg[0])*ratio,y=sg[1]+(sg[3]-sg[1])*ratio;
     selected=positionLabel(template,x,y,horizontal);
     if(selected)break;
    }
    if(selected)break;
   }
   if(selected)labels.push(selected);
   else labelOverflow.push({value:selection?net+selection:value,cc:edge.color||ink,net,primary,source:edge.source,target:req.edges.map(e=>e.target).join(', '),number:labels.length+labelOverflow.length+1});
  }
 }
 if(fast){
  const namedFast=new Set();
  for(const e of edges){if(!style.showWireNames&&!e.selection||namedFast.has(e.net))continue;namedFast.add(e.net);
   const v=e.points.slice().sort((a,b)=>Math.hypot(b[2]-b[0],b[3]-b[1])-Math.hypot(a[2]-a[0],a[3]-a[1]))[0];if(!v)continue;
   const horizontal=Math.abs(v[1]-v[3])<.1;
   const t=D.text(e.net,(v[0]+v[2])/2+(horizontal?0:10),(v[1]+v[3])/2-(horizontal?16:0),horizontal?'middle':'start',{size:11,color:e.color,role:'net-label',net:e.net,groupObject:'net:'+e.net},measure);
   if(painted)painted.reserve({l:t.x-7,r:t.x+t.width+7,t:t.y-5,b:t.y+t.height+5});
   t.primary=true;labels.push(t);
  }
 }
 // Junctions and bridges share one topology-aware geometry pass; no masks.
 // The net is still represented by the same logical route. Only its drawn
 // continuous geometry gets the arc inserted, before either exporter sees it.
 const routeArtwork=new Map(items.filter(i=>i.role==='connection').map(i=>[i.routeKey,i]));
 for(let j=0;j<edges.length;j++){
  const route=routeArtwork.get(edges[j].routeKey);
  if(route)route.points=geometry.renderPaths[j];
 }
 for(const m of geometry.marks){
  if(m.kind==='junction')items.push({type:'ellipse',x:m.x-3.8,y:m.y-3.8,width:7.6,height:7.6,color:m.color,fill:m.color,weight:0,role:'wire-junction',net:m.net,groupObject:'net:'+m.net});
 }
 for(const t of labels){rect(t.x-5,t.y-3,t.width+10,t.height+6,{fill:'#ffffff',color:'#ffffff',role:'net-label-background',net:t.net,groupObject:t.groupObject});items.push(t);}
 let appendixY=height+28;
 // Overflow legend is outside the electrical symbols. No name silently disappears.
 if(labelOverflow.length){text('接線名稱索引 · 擁擠線路移到此處，對應 source → target；放大圖面可核對',leftX,appendixY,'start',{size:13,bold:true,role:'wire-legend-title'});appendixY+=28;
   const colWidth=650,cols=Math.max(1,Math.floor((rightX-leftX)/colWidth)),rowHeight=22;
   labelOverflow.forEach((x,index)=>{const col=index%cols,row=Math.floor(index/cols),xpos=leftX+10+col*colWidth,ypos=appendixY+row*rowHeight;
    const label=D.text('#'+x.number+' '+x.value+' · '+x.source+' → '+x.target,xpos,ypos,'start',{size:11,color:x.cc,role:'net-label-legend',net:x.net,groupObject:'net:'+x.net},measure);label.primary=false;
    items.push(label);});
   appendixY+=Math.ceil(labelOverflow.length/cols)*rowHeight+12;
 }

 // Diagnostics belong in the editor, never inside the exported electrical drawing.
 for(const n of notes.filter(n=>!['routing','electrical'].includes(n.kind))){text(n.label+' = '+n.value,leftX,appendixY,'start',{size:11,role:'annotation'});appendixY+=20;}
 if(branchLabels.length){
  const byRoute=new Map(edges.map(e=>[e.routeKey,e])),anchors=dep('WIUWireLabels','wire-labels');
  for(const annotation of branchLabels){
   const edge=byRoute.get(annotation.routeKey);if(!edge)continue;
   const at=anchors.position(edge,annotation.at);if(!at)continue;
   const options={size:13,bold:true,color:ink,role:'segment-label',net:edge.net,labelId:annotation.id,groupObject:'net:'+edge.net};
   const template=D.text(annotation.text,0,0,'middle',options,measure);
   const horizontal=edge.points.some(([x,y,x2,y2])=>Math.abs(y-y2)<.1&&Math.abs(at.y-y)<.1&&at.x>=Math.min(x,x2)&&at.x<=Math.max(x,x2));
   let label=positionLabel(template,at.x,at.y,horizontal,true);
   if(!label){
    // A crowded annotation remains editable in the index, with its owner.
    const caption=text(edge.net+' · '+edge.source+' → '+edge.target,leftX,appendixY,'start',{size:11,role:'annotation'});
    label={...template,x:caption.x+caption.width+10,y:appendixY-template.height/2};
    appendixY+=34;
   }
   items.push(label);
   const background={type:'rect',role:'segment-label-background',net:edge.net,labelId:annotation.id,
     x:label.x-5,y:label.y-2,width:label.width+10,height:label.height+4,fill:'#ffffff',color:'#b6c9c9',weight:.6};
   items.splice(items.length-1,0,background);
  }
 }
 const bb=D.bounds(items),sceneWidth=Math.max(width,bb.x+bb.width+10),sceneHeight=Math.max(height,appendixY+20);
 // Full paper bounds stay intact for exports and manual editing. The view
 // needs only visible artwork, including outside names, grip buttons and notes.
 const frameLeft=Math.max(0,bb.x-40),frameRight=Math.min(sceneWidth,bb.x+bb.width+40);
 const viewFrame={x:frameLeft,y:Math.max(0,bb.y),width:frameRight-frameLeft,height:bb.height};
 const completed={viewFrame,previewOnly:fast,boundedRouting:bounded,autoSize:autoSize.expansion,routeQualityR98:routingResult,crossingSummary:{...geometry.summary,trackMoves},crossingIssues:geometry.issues,width:sceneWidth,height:sceneHeight,canvasBounds:{width:sceneWidth,height:sceneHeight},bounds:{x:0,y:0,width:sceneWidth,height:sceneHeight},items,edges,notes,bridgePlan:geometry.marks.filter(m=>m.kind==='bridge'),points:Object.fromEntries(points),groups,placed,labels,labelOverflow,topBoundary:{left:leftX,right:rightX,headerBottom,bottom:height-18,lanes:topLanes},style,routingMode:pending?'deferred':frozen?'manual':'auto',pendingRouting:!!pending,autoLocalRepairs,routeSearchFallbacks:edges.filter(e=>!e.routed&&!e.manual).length};
 // Geometry quality closure: when an initial automatic solution is still
 // unsafe, expand the Top and retry ONCE. A failed retry remains a diagnostic,
 // never a falsely certified success. No retry on frozen/manual diagrams.
 const score=layoutScore;
 const better=(candidate,prior)=>score(candidate)<score(prior)
   &&candidate.routeQualityR98.summary.finalInvalid<=prior.routeQualityR98.summary.finalInvalid
   &&candidate.crossingSummary.overlaps<=prior.crossingSummary.overlaps;
 const pass=Number(project.workbook?.routingCorridorPass)||0;
 let selected=completed;
 if(!fast&&!bounded&&!frozen&&style.route==='orthogonal'&&score(completed)>0){
   const rebuilt=spreadAutomatic(project,completed);
   if(rebuilt){
     if(better(rebuilt,selected))selected={...rebuilt,routingMode:'auto',autoSize:{...rebuilt.autoSize,manual:false,active:true}};
   }
 }
 if(!fast&&!bounded&&!frozen&&pass<1&&style.route==='orthogonal'&&score(selected)>0){
   const retry=JSON.parse(JSON.stringify(project));retry.workbook=retry.workbook||{};retry.workbook.routingCorridorPass=pass+1;retry.workbook.routingSpace=Auto.demand(completed);
   const expanded=create(retry);
   if(better(expanded,selected))selected={...expanded,autoSize:{...expanded.autoSize,geometryRetry:pass+1}};
 }
 if(selected!==completed){
   sceneCache.set(cacheKey,selected);while(sceneCache.size>3)sceneCache.delete(sceneCache.keys().next().value);return selected;
 }
 sceneCache.set(cacheKey,completed);
 while(sceneCache.size>3)sceneCache.delete(sceneCache.keys().next().value);
 return completed;
}
// Preview thumbnails and overview zoom resolve geometry only to the visible scale.
function layoutThumbnail(scene){
 const routes=new Map(scene.edges.map(e=>[e.routeKey,e]));
 const roles=new Set(['top-boundary','instance','instance-header','module-name','top-name']);
 const items=scene.items.flatMap(s=>{
  if(roles.has(s.role))return [s];
  if(s.role!=='connection')return [];
  return [{...s,role:'preview-wire',points:ptsOf(routes.get(s.routeKey))}];
 });
 return {...scene,items,bridgePlan:[],crossingIssues:[],routeQualityR98:{summary:scene.routeQualityR98?.summary}};
}
function svg(project,{viewport=null,pinCaps}={}){
 const full=project?.items?project:create(project);
 // At overview scale the pad glyphs are culled. Extend only the displayed
 // tips to the frame and keep the same bends and crossing arcs in the middle.
 const items=viewport?full.items.flatMap(item=>{
  let shape=item;
  if(viewport.overview&&item.role==='connection'){
   const tip=(id,fallback)=>{
    const p=full.points?.[id];
    return p?[p.padX??p.x,p.padY??p.y]:fallback;
   };
   const points=item.points.slice();
   points[0]=tip(item.source,points[0]);points[points.length-1]=tip(item.target,points.at(-1));
   shape={...item,points};
  }
  return Viewport.visibleItem(shape,viewport)?[shape]:[];
 }):full.items;
 const scene={...full,items},b=viewport||scene.bounds;
 return D.svg(scene,pinCaps).replace('id="diagramSvg"','id="topSceneSvg"'+(viewport?' style="left:'+b.x+'px;top:'+b.y+'px;overflow:hidden"':''))
 .replace(/width="[^"]+" height="[^"]+" viewBox="[^"]+"/,'width="'+b.width+'" height="'+b.height+'" viewBox="'+[b.x,b.y,b.width,b.height].join(' ')+'"');}
function metadata(project,workspace){const env=W.envelope(project,workspace||{view:'assembly',tab:'graph'},'user'),json=JSON.stringify(env),encoded=typeof Buffer!=='undefined'?Buffer.from(json,'utf8').toString('base64'):btoa(unescape(encodeURIComponent(json))),chunks=encoded.match(/.{1,180}/g)||[];return ["' WRAPPINUP_STATE_BEGIN",...chunks.map(s=>"' WRAPPINUP_STATE_CHUNK:"+s),"' WRAPPINUP_STATE_END"].join('\r\n');}
function exportDiagnostics(project,mode='native-routed'){
 let scene,electricalIssues=[];const warnings=[],blockers=[];
 try{electricalIssues=C.validate(project).filter(i=>i.severity==='error');}catch(e){electricalIssues=[{code:'VALIDATION_UNAVAILABLE',message:String(e.message||e)}];}
 try{
  scene=create(project,{full:true});
  if(!scene.items?.length||![scene.width,scene.height].every(n=>Number.isFinite(n)&&n>0))throw Error('圖面沒有可繪製的有效範圍');
 }catch(e){blockers.push({code:'DRAWING_UNAVAILABLE',message:String(e.message||e)});}
 if(!scene)return {canExport:false,blockers,warnings,electricalIssues,routeMode:mode};
 if(scene.pendingRouting)warnings.push({code:'ROUTING_PENDING',count:1,message:'接線變更待整理；按整理或下載 Visio 時更新完整走線與檢查'});
 if(electricalIssues.length)warnings.push({code:'ELECTRICAL_REVIEW',count:electricalIssues.length,message:'電氣檢查仍有錯誤；只輸出目前圖面，不代表 RTL 或接線通過驗證',issues:electricalIssues});
 try{const map=E.audit(project,scene);if(map.length)warnings.push({code:'DRAWING_MAPPING',count:map.length,message:'部分接線與可見端點無法完整對應，請核對圖面與設計檢查',issues:map});}catch(e){warnings.push({code:'MAPPING_REVIEW',count:1,message:String(e.message||e)});}
 if(scene.routeSearchFallbacks)warnings.push({code:'ROUTE_FALLBACK',count:scene.routeSearchFallbacks,message:'部分路徑仍為備援折線'});
 if(scene.crossingSummary?.unresolved)warnings.push({code:'VISUAL_JUMP',count:scene.crossingSummary.unresolved,message:'部分交叉仍需局部排線修復'});
 if(scene.crossingSummary?.overlaps)warnings.push({code:'VISUAL_OVERLAP',count:scene.crossingSummary.overlaps,message:'不同訊號共線'});
 if(scene.routeQualityR98?.summary?.finalInvalid)warnings.push({code:'BLOCK_CLEARANCE',count:scene.routeQualityR98.summary.finalInvalid,message:'pad／Block 安全距離不足'});
 if(scene.routeQualityR98?.summary?.parallelSpacing?.count)warnings.push({code:'WIRE_SPACING',count:scene.routeQualityR98.summary.parallelSpacing.count,message:'平行線距不足'});
 return {canExport:!blockers.length,blockers,warnings,electricalIssues,routeMode:mode,routingMode:scene.routingMode};
}
function exportDrawing(project,options={}){
 let preparedSnapshot=null,settlementError=null;
 if(pendingFreeze(project)){
  try{
   preparedSnapshot=prepare(project,{force:true}).snapshot;
   project={...project,workbook:{...project.workbook,graphAutoR99:preparedSnapshot}};
  }catch(error){settlementError=String(error.message||error);}
 }
 const mode=options.mode||'fixed',check=exportDiagnostics(project,mode);
 if(!check.canExport){const e=Error(check.blockers.map(x=>x.message).join('; '));e.issues=check.blockers;throw e;}
 if(settlementError)check.warnings.push({code:'ROUTING_SETTLEMENT_FAILED',count:1,message:'接線整理未完成，保留目前圖面的固定圖形匯出。'+settlementError});
 const scene=create(project),meta=metadata(project,options.workspace),release=dep('WIURelease','release').label;
 const drawingName=(project.top||'top')+'-structure-'+release;let text,actualMode=mode,fallbackError=null;
 try{
  if(settlementError)throw Error(settlementError);
  if(mode==='native-routed'||mode==='native-routed-legacy'){
   if(scene.style.route!=='orthogonal')throw Error('曲線圖保留目前可見幾何，不轉成另一張直角圖');
   const native=mode==='native-routed'?dep('WIUNativeVisioPolylineR98','native-visio-polyline-r98'):dep('WIUNativeVisioR92','native-visio-r92');
   text=native.exportVbs(scene,{name:drawingName,metadata:meta,limit:options.limit??Infinity}).vbs;
  }else text=D.vbs(scene,{name:drawingName,metadata:meta,nativeConnectors:mode==='native'});
 }catch(error){
  // An editable connector planner failing does not mean the picture cannot
  // be drawn. Export the same visible geometry and disclose loss of GlueTo.
  fallbackError=String(error.message||error);actualMode='fixed-fallback';
  check.warnings.push({code:'FIXED_GEOMETRY_FALLBACK',count:1,message:'已改用固定圖形 VBS（保留圖面，但沒有動態 GlueTo）：'+fallbackError});
  text=D.vbs(scene,{name:drawingName+'-fixed',metadata:meta,nativeConnectors:false});
 }
 if(typeof text!=='string'||!text.length)throw Error('沒有產生可用的繪圖腳本');
 const report={release,requestedMode:mode,actualMode,warnings:check.warnings,electricalIssues:check.electricalIssues};
 text="' WIU_DRAWING_EXPORT: drawing only; warnings do not certify RTL.\r\n' WIU_EXPORT_REPORT "+JSON.stringify(report)+"\r\n"+text;
 return {vbs:text,actualMode,diagnostics:check,fallbackError,preparedSnapshot};
}
function vbs(project,options={}){return exportDrawing(project,options).vbs;}
const api={create,moveBlock,metadata,layoutThumbnail,sceneKey,peek,prime,snapshotScene,withDrawingSnapshot,spreadAutomatic,expandSpace,svg,vbs,exportDrawing,prepare,wireMarks,capture,topologySignature,routeIdentity,layoutIdentity,deferConnections,validFreeze,frozenPath,exportDiagnostics};root.WIUTopScene=api;if(typeof module==='object')module.exports=api;
})(globalThis);
