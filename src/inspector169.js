/* Direct interface edits use the same workbook and source patching as the full
   sheet. The inspector keeps no alternate netlist or persistent form state. */
(function(root,factory){
  'use strict';
  const api=factory(root,root.WIUWorkbook||require('./workbook'),root.WIUCore||require('./assembly-core'));
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.WIUInspector169=api;
})(globalThis,function(root,W,C){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[k]));
  const directions={input:'輸入',output:'輸出',inout:'雙向'};
  const text=s=>String(s??'').trim();
  const uid=()=>'pin_'+Math.random().toString(36).slice(2);
  const rangeOf=n=>n===1?'':'['+(n-1)+':0]';
  function widthReader(project,module,block){
    try{
      const p=C.projectView(project);
      const outer=C.resolveParameters({parameters:p.parameters||[]},{}).context;
      const definition=p.modules.find(m=>m.name===module.name)||module;
      const overrides=p.instances.find(i=>i.id===block?.id)?.parameters||{};
      const env=module.top?outer:C.resolveParameters(definition,overrides,outer).context;
      return range=>{
        try{return C.parseRange(C.expandDefines(range||'',project),env).width;}
        catch{return null;}
      };
    }catch{return ()=>null;}
  }
  function parseWidth(value,read){
    let range=text(value);
    const m=/^(\d+)\s*(?:b|bits?)?$/i.exec(range);
    if(m&&Number.isSafeInteger(+m[1])&&+m[1]>0)range=rangeOf(+m[1]);
    else if(!range.startsWith('['))throw Error('位寬請填正整數或範圍，例如 32 或 [31:0]。');
    if(!read(range))throw Error('無法解析位寬，請確認範圍或參數名稱。');
    return range;
  }

  function updatePin(project,moduleId,pinId,patch,blockId){
    if(project.readOnlyDiagram||project.hierarchy)throw Error('此圖只可檢視接腳。');
    const m=W.moduleOf(project,moduleId),block=project.instances.find(i=>i.id===blockId);
    const before=pinId&&m.ports.find(x=>x.id===pinId);
    if(pinId&&!before)throw Error('接腳已經變動，請重新選取。');
    const name=text(patch.name??before?.name);
    if(!C.validName(name))throw Error('接腳名稱請用合法 RTL 識別字，例如 data_in。');
    const others=m.top?[...project.nets,...project.instances]:m.ports;
    if(others.some(n=>n.id!==pinId&&n.name===name)||(m.parameters||[]).some(n=>n.name===name))
      throw Error(name+' 已使用，請換一個接腳名稱。');
    const direction=patch.direction??before?.direction??'input';
    if(!Object.hasOwn(directions,direction))throw Error('請選擇接腳方向。');
    const read=widthReader(project,m,block);
    const range=patch.bits===undefined?before?.range||'':parseWidth(patch.bits,read);
    if(before&&before.name===name&&before.direction===direction&&(before.range||'')===range)return {project,id:pinId};
    const id=pinId||uid();
    const next={...(before||{signed:false,...(m.top?{diagramPin:true}:{})}),id,name,direction,range};
    const ports=before?m.ports.map(q=>q.id===id?next:q):[...m.ports,next];
    const d=W.makeDiagram(project,moduleId);
    let signal=[...d.signals.left,...d.signals.right].find(s=>s.id===id);
    if(!signal){
      signal={id};d.signals[direction==='output'?'right':'left'].push(signal);d.rtlOrder.push(id);
    }
    Object.assign(signal,{name,direction,bits:range||'1'});
    // applyDiagram performs collision checks, preserves group/RTL ordering
    // and rewrites all affected source declarations and existing connections.
    const result=W.applyDiagram(project,moduleId,d,{ports,parameters:m.parameters,issues:[]}).project;
    if(m.top)for(const s of result.workbook.sketchLinks||[]){
      const inlet=s.from==='top:'+id,outlet=s.to==='top:'+id;
      if(!inlet&&!outlet)continue;
      if(direction!=='inout'&&direction!==(inlet?'input':'output'))
        throw Error('此方向與草圖線相反，請先刪除該線再改方向。');
      s.name=name;
      if(patch.bits!==undefined)s.width=read(range);
    }
    return {project:result,id};
  }

  function create({project,commit,openSheet,readOnly,shell}){
    const panel='[data-pins169]',cell='[data-pin169-field]';
    const input=(kind,label,value,extra='')=>'<input data-pin169-field="'+kind+'" autocomplete="off" spellcheck="false" aria-label="'+esc(label)+'" value="'+esc(value)+'" '+extra+'>';
    const button=(action,value)=>'<button type="button" data-pin169-do="'+action+'">'+value+'</button>';
    function row(port,read,locked,picked=false){
      const {id,name,direction,range}=port;
      const width=port.unknownWidth?null:read(range);
      const bits=width?String(width):'未知';
      const expr=width&&range===rangeOf(width)?bits:range||bits;
      const title=esc((range?range+' · ':'')+(width?width+' bit':'位寬未知'));
      const dir=directions[direction]||'未知';
      const cells=locked?[esc(name),port.inferred?'<span title="'+esc(port.inference||'推測')+'">'+dir+'*</span>':dir,'<span title="'+title+'">'+bits+'</span>']:[
        input('name',(name||'新增')+' 接腳名稱',name,'title="'+esc(name)+'" placeholder="data_in"'),
        '<select data-pin169-field="direction" aria-label="'+esc(name)+' 方向">'+Object.entries(directions).map(([v,label])=>'<option value="'+v+'"'+(direction===v?' selected':'')+'>'+label+'</option>').join('')+'</select>',
        input('bits',(name||'新增')+' 位寬',bits,'title="'+title+'" data-expression="'+esc(expr)+'"')
      ];
      const titleText=locked&&port.rawDeclaration?port.rawDeclaration:name;
      return '<tr data-pin169-row="'+esc(id)+'"'+(picked?' aria-current="true"':'')+(!id?' hidden':'')+'>'+cells.map((v,i)=>'<td'+(!i?' title="'+esc(titleText)+'"':'')+'>'+v+'</td>').join('')+'</tr>';
    }
    function html(n,e,p){
      if(!n?.instanceId&&!p?.top)return '';
      let source=project();
      if(source.readOnlyDiagram)source=(root.WIURtlTopImport||require('./rtl-top-import')).projectDiagram(source);
      const block=source.instances.find(i=>i.id===n?.instanceId);
      const m=p?.top?W.moduleOf(source,'top'):source.modules.find(m=>m.name===block?.module);
      if(!m)return '';
      const blocked=readOnly()||!!source.hierarchy;
      const reason=blocked?'':W.portEditStatus(source,m).reason;
      const locked=blocked||!!reason;
      const read=widthReader(source,m,block);
      const count=m.top?1:source.instances.filter(i=>i.module===m.name).length;
      const ports=m.ports.slice(),selected=p?.top&&p.id;
      const index=selected?ports.findIndex(t=>t.id===selected):-1;
      if(index>0)ports.unshift(...ports.splice(index,1));
      const note=reason||(locked&&ports.some(t=>t.inferred)?'* 方向為推測，請以完整 RTL 為準。':
        !locked&&count>1?'修改後會同步更新 '+count+' 個 '+m.name+' 方塊。':'');
      const rows=ports.map(t=>row(t,read,locked,t.id===selected)).join('');
      const add=locked?'':row({id:'',name:'',direction:'input',range:''},read,false);
      return '<section class="pins169" data-pins169="'+esc(m.id)+'" data-block169="'+esc(block?.id)+'" aria-label="接腳編輯">'+
        '<div class="pins169-head"><b>接腳 '+ports.length+'</b>'+(locked?'':button('add','＋接腳'))+(blocked?'':button('full','完整介面'))+'</div>'+
        (note?'<div class="pins169-note">'+esc(note)+'</div>':'')+
        '<div class="pins169-error" role="alert"></div><div class="pins169-scroll"><table aria-label="接腳清單"><thead><tr><th>接腳名稱</th><th>方向</th><th>位寬</th></tr></thead><tbody>'+
        add+rows+'</tbody></table></div></section>';
    }
    function selectField(field){
      if(!field)return;
      field.focus();field.select?.();
    }
    const body=box=>box.querySelector('tbody');
    function destination(field,e){
      const tr=field.closest('tr'),shift=e.shiftKey?-1:1;
      const rows=Array.from(tr.parentElement.rows).filter(r=>!r.hidden);
      const i=rows.indexOf(tr),j=field.closest('td').cellIndex;
      const next=e.key==='Tab'?rows[i+shift]?.cells[j]:tr.cells[j+shift];
      return next?.querySelector(cell);
    }
    const address=field=>field&&[field.closest('tr').dataset.pin169Row,field.dataset.pin169Field];
    function focusAddress(box,where){
      if(!box||!where)return;
      const tr=Array.from(body(box).rows).find(r=>r.dataset.pin169Row===where[0]&&!r.hidden);
      if(tr)selectField(tr.querySelector('[data-pin169-field="'+where[1]+'"]'));
    }
    function save(field,where){
      const box=field.closest(panel),tr=field.closest('tr');
      const moduleId=box.dataset.pins169,port=tr.dataset.pin169Row;
      const scroll=box.querySelector('.pins169-scroll').scrollTop;
      const patch={};
      for(const f of tr.querySelectorAll(cell)){
        const kind=f.dataset.pin169Field;
        const before=kind==='direction'?Array.from(f.options).find(o=>o.defaultSelected)?.value:f.defaultValue;
        if(port&&(f.value===before||kind==='bits'&&f.value===f.dataset.expression))continue;
        patch[kind]=f.value;
      }
      if(!Object.keys(patch).length){focusAddress(box,where);return;}
      try{
        if(readOnly())throw Error('此圖只可檢視接腳。');
        const current=project();
        const next=updatePin(current,moduleId,port,patch,box.dataset.block169);
        if(next.project!==current)commit(next.project,(port?'修改':'新增')+'接腳 '+tr.querySelector(cell).value);
        const fresh=shell.querySelector(panel);
        if(!fresh||fresh.dataset.pins169!==moduleId)return;
        fresh.querySelector('.pins169-scroll').scrollTop=scroll;
        if(where&&where[0]==='')where[0]=next.id;
        focusAddress(fresh,where);
      }catch(err){
        box.querySelector('.pins169-error').textContent=err.message;
        field.setAttribute('aria-invalid','true');selectField(field);
      }
    }
    function toggle(box,adding){
      const tr=body(box).rows[0];
      tr.hidden=!adding;
      box.querySelector('[data-pin169-do="add"]').textContent=adding?'套用':'＋接腳';
      box.querySelector('.pins169-error').textContent='';
      if(adding){
        box.querySelector('.pins169-scroll').scrollTop=0;
        selectField(tr.querySelector(cell));
      }else for(const f of tr.querySelectorAll(cell)){
        f.value=f.tagName==='SELECT'?'input':f.defaultValue;
        f.removeAttribute('aria-invalid');
      }
    }
    shell.addEventListener('click',e=>{
      const b=e.target.closest('[data-pin169-do]');
      if(!b)return;
      e.stopPropagation();
      const box=b.closest(panel);
      if(b.dataset.pin169Do==='full'){openSheet(box.dataset.pins169);return;}
      const row=body(box).rows[0];
      if(row.hidden)toggle(box,true);else save(row.querySelector(cell));
    },true);
    shell.addEventListener('focusin',e=>{
      const f=e.target;
      if(f.matches('[data-pin169-field="bits"]')){
        if(f.value===f.defaultValue)f.value=f.dataset.expression;
        f.select();
      }
    });
    shell.addEventListener('focusout',e=>{
      const f=e.target;
      if(f.matches('[data-pin169-field="bits"]')&&f.value===f.dataset.expression)f.value=f.defaultValue;
    });
    shell.addEventListener('change',e=>{
      const f=e.target;
      if(!f.matches(cell))return;
      e.stopPropagation();
      if(f.closest('tr').dataset.pin169Row)save(f,f.tagName==='SELECT'?address(f):null);
    },true);
    // The application reserves Ctrl+Z in every editor for text undo.
    // A just-committed cell has no text history, so use the project action.
    root.addEventListener?.('keydown',e=>{
      const f=e.target;
      if(e.isComposing||!(e.ctrlKey||e.metaKey)||e.altKey||!/^[zy]$/i.test(e.key)||!f.matches?.(cell)||!shell.contains(f))return;
      if(!f.closest('tr').dataset.pin169Row)return;
      if(f.tagName!=='SELECT'&&f.value!==f.defaultValue&&f.value!==f.dataset.expression)return;
      const action=e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo';
      const button=shell.querySelector('[data-action="'+action+'"]:not(:disabled)');
      if(button){e.preventDefault();e.stopImmediatePropagation();button.click();}
    },true);
    shell.addEventListener('keydown',e=>{
      const f=e.target;
      if(!f.matches(cell)||e.isComposing)return;
      e.stopPropagation();
      if(e.key==='Escape'){
        e.preventDefault();
        const box=f.closest(panel);
        if(!f.closest('tr').dataset.pin169Row)toggle(box,false);
        else{
          if(f.tagName==='SELECT')f.value=Array.from(f.options).find(o=>o.defaultSelected)?.value;
          else f.value=f.defaultValue;
          f.removeAttribute('aria-invalid');
          box.querySelector('.pins169-error').textContent='';
          f.blur();
        }
      }else if(e.key==='Enter'||e.key==='Tab'){
        const next=destination(f,e);
        if(e.key==='Tab'&&!next)return;
        e.preventDefault();
        if(!f.closest('tr').dataset.pin169Row&&e.key==='Tab')selectField(next);
        else save(f,address(next));
      }
    },true);
    return {html};
  }
  return {create,updatePin};
});
