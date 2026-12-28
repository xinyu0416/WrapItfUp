/* One in-progress text edit. Rendering may replace its input, never its target. */
(function(root){
'use strict';
const canContinue=status=>status==='unchanged'||status==='committed';
const tr=(zh,en)=>root.document.documentElement.lang==='en'?en:zh;
function create({version}){
  let active=null;
  const target=(kind,id,field)=>Object.freeze({kind,id,field,...version()});
  function current(t){
    const v=version();
    return t.project===v.project&&t.revision===v.revision&&t.scope===v.scope;
  }
  function capture(el){
    if(active?.el!==el)return;
    active.text=el.value;active.start=el.selectionStart;active.end=el.selectionEnd;
    active.error='';el.removeAttribute('aria-invalid');active.errorView?.('');
  }
  function show(edit,el,select){
    edit.el=el;
    el.setAttribute('data-session-input',edit.target.field);
    if(el.value!==edit.text)el.value=edit.text;
    if(edit.error){el.setAttribute('aria-invalid','true');edit.errorView?.(edit.error);}
    el.focus({preventScroll:true});
    if(select)el.select();
    else if(edit.start!=null)el.setSelectionRange(edit.start,edit.end);
  }
  function begin(spec){
    if(active||!current(spec.target))return false;
    const original=spec.original??spec.el.value;
    active={...spec,text:spec.initial??original,original,composing:false};
    show(active,spec.el,spec.select);
    return true;
  }
  function restore(){
    const edit=active;
    if(!edit||edit.el.isConnected)return;
    if(!current(edit.target))return;
    const el=edit.locate?.(edit.target);
    if(el)show(edit,el,false);
  }
  function cancel(){
    const edit=active;if(!edit)return;
    active=null;
    edit.el.value=edit.original;edit.el.removeAttribute('aria-invalid');edit.errorView?.('');
    edit.el.removeAttribute('data-session-input');
    edit.close?.('cancel');
  }
  function reject(edit,message,status='invalid'){
    active=edit;edit.error=message;
    if(!edit.el.isConnected)restore();
    else{
      edit.el.setAttribute('aria-invalid','true');edit.errorView?.(message);
      edit.el.focus({preventScroll:true});
    }
    return status;
  }
  function finish(reason='leave',reverse=false){
    const edit=active;
    if(!edit)return 'unchanged';
    if(edit.pending&&reason!==edit.target)return 'confirm';
    if(edit.composing)return reject(edit,tr('請先完成文字輸入。','Finish text composition first.'),'confirm');
    if(!current(edit.target))return reject(edit,tr('工程已變更，請按 Esc 後重新選取。','Design changed. Press Esc and select again.'));
    const value=edit.text.trim();
    const changed=(value!==edit.original||edit.force?.(reason))&&(value!==''||!edit.ignoreEmpty);
    // Detach before committing. A synchronous redraw must not revive a completed draft.
    active=null;
    if(changed){
      try{
        if(edit.pending)edit.pending.commit();
        else{
          const pending=edit.submit(value,edit.target);
          if(pending?.dialog&&typeof pending.commit==='function'){
            active=edit;edit.pending={...pending,reason,reverse};
            pending.dialog.addEventListener('close',()=>{if(active===edit)cancel();},{once:true});
            return 'confirm';
          }
        }
      }
      catch(err){return reject(edit,edit.format?.(err.message)||err.message);}
    }
    edit.el.removeAttribute('data-session-input');
    const requested=edit.pending?.reason??reason;
    // A modal owns focus until it closes. Resume the original navigation once,
    // never the key used to accept the confirmation.
    if(edit.pending?.dialog.open)edit.pending.dialog.close?.();
    edit.close?.(edit.pending?'approved':reason);
    if(requested==='Tab'||requested==='Enter')edit.move?.(requested,edit.pending?.reverse??reverse);
    else if(edit.pending)edit.move?.();
    return changed?'committed':'unchanged';
  }
  function key(e){
    if(!active||active.pending||active.el!==e.target)return false;
    const mod=e.ctrlKey||e.metaKey;
    if(mod&&active.save&&e.key.toLowerCase()==='s'){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)active.save();
      return true;
    }
    if(e.isComposing||e.keyCode===229||mod||!['Escape','Enter','Tab'].includes(e.key))return false;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape')cancel();
    else finish(e.key,e.shiftKey);
    return true;
  }
  function leave(e){
    if(!active||active.el===e.target||active.pending?.dialog.contains(e.target))return;
    if(!canContinue(finish())){
      e.preventDefault();e.stopPropagation();
    }
  }
  // Pointer capture can retarget click to a container. Retain the semantic
  // first press across paints, and let the browser classify the click count.
  let press=null,sequence=null;
  function claim(t,open,count=2){press={target:t,open,count};}
  // A new inspector is visible immediately, but the canvas still owns the
  // stationary pointer. Moving to the inspector makes it usable immediately.
  function mountInspector(panel,canvas){
    if(!panel||!press)return;
    const pending=new AbortController(),signal=pending.signal;
    const activate=()=>pending.abort();
    root.addEventListener('pointermove',activate,{once:true,signal});
    root.setTimeout(activate,550);
    panel.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
    },{capture:true,signal});
  }
  function clearGesture(){press=sequence=null;}
  const doc=root.document;
  doc.addEventListener('pointerdown',()=>{press=null;},true);
  doc.addEventListener('pointercancel',clearGesture,true);
  root.addEventListener('click',leave,true);
  root.addEventListener('click',e=>{
    if(!e.detail||e.button!==0)return;
    if(e.detail===1)sequence=press;
    if(e.detail!==sequence?.count)return;
    const owner=sequence;clearGesture();
    if(!current(owner.target)||active||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey)return;
    e.preventDefault();e.stopPropagation();owner.open(owner.target);
  },true);
  // A rejected press must also reject native click activation, including keyboard activation.
  doc.addEventListener('pointerdown',leave,true);
  doc.addEventListener('input',e=>capture(e.target),true);
  doc.addEventListener('select',e=>{
    if(active?.el===e.target){active.start=e.target.selectionStart;active.end=e.target.selectionEnd;}
  },true);
  doc.addEventListener('compositionstart',e=>{if(active?.el===e.target)active.composing=true;},true);
  doc.addEventListener('compositionend',e=>{if(active?.el===e.target){active.composing=false;capture(e.target);}},true);
  return {begin,target,finish,cancel,current,key,restore,canContinue,claim,clearGesture,mountInspector,
    get active(){return active?.target;},get confirmation(){return active?.pending?.dialog;},get field(){return active?.el;}};
}
root.WIUEditSession={create};
})(globalThis);
