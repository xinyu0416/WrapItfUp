/* A pin key is instance ID + RTL port name. Keep the original port ID too,
   where available. Rows and cells are projections, never commit addresses. */
(function(root){
'use strict';
const api=root.WIUEditSession;
api.pinTable=function({session,shell,project,openDialog,dialog,esc,save,apply,remember,binding,rows,translate:t}){
  const flow=root.WIUWorkflowR119;
  const locate=key=>shell.querySelector('input[data-connection="'+CSS.escape(key)+'"]');
  function prompt(target,title,body,label,commit){
    // Release the input before showModal captures its opener. The session
    // owns the return selection instead of two competing browser/app restores.
    const field=document.activeElement;
    if(field?.hasAttribute('data-session-input'))field.blur();
    openDialog(title,body,label,()=>{
      if(session.active!==target||!session.current(target))throw Error(t('專案已變更，請重新預覽。','Project changed. Preview again.'));
      session.finish(target);
    });
    return {dialog,commit};
  }
  function replace(target,pin,before,after,commit){
    const value=v=>v==null?t('未設定','Unset'):v||'NC';
    return prompt(target,t('確認取代接線','Confirm replacement'),
      '<p><code>'+esc(pin)+'</code></p><p>'+esc(value(before))+' → <b>'+esc(value(after))+'</b></p>',
      t('套用接線','Apply'),commit);
  }
  function submit(raw,target,row,parallel){
    const source=project(),name=row.instanceName+'.'+row.port.name;
    const expr=/^(NC|"")$/i.test(raw)?'':/^UNSET$/i.test(raw)?null:raw||null;
    if((row.expr??null)===expr)return;
    let net;
    try{if(expr)net=flow.newWire(source,expr,row);}
    catch(error){throw Error(name+' · '+flow.wiringMessage({code:'PASTE_RANGE',message:error.message}));}
    const nets=net?[...source.nets,net]:source.nets;
    let info;
    try{if(expr)info=flow.connectionInfo(source,expr,nets);}
    catch(error){throw Error(flow.wiringMessage({code:'PASTE_EXPRESSION',message:error.message}));}
    if(parallel){
      // Keep the matrix's electrical checks, including widths and drivers.
      const plan=root.WIUPortTable.plan(net?{...source,nets}:source,[{pin:parallel.pin,raw}]);
      if(plan.errors.length)throw Error(plan.errors.join(' / '));
    }
    const similar=net&&flow.similarName(source.nets,expr);
    const kind=net?.direction==='input'?'Top input':net?.direction==='inout'?'Top inout':t('內部線','internal wire');
    const change={key:target.id,portId:row.port.id,expr};
    // Validate before showing an approval. The checked result is the only write.
    const next=root.WIUCommands.connection.apply(source,[change],{nets:net?[net]:[]}).project;
    const commit=()=>{
      if(!parallel)remember(target.id);
      apply(next,t('修改接線 ','Edit connection ')+name,
        net?t('已建立 '+kind+' '+net.name+net.range+'. Ctrl+Z 可復原.','Created '+kind+' '+net.name+net.range+'. Ctrl+Z to undo.'):'',true);
      if(net)shell.querySelector('#a-net-list')?.replaceChildren();
      if(parallel)return parallel.refresh(expr);
      const field=locate(target.id);
      if(!field)return;
      field.value=field.defaultValue=expr??'';
      root.WIUTextEditing?.reset(field);
      const mode=field.closest('td')?.querySelector('[data-binding-mode]');
      if(mode)mode.value=binding(expr);
    };
    if(net&&(similar||row.expr)){
      return prompt(target,t('確認建立','Create ')+kind,
        '<p><code>'+esc(name)+'</code> '+(net.direction==='input'?'←':net.direction==='inout'?'↔':'→')+' <b>'+esc(net.name+net.range)+'</b></p>'+
        (similar?'<p>'+t('已有相近線名 ','Similar name ')+'<b>'+esc(similar)+'</b>. '+t('若為拼字錯誤, 請關閉後改用既有線名.','Close this dialog to use the existing net instead.')+'</p>':'')+
        (row.expr?'<p>'+t('將取代原設定 ','This replaces ')+'<code>'+esc(row.expr||'NC')+'</code>.</p>':''),
        t('建立 '+kind+' 並接線','Create and connect'),commit);
    }
    if(row.expr&&(expr===''||info?.refs.length===0))return replace(target,name,row.expr,expr,commit);
    commit();
  }
  function navigate(target,key,shift){
    const field=locate(target.id),row=field?.closest('tr');
    if(!row)return;
    if(!key){field.focus({preventScroll:true});field.select();return;}
    const next=key==='Tab'?(shift?row.previousElementSibling:row.nextElementSibling)?.querySelector('input[data-connection]'):
      row.querySelector(shift?'[data-binding-mode]':'[data-action=pin-connect]');
    if(!next){field.blur();return;}
    next.focus();if(next.tagName==='INPUT')next.select();
  }
  function begin(e){
    const el=e.target;
    if(!el.matches('input[data-connection]')||el===session.field||!el.isConnected||el.disabled||el.readOnly)return;
    if(!session.canContinue(session.finish()))return;
    const key=el.dataset.connection;
    const row=rows(project()).find(r=>r.key===key);
    if(!row)return;
    const target=session.target('pin',key,'expression');
    const note=msg=>{
      const status=locate(key)?.closest('td')?.querySelector('[data-r118-edit-status]');
      if(status)status.textContent=msg;
    };
    session.begin({el,target,original:row.expr??'',save,
      locate:()=>locate(key),
      errorView:note,
      move:(key,shift)=>navigate(target,key,shift),
      submit:(text,id)=>submit(text,id,row),
      close:reason=>{
        const field=locate(key);
        if(field){
          field.value=field.defaultValue;
          root.WIUTextEditing?.reset(field);
          if(reason==='cancel')field.blur();
        }
        note(reason==='cancel'?t('已取消輸入','Cancelled'):'');
      }});
  }
  shell.addEventListener('focusin',begin);
  shell.addEventListener('pointerdown',begin);
  // A new keystroke after a cancelled dialog may arrive with focus unchanged.
  shell.addEventListener('beforeinput',begin);
  function parallel(target,pin){
    const row=rows(project()).find(r=>r.key===target.id);
    if(!row||row.port.id!==pin.portId)throw Error(t('接腳已變更，請重新選取。','Pin changed. Select it again.'));
    return (raw,refresh)=>submit(raw,target,row,{pin,refresh});
  }
  // The input dialog already asks for a value. There is no prior wire
  // to replace on an unset pin, so apply it without a second approval.
  function constant(row){
    const target=session.target('pin',row.key,'expression');
    return raw=>{
      if(!session.current(target))throw Error(t('專案已變更，請重新選取。','Project changed. Select the pin again.'));
      if(!raw||flow.connectionInfo(project(),raw).refs.length)
        throw Error(t('請輸入常數。','Enter a constant.'));
      submit(raw,target,row);
      dialog.close();
    };
  }
  return {parallel,constant};
};
})(window);
