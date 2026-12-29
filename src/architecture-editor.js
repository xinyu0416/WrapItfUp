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
  let tool='s',origin='',book='',copied='',pendingEdit='',space=false;
  const session=options.session;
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
    origin='';
  }
  function targets(selection=api.selection()){
    const picture=q('[data-group-picture]');
    if(!selection||!picture||!area()||!scene())return null;
    const keys=new Set(selection.keys||[selection.key]),visible=new Set();
    const bounds=picture.getBoundingClientRect();
    for(const el of picture.querySelectorAll('[data-arch-node],[data-arch-edge],[data-arch-label],[data-arch-top],[data-arch-enclosure]')){
      const d=el.dataset;
      const hits=[d.archNode,d.archEdge,d.archLabel,d.archTop,d.archEnclosure].filter(k=>k&&keys.has(k));
      if(!hits.length||!el.getClientRects().length||el.checkVisibility?.({visibilityProperty:true,opacityProperty:true})===false)continue;
      const r=el.getBoundingClientRect();
      if(r.right<bounds.left||r.left>bounds.right||r.bottom<bounds.top||r.top>bounds.bottom)continue;
      for(const k of hits)visible.add(k);
    }
    return root.WIUCommands.visibleRemoval(scene(),selection,visible);
  }
  function remove(items=targets()){
    if(!items||origin||session.active||api.dragging())return;
    run(()=>{
      if(items.frame)options.change('removeFrame',items.frame);
      else options.change('remove',items);
      focusCanvas();
    });
    return true;
  }
  function refresh(){
    if(!area())return;
    if(origin&&!endpoint(origin))origin='';
    area().dataset.tool=tool;
    options.toolChanged?.(tool);
    restorePins();session.restore();
    for(const n of area().querySelectorAll('[data-arch-node],[data-arch-top]'))n.classList.toggle('source168',origin===(n.dataset.archNode||n.dataset.archTop));
    if(pendingEdit){
      const id=pendingEdit;pendingEdit='';
      if(node()?.instanceId===id&&anchor(node().key))edit(node(),null,'initialLabel');
    }
  }
  function changeMode(t){
    tool=t;origin='';session.clearGesture();select(t==='s'?api.selection():null);
    refresh();tip(hint());
  }
  function drawEntry(value,placeholder,anchor,onDone,{pair,wireWidth,allowBlank=false,topPin=false,target=session.target('drawing','',topPin?'pin':'title')}={}){
    if(session.active)return;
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
    const wire=wireWidth!==undefined;
    const parse=v=>root.WIUArchitectureActions.parseWireEntry(v,wireWidth);
    const summary=wire?document.createElement('output'):null;
    if(summary){summary.setAttribute('aria-live','polite');wrap.insertBefore(summary,err);}
    const preview=q('.pending168');
    session.begin({target,el:input,select:true,submit:(v,t)=>onDone(wire?parse(v):v,t),format:errorText,
      force:()=>!!pair,ignoreEmpty:!allowBlank&&target.kind!=='block',
      errorView:message=>{
        err.textContent=message;
        if(!summary)return;
        summary.textContent='';
        if(message||!input.value.trim())return;
        try{
          const {name,width}=parse(input.value);
          summary.textContent=(name||tr('未命名','Untitled'))+' · '+(width==null?tr('位寬未填','Width not set'):width+'b');
        }catch(error){err.textContent=errorText(error.message);}
      },
      locate(){
        const paper=q('[data-group-picture]');
        if(!paper)return;
        if(preview)paper.append(preview);
        paper.append(wrap);return input;
      },
      close(reason){
        wrap.remove();preview?.remove();origin='';
        if(reason==='cancel'){select(null);tip(tr('已取消. ','Cancelled. ')+hint());}
        else if(reason==='Enter'||reason==='Tab')focusCanvas();
      }
    });
  }
  function addTop(){
    if(!enabled())return;
    if(!session.canContinue(session.finish()))return;
    origin='';select(null);
    drawEntry('',tr('接腳名稱和位寬, 如 data 32b','Pin name and width, e.g. data 32b'),null,v=>options.change('top',v),{topPin:true});
    tip(tr('輸入 clk 或 data 32b. 按 Enter 新增, A 連線','Type clk or data 32b. Press Enter to add, A to connect.'));
  }
  function edit(n,e,part){
    if(n?.instanceId&&!n.group){
      drawEntry(label(n),tr('方塊名稱','Block name'),anchor(n.key),(v,t)=>options.change('label',t.id,v,part==='initialLabel'?t:null),
        {target:session.target('block',n.instanceId,'label')});
      return;
    }
    if(!e)return;
    const s=draft(e),el=find('data-arch-edge',e.key)||find('data-arch-label',e.key);
    if(part==='width'){
      if(!s)return api.showDetails({kind:'edge',key:e.key});
      const data=root.WIUArchitectureActions.wireData(project(),e);
      const bit=[...area().querySelectorAll('[data-arch-part="width"]')].find(t=>t.closest('[data-arch-edge]')?.dataset.archEdge===e.key);
      drawEntry(String(data.width??''),tr('位寬 (bit)','Width (bits)'),bit||el,v=>options.change('wireEdit',e,{width:v}),{allowBlank:true,target:session.target('edge',e.key,'width')});
      return;
    }
    if(s&&part!=='label'){
      const text=[s.label??s.name,s.width!=null?s.width+'b':''].filter(Boolean).join(' ');
      return drawEntry(text,tr('線名和位寬','Wire name and width'),el,v=>options.change('sketch',s.from,s.to,v.value,s.id,true),{wireWidth:s.width??null,allowBlank:true,target:session.target('edge',e.key,'labelWidth')});
    }
    const value=root.WIUArchitectureActions.wireData(project(),e).label;
    drawEntry(value,tr('圖上線名','Wire label'),el,v=>options.change('wireEdit',e,s?{label:v.name,width:v.width}:{label:v}),{wireWidth:s?(s.width??null):undefined,allowBlank:true,target:session.target('edge',e.key,'label')});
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
      if(port)drawEntry(project().workbook.displayNames?.nets?.[port.id]??port.name,tr('接腳名稱','Pin name'),anchor(id),v=>options.change('renameNet',port.id,v),{target:session.target('pin',port.id,'label')});
    }else edit(block(id),scene().edges.find(e=>e.key===id),it.part);
  }
  function start(e){
    if(!enabled()||tool==='s'||!e.target.closest('[data-group-picture]')||e.target.closest('.inline168')||space||e.button!==0)return false;
    if(tool==='d'){
      if(e.type!=='pointerdown')return false;
      const hit=item(e);if(!hit)return false;
      const target=session.target(hit.kind,hit.key,hit.part);
      session.claim(target,t=>renameItem({kind:t.kind,key:t.id,part:t.field}),1);
      return true;
    }
    const it=item(e,true);if(!it)return false;
    const top=pickKey(e,'data-arch-top'),key=top||pickKey(e,'data-arch-node');
    if(!key||!endpoint(key)||it.kind==='edge'&&!top)return false;
    if(e.type==='pointerdown')return true;
    if(!origin||origin===key){
      origin=key;select({kind:top?'top':'node',key,quiet:true});tip(hint());return true;
    }
    if(top&&net(origin)){tip(tr('請點一個方塊, 或 Esc 取消','Click a block, or press Esc to cancel.'));return true;}
    return wireBetween(origin,key);
  }
  function canWire(key){
    return !space&&tool!=='d'&&!session.active&&!!block(key)?.instanceId&&enabled();
  }
  function wireBetween(source,key){
    const src=endpoint(source),dst=endpoint(key);
    if(!src||!dst||!anchor(source)||!anchor(key)){origin='';select(null);return true;}
    tip(tr('輸入線名和位寬, 例如 AXI4 Stream 128b. Enter 確認, Esc 取消','Type a wire name and width, e.g. AXI4 Stream 128b. Enter to save, Esc to cancel.'));
    drawEntry('',tr('線名和位寬, 可留白','Wire and width (optional)'),null,v=>options.change('sketch',src,dst,v.value,undefined,true),{
      wireWidth:root.WIUArchitectureActions.externalWidth(project(),src,dst),target:session.target('connection',JSON.stringify([src,dst]),'labelWidth'),
      pair:[anchor(source),anchor(key)],allowBlank:true
    });
    return true;
  }
  function wireFields(e){
    const data=root.WIUArchitectureActions.wireData(project(),e);
    const missing=e.sketch&&data.width==null,info=e.widthInfo;
    const reason=tr('實際位寬由接腳決定。','Pin definitions determine the actual width.');
    const conflict=info?.conflicts.length;
    const value=info?.mixed||info?.unknown?info.text:data.width??'';
    const note=missing?tr('位寬未填。轉成正式接線時可確認使用 1 bit。','Width not set. Confirm 1 bit when adding pins.'):
      e.sketch?'':reason+(info?.mixed?tr(' 各線位寬見下方。',' See each wire below.'):'');
    const attrs=e.sketch?'inputmode="numeric" '+(missing?'data-confirm-width170 placeholder="'+tr('未填','Not set')+'"':''):
      'readonly title="'+esc(reason)+'"';
    return '<div class="wire171"><label>'+tr('圖上線名','Wire label')+
      '<input data-wire171="label" autocomplete="off" spellcheck="false" value="'+esc(data.label)+'"></label>'+
      '<label>'+tr('位寬 (bit)','Width (bits)')+'<input data-wire171="width" autocomplete="off" '+attrs+' value="'+esc(value)+'"></label>'+
      (conflict?'<small>'+esc(info.text)+' <button type="button" data-use-rtl-width="'+esc(e.key)+'">'+tr('改用 RTL 位寬','Use RTL width')+'</button></small>':'')+
      (note?'<small>'+note+'</small>':'')+'<small role="alert"></small></div>';
  }
  // The edge captured on entry owns this draft until finish or cancel.
  function beginWire(field){
    if(field.readOnly||!enabled()||!field?.matches?.('[data-wire171]')||session.field===field)return;
    const link=edge();if(!link||!session.canContinue(session.finish()))return;
    const part=field.dataset.wire171;
    const target=session.target('edge',link.key,part);
    const locate=t=>edge()?.key===t.id?q('[data-wire171="'+t.field+'"]'):null;
    const neighbours=[...field.closest('aside').querySelectorAll('input:not([readonly]),button,select')];
    const adjacent=step=>{
      const next=neighbours[neighbours.indexOf(field)+step];
      if(!next)return null;
      const attr=['data-wire171','data-rtl169','data-pin168','data-arch-action'].find(k=>next.hasAttribute(k));
      return attr?()=>q('.r141-details ['+attr+'="'+next.getAttribute(attr)+'"]'):()=>next;
    };
    const prev=adjacent(-1),next=adjacent(1);
    session.begin({el:field,target,locate,original:field.defaultValue,format:errorText,
      submit(value,t){
        const pins=[...host.querySelectorAll('[data-pin168]')].map(el=>[el.dataset.pin168,el.value]);
        const previous=locate(t);
        options.change('wireEdit',link,{[t.field]:value});
        if(pins.length&&edge()?.key===t.id)pinDraft={key:t.id,pins,previous};
      },
      errorView(message){
        const el=locate(target)?.closest('.wire171').querySelector('[role=alert]');
        if(el)el.textContent=message;
      },
      close(reason){
        if(reason==='cancel'||reason==='Enter')focusCanvas();
        restorePins();
      },
      move(key,shift){
        if(key==='Tab')((shift?prev:next)?.()||q('[data-group-picture]'))?.focus();
      }
    });
  }
  let pinDraft=null;
  function restorePins(){
    if(!pinDraft||pinDraft.previous?.isConnected)return;
    if(pinDraft.key===edge()?.key)for(const [dir,name]of pinDraft.pins){
      const input=q('[data-pin168="'+dir+'"]');
      if(input)input.value=name;
    }
    pinDraft=null;
  }
  host.addEventListener('focusin',e=>beginWire(e.target));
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
      (missing?tr('確認 1 bit 並轉成正式接線','Confirm 1 bit and connect'):tr('轉成正式接線','Connect pins'))+'</button><div class="draft-error169" role="alert"></div></aside>';
  }
  function run(fn){try{fn();}catch(e){tip(errorText(e.message));}}
  // Use the browser's click count. The first logical hit survives replacing
  // the SVG, including a switch from an earlier inline edit.
  function capture(e){
    if(e.target.closest?.('[data-wire-handle]')||!enabled()||space||e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
    if(!e.target.closest('[data-group-picture]')||e.target.closest('.inline168'))return;
    if(start(e)){e.preventDefault();return;}
    if(tool!=='s')return;
    const hit=item(e);
    const kind=e.target.closest('[data-arch-resize]')?'grip':hit?.kind||
      (e.target.closest('text,[data-arch-port],[data-arch-junction],[data-arch-contact]')?'note':'paper');
    const t=session.target(kind,hit?.key||'',hit?.part);
    // Capture the drawing coordinates on the first press. Clearing a selection
    // on that press can already change the paper size and its SVG transform.
    const placement=kind==='paper'?api.placement(e):null;
    session.claim(t,owner=>{
      if(!enabled())return;
      if(owner.kind==='paper')run(()=>options.change('add','',placement));
      else if(owner.kind==='note')select(null);
      else if(owner.kind!=='grip')renameItem({kind:owner.kind,key:owner.id,part:owner.field});
    });
  }
  host.addEventListener('pointerdown',capture,true);
  function click(e){
    if(!area())return;
    const b=e.target.closest('button');
    if(!enabled())return;
    if(b?.hasAttribute('data-use-rtl-width'))run(()=>options.change('useRTLWidth',b.dataset.useRtlWidth));
    else if(b?.matches('[data-complete168]')){
      const link=draft(edge());
      try{options.change('connect',link.id,q('[data-pin168="output"]').value.trim(),q('[data-pin168="input"]').value.trim(),link.width==null?1:undefined);}
      catch(error){q('.draft-error169').textContent=errorText(error.message);}
    }
    else if(!e.target.closest('.inline168')&&!start(e)){
      if(e.target.closest('[data-arch-edge]'))origin='';
      return;
    }
    return true;
  }
  root.addEventListener('keyup',e=>{if(e.key===' ')space=false;},true);
  root.addEventListener('blur',()=>space=false);
  function editKey(e){
    if(!enabled()||e.isComposing||e.keyCode===229||e.altKey||e.defaultPrevented)return;
    if(e.target!==document.body&&!e.target.closest?.('.work168'))return;
    if(e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    const k=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
    if(mod){
      if(k==='c'&&node()?.instanceId&&!String(root.getSelection())){copied=node().instanceId;tip(tr('已複製 ','Copied ')+label(node())+tr('. Ctrl+V 放入另一個方塊','. Press Ctrl+V to add a copy.'));}
      else if(k==='v'&&copied)run(()=>options.change('copy',copied));
      else if(k==='z'||k==='y'){origin='';return;}
      else return;
    }else if(k===' '&&(e.target===document.body||e.target===q('[data-group-picture]')))space=true;
    else if(['a','s','d'].includes(k))changeMode(k);
    else if(k==='b'&&!e.repeat)run(()=>options.change('add',''));
    else if(k==='delete'||k==='backspace'){if(e.repeat||!remove())return;}
    else if(k==='escape'&&!api.dragging()&&(origin||tool!=='s')){changeMode('s');select(null);}
    else if(k==='f2'&&(node()||edge())&&!e.target.closest?.('button,summary,a'))edit(node(),edge());
    else if(k==='enter'&&(node()||edge())&&!e.target.closest?.('button,summary,a'))api.showDetails();
    else return;
    e.preventDefault();e.stopPropagation();return true;
  }
  function usage(){
    const usage=root.WIUUsageNotice;
    return usage?'<small class="usage-slot170"><span>'+tr(usage.shortZH,usage.shortEN)+'</span></small>':'';
  }
  function context(command,n,e,group){
    if(!enabled())return;
    origin='';session.clearGesture();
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
      else if(command==='delete')remove(targets({kind:'edge',key:e.key}));
      return;
    }
    if(!n?.instanceId||n.group)return;
    if(command==='rename')edit(n,null);
    else if(command==='copy')run(()=>options.change('copy',n.instanceId));
    else if(command==='delete')remove(targets({kind:'node',key:n.key}));
  }
  return {context,reset,refresh,canWire,wireBetween,editKey,click,tool:changeMode,currentTool:()=>tool,usage,detail,wireFields,addTop,startLabel(id){pendingEdit=id;tool='s';},canBox:()=>tool==='s'&&!space&&enabled(),pan:()=>space,cancelGesture:session.clearGesture};
}
root.WIUArchitectureEditor={create};
})(globalThis);
