/* A projection, never a second project. Keep instance and interface declaration order. */
(function(root){
  'use strict';
  function modules(project){
    const byName=new Map();
    for(const inst of project.instances){
      if(!byName.has(inst.module))byName.set(inst.module,[]);
      byName.get(inst.module).push(inst);
    }
    return project.modules.filter(m=>m.ports?.length&&byName.get(m.name)?.length>1)
      .map(m=>({name:m.name,instances:byName.get(m.name)}));
  }
  function rows(project,mod){
    const I=root.WIUImportReview||require('./import-review-r118.js');
    const pins=I.pinMap(project),out=new Map();
    for(const pin of pins.values())if(pin.module===mod.name&&!out.has(pin.port)){
      out.set(pin.port,{name:pin.port,group:'',cells:mod.instances.map(i=>pins.get(i.id+'::'+pin.port))});
    }
    // Conditional compilation can change the active interface. Do not add hidden pins.
    const def=project.modules.find(m=>m.name===mod.name);
    for(const port of def.ports)if(out.has(port.name)){
      const row=out.get(port.name);
      row.group=String(port.group||'').trim();
      for(const pin of row.cells)if(pin)pin.portId=port.id;
    }
    return [...out.values()].filter(row=>row.cells.every(Boolean));
  }
  const at=pin=>pin.instanceName+'.'+pin.port;
  const value=pin=>pin.expr==null?'UNSET':pin.expr===''?'NC':pin.expr;
  const block=(rows,s)=>rows.slice(s.top,s.bottom+1).map(r=>r.cells.slice(s.left,s.right+1));
  const copy=(rows,s)=>block(rows,s).map(row=>row.map(value).join('\t')).join('\n');
  function paste(rows,s,text){
    const data=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map(l=>l.split('\t'));
    const h=data.length,w=data[0].length;
    const errors=[];
    const english=root.document?.documentElement?.lang==='en';
    data.forEach((line,i)=>{
      const at=english?'Row '+(i+1)+' · ':'第 '+(i+1)+' 列 · ';
      if(line.length!==w)errors.push(at+(english?'Column count differs from row 1. Keep empty tabs.':'每列欄數需與首列相同。空格請保留 Tab。'));
      if(!rows[s.top+i]||s.left+line.length>rows[s.top+i].cells.length)
        errors.push(at+(english?'Paste exceeds the visible table.':'貼上範圍超出目前顯示的接腳或方塊。'));
    });
    if(errors.length)throw Error(errors.join(' / '));
    if((s.top!==s.bottom||s.left!==s.right)&&(s.bottom-s.top+1!==h||s.right-s.left+1!==w))
      throw Error('選取範圍與剪貼簿大小不同。只點左上角一格即可貼上。');
    const entries=[];
    data.forEach((line,r)=>line.forEach((v,c)=>{
      if(v.trim())entries.push({pin:rows[s.top+r].cells[s.left+c],raw:v.trim()});
    }));
    return entries;
  }
  // Numbering only applies to an explicit field of plain identifiers. Never rewrite
  // part-selects, constants or another number just because it looks like an index.
  function numbers(v){return /^[A-Za-z_][A-Za-z0-9_$]*$/.test(v||'')?[...v.matchAll(/\d+/g)]:[];}
  function fill(rows,s,token=null){
    const entries=[],selected=block(rows,s),example=numbers(selected[0][0].expr);
    for(const [source,...targets] of selected){
      if(source.expr==null)throw Error(at(source)+' 尚未設定。請先填寫最左欄。');
      const fields=numbers(source.expr),field=fields[token];
      if(token!==null&&(!field||fields.length!==example.length||field[0]!==example[token][0]||
        source.expr.slice(0,field.index)!==selected[0][0].expr.slice(0,example[token].index)))
        throw Error(at(source)+' 的編號位置或起始值不同。請分開選取或直接貼上。');
      targets.forEach((pin,i)=>{
        let raw=value(source);
        if(token!==null){
          const start=field[0],next=String(BigInt(start)+BigInt(i+1)).padStart(start.startsWith('0')?start.length:1,'0');
          raw=raw.slice(0,field.index)+next+raw.slice(field.index+start.length);
        }
        entries.push({pin,raw});
      });
    }
    return entries;
  }
  function plan(project,entries){
    const R=root.WIUWorkflowR119||require('./workflow-r119.js');
    const diff=[],locked=[];
    for(const {pin,raw} of entries){
      const malformed=!raw.trim()||/[\n\r\t]/.test(raw);
      const expr=/^(NC|"")$/i.test(raw.trim())?'':/^UNSET$/i.test(raw.trim())?null:raw.trim();
      if(malformed||expr!==pin.expr){
        diff.push({name:at(pin),before:value(pin),after:value({expr})});
        locked.push({pin,raw});
      }
    }
    if(!diff.length)return {changes:[],diff,errors:[]};
    const result=R.pastedConnections(project,locked);
    const errors=result.errors.filter(e=>!e.includes('紅色列'));
    result.rows.forEach((r,i)=>{if(r.errors.length){
      diff[i].error=r.errors.join(' / ');errors.push(r.name+' · '+diff[i].error);
    }});
    if(!errors.length&&result.changes.length!==diff.length)throw Error('無法完整對應接腳，請確認實例名稱。');
    return {diff,errors,changes:errors.length?[]:result.changes};
  }
  const api={modules,rows,at,value,copy,paste,numbers,fill,plan};
  root.WIUPortTable=api;
  if(typeof module==='object')module.exports=api;
})(globalThis);
