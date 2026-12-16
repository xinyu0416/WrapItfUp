/* Reassign interior segments of real polylines. No changes to pads, fixed
 * waypoints or blocks. Collisions are measured against other nets only. */
(function(root){
'use strict';
const Q=root.WIURoutingQualityR98||(typeof require==='function'?require('./routing-quality-r98'):null);
function distribute(scene,quality=Q){
 const edges=scene.edges,ctx=quality.contextFor(scene),pts=edges.map(quality.ptsOf),pitch=32;
 const buckets=[new Map(),new Map()];
 function segment(i,j){
   const a=pts[i][j],b=pts[i][j+1],h=a.y===b.y;
   return {i,j,h,k:h?a.y:a.x,lo:h?Math.min(a.x,b.x):Math.min(a.y,b.y),hi:h?Math.max(a.x,b.x):Math.max(a.y,b.y)};
 }
 const tracks=edges.map((e,i)=>pts[i].slice(1).map((_,j)=>segment(i,j)));
 function index(t,put){
   const bin=buckets[+t.h],n=Math.floor(t.k/pitch);
   if(!bin.has(n))bin.set(n,new Set());
   if(put)bin.get(n).add(t);else bin.get(n).delete(t);
 }
 for(const row of tracks)for(const t of row)index(t,true);
 function cost(t,limit=Infinity){
   const n=Math.floor(t.k/pitch),gap=t.h?30:16,bin=buckets[+t.h];
   let score=0;
   for(let k=n-1;k<=n+1;k++){
     const set=bin.get(k);if(!set)continue;
     for(const u of set){
       const delta=Math.abs(t.k-u.k);
       if(delta>=gap||t.i===u.i||edges[t.i].net===edges[u.i].net)continue;
       const span=Math.min(t.hi,u.hi)-Math.max(t.lo,u.lo);
       if(span<=-gap||span<0&&span*span+delta*delta>=gap*gap)continue;
       const d=span<0?Math.hypot(delta,span):delta;
       score+=(d<.01&&span>1?1e7:0)+100+(gap-d)**2*(1+Math.min(Math.max(0,span),500)/250);
       if(score>=limit)return score;
     }
   }
   return score;
 }
 function shift(t){
   const {i,j,h,k}=t,seq=pts[i],row=tracks[i],prev=row[j-1],next=row[j+1];
   if(!prev||!next||prev.h===h||next.h===h||edges[i].manual)return false;
   const c=cost(t)+cost(prev)+cost(next);if(!c)return false;
   const axis=h?'y':'x',a=seq[j],b=seq[j+1],v=seq[j-1][axis],w=seq[j+2][axis],gap=h?32:18;
   let best=k,score=c;
   const probe=to=>{
     if(Math.abs(to-v)<1||Math.abs(to-w)<1)return;
     if(h?(to<ctx.top.top+28||to>ctx.top.bottom-28):(to<ctx.top.left+28||to>ctx.top.right-28))return;
     const price=cost({...t,k:to},score);if(price>=score)return;
     const before={...prev,lo:Math.min(v,to),hi:Math.max(v,to)},after={...next,lo:Math.min(w,to),hi:Math.max(w,to)};
     const total=price+cost(before,score)+cost(after,score)+Math.abs(to-k)*.035;
     if(total>=score)return;
     a[axis]=b[axis]=to;
     if(quality.valid(seq,edges[i],scene,ctx)){score=total;best=to;}
     a[axis]=b[axis]=k;
   };
   const sign=Math.sign(v+w-2*k)||1;
   for(let d=1;d<=36;d++){
     probe(k+sign*d*gap);probe(k-sign*d*gap);
     if(score<100)break;
   }
   if(score>=100)for(const d of [gap/2,gap*1.5,gap*2.5,6,4,3,2])for(const s of [sign,-sign])probe(k+s*d);
   if(score>=1e7)for(let d=5;d<=100&&score>=1e7;d++)for(const s of [1,-1])probe(k+s*d);
   if(score>=1e7&&h){
     // A full upper corridor may require the next open band below a block.
     const bands=[ctx.top.top+36,...ctx.blocks.map(b=>b.y+b.h+40)].sort((a,b)=>Math.abs(a-k)-Math.abs(b-k));
     for(const y of bands){for(let d=0;d<=64;d+=8)probe(y+d);if(score<1e7)break;}
   }
   if(best===k)return false;
   a[axis]=b[axis]=best;
   for(let r=j-1;r<=j+1;r++){index(row[r],false);row[r]=segment(i,r);index(row[r],true);}
   return true;
 }
 const modified=new Set();
 for(let pass=0;pass<3;pass++){
   let moved=0;
   const candidates=tracks.flatMap(ts=>ts.slice(1,-1)).filter(t=>!edges[t.i].manual).map(t=>({t,c:cost(t)})).sort((a,b)=>b.c-a.c);
   for(const {t} of candidates)if(shift(tracks[t.i][t.j])){moved++;modified.add(t.i);}
   if(!moved)break;
 }
 // Opposing pads at the same y can force collinearity when one of the
 // verticals is reserved. Split the free lead, leaving both pads in place.
 function detour(i){
   const e=edges[i],seq=pts[i],row=tracks[i];
   const total=ss=>ss.reduce((s,t)=>s+cost(t),0);
   let best=total(row),chosen=null;
   if(best<1e7||e.manual)return;
   const tryPath=ps=>{
     const path=quality.clean(ps);
     const old=pts[i];pts[i]=path;
     const trial=path.slice(1).map((_,j)=>segment(i,j));pts[i]=old;
     const score=total(trial);
     if(score<best&&quality.valid(path,e,scene,ctx)){best=score;chosen={path,trial};}
   };
   for(const reverse of [false,true]){
     const p=reverse?[...seq].reverse():seq;
     const a=p[0],b=p[1],c=p[2];if(!c||a.y!==b.y)continue;
     const dir=Math.sign(b.x-a.x),end=scene.points[reverse?e.target:e.source];
     if(end.outerSide)continue;
     for(let n=0;n<20;n++){
       const x=a.x+dir*(40+n*18);if((b.x-x)*dir<18)break;
       for(const d of [36,-36,68,-68,100,-100,132,-132,164,-164,202,-202]){
         const y=a.y+d;
         if(Math.abs(c.y-y)<8)continue;
         const det=[a,{x,y:a.y},{x,y},{x:b.x,y},...p.slice(2)];
         tryPath(reverse?det.reverse():det);
       }
     }
   }
   if(chosen){row.forEach(t=>index(t,false));tracks[i]=chosen.trial;pts[i]=chosen.path;
     tracks[i].forEach(t=>index(t,true));modified.add(i);}
 }
 for(let i=0;i<edges.length;i++)detour(i);
 for(const i of modified)quality.applyRoute(scene,edges[i],pts[i]);
 return modified.size;
}
const api={distribute};root.WIUTrackAllocator=api;if(typeof module==='object')module.exports=api;
})(globalThis);
