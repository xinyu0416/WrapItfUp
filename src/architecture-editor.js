/* A drawing gesture records at most one workbook change. Unconfirmed
   labels, selection and the mouse preview exist only in the current view. */
(function(root){
'use strict';
function create(host,api){
  const {options,esc,project,scene,node,edge,select,focusCanvas}=api;
  const q=s=>host.querySelector(s), area=()=>q('.work168');
  const label=n=>n?.title??n?.name;
  const drafts=()=>project().workbook?.sketchLinks||[];
  const draft=e=>drafts().find(s=>s.id===e?.sketch);
  const block=k=>scene()?.nodes.find(n=>n.key===k);
  const net=k=>project().nets.find(t=>'top:'+t.id===k);
  const endpoint=k=>block(k)?.instanceId||net(k)&&k;
  const enabled=()=>options.activeEditor?.()!==false&&area()&&options.canQuick?.()&&!document.querySelector('dialog[open],.wiu-deck')&&!root.WIUManualOpen;
  const find=(attr,key)=>[...area().querySelectorAll('['+attr+']')].find(el=>el.getAttribute(attr)===key);
  const anchor=k=>find(k?.startsWith('top:')?'data-arch-top':'data-arch-node',k);
  const many=()=>api.selection()?.keys?.length>1;
  let tool='s',origin='',book='',copied='',entry=null,lastClick=null,pendingEdit='',space=false;
  const tip=t=>options.toast(t);
  const tr=(zh,en)=>/^en/i.test(root.document?.documentElement?.lang)?en:zh;
  // Keep names and raw RTL expressions intact in messages from the shared model.
  function errorText(message){
    if(!tr(false,true)||!/[\u3400-\u9fff]/.test(message))return message;
    const fixed={
      '位寬請填入正整數。':'Enter a positive integer for the width.',
      '位寬超出 RTL 可表示的範圍，請確認數字。':'Width exceeds the supported RTL range. Enter a smaller value.',
      '請輸入對外接腳名稱，例如 data 32b。':'Enter a pin name, e.g. data 32b.',
      '請選另一個目的方塊。':'Choose a different destination block.',
      '請在方塊和對外接腳之間連線。':'Connect the external pin to a block.',
      '對外接腳方向不符，請交換連線順序。':'Pin direction mismatch. Reverse the connection.',
      '找不到原本的草圖線，請重新選取。':'Sketch wire not found. Select it again.',
      '對外接腳位寬未知，請先核對接腳。':'Check the external pin. Its width is unknown.',
      '請使用有效且未與參數重名的接腳名稱。':'Use a valid pin name that does not match a parameter.',
      '請核對對外接腳名稱與方向。':'Check the external pin name and direction.',
      '請使用合法且未與方塊或參數重名的線名。':'Use a valid wire name that does not match a block or parameter.',
      '找不到草圖線，請重新選取。':'Sketch wire not found. Select it again.',
      '位寬未填。請確認位寬後再補上接腳。':'Confirm the wire width before adding pins.',
      '請輸入方塊名稱。':'Enter a block name.',
      '請選取至少兩個方塊。':'Select at least two blocks.',
      '請輸入外框名稱。':'Enter a frame name.',
      '找不到選取的方塊。':'The selected block could not be found.',
      '方塊已在其他外框內，請先移除原外框。':'Remove the existing frame before grouping these blocks.',
      '找不到外框。':'Frame not found.',
      '找不到方塊，請重新選取。':'Block not found. Select it again.',
      '請使用有效的 Verilog 名稱，避開保留字。':'Use a valid Verilog name. Avoid reserved words.',
      '找不到這條線或接腳，請重新選取。':'Wire or pin not found. Select it again.'
    };
    if(Object.hasOwn(fixed,message))return fixed[message];
    const rules=[
      [/^此對外接腳為 (\d+) bit，請使用相同位寬。$/,'Use the same width as the external pin ($1 bits).'],
      [/^(.+) 已在兩個方塊之間，請選取原本的線改字。$/,'$1 already connects these blocks. Select that wire to rename it.'],
      [/^(.+) 已在兩個方塊之間，請使用不同的名稱。$/,'$1 already connects these blocks. Choose a different name.'],
      [/^(.+) 已經接通。$/,'$1 is already connected.'],
      [/^缺少 (.+) 的定義，請先匯入 RTL。$/,'Missing definition for $1. Import its RTL first.'],
      [/^(.+) 方向不符，請選擇輸出接腳。$/,'$1 has the wrong direction. Select an output pin.'],
      [/^(.+) 方向不符，請選擇輸入接腳。$/,'$1 has the wrong direction. Select an input pin.'],
      [/^(.+) 沒有 (.+) 接腳。請選擇既有接腳，或先更新 RTL。$/,'$1 has no pin named $2. Select an existing pin or update the RTL.'],
      [/^(.+) 由 Top 驅動，請換一個線名。$/,'Top drives $1. Use another wire name.'],
      [/^(.+) 與既有線的位寬不同，請改名或調整位寬。$/,'$1 differs in width from the existing wire. Rename it or adjust its width.'],
      [/^(.+) 的位寬不符，請選擇 (\d+) bit 接腳。$/,'Width mismatch at $1. Choose a $2-bit pin.'],
      [/^(.+) 已接到 (.+)，請選擇其他接腳。$/,'$1 is already connected to $2. Choose another pin.'],
      [/^(.+) 已有其他驅動端，請換一個線名。$/,'$1 already has a driver. Use another wire name.']
    ];
    for(const [pattern,value] of rules)if(pattern.test(message))return message.replace(pattern,value);
    return message;
  }
  const hint=()=>tool==='a'?origin?
    tr('已選 ','Selected ')+(label(block(origin))||net(origin)?.name)+tr('. 點目的方塊或接腳, Esc 取消','. Click the destination block or pin. Esc cancels.'):
    tr('點來源, 再點目的方塊或接腳','Click the source, then the destination block or pin.'):
    tool==='d'?tr('點方塊或線改名, Enter 確認','Click a block or wire to rename it. Press Enter to save.'):
    tr('拖曳空白處框選, 按住空白鍵拖曳平移','Drag to select. Hold Space and drag to pan.');
  function reset(){
    if(book!==project().workbook.projectId){book=project().workbook.projectId;tool='s';copied='';space=false;}
    origin='';entry=null;lastClick=null;
  }
  function targets(){
    const s=api.selection(),keys=new Set(s?.keys||(s?.key?[s.key]:[]));
    if(s?.kind==='frame')return scene().frames?.some(f=>f.id===s.key)?{frame:s.key}:null;
    const blocks=scene().nodes.filter(n=>keys.has(n.key)&&!n.group&&n.instanceId).map(n=>n.instanceId);
    const links=scene().edges.filter(e=>keys.has(e.key));
    const sketches=links.filter(e=>e.sketch).map(e=>e.sketch),edges=links.filter(e=>!e.sketch);
    const pins=project().nets.filter(n=>keys.has('top:'+n.id)).map(n=>n.id);
    return blocks.length||links.length||pins.length?{blocks,sketches,edges,pins,allEdges:scene().edges}:null;
  }
  function remove(){
    const items=targets();
    if(!items||origin||entry||api.dragging())return;
    run(()=>{
      if(items.frame)options.change('removeFrame',items.frame);
      else options.change('remove',items);
      focusCanvas();
    });
  }
  function refresh(){
    if(!area())return;
    if(origin&&!endpoint(origin))origin='';
    area().dataset.tool=tool;
    for(const el of area().querySelectorAll('[data-tool168]'))el.setAttribute('aria-pressed',String(tool===el.dataset.tool168));
    const copy=q('[data-duplicate168]'),del=q('[data-remove169]');
    if(copy)copy.disabled=!node()?.instanceId||!!origin||many();
    if(del){
      del.hidden=!!origin||!targets();
      del.title=api.selection()?.kind==='frame'?tr('只刪除外框，保留方塊與線','Remove the frame only. Keep the blocks and wires.'):
        tr('刪除所選方塊或線 · Delete / Backspace','Delete selected blocks or wires · Delete / Backspace');
    }
    for(const n of area().querySelectorAll('[data-arch-node],[data-arch-top]'))n.classList.toggle('source168',origin===(n.dataset.archNode||n.dataset.archTop));
    if(pendingEdit){
      const id=pendingEdit;pendingEdit='';
      if(node()?.instanceId===id&&anchor(node().key))edit(node(),null);
    }
  }
  function changeMode(t){
    tool=t;origin='';lastClick=null;select(t==='s'?api.selection():null);
    refresh();tip(hint());
  }
  function drawEntry(value,placeholder,anchor,onDone,{pair,allowBlank=false,topPin=false}={}){
    if(entry)return;
    const canvas=q('[data-group-picture]'),bounds=canvas.getBoundingClientRect();
    const center=el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2-bounds.x,r.y+r.height/2-bounds.y];};
    const [x,y]=anchor?center(anchor):[bounds.width/2,bounds.height/2];
    const wrap=document.createElement('div');wrap.className='inline168';
    let left=x,top=y;
    if(topPin){
      const title=q('[data-arch-frame]'),r=title?.getBoundingClientRect();
      left=(r?Math.max(0,r.left-bounds.left):0)+134;
      top=(r?Math.max(0,r.top-bounds.top):0)+60;
    }
    if(pair){
      const [sx,sy]=center(pair[0]),[tx,ty]=center(pair[1]);left=(sx+tx)/2;top=(sy+ty)/2;
      const line=document.createElement('div');
      const dist=Math.hypot(tx-sx,ty-sy)||1,ux=(tx-sx)/dist,uy=(ty-sy)/dist;
      const gap=el=>{const box=el.getBoundingClientRect();return Math.min(Math.abs(box.width/(ux*2)),Math.abs(box.height/(uy*2)),dist/2);};
      const pad=gap(pair[0]);
      line.className='pending168';
      Object.assign(line.style,{left:(sx+ux*pad)+'px',top:(sy+uy*pad)+'px',width:(dist-pad-gap(pair[1]))+'px',transform:'rotate('+Math.atan2(ty-sy,tx-sx)+'rad)'});
      canvas.appendChild(line);
    }
    const width=Math.min(bounds.width-12,Math.max(220,value.length*11+50));
    Object.assign(wrap.style,{left:Math.max(6,Math.min(bounds.width-width-6,left-width/2))+'px',top:Math.max(5,Math.min(bounds.height-76,top-16))+'px',width:width+'px'});
    const input=document.createElement('input');input.spellcheck=false;input.value=value;input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);
    const err=document.createElement('div');err.setAttribute('role','alert');wrap.append(input,err);canvas.append(wrap);
    const close=()=>{entry=null;wrap.remove();q('.pending168')?.remove();origin='';};
    const cancel=()=>{close();select(null);tip(tr('已取消. ','Cancelled. ')+hint());};
    const apply=()=>{
      if(entry?.input!==input)return;
      const text=input.value.trim();
      if(!text&&!allowBlank||value===text&&!pair){
        close();refresh();focusCanvas();return;
      }
      try{onDone(text);close();focusCanvas();}
      catch(e){err.textContent=errorText(e.message);input.setAttribute('aria-invalid','true');input.focus();return false;}
    };
    entry={cancel,apply,input};
    input.onkeydown=e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'||e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.key==='Escape'?cancel():apply();}
    };
    input.oninput=()=>{err.textContent='';input.removeAttribute('aria-invalid');};
    input.focus({preventScroll:true});input.select();
  }
  function addTop(){
    if(!enabled())return;
    if(entry?.input?.isConnected&&entry.apply()===false)return;
    origin='';select(null);
    drawEntry('',tr('接腳名稱和位寬, 如 data 32b','Pin name and width, e.g. data 32b'),null,v=>options.change('top',v),{topPin:true});
    tip(tr('輸入 clk 或 data 32b. 按 Enter 新增, A 連線','Type clk or data 32b. Press Enter to add, A to connect.'));
  }
  function edit(n,e,part){
    if(n?.instanceId&&!n.group){
      drawEntry(label(n),tr('方塊名稱','Block name'),anchor(n.key),v=>options.change('label',n.instanceId,v));
      return;
    }
    if(!e)return;
    const s=draft(e),el=find('data-arch-edge',e.key)||find('data-arch-label',e.key);
    if(part==='width'){
      const data=root.WIUArchitectureActions.wireData(project(),e);
      const bit=[...area().querySelectorAll('[data-arch-part="width"]')].find(t=>t.closest('[data-arch-edge]')?.dataset.archEdge===e.key);
      drawEntry(String(data.width??''),tr('位寬 (bit)','Width (bits)'),bit||el,v=>options.change('wireEdit',e,{width:v}),{allowBlank:true});
      return;
    }
    if(s&&part!=='label'){
      const text=[s.label??s.name,s.width!=null?s.width+'b':''].filter(Boolean).join(' ');
      return drawEntry(text,tr('線名和位寬','Wire name and width'),el,v=>options.change('sketch',s.from,s.to,v,s.id,true),{allowBlank:true});
    }
    const value=root.WIUArchitectureActions.wireData(project(),e).label;
    drawEntry(value,tr('圖上線名','Wire label'),el,v=>options.change('wireEdit',e,{label:v}),{allowBlank:true});
  }
  function pickKey(e,attr){return e.target.closest('['+attr+']')?.getAttribute(attr);}
  function item(e,connecting=false){
    const part=e.target.closest('[data-arch-part]')?.dataset.archPart;
    if(!connecting&&(part==='note'||e.target.closest('[data-arch-port]')))return null;
    if(e.target.closest('[data-arch-title]'))return {kind:'title',key:''};
    const el=e.target.closest('[data-arch-edge],[data-arch-label],[data-arch-top],[data-arch-node]');
    if(!el)return;
    const edge=el.dataset.archEdge||el.dataset.archLabel;
    if(edge)return {kind:'edge',key:edge,part};
    if(el.dataset.archTop)return {kind:'top',key:el.dataset.archTop};
    return {kind:'node',key:el.dataset.archNode};
  }
  function renameItem(it){
    if(!it)return;
    const id=it.key;
    if(it.kind==='title')return drawEntry(root.WIUArchitectureActions.drawingTitle(project()),tr('圖名','Drawing title'),q('[data-arch-title]'),v=>options.change('title',v),{allowBlank:true});
    if(it.kind==='top'){
      const port=net(id);
      if(port)drawEntry(project().workbook.displayNames?.nets?.[port.id]??port.name,tr('接腳名稱','Pin name'),anchor(id),v=>options.change('renameNet',port.id,v));
    }else edit(block(id),scene().edges.find(e=>e.key===id),it.part);
  }
  function start(e){
    if(!enabled()||tool==='s'||!e.target.closest('[data-group-picture]')||e.target.closest('.inline168')||space||e.button!==0)return false;
    const it=item(e,tool==='a');if(!it)return false;
    if(tool==='d'){
      if(e.type==='click')renameItem(it);
      return true;
    }
    const top=pickKey(e,'data-arch-top'),key=top||pickKey(e,'data-arch-node');
    if(!key||!endpoint(key)||it.kind==='edge'&&!top)return false;
    if(e.type==='pointerdown')return true;
    if(!origin||origin===key){
      origin=key;select({kind:top?'top':'node',key,quiet:true});tip(hint());return true;
    }
    if(top&&net(origin)){tip(tr('請點一個方塊, 或 Esc 取消','Click a block, or press Esc to cancel.'));return true;}
    const src=endpoint(origin),dst=endpoint(key);
    if(!src||!dst||!anchor(origin)||!anchor(key)){origin='';select(null);return true;}
    tip(tr('輸入線名和位寬, 例如 AXI4 Stream 128b. Enter 確認, Esc 取消','Type a wire name and width, e.g. AXI4 Stream 128b. Enter to save, Esc to cancel.'));
    drawEntry('',tr('線名和位寬, 可留白','Wire and width (optional)'),null,v=>options.change('sketch',src,dst,v,undefined,true),{pair:[anchor(origin),anchor(key)],allowBlank:true});
    return true;
  }
  function wireFields(e){
    const data=root.WIUArchitectureActions.wireData(project(),e);
    const missing=e.sketch&&data.width==null;
    const note=missing?tr('位寬未填，補上接腳前請確認預填值。','Width not set. Confirm the suggested value before adding pins.'):
      !e.sketch?tr('線名、位寬與箭頭只改圖面，保留 RTL。','Wire label, width and arrows affect only the drawing.'):'';
    return '<div class="wire171"><label>'+tr('圖上線名','Wire label')+
      '<input data-wire171="label" autocomplete="off" spellcheck="false" value="'+esc(data.label)+'"></label>'+
      '<label>'+tr('位寬 (bit)','Width (bits)')+'<input data-wire171="width" inputmode="numeric" autocomplete="off" '+
      (missing?'data-confirm-width170 value="1"':'value="'+esc(data.width??'')+'"')+'></label>'+
      (note?'<small>'+note+'</small>':'')+'<small role="alert"></small></div>';
  }
  function applyWire(field,next,enter=false){
    const e=edge(),value=field.value.trim();
    if(!e||!field.isConnected||field.dataset.committing||!enabled())return;
    if(field.defaultValue===value&&!(enter&&field.hasAttribute('data-confirm-width170')))return;
    const inputs=['data-wire171','data-rtl169','data-pin168'];
    const nextAttr=inputs.find(k=>next?.hasAttribute?.(k));
    const focus=nextAttr?'['+nextAttr+'="'+next.getAttribute(nextAttr)+'"]':'';
    // Committing an input redraws the inspector. Keep unsubmitted pin names
    // and continue Tab, or the click on Add pins, in the replacement panel.
    const pins=[...host.querySelectorAll('[data-pin168]')].map(el=>[el.dataset.pin168,el.value]);
    try{
      field.dataset.committing='true';
      options.change('wireEdit',e,{[field.dataset.wire171]:value});
      if(edge()?.key===e.key){
        for(const [dir,name] of pins){
          const input=q('[data-pin168="'+dir+'"]');
          if(input)input.value=name;
        }
        if(focus)q(focus)?.focus();
        if(next?.matches?.('[data-complete168]'))q('[data-complete168]')?.click();
      }
    }catch(error){
      delete field.dataset.committing;
      field.setAttribute('aria-invalid','true');
      field.closest('.wire171').querySelector('[role=alert]').textContent=errorText(error.message);
      field.focus();field.select();
    }
  }
  host.addEventListener('focusout',e=>{
    if(e.target.matches?.('[data-wire171]'))applyWire(e.target,e.relatedTarget);
  });
  host.addEventListener('keydown',e=>{
    if(e.isComposing||!e.target.matches?.('[data-wire171]')||!['Enter','Escape'].includes(e.key))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.key==='Enter')applyWire(e.target,null,true);
    else{
      e.target.value=e.target.defaultValue;
      e.target.removeAttribute('aria-invalid');
      e.target.closest('.wire171').querySelector('[role=alert]').textContent='';
      focusCanvas();
    }
  },true);
  function detail(e,close,inspector){
    const s=draft(e);if(!s)return '';
    const pin=(id,dir)=>{
      const inst=project().instances.find(i=>i.id===id),mod=project().modules.find(m=>m.name===inst?.module),name=dir==='output'?tr('來源','Source'):tr('目的','Destination');
      if(!inst)return '<label>'+name+' · Top<input readonly data-pin168="'+dir+'" value="'+esc(net(id)?.name)+'"></label>';
      const choices=(mod?.ports||[]).filter(p=>p.direction===dir).map(p=>'<option value="'+esc(p.name)+'"></option>').join('');
      const same=project().instances.find(i=>i.id===(id===s.from?s.to:s.from))?.module===inst.module;
      return '<label>'+name+' · '+esc(project().workbook.displayNames?.blocks?.[id]??inst.name)+'<input spellcheck="false" data-pin168="'+dir+'" list="pins168-'+dir+'" value="'+esc(s.name+(same?(dir==='output'?'_o':'_i'):''))+'"><datalist id="pins168-'+dir+'">'+choices+'</datalist></label>';
    };
    const missing=s.width==null;
    const caption=[tr('草圖線','Sketch wire'),esc(s.label??s.name),missing?'':s.width+'b'].filter(Boolean).join(' · ');
    return '<aside class="r141-details draft168"><header><strong>'+caption+'</strong>'+close+'</header>'+inspector+
      '<p>'+tr('匯出 RTL 前請確認兩端接腳. 匯入的模組沿用既有接腳.','Check both pins before exporting RTL. Use existing pins on imported blocks.')+'</p>'+
      pin(s.from,'output')+pin(s.to,'input')+'<button class="a-primary" data-complete168>'+
      (missing?tr('確認位寬並補上接腳','Confirm width and add pins'):tr('補上接腳','Add pins'))+'</button><div class="draft-error169" role="alert"></div></aside>';
  }
  function run(fn){try{fn();}catch(e){tip(errorText(e.message));}}
  // Save owns validation so its snapshot never races a second key listener.
  function finishLabel(){
    if(enabled()&&entry?.input.isConnected)return entry.apply();
  }
  document.addEventListener('pointerdown',e=>{
    if(entry&&!entry.input.isConnected)entry=null;
    if(entry&&!e.target.closest('.inline168')){
      // Capture the next object before apply invalidates the old scene.
      const canvas=e.button===0&&tool==='s'&&e.target.closest('[data-group-picture]');
      const next=canvas&&!e.target.closest('[data-arch-resize]')?item(e):null;
      if(entry.apply()===false){e.preventDefault();e.stopImmediatePropagation();return;}
      if(canvas){
        e.preventDefault();e.stopImmediatePropagation();
        root.WIUInteractionR128?.flushOwner('assembly');
        if(next){
          if(next.kind==='node'||next.kind==='edge')select({kind:next.kind,key:next.key,quiet:true});
          rememberClick(next,e);
        }
        return;
      }
    }
    if(!e.target.closest('.more168'))q('.more168[open]')?.removeAttribute('open');
  },true);
  // An inspector can replace the first press's target before the second
  // press. Keep the original item (including its part), or a non-editable
  // hit such as a grip. Leave blank-canvas double clicks to quick wiring.
  function rememberClick(it,e){
    lastClick={it,at:e.timeStamp,x:e.clientX,y:e.clientY,pointer:e.pointerType,
      passiveText:!it&&!!e.target.closest('text,[data-arch-port]'),
      annotation:!!e.target.closest('[data-arch-resize],text,[data-arch-port]')};
  }
  let skipRelease=false,nativePanelPress=null;
  document.addEventListener('pointerdown',e=>{
    skipRelease=false;nativePanelPress=null;
    if(!host.contains(e.target))lastClick=null;
  },true);
  // The shell also delegates inspector buttons in the capture phase. A
  // cancelled pointerdown alone does not suppress the browser's click.
  function guardClick(e){
    if(!skipRelease||!e.detail||!host.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();
  }
  document.addEventListener('click',guardClick,true);
  document.addEventListener('dblclick',guardClick,true);
  function secondPress(e,prev){
    e.preventDefault();e.stopImmediatePropagation();skipRelease=true;
    if(prev.it){origin='';renameItem(prev.it);}
    // The first press may have selected the surrounding block. Do not let
    // Enter or Delete act on that selection after a double-click on a note.
    else if(prev.passiveText)select(null);
  }
  // PointerEvent.detail is zero on pointerdown. For a slower system double
  // click, use the native count before mousedown can focus the new field.
  host.addEventListener('mousedown',e=>{
    if(nativePanelPress&&e.detail>=2)secondPress(e,nativePanelPress);
    nativePanelPress=null;
  },true);
  host.addEventListener('pointercancel',()=>{lastClick=nativePanelPress=null;skipRelease=false;},true);
  host.addEventListener('wheel',()=>{lastClick=null;},{capture:true,passive:true});
  host.addEventListener('pointerdown',e=>{
    if(e.target.closest('.inline168')){e.stopImmediatePropagation();return;}
    const prev=lastClick;lastClick=null;
    if(enabled()&&!space&&e.button===0&&e.isPrimary!==false&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&!e.altKey&&e.target.closest('[data-arch-workspace]')){
      if(prev&&prev.pointer===e.pointerType&&Math.hypot(e.clientX-prev.x,e.clientY-prev.y)<=5){
        const panel=e.target.closest('.r141-details');
        if(e.timeStamp-prev.at<=600&&(prev.it||prev.annotation||panel)){secondPress(e,prev);return;}
        if(panel&&e.pointerType==='mouse')nativePanelPress=prev;
      }
      if(e.target.closest('[data-group-picture]')&&!e.target.closest('input,textarea,button,[contenteditable]')){
        const it=e.target.closest('[data-arch-resize]')?null:item(e);
        if(tool!=='d'||!it)rememberClick(it,e);
      }
    }
    if(start(e))e.stopImmediatePropagation();
  },true);
  host.addEventListener('dblclick',e=>{
    if(!enabled()||!e.target.closest('[data-arch-workspace]'))return;
    if(entry||skipRelease||e.target.closest('.inline168')){e.stopImmediatePropagation();return;}
    if(tool!=='s'||e.target.closest('[data-arch-resize]'))return;
    const it=item(e);
    if(it){e.stopImmediatePropagation();renameItem(it);}
  },true);
  host.addEventListener('click',e=>{
    if(!area())return;
    const b=e.target.closest('button');
    if(b?.closest('.more168')&&!b.closest('.r141-filter'))b.closest('.more168').removeAttribute('open');
    if(!enabled())return;
    if(b?.dataset.tool168)changeMode(b.dataset.tool168);
    else if(b?.matches('[data-remove169]'))remove();
    else if(b?.matches('[data-duplicate168]'))run(()=>options.change('copy',node()?.instanceId));
    else if(b?.matches('[data-complete168]')){
      const width=q('[data-confirm-width170]');
      if(width&&(!/^\d+$/.test(width.value.trim())||!Number.isSafeInteger(+width.value)||+width.value<1)){
        q('.draft-error169').textContent=tr('位寬請填入正整數。','Enter a positive integer for the width.');
        width.focus();width.select();e.stopImmediatePropagation();return;
      }
      try{options.change('connect',draft(edge()).id,q('[data-pin168="output"]').value.trim(),q('[data-pin168="input"]').value.trim(),width?+width.value:undefined);}
      catch(error){q('.draft-error169').textContent=errorText(error.message);}
    }
    else if(!e.target.closest('.inline168')&&!start(e)){
      if(e.target.closest('[data-arch-edge]'))origin='';
      return;
    }
    e.stopImmediatePropagation();
  },true);
  root.addEventListener('keyup',e=>{if(e.key===' ')space=false;},true);
  root.addEventListener('blur',()=>space=false);
  root.addEventListener('keydown',e=>{
    if(e.isComposing||e.keyCode===229||e.altKey||e.target.closest?.('.inside169')||!enabled()||e.target.closest?.('input,textarea,select,[contenteditable],.wiu-deck,#r111-find'))return;
    const k=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
    if(mod){
      if(k==='c'&&node()?.instanceId&&!String(root.getSelection())){copied=node().instanceId;tip(tr('已複製 ','Copied ')+label(node())+tr('. Ctrl+V 放入另一個方塊','. Press Ctrl+V to add a copy.'));}
      else if(k==='v'&&copied)run(()=>options.change('copy',copied));
      else if(k==='z'||k==='y'){origin='';return;}
      else return;
    }else if(k===' '&&(e.target===document.body||e.target===q('[data-group-picture]')))space=true;
    else if(['a','s','d'].includes(k))changeMode(k);
    else if((k==='delete'||k==='backspace')&&targets()){if(!e.repeat)remove();}
    else if(k==='escape'&&!api.dragging()&&(origin||tool!=='s')){changeMode('s');select(null);}
    else if(k==='enter'&&(node()||edge())&&!e.target.closest?.('button,summary,a'))edit(node(),edge());
    else return;
    e.preventDefault();e.stopImmediatePropagation();
  },true);
  function controls(hasRows){
    return '<div class="modes168" role="group" aria-label="'+tr('操作模式','Drawing mode')+'">'+[['a',tr('連線','Connect')],['s',tr('選取','Select')],['d',tr('改字','Rename')]].map(([k,t])=>'<button data-tool168="'+k+'" aria-keyshortcuts="'+k.toUpperCase()+'" aria-pressed="'+(tool===k)+'">'+t+' <kbd>'+k.toUpperCase()+'</kbd></button>').join('')+'</div><button data-remove169 title="'+tr('刪除所選方塊或線 · Delete / Backspace','Delete selected blocks or wires · Delete / Backspace')+'" hidden>'+tr('刪除','Delete')+'</button>'+(hasRows?'<button data-duplicate168 title="'+tr('共用接腳的另一個方塊 · Ctrl+C / Ctrl+V','Copy a block with shared pins · Ctrl+C / Ctrl+V')+'" disabled>'+tr('複製方塊','Copy block')+'</button>':'')+'<button data-action="quick-link" title="'+tr('輸入來源、線名、目的與位寬','Enter source, wire name, destination and width')+'">'+tr('快速接線','Quick connect')+'</button>';
  }
  function footer(can){
    const usage=root.WIUUsageNotice;
    const legal=usage?'<small class="usage-slot170"><span>'+tr(usage.shortZH,usage.shortEN)+'</span></small>':'';
    return '<footer class="arch-foot168">'+(can?'<button data-action="arch-add" class="a-primary">'+tr('＋方塊','+ Block')+'</button><button data-action="arch-top">'+tr('＋對外接腳','+ Top pin')+'</button><button data-action="import-rtl">'+tr('匯入 RTL','Import RTL')+'</button>':'')+'<span role="status" class="arch-hint168">'+esc(can?hint():project().readOnlyDiagram?tr('唯讀圖仍可拖曳、儲存或複製圖片','Read only. You can move blocks, save and copy the image.'):tr('拖曳方塊排列, 點線查看接腳','Drag blocks to arrange them. Click a wire to see pins.'))+'</span>'+(options.canUndo()?'<button data-action="undo" title="Ctrl+Z">'+tr('復原','Undo')+'</button>':'')+legal+'</footer>';
  }
  function context(command,n,e,group){
    if(!enabled())return;
    origin='';lastClick=null;
    if(command==='add-frame'){
      tool='s';
      drawEntry('',tr('外框名稱','Frame name'),anchor(n?.key),name=>{
        const result=options.change('addFrame',group,name);
        select({kind:'frame',key:result.id});
      });
      return;
    }
    if(command==='remove-frame')return run(()=>options.change('removeFrame',group.id));
    if(command==='delete-selected')return remove();
    if(e){
      if(command==='rename')edit(null,e);
      else if(command==='reverse')run(()=>options.change('wireReverse',e));
      else if(command==='both')run(()=>options.change('wireBoth',e));
      else if(command==='delete')run(()=>options.change('remove',{edges:[e],allEdges:scene().edges}));
      return;
    }
    if(!n?.instanceId||n.group)return;
    if(command==='rename')edit(n,null);
    else if(command==='copy')run(()=>options.change('copy',n.instanceId));
    else if(command==='delete')run(()=>options.change('remove',{blocks:[n.instanceId],allEdges:scene().edges}));
  }
  return {context,reset,refresh,finishLabel,controls,footer,detail,wireFields,addTop,startLabel(id){pendingEdit=id;tool='s';},canBox:()=>tool==='s'&&!space&&enabled(),pan:()=>space,stopClicks:()=>{lastClick=null;}};
}
root.WIUArchitectureEditor={create};
})(globalThis);
