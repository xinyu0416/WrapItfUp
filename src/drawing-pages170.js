/* Export only canonical, non-interactive diagrams. All page builds are read-only. */
(function(root){
'use strict';
const dep=(key,path)=>root[key]||require('./'+path);
function render(p,model,{layer,focus='',system=false,expand=false,scope='',hide,selection=null,interactive=false}={}){
 const D=dep('WIUGroupDiagram','group-diagram'),F=dep('WIUArchitectureFlow','architecture-flow');
 const partial=model.partial&&dep('WIUPartialDrawing','partial-drawing');
 const state=p.workbook?.groupDiagram||{};
 layer||=system?'all':F.defaultLayer(p);
 hide=hide||new Set(state.hiddenGroups||[]);
 let projection=F.project(model,p,hide,focus,layer,system,expand);
 if(!projection.count&&!projection.sketchCount&&projection.total&&layer!=='all')
   projection=F.project(model,p,hide,focus,'all',system,expand);
 const key=JSON.stringify(['flow',focus,projection.active||'',expand,system]);
 // Older freehand drawings may have stored only one of the two cameras.
 const other=JSON.stringify(['flow','',projection.active==='all'?'path':'all',false,false]);
 const layout=state.bundleLayouts?.[key]?.architecture??
  ((!model.edges.length||F.defaultLayer(p)==='all')&&!focus&&!expand&&!system?state.bundleLayouts?.[other]?.architecture:undefined);
 const overview=projection.nodes.length>32&&!model.partial&&!projection.hasSketch;
 let out=overview?D.blockMap(model,hide,focus,selection,interactive,state):
   F.draw(model,p,{projection,hide,focus,layer:projection.active,expand,system,scope,layout,selection,interactive});
 if(partial)out=partial.decorate(model,out);
 return {out,overview,layer:projection.active||''};
}
function checked(p,options){
 const D=dep('WIUGroupDiagram','group-diagram');
 const partial=p.readOnlyDiagram&&dep('WIUPartialDrawing','partial-drawing');
 const model=partial?partial.model(p):D.model(p,dep('WIUNetReview','net-review-r132').index(p));
 const {out}=render(p,model,options);
 const problems=partial?[]:[...D.coverage(model,out.scene).problems];
 for(const w of out.scene.warnings||[]){
    if(['overlap','route'].includes(w.kind)||w.code==='BLOCK_OVERLAP'||(!w.kind&&w.key&&w.code!=='TOP_IO_ROW'))
      problems.push(w.message||w.key||w.code||w.kind);
 }
 if(!out.svg||problems.length)throw Error(p.top+' · '+(problems.join(' / ')||'No diagram'));
 return out;
}
// One page per reachable design body. Repeated copies share the same internal drawing.
function hierarchy(full,{current,svg}={}){
 const H=dep('WIUHierarchy','hierarchy'),A=dep('WIUArchitectureActions','architecture-actions');
 H.assertTree(full);
 const pages=[],done=new Set();
 function add(p,path){
   const name=A.drawingTitle(p)||p.top;
   const image=svg&&p.top===current?svg:checked(p,{layer:'all',scope:path.length?H.resolve(full,path).names.join(' / '):''}).svg;
   pages.push({name,svg:image});
   for(const block of p.instances){
     const m=H.definition(full,block);
     if(!m||done.has(m.id)||!H.body(full,m.id))continue;
     done.add(m.id);
     const next=path.concat(block.id);add(H.view(full,next),next);
   }
 }
 add(full,[]);return pages;
}
const api={render,checked,hierarchy};root.WIUDrawingPages=api;if(typeof module==='object')module.exports=api;
})(globalThis);
