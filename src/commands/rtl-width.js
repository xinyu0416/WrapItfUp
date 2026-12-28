/* Remove a legacy drawing annotation only after resolving the selected branch
   in this workbook. Never trust widths or style keys passed back from the UI. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const commands=node?require('./sketch'):root.WIUCommands;
  function check(project,id){
    if(project.readOnlyDiagram||project.hierarchy)throw Error('此圖只可調整排版。');
    const flow=node?require('../architecture-flow'):root.WIUArchitectureFlow;
    const graph=node?require('../group-diagram'):root.WIUGroupDiagram;
    const nets=node?require('../net-review-r132'):root.WIUNetReview;
    const model=graph.model(project,nets.index(project));
    const projection=expand=>flow.project(model,project,new Set(),'','all',false,expand);
    const visible=projection(false);
    const find=scene=>scene.edges.filter(e=>!e.sketch&&e.key===id);
    let matches=find(visible);
    if(!matches.length&&visible.collapse)matches=find(projection(true));
    if(!id||matches.length!==1)throw Error('找不到唯一的接線，請重新選取。');
    const {conflicts}=flow.realWidths(project,matches[0]);
    const keys=[...new Set(conflicts.map(c=>c.key))];
    if(!keys.length)throw Error('沒有待移除的圖面位寬。');
    const {baseKey}=matches[0];
    return keys.map(key=>({source:key,target:key===baseKey?id:key}));
  }
  function writes(plan){
    return new Set(plan.map(({source,target})=>'workbook/wireStyles/'+
      target.replace(/~/g,'~0').replace(/\//g,'~1')+(source===target?'/width':'')));
  }
  function apply(project,id){
    const plan=check(project,id),next=commands.copy(project),styles=next.workbook.wireStyles;
    // An inherited annotation belongs to both sides. Detach only this branch,
    // retaining its other settings (even an empty style masks the old width).
    for(const {source,target} of plan){
      if(source!==target)styles[target]={...styles[source]};
      delete styles[target].width;
    }
    commands.verify(project,next,writes(plan));
    return {project:next,id};
  }
  commands.useRTLWidth=Object.freeze({check,writes,apply});
  if(node)module.exports=commands;
})(globalThis);
