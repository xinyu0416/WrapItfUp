/* Membership and placement are one edit. Test drop targets against the
   original frame bounds, then calculate what the new frame would cover. */
(function(root){
  'use strict';
  function containsCenter(frame,node){
    const x=node.x+node.width/2,y=node.y+node.height/2;
    return x>=frame.x&&x<=frame.x+frame.width&&y>=frame.y&&y<=frame.y+frame.height;
  }
  function plan(scene,moving,dx,dy,frameId){
    if(!scene.frames?.length||!moving.length||(!dx&&!dy))return {};
    const flow=root.WIUArchitectureFlow||require('./architecture-flow');
    const movingKeys=new Set(moving.map(n=>n.key)),changes=new Map(),hints=[];
    const specs=scene.frameSpecs||[];
    const nodes=scene.nodes.map(n=>{
      if(!movingKeys.has(n.key))return n;
      const next={...n,x:n.x+dx,y:n.y+dy};
      if(frameId||n.group||!n.instanceId)return next;
      const from=scene.frames.find(f=>f.blocks.includes(n.instanceId));
      // For old drawings containing intersecting frames, prefer the current
      // owner as long as the block is inside it. Never add to both frames.
      const to=from&&containsCenter(from,next)?from:scene.frames.find(f=>containsCenter(f,next));
      if(from!==to)changes.set(n.instanceId,to?.id);
      hints.push({node:next,from,to});
      return next;
    });
    const frames=changes.size?specs.map(f=>{
      const blocks=f.blocks.filter(id=>!changes.has(id));
      for(const [id,target] of changes)if(target===f.id)blocks.push(id);
      return {...f,blocks};
    }).filter(f=>f.blocks.length):specs;
    const proposed=flow.frameBoxes({nodes,frameSpecs:frames});
    const issues=flow.frameConflicts({nodes,frames:proposed});
    // An older or manually drawn enclosure can still have unresolved
    // occupants. Do not block unrelated edits or silently adopt them.
    const prior=issues.length?flow.frameConflicts(scene):[];
    for(const {frame,outsiders,overlaps} of issues){
      const old=prior.find(row=>row.frame.id===frame.id);
      if(frameId&&frame.id!==frameId)continue;
      const block=outsiders.find(n=>frameId||!old?.outsiders.some(b=>b.key===n.key));
      if(block){
        // A block touching the edge from outside cannot overlap itself.
        const obstacle=movingKeys.has(block.key)?frame:block;
        return {conflict:obstacle.title||obstacle.name||obstacle.instanceId||obstacle.id,hints};
      }
      const clash=overlaps.find(other=>frameId||!old?.overlaps.some(f=>f.id===other.id));
      if(clash)return {conflict:clash.name,hints};
    }
    return {hints,frames:changes.size?frames:undefined};
  }
  const api={plan};
  root.WIUFrameDrag172=api;
  if(typeof module==='object')module.exports=api;
})(globalThis);
