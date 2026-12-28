/* Drawn connections have their own rows. Editing an alias never changes
   a source identifier. Completing the selected rows is a single transaction. */
(function(root){
  'use strict';
  const X=root.WIUArchitectureActions||(typeof require==='function'?require('./architecture-actions'):null);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const en=()=>root.document?.documentElement.lang==='en';
  const t=(zh,eng)=>en()?eng:zh;
  function rows(p){
    const labels=p.workbook?.displayNames;
    const parts=new Map(p.instances.map(i=>[i.id,labels?.blocks?.[i.id]??(i.name===i.module+'_inst'?i.module:i.name)]));
    for(const n of p.nets)if(n.direction!=='wire')parts.set('top:'+n.id,'Top / '+(labels?.nets?.[n.id]??n.name));
    return (p.workbook?.sketchLinks||[]).map(s=>({
      id:s.id,from:parts.get(s.from)||s.from,to:parts.get(s.to)||s.to,
      label:s.label??s.name,width:s.width,rtl:s.name
    }));
  }
  function create({shell,project,commit,render,nav,undo,redo}){
    const links=()=>project().workbook?.sketchLinks||[];
    const q=s=>shell.querySelector(s);
    let mode='auto',hasPins=false,lastProject,excluded=new Set();
    function only(value){mode=value?'sketch':'auto';}
    function active(view,pins){
      const p=project();
      if(lastProject!==p.workbook.projectId){
        if(lastProject!=null&&mode!=='sketch')mode='auto';
        excluded.clear();lastProject=p.workbook.projectId;
      }
      const available=links();
      if(!available.length){excluded.clear();mode='auto';return false;}
      hasPins=!!pins.length;
      return view==='table'&&(!hasPins||mode!=='wires');
    }
    function switcher(){
      if(!links().length)return '';
      return '<div class="sketch-mode170"><button data-show170="sketch">'+t('草圖線','Sketches')+' · '+links().length+'</button></div>';
    }
    function row(r){
      const value=r.width??'',missing=r.width==null;
      const pair=esc(r.from+' → '+r.to);
      return '<tr data-sketch170="'+esc(r.id)+'"><td><input type="checkbox" data-pick170 aria-label="'+t('選取 ','Select ')+pair+'"'+(excluded.has(r.id)?'':' checked')+'></td>'+
        '<td title="'+esc(r.from)+'">'+esc(r.from)+'</td><td title="'+esc(r.to)+'">'+esc(r.to)+'</td>'+
        '<td><input data-cell170="label" aria-label="'+pair+' '+t('線名','Label')+'" spellcheck="false" placeholder="'+t('未命名','Untitled')+'" value="'+esc(r.label)+'"></td>'+
        '<td><input data-cell170="width" inputmode="numeric" spellcheck="false" class="'+(missing?'missing170':'')+'" aria-label="'+pair+' '+t('位寬','Width')+'" placeholder="'+t('位寬未填','Not set')+'" value="'+esc(value)+'"></td>'+
        '<td><span class="draft-state170">'+t('草圖','Sketch')+'</span></td></tr>';
    }
    function html(){
      const data=rows(project()),n=data.length,selected=data.filter(r=>!excluded.has(r.id)).length;
      return '<div class="sketch170"><div class="sketch-tools170">'+nav()+
        '<strong>'+t('草圖線','Sketches')+' · '+n+'</strong>'+
        (hasPins?'<button data-show170="wires">'+t('查看正式接線','Wired pins')+'</button>':'')+
        '<span class="count170">'+t('已選 ','Selected ')+selected+' / '+n+'</span>'+
        '<button class="a-primary" data-complete170 '+(selected?'':'disabled')+'>'+t('全部補上接腳','Connect selected')+'</button></div>'+
        '<div class="sketch-scroll170"><table><colgroup><col style="width:38px"><col><col><col><col style="width:124px"><col style="width:96px"></colgroup><thead><tr>'+
        '<th><input type="checkbox" data-select170 aria-label="'+t('全選草圖線','Select all sketches')+'"'+(selected===n?' checked':'')+'></th>'+
        ['來源','目的','線名','位寬 (bit)','狀態'].map((s,i)=>'<th>'+t(s,['From','To','Label','Width (bit)','Status'][i])+'</th>').join('')+
        '</tr></thead><tbody>'+data.map(row).join('')+'</tbody></table></div>'+
        '<div class="sketch-msg170"><span role="status"></span><small class="usage-slot170"><span>'+t(root.WIUUsageNotice?.shortZH||'',root.WIUUsageNotice?.shortEN||'')+'</span></small></div></div>';
    }
    const fields=()=>[...shell.querySelectorAll('.sketch170 [data-cell170]')];
    const rowId=el=>el.closest('[data-sketch170]').dataset.sketch170;
    function notice(message,error=false){
      const box=q('.sketch-msg170');
      if(box){box.querySelector('[role=status]').textContent=message;box.classList.toggle('problem170',error);}
    }
    function describe(error){
      if(!en())return error.message;
      if(/位寬/.test(error.message))return 'Check the width. Enter a positive number that matches the pin.';
      if(/驅動/.test(error.message))return 'This wire already has a driver. Check its RTL name.';
      if(/已在兩個方塊/.test(error.message))return 'This label is already used between these blocks.';
      return 'Check both pins, direction and width. Select the line in the drawing to assign existing pins.';
    }
    function status(){
      const n=links().length,picked=links().filter(s=>!excluded.has(s.id)),missing=picked.filter(s=>s.width==null);
      const head=q('[data-select170]');if(!head)return;
      head.checked=picked.length===n;head.indeterminate=picked.length>0&&picked.length<n;
      q('.count170').textContent=t('已選 ','Selected ')+picked.length+' / '+n;
      q('[data-complete170]').disabled=!picked.length;
      notice(missing.length?t('已選的草圖線有 '+missing.length+' 條位寬未填。請填入位寬，或取消勾選後再補上接腳。',
        missing.length===1?'One width is missing. Enter the width or deselect this row before connecting.':
        missing.length+' widths are missing. Fill them in or deselect these rows before connecting.'):
        t('直接編輯線名和位寬。Enter 向右，Tab 向下。只會替勾選的草圖線補上接腳。',
          'Edit labels and widths here. Enter moves right, Tab moves down. Only selected lines will be connected.'),!!missing.length);
    }
    function focus(id,kind){
      const next=fields().find(x=>rowId(x)===id&&x.dataset.cell170===kind);
      if(!next)return;
      next.focus({preventScroll:true});next.select();next.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function save(el,next){
      if(!el.isConnected)return true;
      if(el.value===el.defaultValue){
        if(next)focus(next.id,next.kind);
        return true;
      }
      const key=el.dataset.cell170,id=rowId(el),scroll=q('.sketch-scroll170');
      const top=scroll.scrollTop,left=scroll.scrollLeft;
      try{
        const result=X.updateSketch(project(),id,{[key]:el.value});
        el.defaultValue=el.value;
        commit(result.project,key==='width'?t('修改草圖位寬','Edit sketch width'):t('修改草圖線名','Edit sketch label'));
        root.requestAnimationFrame(()=>{
          const box=q('.sketch-scroll170');
          if(box){box.scrollTop=top;box.scrollLeft=left;status();}
          if(next)focus(next.id,next.kind);
        });
        return true;
      }catch(error){
        notice(describe(error),true);
        el.setAttribute('aria-invalid','true');el.focus({preventScroll:true});el.select();
        return false;
      }
    }
    function complete(){
      // A click can follow an unsuccessful focusout. Do not silently use the
      // previous width when the visible cell is invalid.
      const dirty=fields().find(el=>el.value!==el.defaultValue);
      if(dirty&&!save(dirty))return;
      const chosen=links().filter(s=>!excluded.has(s.id));
      const empty=chosen.find(s=>s.width==null);
      if(empty){status();focus(empty.id,'width');return;}
      if(!chosen.length)return;
      try{
        const out=X.connectMany(project(),chosen.map(s=>s.id));
        commit(out.project,t('已替 '+out.count+' 條線補上接腳','Connected '+out.count+(out.count===1?' line':' lines')));
      }catch(error){
        const i=links().findIndex(s=>s.id===error.linkId);
        if(i>=0)focus(error.linkId,'label');
        notice((i>=0?t('第 '+(i+1)+' 列 · ','Row '+(i+1)+' · '):'')+describe(error),true);
      }
    }
    shell.addEventListener('click',e=>{
      const b=e.target.closest('[data-show170],[data-complete170]');
      if(!b||b.disabled)return;
      if(b.hasAttribute('data-complete170'))return complete();
      mode=b.dataset.show170;render();
    });
    shell.addEventListener('change',e=>{
      const el=e.target;
      if(el.hasAttribute('data-select170')){
        excluded=el.checked?new Set():new Set(links().map(l=>l.id));
        for(const box of shell.querySelectorAll('[data-pick170]'))box.checked=el.checked;
        status();
      }else if(el.hasAttribute('data-pick170')){
        if(el.checked)excluded.delete(rowId(el));else excluded.add(rowId(el));
        status();
      }
    });
    shell.addEventListener('input',e=>{
      if(e.target.hasAttribute('data-cell170'))e.target.removeAttribute('aria-invalid');
    });
    shell.addEventListener('focusout',e=>{
      const el=e.target;
      if(!el.hasAttribute('data-cell170')||!el.isConnected||el.value===el.defaultValue)return;
      const next=e.relatedTarget;
      save(el,next?.hasAttribute('data-cell170')?{id:rowId(next),kind:next.dataset.cell170}:null);
    });
    shell.addEventListener('keydown',e=>{
      const el=e.target;
      if(e.isComposing||e.keyCode===229||e.altKey||!el.closest('.sketch170')||!el.matches('input'))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
        e.preventDefault();
        if(!e.repeat&&(!el.hasAttribute('data-cell170')||save(el)))q('.wiu-save')?.click();
        return;
      }
      if(e.ctrlKey||e.metaKey){
        const key=e.key.toLowerCase();
        if(['z','y'].includes(key)&&(!el.hasAttribute('data-cell170')||el.value===el.defaultValue)){
          e.preventDefault();(key==='y'||e.shiftKey?redo:undo)();
        }
        return;
      }
      if(!el.hasAttribute('data-cell170'))return;
      if(e.key==='Escape'){
        e.preventDefault();el.value=el.defaultValue;el.removeAttribute('aria-invalid');el.blur();status();return;
      }
      if(!['Enter','Tab'].includes(e.key))return;
      const all=fields(),adjacent=all[all.indexOf(el)+(e.shiftKey?-1:1)*(e.key==='Enter'?1:2)];
      if(!adjacent&&e.key==='Tab')return;
      e.preventDefault();
      if(save(el,adjacent?{id:rowId(adjacent),kind:adjacent.dataset.cell170}:null)&&!adjacent)el.blur();
    });
    return {active,only,switcher,html:()=>{root.requestAnimationFrame(status);return html();}};
  }
  root.WIUSketchTable170={create,rows};
  if(typeof module==='object')module.exports=root.WIUSketchTable170;
})(globalThis);
