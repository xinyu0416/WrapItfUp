/* A drawing label is independent of the pending RTL identifier. Resolve
   exactly one ID before constructing the allowed paths in the snapshot. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const commands=node?require('./rename-block'):root.WIUCommands;
  const {copy,verify}=commands;
  function check(p,id,patch,widthFor){
    if(p.readOnlyDiagram)throw Error('唯讀圖無法修改接線，請匯入完整的 RTL。');
    if(p.hierarchy)throw Error('請在階層工程的對應模組內編輯。');
    if(Object.keys(patch).some(k=>!['label','width','bidirectional'].includes(k)))
      throw Error('草圖線修改超出允許範圍。');
    const links=p.workbook.sketchLinks||[],matches=links.filter(s=>s.id===id);
    if(!id||matches.length!==1)throw Error('找不到唯一的草圖線，請重新選取。');
    // Validate the entire proposal before allocating or editing a copy.
    const s=matches[0],changes={};
    if(patch.width!==undefined){
      const width=widthFor(p,s,patch.width);
      if(width!==(s.width??null))changes.width=width;
    }
    if(patch.label!==undefined){
      const label=String(patch.label??'').trim();
      if(label&&links.some(l=>l!==s&&l.from===s.from&&l.to===s.to&&(l.label??l.name)===label))
        throw Error(label+' 已在兩個方塊之間，請使用不同的名稱。');
      if(label!==(s.label??s.name))changes.label=label;
    }
    if(patch.bidirectional!==undefined){
      if(typeof patch.bidirectional!=='boolean')throw Error('雙向箭頭請指定 true 或 false。');
      if(patch.bidirectional!==!!s.bidirectional)changes.bidirectional=patch.bidirectional;
    }
    return {index:links.indexOf(s),changes};
  }
  function writes({index,changes}){
    return new Set(Object.keys(changes).map(key=>'workbook/sketchLinks/'+index+'/'+key));
  }
  function apply(project,id,patch,widthFor){
    const plan=check(project,id,patch,widthFor),allowed=writes(plan);
    if(!allowed.size)return {project,id};
    const next=copy(project),target=next.workbook.sketchLinks[plan.index];
    Object.assign(target,plan.changes);
    if(plan.changes.bidirectional===false)delete target.bidirectional;
    verify(project,next,allowed);
    return {project:next,id};
  }
  commands.editSketch=Object.freeze({check,writes,apply});
  if(node)module.exports=commands;
})(globalThis);
