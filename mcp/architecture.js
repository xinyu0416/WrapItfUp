'use strict';
const D=require('../src/group-diagram'),Pages=require('../src/drawing-pages170');
const N=require('../src/net-review-r132');
// The browser registers the same automatic grouping provider before drawing.
require('../src/system-hierarchy');

// Mirror group-diagram-ui's initial Top view. Focus, camera, layer switches and
// selection are local to the browser. Only persisted display state is shared.
function architecture(p,mode='flow',layer){
  const state=p.workbook.groupDiagram||{},hide=new Set(state.hiddenGroups);
  const partial=p.readOnlyDiagram&&require('../src/partial-drawing');
  if(partial||p.workbook.sketchLinks?.length)mode='flow';
  const m=partial?partial.model(p):D.model(p,N.index(p)),notes=[];
  let out;
  if(mode==='flow'){
    const result=Pages.render(p,m,{hide,layer});
    out=result.out;
    if(partial)notes.push('Partial recovery. Read-only, no RTL export.');
    notes.push(result.overview?'Over 32 visible blocks. Using the same overview as the browser.':
      'Top interface architecture. Layer '+result.layer+'. Paired links: '+(out.scene.references?.length||0)+'.');
  }else if(mode==='legacy')notes.push('Legacy block overview.');
  else throw Error('Unknown architectureMode');
  if(!out)out=D.blockMap(m,hide,'',null,false,state);
  if(!partial&&m.audit.problems.size)throw Error('Architecture SVG blocked. '+[...m.audit.problems].join(' / '));
  if(!out.svg||!out.count&&!out.scene.sketchCount&&(!out.scene.flow||m.edges.length))throw Error('No visible architecture. Check hidden groups and Top instances.');
  const warnings=out.scene.warnings||[];
  const overlaps=warnings.filter(w=>w.kind==='overlap'||w.code==='BLOCK_OVERLAP');
  const routes=warnings.filter(w=>w.kind==='route'||(!w.kind&&w.key&&w.code!=='TOP_IO_ROW'));
  if(overlaps.length||routes.length){
    const samples=[...overlaps,...routes].slice(0,4).map(w=>w.message||w.key).join(' / ').slice(0,450);
    throw Error('Architecture SVG blocked. Block overlaps: '+overlaps.length+'. Unrouted links: '+routes.length+'. Adjust layout before export. '+samples);
  }
  const missing=partial?[]:D.coverage(m,out.scene).problems;
  if(missing.length)throw Error('Architecture SVG blocked. '+missing.join(' / '));
  if(hide.size)notes.push('Saved hidden groups are excluded.');
  const adjusted=warnings.filter(w=>w.code==='TOP_IO_ROW').length;
  if(adjusted)notes.push('Top I/O rows adjusted for display: '+adjusted+'. Saved coordinates unchanged.');
  return {svg:out.svg,notes};
}
module.exports=architecture;
