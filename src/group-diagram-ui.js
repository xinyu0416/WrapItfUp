/* Group architecture editor. Layout transactions are separate from electrical edits. */
(function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone=value=>JSON.parse(JSON.stringify(value));
  const tr=(zh,en)=>/^en/i.test(root.document?.documentElement?.lang)?en:zh;
  const sideLabel=()=>tr({left:'左側',right:'右側',top:'上緣',bottom:'下緣'},{left:'Left',right:'Right',top:'Top',bottom:'Bottom'});
  function create(host,options){
    const D=root.WIUGroupDiagram,Flow=root.WIUArchitectureFlow||(typeof require==='function'?require('./architecture-flow'):null);
    let scoped=null,owner='',model=null,picture=null,selection=null,camera=null,editView=null,drag=null,legacyHidden=[];
    let checklist=()=>'',viewport=null,filterOpen=false,filterQuery='',suppressClick=false,mode='',focus='',returnScene=null,memberQuery='',chosenKey='',members=[];
    const project=()=>options.getProject();
    let system=false,analysis=null,layer='',expand=false;
    let drawerView=null,selectModifier=false;
    const flow=()=>mode===''||mode==='flow';
    const restart=()=>{editView=selection=camera=viewport=returnScene=scoped=null;mode=focus=memberQuery=chosenKey=layer=filterQuery='';expand=false;filterOpen=false;members=[];};
    // Navigation is transient. Two instances can share a definition (and its
    // saved layout) but need distinct working views. Never store UI in RTL data.
    const views=new Map();
    let viewKey='';
    const view=()=>({mode,camera,selection,memberQuery,chosenKey,scoped,layer,expand,focus,returnScene,filterQuery});
    function recall(saved){
      ({mode,camera,selection,memberQuery,chosenKey,scoped,layer,expand,focus,returnScene,filterQuery}=saved);
    }
    function switchView(nextSystem){
      const id=project().workbook.projectId;
      const key=JSON.stringify([id,options.scope?.()||'',nextSystem]);
      if(viewKey===key)return;
      const sameBook=!!owner&&owner.split('::')[0]===id.split('::')[0];
      if(!sameBook)views.clear();
      if(viewKey&&sameBook){
        views.set(viewKey,view());
        if(views.size>64)views.delete(views.keys().next().value);
      }
      if(viewKey||!sameBook)restart();
      if(owner!==id){legacyHidden=[];model=null;}
      system=nextSystem;owner=id;viewKey=key;
      if(views.has(key)){recall(views.get(key));views.delete(key);}
    }
    const state=()=>({...clone(project().workbook?.groupDiagram||{}),hiddenGroups:[...(project().workbook?.groupDiagram?.hiddenGroups||(owner===project().workbook.projectId?legacyHidden:[]))]});
    const hidden=()=>new Set(state().hiddenGroups);
    const q=selector=>host.querySelector(selector);
    const icon=k=>root.WIUWorkspaceView?.icon(k)||'';
    const editor=!root.WIUArchitectureEditor?{reset(){},refresh(){},detail(){return '';},controls(){return '';},footer(){return '';}}:root.WIUArchitectureEditor.create(host,{project,esc,options,select,focusCanvas:()=>focusCanvas(),scene:()=>picture?.scene,node:selectedNode,edge:selectedEdge,selection:()=>selection,dragging:()=>!!drag});
    const btn=(action,label,attrs='')=>'<button type="button" data-arch-action="'+action+'" '+attrs+'>'+label+'</button>';
    function sync(){
      const key=options.geometryKey?.();
      if(!model||key===undefined||model.geometryKey!==key){model=project().readOnlyDiagram?root.WIUPartialDrawing.model(project()):D.model(project(),options.getIndex());model.geometryKey=key;}
      if(focus&&!model.nodes.some(n=>n.key===focus))focus='';if(scoped&&![...scoped.keys].some(k=>model.edges.some(e=>e.key===k)))scoped=null;
      if(selection&&!mapMode()&&!((selection.kind==='node'?model.nodes:selection.kind==='port'?model.groups:model.edges)||[]).some(x=>x.key===selection.key))selection=null;
    }
    function mapMode(){return mode!=='groups';}
    function detailState(display){
      if(!scoped||mapMode())return display;
      display.bundleLayouts||={};
      return display.bundleLayouts[scoped.key]||={compactSpacing:1.35};
    }
    // Neighborhood arrangements stay independent from the master drawing.
    function mapLayer(display){
      if(flow()){
        const k=JSON.stringify(['flow',focus,layer,expand,system]);display.bundleLayouts||={};return display.bundleLayouts[k]||={};
      }
      if(!focus)return display;
      display.bundleLayouts||={};
      return display.bundleLayouts[JSON.stringify(['neighbors',focus])]||={};
    }
    function preview(interactive=false){
      if(flow()){
        if(!layer)layer=system?'all':Flow.defaultLayer(project());
        const conf={hide:hidden(),focus,layer,system,expand,selection:interactive?selection:null,interactive,scope:options.scope?.()};
        const draw=root.WIUDrawingPages||require('./drawing-pages170');
        const result=draw.render(project(),model,conf);
        if(result.overview)mode='map';else layer=result.layer;
        return result.out;
      }
      if(mapMode())return D.blockMap(model,hidden(),focus,interactive?selection:null,interactive,mapLayer(state()));
      const display=state();
      if(scoped){
        const detail=detailState(display);
        detail.showWireLabels=display.showWireLabels;
        return D.draw(D.subset(model,scoped.keys),hidden(),detail,interactive?{interactive:true,selection}:{});
      }
      return D.draw(model,hidden(),display,interactive?{interactive:true,selection}:{});
    }
    function bundle(key){return picture?.scene?.edges.find(e=>e.key===key);}
    const memberKey=m=>JSON.stringify([m.net,m.from.key,m.to.key,...(m.logic?[m.expression]:[]),...(m.span?[m.span]:[])]);
    function selectedMember(){return members.find(m=>memberKey(m)===chosenKey)||members[0];}
    function pickMember(i){
      const m=members[i];if(!m)return;
      chosenKey=memberKey(m);
      for(const b of host.querySelectorAll('[data-arch-member]'))b.setAttribute('aria-pressed',String(Number(b.dataset.archMember)===i));
    }
    const focusCanvas=()=>q('[data-group-picture]')?.focus({preventScroll:true});
    function select(item){selection=item;chosenKey=memberQuery='';paint();focusCanvas();}
    function centerNode(){
      const n=selectedNode();if(!n)return;
      const el=q('[data-group-picture]'),s=Math.min(1.9,el.clientWidth/(n.width+168),el.clientHeight/(n.height+100));
      if(!s)return;camera={x:n.x+n.width/2-el.clientWidth/s/2,y:n.y+n.height/2-el.clientHeight/s/2,width:el.clientWidth/s,height:el.clientHeight/s};
      applyCamera();options.stash?.();
    }
    function changeMap(next,local='',detail=null){
      if(next==='back'&&!returnScene)next='flow';
      if(next==='back')recall(returnScene);
      else{
        if(detail||local&&!focus){returnScene=view();if(local)layer='all';}
        else if(!local)returnScene=null;
        scoped=detail;
        mode=next;focus=local;camera=null;selection=null;memberQuery=chosenKey='';
      }
      filterOpen=false;
      const old=q('.r141-architecture');if(old){old.outerHTML=render();afterRender();focusCanvas();options.stash?.();}
    }
    function selectedNode(){return picture?.scene?.nodes.find(n=>n.key===selection?.key);}
    function enclosure(id){return picture?.scene?.frames?.find(f=>f.id===id);}
    function frameNodes(frame){
      const ids=new Set(frame?.blocks);
      return picture.scene.nodes.filter(n=>!n.group&&ids.has(n.instanceId));
    }
    function frameSelection(){
      if(selection?.kind!=='many'||!flow()||system||!options.canQuick?.())return null;
      const ids=movingNodes(selection.keys).filter(n=>n.instanceId&&!n.group).map(n=>n.instanceId);
      return ids.length>1?ids:null;
    }
    function framed(ids){
      const old=new Set((project().workbook.frames||[]).flatMap(f=>f.blocks));
      return ids.some(id=>old.has(id));
    }
    function selectedEdge(){return bundle(selection?.key);}
    function selectedPort(){return picture?.scene?.ports.find(p=>p.key===selection?.key&&(!selection.contact||selection.contact===p.endpointKey));}
    function portSelection(el){return {kind:'port',key:el.dataset.archPort,contact:el.dataset.archContact};}
    function selectedKeys(s=selection){return s?.kind==='frame'?[]:s?.keys|| (s?.key?[s.key]:[]);}
    function fromKeys(keys){
      if(!keys.length)return null;
      if(keys.length>1)return {kind:'many',keys,quiet:true};
      const key=keys[0],kind=bundle(key)?'edge':key.startsWith('top:')?'top':'node';
      return {kind,key,quiet:true};
    }
    function toggleKey(key){
      const keys=new Set(selectedKeys());if(keys.has(key))keys.delete(key);else keys.add(key);
      return fromKeys([...keys]);
    }
    function inspectTop(id=''){
      if(!options.inspector)return;
      select({kind:'top',key:id?'top:'+id:'',id});
    }
    function boxSelection(d){
      const x=Math.min(d.start.x,d.start.x+d.dx),y=Math.min(d.start.y,d.start.y+d.dy),w=Math.abs(d.dx),h=Math.abs(d.dy);
      const keys=new Set(d.extend?selectedKeys(d.priorSelection):[]);
      // Select every touched block. For a narrow box crossing only a wire,
      // include that wire without accidentally deleting adjacent connections.
      let hit=false;
      for(const n of picture.scene.nodes)if(!n.group&&n.instanceId&&x<n.x+n.width&&x+w>n.x&&y<n.y+n.height&&y+h>n.y){keys.add(n.key);hit=true;}
      if(!hit)for(const el of host.querySelectorAll('[data-arch-edge] [data-group-wire]')){
        const length=el.getTotalLength();
        const steps=Math.min(500,Math.ceil(length/Math.max(2,Math.min(w,h)/2)));
        for(let i=0;i<=steps;i++){
          const pos=el.getPointAtLength(length*i/(steps||1));
          if(pos.x>=x&&pos.x<=x+w&&pos.y>=y&&pos.y<=y+h){keys.add(el.closest('[data-arch-edge]').dataset.archEdge);break;}
        }
      }
      select(fromKeys([...keys]));
    }
    function selectedFrameConflict(){
      if(selection?.kind!=='frame'||system||!flow()||!options.canQuick?.())return;
      return Flow.frameConflicts(picture.scene).find(issue=>issue.frame.id===selection.key);
    }
    function frameNotice(){
      const hint=q('.arch-foot168 .arch-hint168');
      if(!hint)return;
      const issue=selectedFrameConflict();
      const previous=q('[data-frame-notice]');
      if(!issue){
        if(previous){previous.remove();hint.hidden=false;}
        return;
      }
      hint.hidden=true;
      const count=issue.outsiders.length;
      const occupied=framed(issue.outsiders.map(n=>n.instanceId));
      const summary=count?tr('框內還有 '+count+' 個其他方塊',count+' other block'+(count===1?'':'s')+' inside this frame'):
        tr('外框重疊','Frames overlap');
      const names=issue.outsiders.map(n=>n.title||n.name).concat(issue.overlaps.map(f=>f.name)).join(', ');
      const notice=previous||host.ownerDocument.createElement('span');
      notice.dataset.frameNotice=issue.frame.id;
      notice.innerHTML='<span role="status" title="'+esc(names)+'">'+esc(summary)+'</span>'+
        (count?btn('frame-include',tr('一起加入','Include all'),occupied?'disabled title="'+tr('已有方塊屬於其他外框, 請自動排列','Some blocks already belong to another frame. Use Auto arrange.')+'"':''):'')+
        btn('frame-arrange',tr('自動排列','Auto arrange'));
      if(!previous)hint.after(notice);
    }
    function includeCovered(){
      const issue=selectedFrameConflict();
      if(!issue||!issue.outsiders.length)return;
      const ids=issue.outsiders.map(n=>n.instanceId);
      if(framed(ids))return;
      const frames=clone(project().workbook.frames);
      const f=frames.find(f=>f.id===issue.frame.id);
      f.blocks.push(...ids);
      options.commit(state(),tr('一起加入外框','Included blocks in frame'),frames);
    }
    function annotateMany(){
      frameNotice();
      if(selection?.kind==='frame'){
        const f=enclosure(selection.key);
        if(!f)return;
        for(const el of host.querySelectorAll('[data-arch-enclosure]'))if(el.dataset.archEnclosure===f.id)el.classList.add('frame-selected171');
        options.toast?.(f.name+tr(' · 拖曳移動整組，Delete 只刪外框',' · Drag to move the group. Delete removes only the frame.'));
        return;
      }
      if(selection?.kind!=='many')return;
      const selected=new Set(selection.keys);
      for(const el of host.querySelectorAll('[data-arch-node],[data-arch-edge],[data-arch-top]')){
        if(selected.has(el.dataset.archEdge||el.dataset.archNode||el.dataset.archTop))el.classList.add('selected169');
      }
      const group=frameSelection();
      options.toast?.(tr('已選 ','Selected ')+selection.keys.length+(group&&!framed(group)?
        tr(' 項 · 右鍵加外框，拖曳一起移動',' items. Right-click to add a frame or drag to move together.'):
        tr(' 項. 拖曳可一起移動, Delete 刪除',' items. Drag to move them together, or press Delete.')));
    }
    function detailExtra(n=null,e=null,p=null){
      if(system||!options.inspector||selection?.quiet)return '';
      const fields=e&&flow()&&options.canQuick?.()?editor.wireFields(e):'';
      return fields+(options.inspector(n,e,p)||'');
    }

    // Browsing existing contents must never offer to create a child definition.
    function childTarget(){
      const node=selection?.kind==='node'&&selectedNode();
      if(!node?.instanceId||node.group||project().readOnlyDiagram)return null;
      return options.canEnter?.(node.instanceId)?node:null;
    }
    function hierarchyTools(){
      const item=(action,label,path)=>'<span>'+btn(action,
        '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
        '<rect x="1.5" y="1.5" width="10" height="6" rx="1"/><rect x="8.5" y="12.5" width="10" height="6" rx="1"/>'+
        '<path d="'+path+'"/></svg><span>'+label+'</span>',
        'disabled aria-label="'+label+'"')+'</span>';
      return '<div role="group" class="hierarchy-nav" aria-label="'+tr('階層導覽','Hierarchy navigation')+'">'+
        item('ascend',tr('上一層','Parent level'),'M6 16H3V10m-2 2 2-2 2 2')+
        item('descend',tr('進入方塊','Open block'),'M14 4h3v6m-2-2 2 2 2-2')+'</div>';
    }
    function refreshHierarchy(){
      const nav=q('.hierarchy-nav');if(!nav)return;
      const parent=nav.querySelector('[data-arch-action=ascend]'),child=nav.querySelector('[data-arch-action=descend]');
      const target=childTarget(),node=selection?.kind==='node'&&selectedNode();
      parent.disabled=!options.scope?.();
      child.disabled=!target;
      parent.parentElement.title=parent.disabled?tr('上一層 · 已在最外層','Parent level · Already at the top'):tr('回到上一層','Return to parent level');
      child.parentElement.title=target?tr('進入方塊 · ','Open block · ')+(target.title||target.name):
        node?.instanceId&&!node.group?tr('進入方塊 · 已在最內層','Open block · No deeper level'):
        tr('進入方塊 · 請先選取一個有內部結構的方塊','Open block · Select one block with internal structure');
      for(const button of [parent,child])button.setAttribute('aria-description',button.parentElement.title);
    }
    function canOpen(n){return n?.instanceId&&!n.group&&!project().readOnlyDiagram&&(options.openInside||options.canEnter?.(n.instanceId));}
    function enterInside(id){
      if(!id||project().readOnlyDiagram)return;
      if(options.openInside)return options.openInside(id);
      if(options.canEnter?.(id))return options.enter(id);
    }
    function selectionMarkup(){
      const close=btn('clear','×','aria-label="'+tr('取消架構圖選取','Clear selection')+'"');
      if(selection?.kind==='many')return '<span>'+tr('已選 ','Selected ')+selection.keys.length+tr(' 項',' items')+'</span>'+close;
      if(selection?.kind==='frame')return '<strong>'+esc(enclosure(selection.key)?.name)+'</strong>'+close;
      if(selection?.kind==='top')return '<strong>'+tr('Top 對外接腳','Top pins')+'</strong>'+close;
      if(selection?.kind==='node'){
        const n=selectedNode();if(!n)return '';
        if(n.group)return '<strong>'+esc(n.name)+'</strong><span>'+n.children.length+tr(' 個方塊',' blocks')+'</span>'+close;
        const presets=mapMode()?['box','vertical','horizontal'].map((s,i)=>btn('shape-'+s,['一般','直立','水平'][i],'aria-pressed="'+(n.shape===s)+'"')).join(''):'';
        return '<strong>'+esc(n.title??n.name)+'</strong>'+presets+(selection.quiet?btn('details','查看連線'):'')+btn('zoom-node','放大')+btn('neighbors','只看相鄰方塊')+btn('settings','方塊設定')+close;
      }
      if(selection?.kind==='port'){
        const p=selectedPort();if(!p)return '';
        return '<strong>'+esc((p.instanceName||p.instance)+' / '+p.name)+'</strong><span>'+(p.contact?p.keys.size+tr(' 個接腳',' pins'):tr('沿用介面上的位置與順序','Pin order follows this interface'))+'</span>'+close;
      }
      if(selection?.kind==='edge'||selection?.kind==='label'){
        const e=selectedEdge();if(!e)return '';
        if(e.sketch)return '<strong>'+tr('草圖線','Sketch wire')+'</strong>'+btn('issue',tr('補上接腳','Add pins'),'data-key="'+esc(e.key)+'"')+close;
        return '<strong>'+esc(e.label|| (mapMode()?(e.nets.size===1?[...e.nets][0]:e.nets.size+tr(' 條線',' wires')):e.a.name===e.b.name?e.a.name:e.a.name+' / '+e.b.name))+'</strong>'+(mapMode()?btn('bundle','展開所選介面')+'':btn('reset-label','重設標籤位置'))+close;
      }
      if(scoped)return '<span>'+tr('僅顯示所選的 ','Showing ')+scoped.keys.size+tr(' 組介面',' selected interfaces')+'</span>';
      if(flow())return '<span>'+(focus?tr('只看相鄰方塊 · 返回全圖可查看其他方塊','Neighbors only. Go back to see all blocks.'):picture.scene.collapse?'點分組查看成員 · 點線查訊號':picture.scene.hiddenNodes&&layer!=='all'?tr('目前圖層未顯示 ','Hidden blocks: ')+picture.scene.hiddenNodes+tr(' 個方塊 · 可切換全部','. Choose All to reveal them.'):(picture.scene.ports.some(t=>t.contact)?tr('點 Top 圖框看接腳，點線看兩端 · 拖曳方塊排列','Click the frame to see pins or a wire to see both ends. Drag blocks to arrange.'):'點線查訊號 · 拖曳方塊排列'))+'</span>';
      return '<span>'+(mapMode()?(model.nodes.length>24?focus?'僅顯示直接相連的對端 · 移動方塊僅調整本圖': '用上方「聚焦方塊」追線, 從「系統分組」看功能分組':'點線查兩端接腳 · 點方塊看相鄰方塊'):picture.count?'滾輪縮放 · 拖曳方塊排列 · 點線查訊號或點方塊看相鄰方塊':model.groups.length?'目前篩選沒有可見的連線. 請重設分組或勾選連線兩端.':'沒有可彙整的直接連線. 可至接線表查看未接腳與運算式.')+'</span>';
    }
    function endpoint(end){
      const pin=end?.pin||end?.port?.name||'';
      const group=end?.group==='—'||end?.group===pin?'':end?.group;
      return [end?.instanceName,group,pin+(end?.range||'')].filter(Boolean).map(esc).join(' / ');
    }
    const memberRow=(m,i)=>'<li data-arch-row><button type="button" data-arch-action="member" data-arch-member="'+i+'" aria-pressed="'+(memberKey(m)===chosenKey)+'"><strong>'+esc(m.net)+(m.rtlBits!==undefined?' · '+(m.rtlBits?m.rtlBits+'b':tr('位寬未知','Width unknown')):'')+'</strong>'+(m.logic?'<span class="logic-formula"><b>'+tr('邏輯','Logic')+'</b> <code>'+esc(m.expression)+'</code></span>':'')+'<span><b>'+(m.from.direction==='inout'&&m.to.direction==='inout'?'I/O':tr('來源','Source'))+'</b> '+endpoint(m.from)+'</span><span><b>'+(m.from.direction==='inout'&&m.to.direction==='inout'?'I/O':tr('目的','Destination'))+'</b> '+endpoint(m.to)+'</span></button></li>';
    function detailMarkup(){
      members=[];
      if(selection?.quiet||selection?.kind==='many'||(selectModifier&&!system))return '';
      const close=btn('clear','×','aria-label="'+tr('關閉介面詳情','Close wire details')+'"');
      if(selection?.kind==='top'){
        const id=selection.key?.slice(4)||'';
        const controls=detailExtra(null,null,{top:true,id});
        return controls?'<aside class="r141-details top169"><header><strong>'+tr('Top 對外接腳','Top pins')+'</strong>'+close+'</header>'+controls+'</aside>':'';
      }
      if(selectedEdge()?.sketch)return editor.detail(selectedEdge(),close,detailExtra(null,selectedEdge()));
      if(selection?.kind==='node'){
        const n=selectedNode();if(!n)return '';
        if(n.group)return '<aside class="r141-details r149-adj"><header><strong>'+esc(n.name)+'</strong>'+close+'</header>'+n.children.map(t=>btn('neighbors',esc(t.name)+' ›','data-owner="'+esc(t.key)+'"')).join('')+'</aside>';
        const es=picture.scene.edges.filter(e=>e.a.owner===n.key||e.b.owner===n.key);
        const items=es.map(e=>{
          const dest=e.a.owner===n.key?e.b:e.a;
          const arrow=e.forward&&e.reverse?'↔':(e.a.owner===n.key)===!!e.forward?'→':'←';
          const count=e.sketch?tr('草圖','Sketch'):e.nets.size+tr(' 條線',e.nets.size===1?' wire':' wires');
          return btn('issue',arrow+' '+esc(dest.instance)+(e.label?' / '+esc(e.label):'')+(mapMode()?'':' / '+esc(dest.name))+'<small>'+count+'</small>','data-key="'+esc(e.key)+'"');
        }).join('');
        return '<aside class="r141-details r149-adj" aria-label="'+tr('方塊連線','Connected blocks')+'"><header><strong>'+esc(n.title??n.name)+'</strong>'+close+'</header>'+(detailExtra(n)||'<p>'+esc(n.module)+'</p>')+(canOpen(n)?btn('enter',options.canEnter?.(n.instanceId)?tr('進入內部','Open inside'):tr('建立子圖','Create subdiagram'),'class="flow-enter"'):'')+(project().workbook.architecture?.notes?.[n.instanceId]?'<p>'+esc(project().workbook.architecture.notes[n.instanceId])+'</p>':'')+ (items||'<p>'+tr('還沒有相連的方塊。','No connected blocks yet.')+'</p>')+'</aside>';
      }
      let title='',caption='',choices='';
      if(selection?.kind==='port'){
        const port=selectedPort();if(!port)return '';
        const branches=picture.scene.edges.filter(e=>port.bundleKeys.includes(e.key));
        members=port.contact?port.members:branches.flatMap(e=>e.members);title=esc(port.instanceName+' / '+port.name);caption=tr('接至 ','Connected to ')+branches.length+tr(' 個介面',branches.length===1?' interface':' interfaces');
      }else if(['edge','label'].includes(selection?.kind)){
        const e=selectedEdge();if(!e)return '';
        title=esc(e.a.instance)+(e.forward&&e.reverse?' ↔ ':e.forward?' → ':' ← ')+esc(e.b.instance);
        caption=mapMode()?e.groups.size+tr(' 組介面',e.groups.size===1?' interface':' interfaces'):esc(e.a.name)+' / '+esc(e.b.name);
        members=e.members||[];
        if(mapMode()&&e.groups.size>1){
          const interfaces=model.edges.filter(g=>e.groups.has(g.key));
          choices='<select data-arch-interface aria-label="'+tr('篩選介面','Filter interfaces')+'"><option value="">'+tr('全部介面','All interfaces')+'</option>'+interfaces.map(g=>{
            const a=g.a.owner===e.a.owner?g.a:g.b,b=a===g.a?g.b:g.a;
            return '<option value="'+esc(g.key)+'" '+(selection.channel===g.key?'selected':'')+'>'+esc(a.name+(g.forward&&g.reverse?' ↔ ':(a===g.a)===!!g.forward?' → ':' ← ')+b.name)+' · '+esc(g.members[0]?.net||'')+' · '+g.nets.size+tr(' 條線',g.nets.size===1?' wire':' wires')+'</option>';
          }).join('')+'</select>';
        }
      }else return '';
      if(!members.length)return '';
      if(!members.some(m=>memberKey(m)===chosenKey))chosenKey=memberKey(members[0]);
      const wireCount=new Set(members.map(m=>m.net)).size;
      return '<aside class="r141-details" aria-label="'+tr('介面詳情','Interface details')+'"><header><strong>'+title+'</strong>'+close+'</header>'+detailExtra(null,selectedEdge(),selectedPort())+'<p>'+caption+' · '+wireCount+tr(' 條線',wireCount===1?' wire':' wires')+' · '+members.length+tr(' 組端點',members.length===1?' pin pair':' pin pairs')+'</p>'+choices+'<div class="r149-arch-jump">'+(members.length>2?'<input data-arch-query type="search" aria-label="'+tr('搜尋介面訊號或接腳','Find a wire or pin')+'" placeholder="'+tr('搜尋線或接腳','Find a wire or pin')+'" value="'+esc(memberQuery)+'">':'')+btn('pair',tr('兩端接線圖','Wiring view'))+btn('table',selectedEdge()?.widthInfo?tr('前往接腳','Go to pins'):tr('兩端接線表','Wiring table'))+'</div><ul>'+members.map(memberRow).join('')+'</ul></aside>';
    }
    function searchMembers(reset=false){
      const field=q('[data-arch-query]'),iface=q('[data-arch-interface]');if(!field&&!iface)return;
      const text=(field?.value||'').trim().toLowerCase();let first=-1;
      for(const [i,item] of [...host.querySelectorAll('[data-arch-row]')].entries()){
        item.hidden=!!text&&!item.textContent.toLowerCase().includes(text)||!!iface?.value&&members[i]?.interfaceKey!==iface.value;
        if(!item.hidden&&first<0)first=i;
      }
      if(first>=0&&(reset||!q('[data-arch-row]:not([hidden]) [aria-pressed=true]')))pickMember(first);
      for(const b of host.querySelectorAll('.r149-arch-jump button'))b.disabled=first<0;
    }
    function render(isSystem=system,analytical=analysis){
      switchView(isSystem);analysis=analytical;editor.reset();
      sync();if(model.partial)mode='flow';
      if(!system&&pendingLocation){
        const n=pendingLocation.owner===owner&&model.nodes.find(n=>n.instanceId===pendingLocation.id);
        pendingLocation=null;
        if(n){
          mode='flow';layer='all';focus=model.nodes.length>14?n.key:'';
          scoped=returnScene=camera=viewport=null;filterOpen=expand=false;
          memberQuery=chosenKey='';selection={kind:'node',key:n.key};
        }
      }
      picture=preview(true);
      if(selection?.kind==='many')selection=fromKeys(selection.keys.filter(k=>picture.scene.nodes.some(n=>n.key===k)||bundle(k)||project().nets.some(n=>'top:'+n.id===k)));
      if(selection?.kind==='frame'){if(!enclosure(selection.key))selection=null;}
      else if(selection&&!['many','top'].includes(selection.kind)&&!selectedNode()&&!selectedEdge()&&!selectedPort())selection=null;
      const hiddenSet=hidden();
      const owners=new Map();for(const g of model.groups){if(!owners.has(g.owner))owners.set(g.owner,[]);owners.get(g.owner).push(g);}
      checklist=()=>[...owners.values()].map(gs=>'<fieldset'+(gs[0].instance?.length>24?' class="wide169"':'')+'><legend>'+esc(gs[0].instance)+'</legend>'+(gs[0].owner!=='["top"]'?btn('neighbors','只看相鄰方塊','data-owner="'+esc(gs[0].owner)+'"'):'')+gs.map(g=>'<label><input type="checkbox" data-arch-visible="'+esc(g.key)+'" '+(hiddenSet.has(g.key)||hiddenSet.has(g.legacyKey)?'':'checked')+'>'+esc(g.name+(gs.filter(other=>other.name===g.name).length>1?' · '+sideLabel()[g.side]:''))+'</label>').join('')+'</fieldset>').join('');const filter=model.groups.length?'<details class="r141-filter" '+(filterOpen?'open':'')+'><summary title="'+tr('選擇顯示的分組','Choose visible groups')+'">'+icon('filter')+tr('分組篩選','Filter groups')+(hiddenSet.size?tr(' · 隱藏 ',' · Hidden: ')+hiddenSet.size:'')+'</summary><div class="r141-filter-content"><div class="r141-filter-tools"><input type="search" data-arch-search aria-label="'+tr('搜尋方塊或分組','Find blocks or groups')+'" placeholder="'+tr('搜尋方塊 / 分組','Find blocks or groups')+'" value="'+esc(filterQuery)+'">'+btn('all','勾選')+btn('none','取消勾選')+btn('reset-groups',tr('重設全部 ','Reset all ')+model.groups.length+tr(' 項',''))+'</div><div class="r141-choices">'+(filterOpen?checklist():'')+'</div><small>'+tr('連線兩端的分組都勾選才顯示. 未分組訊號依方塊與接腳側別彙整.','Select both groups to see a wire. Ungrouped signals are grouped by block and pin side.')+'</small></div></details>':'';
      const search=mapMode()&&model.nodes.length>3?'<select data-arch-pick aria-label="'+tr('聚焦方塊','Focus block')+'" title="'+tr('只看這個方塊和直接相連的鄰居','Show just this block and its neighbors')+'"><option value="">'+tr('聚焦方塊 · 全部 (','Focus · All (')+model.nodes.length+')</option>'+model.nodes.map(n=>'<option value="'+esc(n.key)+'" '+(focus===n.key?'selected':'')+'>'+esc(project().workbook.displayNames?.blocks?.[n.instanceId]??n.name)+'</option>').join('')+'</select>':'';
      const named={path:'主要路徑',bus:'Bus',clock:'Clock / Reset',aux:'控制與狀態',all:'全部'};
      const layers=flow()&&picture.scene.types.length&&(picture.scene.types.length>1||picture.scene.hiddenNodes||picture.scene.types.includes('path'))?['all',...picture.scene.types]:[];
      const main=layers.filter(k=>k==='all'||k==='path'),other=layers.filter(k=>!main.includes(k));
      const layerButton=k=>btn('layer',named[k],'data-layer="'+k+'" aria-pressed="'+(picture.scene.active===k)+'"');
      const moreLayers=other.length===1?layerButton(other[0]):!other.length?'':'<details class="r69-menu layer-menu"><summary'+(other.includes(picture.scene.active)?' class="current-layer"':'')+'>'+(other.includes(picture.scene.active)?named[picture.scene.active]:tr('其他圖層','Layers'))+'</summary><div>'+other.map(layerButton).join('')+'</div></details>';
      const actions=layers.length?'<div class="flow-layers" aria-label="'+tr('介面圖層','Drawing layers')+'">'+main.map(layerButton).join('')+moreLayers+'</div>':'';
      const choose=model.partial?'':scoped?btn('back','返回原圖'):!focus?'<select data-flow-mode aria-label="圖面層次">'+[['flow','介面架構'],['map',tr('方塊總覽','Block overview')],['groups',tr('展開全部介面','All interfaces')]].map(([k,t])=>'<option value="'+k+'" '+(k===(mode||'flow')?'selected':'')+'>'+t+'</option>').join('')+'</select>':btn('back','返回全圖');

      const toolbar=(system&&flow()&&!focus?'':choose)+actions+search+filter+(flow()&&model.nodes.length>14&&!focus&&(expand||picture.scene.collapse)?btn('expand-flow',expand?'收合分組':'全部方塊'):'')+
        (mapMode()?btn('reset-layout',icon('route')+'自動排列','title="重設本層位置和尺寸, 可復原"'):btn('arrange',scoped?'重設兩端排版':'整理排版')+btn('wire-labels','線上名稱','aria-pressed="'+!!state().showWireLabels+'"'));
      const skipped=flow()?new Set((picture.scene.warnings||[]).filter(w=>w.key).flatMap(w=>[...bundle(w.key)?.groups||[]])).size:0;
      const disabled=picture.scene.sketchCount||picture.count||flow()&&picture.svg&&!model.edges.length?'':'disabled';
      const audit=D.coverage(model,picture.scene);
      const summary=audit.total?tr(' · 圖中接腳 ',' · Pins shown ')+audit.shown+'/'+audit.total:'';
      const zoomTools=btn('out','−','aria-label="'+tr('縮小架構圖','Zoom out')+'"')+'<output class="r142-zoom" data-arch-zoom aria-label="'+tr('架構圖縮放比例','Zoom level')+'">—</output>'+btn('in','＋','aria-label="'+tr('放大架構圖','Zoom in')+'"')+btn('fit','完整圖','title="'+tr('符合畫面','Fit drawing')+'"');
      const nav=zoomTools+btn('actual','1:1','title="以 100% 顯示架構圖" aria-label="以 100% 顯示架構圖"');
      const files=btn('copy','複製圖片','class="drawing-copy" title="'+tr('複製目前圖面，貼到投影片','Copy this drawing for a slide')+'" '+disabled);
      if(!system){
        const can=options.canQuick?.(),hasRows=model.nodes.length||project().nets.some(n=>n.direction!=='wire');
        const layout=mapMode()?btn('reset-layout',icon('route')+'自動排列','title="'+tr('依資料方向排列, Ctrl+Z 復原','Arrange by data flow, Ctrl+Z to undo')+'" '+(!hasRows?'disabled':'')):btn('arrange',tr('整理排版','Arrange'))+btn('wire-labels',tr('線上名稱','Wire labels'),'aria-pressed="'+!!state().showWireLabels+'"');
        const alt=flow()&&model.nodes.length>14&&!focus&&(expand||picture.scene.collapse)?btn('expand-flow',expand?'收合分組':'全部方塊'):'';
        const countText=skipped?(picture.count-skipped)+'/'+picture.scene.total+tr(' 組介面 · ',' interfaces · ')+skipped+tr(' 組未繪製',' not drawn'):
          [picture.count||!picture.scene.sketchCount?picture.count+(mapMode()&&!flow()?tr(' 組連線',' links'):tr(' 組介面',' interfaces')):'',
           picture.scene.sketchCount?picture.scene.sketchCount+tr(' 條草圖線',picture.scene.sketchCount===1?' sketch wire':' sketch wires'):''].filter(Boolean).join(' · ');
        const switches=model.partial?'':'<div class="views169"><button type="button" data-action="system-view">系統分組</button><button type="button" data-action="wb-graph">接腳級接線圖</button></div>';
        const more='<details class="more168"><summary>更多</summary><div class="popup168">'+switches+
          '<div class="meta168">'+(hasRows?esc(countText+(model.partial?'':summary)):'')+'</div>'+
          '<div class="r141-selection" data-arch-selection>'+(hasRows?selectionMarkup():'')+'</div>'+
          (hasRows&&!model.partial&&!focus&&!scoped?choose:'')+search+filter+alt+
          (hasRows?'<div class="files168">'+btn('actual',tr('原始大小 1:1','Actual size 1:1'))+'</div>':'')+'</div></details>';
        return '<section class="r141-architecture work168'+(!hasRows?' blank168':'')+'" aria-label="'+tr('架構圖','Architecture')+'"><div class="r141-toolbar">'+hierarchyTools()+(can?editor.controls(hasRows):'')+(focus||scoped?choose:'')+(hasRows?layout:'')+
          '<div class="tools168">'+actions+'</div>'+(hasRows?'<div class="slides-dock">'+zoomTools+'</div>'+files:'')+
          more+'</div><div class="r141-workspace" data-arch-workspace><div class="r141-picture" data-group-picture tabindex="0" aria-label="'+tr('架構畫布, 滾輪縮放, 拖曳空白框選，按住空白鍵拖曳平移','Drawing. Scroll to zoom. Drag to select. Hold Space and drag to pan.')+'">'+pictureMarkup()+'</div>'+detailMarkup()+'</div>'+editor.footer(can)+'</section>';
      }
      return '<section class="r141-architecture'+(!model.nodes.length?' empty-canvas':'')+'" aria-label="架構圖"><div class="r141-toolbar">'+toolbar+'</div><div class="wiu-view-line"><div class="r141-selection" data-arch-selection>'+selectionMarkup()+'</div><div class="slides-dock"><span class="dock-meta" title="圖中接腳以目前顯示的工程接腳去重計算, 分母包含單端、常數與空接">'+(picture.count-skipped)+(flow()?' 組介面'+(picture.scene.hiddenSummary?' · '+esc(picture.scene.hiddenSummary):'')+(skipped?' · '+skipped+' 組未繪製':'')+summary:mapMode()?' 組連線':' 組介面')+'</span>'+nav+'<i></i>'+files+'</div></div><div class="r141-workspace" data-arch-workspace><div class="r141-picture" data-group-picture tabindex="0" aria-label="架構畫布, 滾輪縮放, 拖曳空白平移, 選取方塊後可用方向鍵移動">'+pictureMarkup()+'</div>'+detailMarkup()+'</div></section>';
    }
    function pictureMarkup(){
      if(!model.nodes.length&&!system&&options.canQuick?.()&&!project().nets.some(n=>n.direction!=='wire'))return '<div class="start168"><strong>'+tr('點左下角「＋方塊」開始畫圖','Click + Block at the bottom left to start')+'</strong><span>'+tr('加入兩個方塊後，按 ','After adding two blocks, press ')+'<kbd>A</kbd>'+tr('，依序點來源和目的，再輸入線名與位寬。','. Click the source, then the destination. Type the wire name and optional width.')+'</span><span>'+tr('已有設計？點「匯入 RTL」直接畫出架構圖。','Already have a design? Select Import RTL to draw it.')+'</span></div>';
      return picture.svg||'<p class="r141-empty">'+(model.groups.length?tr('目前勾選的分組之間沒有連線. 請勾選連線兩端的分組.','No links between selected groups. Select both ends to show a wire.'):tr('尚無連線. 請先將模組加入 Top, 再用接線表指定訊號.','No connections. Add blocks to Top, then wire their pins in the table.'))+'</p>';}
    // The SVG uses xMidYMid meet. Save the real viewport, including the empty
    // strips beside a fitted drawing, before an edit replaces the paper.
    function captureEditView(kind,id){
      const paper=q('[data-group-picture]'),fit=picture?.scene?.viewBox,v=camera||fit;
      if(!flow()||focus||!fit||!paper?.clientWidth||!paper.clientHeight||!picture?.svg)return null;
      if(['label','rename','renameNet','renameEdge'].includes(kind)||
          kind==='sketch'&&bundle(JSON.stringify(['sketch',id])))return {fixed:{...v}};
      const available=paper.clientWidth;
      const scale=Math.min(available/v.width,paper.clientHeight/v.height);
      const width=available/scale,height=paper.clientHeight/scale;
      const x=v.x+(v.width-width)/2,y=v.y+(v.height-height)/2;
      const clipped=x>fit.x+.5||y>fit.y+.5||x+width<fit.x+fit.width-.5||y+height<fit.y+fit.height-.5;
      return {x,y,scale,clipped,kind};
    }
    function continueEditView(paper){
      const fit=picture.scene.viewBox,prev=editView;editView=null;
      if(prev.fixed){camera=prev.fixed;return;}
      // Preserve a manually cropped view. An added block must still be reachable.
      if(prev.clipped&&!['add','copy','quick','top'].includes(prev.kind))return;
      const scale=Math.min(prev.scale,paper.clientWidth/fit.width,paper.clientHeight/fit.height);
      const width=paper.clientWidth/scale,height=paper.clientHeight/scale;
      // Slide only far enough to expose content that would otherwise be clipped.
      camera={width,height,
        x:Math.min(fit.x,Math.max(prev.x,fit.x+fit.width-width)),
        y:Math.min(fit.y,Math.max(prev.y,fit.y+fit.height-height))};
    }
    function applyCamera(){
      const svg=q('[data-group-picture] svg');if(!svg){editView=null;camera=null;return;}
      const canvasSize=q('[data-group-picture]');
      if(editView&&canvasSize?.clientWidth&&canvasSize.clientHeight)continueEditView(canvasSize);
      if(viewport&&canvasSize?.clientWidth&&canvasSize?.clientHeight){camera={x:viewport.x-canvasSize.clientWidth/viewport.scale/2,y:viewport.y-canvasSize.clientHeight/viewport.scale/2,width:canvasSize.clientWidth/viewport.scale,height:canvasSize.clientHeight/viewport.scale};viewport=null;}
      // Only the SVG sees the temporary offset. Pan, zoom and fit replace
      // the base camera and therefore take precedence over drawer placement.
      if(drawerView&&(camera!==drawerView.base||!q('.r141-details')))drawerView=null;
      const v=drawerView?.visible||camera||picture.scene?.viewBox||{x:0,y:0,width:picture.width,height:picture.height};
      svg.setAttribute('viewBox',[v.x,v.y,v.width,v.height].join(' '));svg.setAttribute('width','100%');svg.setAttribute('height','100%');
      const canvas=q('[data-group-picture]'),output=q('[data-arch-zoom]');
      if(canvas.clientWidth&&canvas.clientHeight){
        const scale=Math.min(canvas.clientWidth/v.width,canvas.clientHeight/v.height);
        svg.style?.setProperty('--arch-pixel',1/scale+'px');
        const labelScale=Math.round(scale*1000);
        if(!flow()&&svg.dataset.zoomLevel!==String(labelScale)){
          svg.dataset.zoomLevel=String(labelScale);svg.dataset.overview=String(scale<.69);
          const captionMeasure=document.createElement('canvas').getContext('2d');const lookup=new Map(picture.scene.nodes.map((n,i)=>[n.key,{n,i}]));
          for(const el of svg.querySelectorAll('[data-arch-node]')){
            const row=lookup.get(el.dataset.archNode);if(!row)continue;
            const {n,i}=row;let title=el.querySelector('[data-arch-caption]');
            if(scale>=.69){title?.remove();const c=el.querySelector('[data-map-caption]');if(c)c.style.display='';continue;}
            if(!title){
              title=document.createElementNS('http://www.w3.org/2000/svg','text');
              for(const [key,value] of Object.entries({'text-anchor':'middle','font-weight':700,fill:'#143849','pointer-events':'none','data-arch-caption':'',x:n.x+n.width/2}))title.setAttribute(key,value);
              el.appendChild(title);
            }
            const cap=Math.min(14,Math.max(10,n.height*scale*.39));
            const captions=picture.scene.map&&n.height*scale>=31&&n.width*scale>=76;
            const c=el.querySelector('[data-map-caption]');if(c)c.style.display=captions?'':'none';
            title.setAttribute('font-size',Math.max(17,cap/scale));
            title.setAttribute('y',n.y+(picture.scene.map?n.height/2-(captions?7/scale:0):Math.min(n.height/2,(n.headerOffset||0)+27))+cap*.34/scale);
            const pixels=n.width*scale-7,ctx=captionMeasure;ctx.font='700 '+cap+'px Arial';
            const full=ctx.measureText(n.name).width;
            // Keep the full RTL name when a readable one-line caption fits.
            if(full*10/cap<=pixels*1.08){
              title.textContent=n.name;
              title.setAttribute('font-size',Math.max(10,Math.min(cap,cap*pixels/(full||1)))/scale);
            }else title.textContent=D.shortLabel(n.name,n.width*scale*(14/cap),i);
            const measured=ctx.measureText(title.textContent).width;
            if(measured>pixels&&pixels>0){title.setAttribute('textLength',pixels/scale);title.setAttribute('lengthAdjust','spacingAndGlyphs');}else title.removeAttribute('textLength');
          }
          svg.dataset.hideCaption=String(scale<=.54);
        }
        if(output)output.textContent=Math.round(scale*100)+'%';
      }
    }
    function filterChoices(){if(!filterOpen)return;const query=filterQuery.trim().toLowerCase();for(const field of host.querySelectorAll('.r141-choices fieldset')){const name=field.querySelector('legend').textContent.toLowerCase();let visible=0;for(const label of field.querySelectorAll('label')){label.hidden=!!query&&!((name+' '+label.textContent.toLowerCase()).includes(query));if(!label.hidden)visible++;}field.hidden=!visible;}
      const count=host.querySelectorAll('.r141-choices label:not([hidden])').length;
      for(const [k,t] of [['all',tr('勾選','Select ')],['none',tr('取消勾選','Clear ')]]){
        const b=q('[data-arch-action="'+k+'"]');if(b){b.textContent=t+(query?tr('搜尋結果 ','matching '):tr('全部 ','all '))+count+tr(' 項','');b.disabled=!count;}
      }
    }
    function blockers(out){
      const scene=out?.scene;
      return (scene?.warnings||[]).filter(w=>w.kind==='overlap'||w.kind==='route'||w.code==='BLOCK_OVERLAP'||(!w.kind&&w.key&&w.code!=='TOP_IO_ROW')).map(w=>{
        const e=scene.edges?.find(a=>a.key===w.key);
        const names=(w.keys||[]).map(k=>scene.nodes?.find(n=>n.key===k)?.name||k).join(' / ');
        if(w.kind==='overlap'||w.code==='BLOCK_OVERLAP')return tr('方塊重疊 · ','Overlapping blocks · ')+(w.message||names);
        return tr('尚未繪製 · ','Not drawn · ')+(w.message||[e?.a?.instance,e?.a?.name,'→',e?.b?.instance,e?.b?.name].filter(Boolean).join(' '));
      });
    }
    function ready(out){
      const issues=[...new Set([...blockers(out),...(model.partial?[]:D.coverage(model,out.scene).problems)])];
      if(issues.length){options.blocked?.(issues);return false;}
      if(!out?.svg||(!out.count&&!out.scene.sketchCount&&(!flow()||model.edges.length))){options.toast?.(tr('目前沒有可匯出的圖面','No drawing available to export.'));return false;}
      return true;
    }
    function references(){
      const refs=picture?.scene?.references;
      return !refs?.length?'':'<details class="r141-warning ref-list"><summary>'+refs.length+tr(' 對跨圖標記',' reference pairs')+'</summary><p>'+tr('相同編號是同一條連線的兩端. 點選追蹤介面.','Matching references mark the two ends of a wire. Click to follow it.')+'</p>'+refs.map(({edge,id})=>btn('issue',esc(id+' · '+edge.label+' · '+edge.a.instance+' / '+edge.b.instance),'data-key="'+esc(edge.key)+'"')).join('')+'</details>';
    }
    function warningMarkup(){
      const warnings=picture?.scene?.warnings||[];
      const missing=model.partial?[]:D.coverage(model,picture.scene).problems;
      if(missing.length)return '<details class="r141-warning"><summary>'+tr('出圖暫停 · ','Export paused · ')+missing.length+tr(' 項連線未能核對',' unverified connections')+'</summary><p>'+tr('請核對接腳名稱、線名、運算式及驅動端.','Check pin and wire names, expressions and drivers.')+'</p><ul>'+missing.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul></details>';
      if(!warnings.length)return '';
      const ids=[...new Set(warnings.flatMap(w=>w.key?[w.key]:w.keys||[]))];
      if(flow())return '<details class="r141-warning"><summary>'+warnings.length+(warnings.every(w=>w.code==='TOP_IO_ROW')?tr(' 處 Top 位置自動避讓',' Top positions adjusted'):tr(' 處圖面待調整',' drawing issues'))+'</summary>'+(warnings.some(w=>w.key)?'<p>'+tr('未能安全走線的介面列在下方。點選可追線。','Click an unrouted interface below to trace it.')+'</p>':'')+warnings.map(w=>w.key?btn('issue',esc(w.message),'data-key="'+esc(w.key)+'"'):'<p>'+esc(w.message)+'</p>').join('')+'</details>';
      if(mapMode())return '<details class="r141-warning"><summary>'+warnings.length+' 處需調整方塊間距</summary><p>請拉開下列方塊或選擇自動排列. 無法避開方塊的線仍可從相鄰清單查看.</p><ul>'+warnings.map(w=>{const e=bundle(w.key);return '<li>'+esc(w.message||[e?.a.instance,e?.b.instance].join(' / '))+'</li>';}).join('')+'</ul></details>';
      const namedEdges=new Map(picture.scene.edges.map(e=>[e.key,e]));const items=ids.map(key=>{const e=namedEdges.get(key);return e?'<li>'+btn('issue',esc(e.a.instance+' / '+e.a.name+' → '+e.b.instance+' / '+e.b.name),'data-key="'+esc(key)+'"')+'</li>':'';}).join('');
      return '<details class="r141-warning"><summary>'+warnings.length+' 處圖面間距或標籤待調整 · 展開查看</summary><p>保留詳細圖的分組側別與順序, 尺寸與距離已收緊. 可拖曳方塊, 或使用「整理排版」預覽調整. 無安全路徑的介面不畫穿過方塊的假線.</p><ul>'+items+'</ul></details>';
    }
    // The rail or browser window can resize the SVG. Its labels and numeric
    // zoom also depend on CSS pixels.
    const observeSize=typeof ResizeObserver==='function'?new ResizeObserver(()=>applyCamera()):null;
    // Null means live fit. Once a drag or inspector edit starts, hold the
    // current camera even if the drawing's new bounding box changes.
    function holdCamera(){
      if(!system&&!camera&&picture?.scene?.viewBox)camera={...picture.scene.viewBox};
    }
    // Move the paper only when the drawer actually hides the selection. Use the
    // wire caption rather than both endpoints, which can be a whole sheet apart.
    function revealBehindDrawer(paper){
      const drawer=q('.r141-details');
      if(system||!drawer?.getBoundingClientRect||!paper?.clientWidth)return;
      // Showing details is transient. Do not turn a saved fit view into a fixed zoom.
      if(!selection?.key)return;
      const {kind,key,contact}=selection,attr='data-arch-'+kind;
      if(!['edge','node','top','port'].includes(kind))return;
      const item=[...paper.querySelectorAll('['+attr+']')].reverse().find(el=>
        el.getAttribute(attr)===key&&(!contact||el.dataset.archContact===contact));
      if(!item)return;
      const r=item.getBoundingClientRect(),d=drawer.getBoundingClientRect(),p=paper.getBoundingClientRect();
      if(r.right<=d.left||r.left>=d.right||r.bottom<=d.top||r.top>=d.bottom)return;
      const v=drawerView?.visible||camera||picture?.scene?.viewBox;
      if(!v)return;
      const scale=Math.min(paper.clientWidth/v.width,paper.clientHeight/v.height);
      const bottom=d.width>=p.width-1;
      const gap=8,delta=bottom?Math.min(r.bottom-d.top+gap,r.top-p.top-gap):Math.min(r.right-d.left+gap,r.left-p.left-gap);
      if(delta<=0||!scale)return;
      drawerView={kind,key,base:camera,visible:{...v,x:v.x+(bottom?0:delta/scale),y:v.y+(bottom?delta/scale:0)}};
      applyCamera();
    }
    function afterRender(){
      if(drawerView?.kind!==selection?.kind||drawerView?.key!==selection?.key)drawerView=null;
      observeSize?.disconnect();
      const paper=q('[data-group-picture]');if(paper)observeSize?.observe(paper);
      if(selection&&!filterOpen&&host.ownerDocument?.activeElement===host.ownerDocument?.body)focusCanvas();
      applyCamera();revealBehindDrawer(paper);filterChoices();searchMembers();q('.ref-list')?.remove();q('.r141-warning')?.remove();const warn=warningMarkup(),refs=references(),pop=q('.popup168');
      editor.refresh();refreshHierarchy();annotateMany();
      options.session?.mountInspector(q('.r141-details'),host);
      (pop||q('.r141-toolbar'))?.insertAdjacentHTML(pop?'afterbegin':'beforeend',warn+refs);
      if(pop){
        const head=q('.more168>summary');head.classList.toggle('problem168',!!warn);head.textContent=warn?tr('圖面待查','Review drawing'):refs?tr('更多 · ','More · ')+picture.scene.references.length+tr(' 對標記',' pairs'):tr('更多','More');
      }}
    function paint(){
      // Keep the pressed SVG alive until the native click has been dispatched.
      if(root.WIUInteractionR128)return root.WIUInteractionR128.paint('architecture',paintNow);
      paintNow();
    }
    function paintNow(){
      // A commit can invalidate the model before the queued selection paint.
      // Only the pending full render can rebuild this view and its inspector.
      if(!model||!q('[data-group-picture]'))return;
      picture=preview(true);const canvas=q('[data-group-picture]');canvas.innerHTML=pictureMarkup();
      q('[data-arch-selection]').innerHTML=selectionMarkup();
      q('.r141-details')?.remove();q('[data-arch-workspace]').insertAdjacentHTML('beforeend',detailMarkup());
      afterRender();
    }
    function transaction(next,label,frames){options.commit(next,label,frames);}
    function positionedState(){return state();}
    function movingNodes(keys){
      const set=new Set(keys);
      return picture.scene.nodes.filter(n=>set.has(n.key));
    }
    function translation(nodes,dx,dy,frameId){
      const minX=Math.min(...nodes.map(n=>n.x)),minY=Math.min(...nodes.map(n=>n.y));
      dx=Math.max(Math.min(0,48-minX),Math.round(dx));dy=Math.max(Math.min(0,68-minY),Math.round(dy));
      const stationary=picture.scene.nodes.filter(n=>!nodes.includes(n));
      let conflict='';
      for(const n of nodes){
        const x=n.x+dx,y=n.y+dy;
        const hit=stationary.find(t=>x<t.x+t.width&&x+n.width>t.x&&y<t.y+t.height&&y+n.height>t.y);
        if(hit){conflict=hit.title||hit.name||tr('其他方塊','another block');break;}
      }
      const scene=picture.scene;
      if(flow()&&!system&&options.canQuick?.()&&scene.frames?.length){
        const drop=root.WIUFrameDrag172||require('./frame-drag172');
        const result=drop.plan(scene,nodes,dx,dy,frameId);
        return {dx,dy,frames:result.frames,hints:result.hints,conflict:conflict||result.conflict||''};
      }
      return {dx,dy,conflict};
    }
    function moveMany(nodes,dx,dy){
      const step=translation(nodes,dx,dy,selection?.kind==='frame'?selection.key:null);
      if(step.conflict){paint();options.toast?.(tr('與 ','Position restored. Would overlap ')+step.conflict+tr(' 重疊, 已退回原位','.'));return;}
      if(!step.dx&&!step.dy){paint();return;}
      const next=state(),display=mapLayer(next);
      holdCamera();
      if(flow())Flow.freeze(display.architecture||={},picture.scene);
      for(const n of nodes)D.setLayout(display,n.key,{x:n.x+step.dx,y:n.y+step.dy});
      transaction(next,selection?.kind==='frame'?tr('移動外框','Moved frame'):tr('移動 '+nodes.length+' 個方塊','Moved '+nodes.length+' blocks'),step.frames);
    }
    function dragGhost(svg,kind,index){
      let ghost=svg.querySelector('[data-ghost-index="'+index+'"]');if(ghost)return ghost;
      ghost=document.createElementNS('http://www.w3.org/2000/svg',kind==='label'?'text':'rect');
      ghost.setAttribute('data-arch-ghost','');ghost.setAttribute('data-ghost-index',index);ghost.setAttribute('pointer-events','none');
      ghost.setAttribute('fill',kind==='label'?'#176d70':'#088b8015');ghost.setAttribute('stroke','#176d70');
      ghost.setAttribute('stroke-dasharray','6 4');ghost.setAttribute('stroke-width','2');svg.append(ghost);
      return ghost;
    }
    function paintGhost(el,x,y,w,h,conflict){
      for(const [k,v] of Object.entries({x,y,width:w,height:h,stroke:conflict?'#ba2626':'#08776d',fill:conflict?'#e2474733':'#088b8015'}))el.setAttribute(k,v);
    }
    function paintDropHints(svg,step){
      if(!step.hints?.length){
        svg.querySelectorAll('[data-frame-hint]').forEach(el=>el.remove());
        return;
      }
      const scale=Math.max(.05,svg.getScreenCTM()?.a||1),v=svg.viewBox.baseVal;
      step.hints.forEach(({node,from,to},index)=>{
        const el=dragGhost(svg,'label','frame-'+index);
        el.setAttribute('data-frame-hint','');
        const name=to?.name||from?.name;
        const message=step.conflict?tr('重疊，放開退回','Overlap. Release to return'):
          to&&to!==from?tr('放開加入「'+name+'」','Release to join '+name):
          to?tr('留在「'+name+'」','Stay in '+name):
          from?tr('放開移出「'+name+'」','Release to leave '+name):
          tr('不加入外框','Outside frames');
        el.textContent=message;
        const x=node.x+node.width/2,y=Math.max(v.y+18/scale,node.y-9/scale);
        for(const [k,val] of Object.entries({x,y,fill:step.conflict?'#ac1c22':'#005d55',stroke:'#fff',
          'font-size':13/scale,'font-weight':600,'text-anchor':'middle','paint-order':'stroke',
          'stroke-dasharray':'none','stroke-width':4/scale,'stroke-linejoin':'round'}))el.setAttribute(k,val);
      });
    }

    function editNode(patch,label){const n=selectedNode();if(!n)return;moveNode(n,patch,label);}
    function moveNode(node,patch,label,frames){
      const next=state();
      holdCamera();
      if(mapMode()){
        if(patch.x!==undefined)patch.x=Math.max(48,patch.x);
        if(patch.y!==undefined)patch.y=Math.max(68,patch.y);
        const display=mapLayer(next);
        if(flow()&&Flow.freeze&&(patch.x!==undefined||patch.y!==undefined))Flow.freeze(display.architecture||={},picture.scene);
        D.setLayout(display,node.key,patch);
      }else{
        const layer=detailState(next);layer.compactNodes||={};layer.compactNodes[node.key]={x:patch.x,y:patch.y};
      }
      transaction(next,label,frames);
    }
    function filterSet(keys){const next=picture?.scene?.nodes?.length?positionedState():state();next.hiddenGroups=[...keys];transaction(next,'顯示的分組');}
    function zoom(factor,anchor){
      const svg=q('[data-group-picture] svg'),canvas=q('[data-group-picture]');if(!svg||!Number.isFinite(factor)||factor<=0)return;
      const v=svg.viewBox.baseVal,scale=Math.min(canvas.clientWidth/v.width,canvas.clientHeight/v.height);
      if(!Number.isFinite(scale)||scale<=0)return;
      const fit=picture.scene.viewBox,fitScale=Math.min(canvas.clientWidth/fit.width,canvas.clientHeight/fit.height);
      // Keep the fit view reachable even for a very large design, while avoiding
      // unbounded wheel zoom. Camera updates never rebuild routes or add history.
      const targetScale=Math.max(Math.min(.02,fitScale),Math.min(8,scale/factor));
      const width=v.width*scale/targetScale,height=v.height*scale/targetScale;
      const at=anchor||{x:v.x+v.width/2,y:v.y+v.height/2};
      camera={x:at.x-(at.x-v.x)*width/v.width,y:at.y-(at.y-v.y)*height/v.height,width,height};
      applyCamera();options.stash?.();
    }
    async function exportPicture(format){
      const out=preview();if(!ready(out))return;if(format==='vbs')return options.drawingVBS(out.svg);if(format.startsWith('visio'))return options.drawingVSDX(out.svg,format);if(format==='copy')return root.WIUSlides.copyDrawing(out.svg,options.filename(),options.toast);const name=options.filename()+(mapMode()?'-architecture.':'-groups.')+format;
      if(format==='svg')return options.download(name,out.svg,'image/svg+xml;charset=utf-8');
      const url=URL.createObjectURL(new Blob([out.svg],{type:'image/svg+xml;charset=utf-8'}));
      try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(2,8192/out.width,8192/out.height,Math.sqrt(16000000/(out.width*out.height))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(out.width*scale));canvas.height=Math.max(1,Math.ceil(out.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG 編碼失敗');options.download(name,new Uint8Array(await blob.arrayBuffer()),'image/png');}catch(error){options.toast?.('無法產生 PNG, 可改下載 SVG. '+error.message);}finally{URL.revokeObjectURL(url);}
    }
    function action(name,button){
      if(!model)sync();
      if(name==='layer'){button.closest?.('details')?.removeAttribute('open');if(layer===button.dataset.layer)return;layer=button.dataset.layer;return changeMap('flow',focus);}
      if(name==='expand-flow'){expand=!expand;if(expand&&model.nodes.length>32){expand=false;return changeMap('map');}return changeMap('flow');}
      if(model.partial&&['settings','table','pair','enter','bundle'].includes(name))return;
      if(name==='ascend')return options.parent?.();
      if(name==='descend'){const n=childTarget();if(n)options.enter(n.instanceId);return;}
      if(name==='enter')return enterInside(selectedNode()?.instanceId);
      if(name==='bundle'){
        const e=selectedEdge();if(!e?.groups)return;
        const key=q('[data-arch-interface]')?.value;
        return changeMap('groups','',{key:e.key,keys:key?new Set([key]):new Set(e.groups)});
      }
      if(name==='details'){select({kind:'node',key:selection.key});return;}
      if(name==='frame-include')return includeCovered();
      if(name==='reset-layout'||name==='frame-arrange'){
        const next=state(),target=mapLayer(next);
        if(flow()&&!system&&project().workbook.frames?.length)
          target.architecture=Flow.arrangedLayout(model,project(),{layer,focus,expand,system,hide:hidden()});
        else delete target.architecture;
        camera=null;
        transaction(next,'自動排列架構圖');return;
      }
      if(name.startsWith('shape-')){editNode({shape:name.slice(6)},'架構圖方塊形狀');return;}
      if(name==='issue')return select({kind:'edge',key:button.dataset.key});
      if(name==='zoom-node')return centerNode();
      if(name==='neighbors'){const key=button.dataset.owner||selection?.key;if(flow()){const result=changeMap('flow',key);if(!picture.scene.nodes.length){layer='all';changeMap('flow',key);}return result;}return changeMap('map',key);}
      if(name==='back')return changeMap('back');
      if(name==='toggle-map')return changeMap(mapMode()?'groups':'map');
      if(name==='member')return pickMember(Number(button.dataset.archMember));
      if(name==='pair'||name==='table'){const m=selectedMember();if(m)options.navigate(m,name);return;}
      if(name==='clear'){selection=null;paint();return;}
      if(name==='wire-labels'){const next=state();next.showWireLabels=!next.showWireLabels;transaction(next,'線上分組名稱');return;}
      if(name==='fit'){camera=null;applyCamera();options.stash?.();return;}
      if(name==='arrange'&&scoped){
        const next=state();if(next.bundleLayouts)delete next.bundleLayouts[scoped.key];camera=null;
        transaction(next,'重設兩端排版');return;
      }
      if(name==='arrange'){options.arrange?.()?.catch(error=>options.toast?.('無法完成間距預覽: '+error.message));return;}
      if(name==='settings'){const n=selectedNode();if(n)options.settings?.(n.instanceId);return;}
      if(name==='actual'){const el=q('[data-group-picture]'),v=picture.scene.viewBox;camera={x:v.x+v.width/2-el.clientWidth/2,y:v.y+v.height/2-el.clientHeight/2,width:el.clientWidth,height:el.clientHeight};applyCamera();options.stash?.();return;}
      if(name==='in'||name==='out'){zoom(name==='in'?.8:1.25);return;}
      if(name==='slide'){const out=preview();if(!ready(out))return;const deck=()=>root.WIUSlides.architecture({project:project(),picture:flow()?D.blockMap(model,hidden(),focus,null,false,state()):out,selection,focus,hidden:hidden().size,download:options.download,toast:options.toast});return root.WIUSlides.openDrawing(out.svg,root.WIUArchitectureActions?.drawingTitle(project())??project().top,{kind:system?'系統全圖':'架構圖',download:options.download,toast:options.toast,analysis:system?analysis:deck});}
      if(name==='svg'||name==='png'||name==='copy')return exportPicture(name);
      if(name==='reset-groups'){filterQuery='';filterSet([]);return;}
      if(name==='all'||name==='none'){
        const current=hidden(),keys=new Set(model.groups.filter(g=>current.has(g.key)||current.has(g.legacyKey)).map(g=>g.key));
        for(const el of host.querySelectorAll('.r141-choices label:not([hidden]) [data-arch-visible]'))name==='all'?keys.delete(el.dataset.archVisible):keys.add(el.dataset.archVisible);
        filterSet(keys);return;
      }
      if(name==='reset-label'){const next=state();const layer=detailState(next);if(layer.labels?.[selection.key]){delete layer.labels[selection.key];transaction(next,'重設分組標籤位置');}}
    }
    // Commands apply to the right-clicked block, never a previous selection.
    function closeInside(){
      const menu=q('.inside169');if(!menu)return;
      menu.onfocusout=null;menu.remove();
    }
    host.addEventListener('contextmenu',e=>{
      const link=e.target.closest?.('.work168 [data-arch-edge],.work168 [data-arch-label]');
      const wire=link&&bundle(link.dataset.archEdge||link.dataset.archLabel);
      const item=e.target.closest?.('.work168 [data-arch-node]');
      const n=!wire&&item&&picture?.scene?.nodes.find(x=>x.key===item.dataset.archNode);
      const frame=enclosure(e.target.closest?.('.work168 [data-arch-enclosure]')?.dataset.archEnclosure);
      const group=!frame&&!wire&&e.target.closest?.('.work168 [data-group-picture]')&&
        (n?selectedKeys().includes(n.key):!e.target.closest('[data-arch-top],[data-arch-port]'))&&frameSelection();
      if(project().readOnlyDiagram||(!group&&!frame&&!wire&&(!n?.instanceId||n.group)))return;
      const items=[];
      if(group){
        items.push(['add-frame',tr('加外框','Add frame')],['delete-selected',tr('刪除所選','Delete selected')]);
      }else if(frame&&options.canQuick?.()){
        items.push(['remove-frame',tr('刪除外框','Remove frame')]);
      }else if(options.canQuick?.()){
        items.push(['rename',tr('改名','Rename')]);
        if(wire)items.push(['reverse',tr('反轉方向','Reverse direction')],['both',tr('雙向箭頭','Double-headed arrow')]);
        else items.push(['copy',tr('複製','Copy')]);
        items.push(['delete',tr('刪除','Delete')]);
      }
      if(!group&&n&&options.canEnter?.(n.instanceId))items.push(['enter',tr('進入內部','Open inside')]);
      if(!items.length)return;
      e.preventDefault();closeInside();
      const menu=document.createElement('div');
      menu.className='inside169';menu.setAttribute('role','menu');
      menu.setAttribute('aria-label',group?tr('所選方塊','Selected blocks'):frame?frame.name:wire?wire.label||tr('線','Wire'):n.title??n.name);
      const buttons=items.map(([command,label])=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.context170=command;b.textContent=label;b.setAttribute('role','menuitem');
        if(command==='add-frame'&&framed(group)){
          b.setAttribute('aria-disabled','true');
          b.title=tr('方塊已在其他外框內，請先移除原外框。','Remove the existing frame first.');
        }
        if(command==='remove-frame')b.title=tr('保留方塊與線','Keep blocks and wires');
        if(command==='both'){
          b.setAttribute('role','menuitemcheckbox');
          b.setAttribute('aria-checked',String(root.WIUArchitectureActions.wireData(project(),wire).bidirectional));
        }
        if(wire&&!wire.sketch&&command!=='delete')b.title=tr('只改圖面，保留 RTL 接線','Drawing only. RTL wiring stays unchanged.');
        b.addEventListener('click',ev=>{
          ev.stopPropagation();closeInside();focusCanvas();
          if(command==='enter')enterInside(n.instanceId);
          else if(b.getAttribute('aria-disabled')==='true')options.toast?.(b.title);
          else editor.context(command,n,wire,frame||group);
        });
        menu.append(b);return b;
      });
      const zone=q('[data-arch-workspace]'),r=zone.getBoundingClientRect();
      zone.append(menu);
      menu.style.left=Math.max(0,Math.min(e.clientX-r.x,r.width-menu.offsetWidth-4))+'px';
      menu.style.top=Math.max(0,Math.min(e.clientY-r.y,r.height-menu.offsetHeight-4))+'px';
      menu.addEventListener('keydown',ev=>{
        ev.stopPropagation();
        if(ev.key==='Escape'){ev.preventDefault();closeInside();focusCanvas();return;}
        if(!['ArrowDown','ArrowUp'].includes(ev.key))return;
        ev.preventDefault();
        const next=buttons.indexOf(ev.target)+(ev.key==='ArrowDown'?1:-1);
        buttons[(next+buttons.length)%buttons.length].focus();
      });
      menu.onfocusout=ev=>{if(!menu.contains(ev.relatedTarget))closeInside();};
      buttons[0].focus({preventScroll:true});
    });
    host.ownerDocument?.addEventListener?.('pointerdown',e=>{if(!e.target.closest?.('.inside169'))closeInside();},true);
    host.addEventListener('click',e=>{
      if(editor.click?.(e))return;
      const b=e.target.closest?.('[data-arch-action]');if(b){e.preventDefault();action(b.dataset.archAction,b);return;}
      if(suppressClick){suppressClick=false;return;}
      if(e.target.closest?.('[data-group-picture]')&&mapMode()&&!system&&!project().readOnlyDiagram){
        const selected=e.target.closest('[data-arch-edge],[data-arch-top],[data-arch-node]');
        const key=selected?.dataset.archEdge||selected?.dataset.archTop||selected?.dataset.archNode;
        if(key&&(e.ctrlKey||e.shiftKey||e.metaKey)){select(toggleKey(key));return;}
        if(selected?.dataset.archTop){inspectTop(selected.dataset.archTop.slice(4));return;}
      }
      if(e.target.closest?.('[data-group-picture]')){memberQuery=chosenKey='';}const junction=e.target.closest?.('[data-arch-junction]');
      if(junction){
        const port=picture?.scene.ports.find(p=>p.endpointKey===junction.dataset.archJunction);
        if(port){selection={kind:'port',key:port.key,contact:port.endpointKey};paint();}
        return;
      }
      const el=e.target.closest?.('[data-arch-port],[data-arch-label],[data-arch-edge],[data-arch-node]');if(!el)return;
      if(el.hasAttribute('data-arch-port'))selection=portSelection(el);
      else if(el.hasAttribute('data-arch-label'))selection={kind:'edge',key:el.dataset.archLabel};
      else if(el.hasAttribute('data-arch-edge'))selection={kind:'edge',key:el.dataset.archEdge};
      else selection={kind:'node',key:el.dataset.archNode};paint();focusCanvas();
    });
    host.addEventListener('wheel',e=>{
      // Only the canvas owns wheel zoom. The Group chooser and endpoint drawer
      // keep ordinary scrolling, including when opened above the picture.
      if(!e.target.closest?.('[data-group-picture]'))return;
      const svg=q('[data-group-picture] svg');if(!svg||!Number.isFinite(e.deltaY)||!e.deltaY)return;
      e.preventDefault();if(drag)return;
      const inverse=svg.getScreenCTM()?.inverse();if(!inverse)return;
      const unit=e.deltaMode===1?16:e.deltaMode===2?q('[data-group-picture]').clientHeight:1;
      const delta=Math.max(-240,Math.min(240,e.deltaY*unit));
      zoom(Math.exp(delta*(e.ctrlKey?.01:.00125)),point(e,inverse));
    },{passive:false});
    host.addEventListener('toggle',e=>{if(e.target.matches?.('.r141-filter')){filterOpen=e.target.open;const rows=e.target.querySelector('.r141-choices');if(filterOpen&&rows&&!rows.childElementCount){rows.innerHTML=checklist();filterChoices();}}},true);
    host.addEventListener('input',e=>{if(e.target.hasAttribute?.('data-arch-query')){memberQuery=e.target.value;searchMembers(true);}if(e.target.hasAttribute?.('data-arch-search')){filterQuery=e.target.value;filterChoices();}});
    host.addEventListener('change',e=>{const el=e.target;if(el.hasAttribute?.('data-flow-mode'))return changeMap(el.value);
      if(el.hasAttribute?.('data-arch-pick'))return changeMap(el.value?(flow()?'flow':'map'):'back',el.value);if(el.hasAttribute?.('data-arch-interface')){if(selection)selection.channel=el.value;searchMembers(true);return;}if(el.hasAttribute?.('data-arch-visible')){const keys=hidden();el.checked?keys.delete(el.dataset.archVisible):keys.add(el.dataset.archVisible);const g=model.groups.find(g=>g.key===el.dataset.archVisible);if(g)keys.delete(g.legacyKey);filterSet(keys);}});
    function point(e,inverse){return new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);}
    // A second touch cancels any pending drag before zooming around the
    // gesture midpoint. Neither scaling nor panning writes an undo entry.
    const touches=new Map();
    let pinch=0;
    const distance=()=>{const [a,b]=[...touches.values()];return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);};
    function isBorder(frame,e){
      const r=frame.getBoundingClientRect();
      return Math.min(e.clientX-r.left,r.right-e.clientX,e.clientY-r.top,r.bottom-e.clientY)<8;
    }
    host.addEventListener('pointerdown',e=>{
      if(e.defaultPrevented||e.target.closest?.('.inline168'))return;
      if(e.pointerType==='touch'&&e.target.closest?.('[data-group-picture]')){
        touches.set(e.pointerId,e);
        if(touches.size>1){
          if(drag){try{host.releasePointerCapture(drag.pointer);}catch{}selection=drag.priorSelection;drag=null;host.querySelectorAll('[data-arch-ghost]').forEach(n=>n.remove());}
          pinch=distance();e.preventDefault();return;
        }
      }
      if((e.button!==0&&e.button!==1)||!e.target.closest?.('[data-group-picture]'))return;
      const svg=q('[data-group-picture] svg');if(!svg)return;
      const pan=editor.pan?.()||e.button===1;
      const resize=e.target.closest('[data-arch-resize]'),label=e.target.closest('[data-arch-label]'),node=e.target.closest('[data-arch-node]');
      if(!pan&&options.canQuick?.()&&e.target.closest('[data-arch-title]'))return;
      const frame=e.target.closest('[data-arch-frame]');
      if(!pan&&(e.target.closest('[data-arch-top],[data-arch-port],[data-arch-junction]')||mapMode()&&e.target.closest('[data-arch-edge]')||(!label&&!node&&e.target.closest('[data-arch-edge]'))))return;
      const canBox=mapMode()&&e.pointerType!=='touch'&&editor.canBox?.();
      const group=!pan&&flow()&&!system&&editor.canBox?.()&&enclosure(e.target.closest('[data-arch-enclosure]')?.dataset.archEnclosure);
      const kind=pan?'pan':resize?'resize':label?'label':node?'node':group?'frame':canBox?'box':'pan';
      const key=resize?.dataset.archResize||label?.dataset.archLabel||node?.dataset.archNode||group?.id;
      const inverse=svg.getScreenCTM()?.inverse();if(!inverse)return;
      const start=point(e,inverse),v=svg.viewBox.baseVal;
      const item=kind==='frame'?group:kind==='label'?picture.scene.edges.find(x=>x.key===key)?.label:picture.scene.nodes.find(x=>x.key===key);
      const extend=canBox&&(e.shiftKey||e.ctrlKey||e.metaKey);
      drag={kind,key,extend,frame:!!frame&&(e.target!==frame.querySelector('rect')||isBorder(frame,e)),priorSelection:selection,start,inverse,item:item&&{...item},view:{x:v.x,y:v.y,width:v.width,height:v.height},moved:false,pointer:e.pointerId,drawer:!!q('.r141-details'),owner:project().workbook.projectId};
      if(kind==='frame'){
        selection={kind,key};
        drag.nodes=frameNodes(group);
      }else if(kind==='node'&&mapMode()&&item){
        const selected=selectedKeys().includes(key);
        if(!selected)selection=extend&&!item.group?toggleKey(key):{kind:'node',key};
        drag.nodes=movingNodes(selectedKeys());
      }else if(kind!=='pan'&&kind!=='box')selection={kind:kind==='label'?'edge':'node',key};
      q('[data-group-picture]')?.focus({preventScroll:true});
      host.setPointerCapture(e.pointerId);e.preventDefault();
    });

    host.addEventListener('pointermove',e=>{
      if(touches.has(e.pointerId)){
        touches.set(e.pointerId,e);
        if(touches.size>1){
          const len=distance(),[a,b]=[...touches.values()],inverse=q('[data-group-picture] svg')?.getScreenCTM()?.inverse();
          if(pinch>0&&len>0&&inverse)zoom(pinch/len,point({clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2},inverse));
          pinch=len;e.preventDefault();return;
        }
      }
      if(!drag||drag.pointer!==e.pointerId)return;const p=point(e,drag.inverse),dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(!drag.moved&&Math.hypot(dx,dy)<3)return;drag.moved=true;drag.dx=dx;drag.dy=dy;
      if(drag.kind==='pan'){camera={...drag.view,x:drag.view.x-dx,y:drag.view.y-dy};applyCamera();return;}
      // Re-route only on release. The ghost follows clamped coordinates and
      // excludes the entire moving set when testing for collisions.
      const svg=q('[data-group-picture] svg'),ghost=dragGhost(svg,drag.kind,0),i=drag.item;
      if(drag.kind==='box'){
        paintGhost(ghost,Math.min(p.x,drag.start.x),Math.min(p.y,drag.start.y),Math.abs(dx),Math.abs(dy));return;
      }
      if(!i)return;
      if(drag.nodes?.length){
        const step=translation(drag.nodes,dx,dy,drag.kind==='frame'?drag.key:null);
        Object.assign(drag,step);
        drag.nodes.forEach((n,j)=>paintGhost(dragGhost(svg,drag.kind,j),n.x+step.dx,n.y+step.dy,n.width,n.height,step.conflict));
        if(drag.kind==='frame')paintGhost(dragGhost(svg,'frame',drag.nodes.length),i.x+step.dx,i.y+step.dy,i.width,i.height,step.conflict);
        else if(picture.scene.frames?.length)paintDropHints(svg,step);
      }else if(drag.kind==='label'){
        ghost.setAttribute('x',i.x+dx);ghost.setAttribute('y',i.y+dy);
        ghost.textContent=i.text;ghost.setAttribute('font-size','15');ghost.setAttribute('stroke','none');ghost.setAttribute('text-anchor','middle');
      }else{
        const resize=drag.kind==='resize',x=i.x+(resize?0:dx),y=i.y+(resize?0:dy),w=Math.max(i.minWidth||120,i.width+(resize?dx:0)),h=Math.max(i.minHeight||60,i.height+(resize?dy:0));
        const hit=picture.scene.nodes.find(n=>n.key!==i.key&&x<n.x+n.width&&x+w>n.x&&y<n.y+n.height&&y+h>n.y);
        drag.conflict=hit&&(hit.title||hit.name||tr('其他方塊','another block'));
        paintGhost(ghost,x,y,w,h,drag.conflict);
      }
    });

    function finish(cancel=false){
      const d=drag;if(!d)return;drag=null;try{host.releasePointerCapture(d.pointer);}catch{}
      if(cancel)selection=d.priorSelection;
      if(!d.moved){
        if(cancel)return;
        if(d.kind==='pan'){
          if(d.frame&&!system&&!project().readOnlyDiagram)inspectTop();
          return;
        }
        if(d.kind==='box'){
          if(d.frame&&options.inspector)inspectTop();
          else if(!d.extend)select(null);
          return;
        }
        if(d.kind==='node'&&mapMode()){
          if(d.extend&&!d.item?.group){selection=d.priorSelection;select(toggleKey(d.key));}
          else select({kind:'node',key:d.key});
        }else paint();
        return;
      }
      editor.cancelGesture?.();
      suppressClick=true;setTimeout(()=>suppressClick=false,0);
      if(cancel||owner!==d.owner||d.conflict){camera=d.view;paint();if(!cancel&&d.conflict)options.toast?.(tr('與 ','Position restored. Would overlap ')+d.conflict+tr(' 重疊, 已退回原位','.'));return;}
      if(d.kind==='pan'){options.stash?.();return;}
      if(d.kind==='box'){boxSelection(d);return;}
      if(d.kind==='frame'||d.nodes?.length>1){moveMany(d.nodes,d.dx,d.dy);return;}
      const next=positionedState(),dx=d.dx||0,dy=d.dy||0;
      if(mapMode()&&!d.drawer&&selection?.kind==='node')selection.quiet=true;
      if(d.kind==='label'){const layer=detailState(next);layer.labels||={};layer.labels[d.key]={x:Math.round(d.item.x+dx),y:Math.round(d.item.y+dy)};transaction(next,'移動分組標籤');}
      else if(d.kind==='resize')moveNode(d.item,{x:d.item.x,y:d.item.y,width:Math.max(d.item.minWidth,d.item.width+dx),height:Math.max(d.item.minHeight,d.item.height+dy)},'調整架構圖尺寸');
      else moveNode(d.item,{x:Math.round(d.item.x+dx),y:Math.round(d.item.y+dy)},'移動架構圖方塊',d.frames);
    }
    function release(e){
      touches.delete(e.pointerId);
      if(pinch){if(!touches.size){pinch=0;suppressClick=true;setTimeout(()=>suppressClick=false,50);}return;}
      if(drag?.pointer===e.pointerId)finish(e.type==='pointercancel');
    }
    host.addEventListener('pointerup',release);host.addEventListener('pointercancel',release);
    
    // A modifier can be pressed before the pointer reaches the next block.
    // Reveal the canvas now, retaining the first selected key for toggleKey.
    root.addEventListener?.('keydown',e=>{
      if(!['Control','Shift','Meta'].includes(e.key)||system||e.repeat||drag||
        e.target.closest?.('input,textarea,select,[contenteditable="true"],dialog')||!q('[data-group-picture]'))return;
      selectModifier=true;
      if(selection&&q('.r141-details')){
        selection={...selection,quiet:true};
        paint();
      }
    },true);
    root.addEventListener?.('keyup',e=>{
      if(!e.ctrlKey&&!e.shiftKey&&!e.metaKey)selectModifier=false;
    },true);
    root.addEventListener?.('blur',()=>{selectModifier=false;});
    host.addEventListener('keydown',e=>{
      if(!e.target.closest?.('.r141-architecture'))return;
      if(['Enter',' '].includes(e.key)){
        const group=e.target.closest?.('[data-arch-enclosure]');
        if(group&&editor.canBox?.()){e.preventDefault();select({kind:'frame',key:group.dataset.archEnclosure});return;}
        const top=e.target.closest?.('[data-arch-top]'),frame=e.target.closest?.('[data-arch-frame]');
        if(top||frame){e.preventDefault();inspectTop(top?.dataset.archTop?.slice(4));return;}
        if(e.target.closest?.('[data-arch-edge]')){e.preventDefault();select({kind:'edge',key:e.target.closest('[data-arch-edge]').dataset.archEdge});return;}
      }
      if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
      if(e.key==='Enter'||e.key===' '){const el=e.target.closest?.('[data-arch-node],[data-arch-port],[data-arch-label]');if(el){e.preventDefault();memberQuery=chosenKey='';selection=el.hasAttribute('data-arch-port')?portSelection(el):el.hasAttribute('data-arch-label')?{kind:'edge',key:el.dataset.archLabel}:{kind:'node',key:el.dataset.archNode};paint();q('[data-group-picture]')?.focus({preventScroll:true});return;}}
      if(e.key==='Escape'){e.preventDefault();if(drag)finish(true);else{selection=null;paint();}return;}
      if(['many','node','frame'].includes(selection?.kind)&&e.target===q('[data-group-picture]')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();
        const step=e.shiftKey?20:5,dx=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,dy=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;
        if(selection.kind==='node'){
          const n=selectedNode();editNode({x:n.x+dx,y:n.y+dy},'移動架構方塊');focusCanvas();
        }else{
          const nodes=selection.kind==='frame'?frameNodes(enclosure(selection.key)):movingNodes(selectedKeys());
          if(nodes.length)moveMany(nodes,dx,dy);
        }
      }
    });
    let pendingLocation=null;
    function locateInstance(id){
      if(options.session&&!options.session.canContinue(options.session.finish()))return;
      if(!project().instances.some(i=>i.id===id))return;
      const book=project().workbook.projectId;
      // Reuse the current view for a visible instance. A collapsed group may
      // share its first child's instanceId and is not a valid substitute.
      const paper=options.activeEditor?.()&&model&&owner===book&&q('[data-group-picture]');
      const node=paper&&picture?.scene.nodes.find(n=>n.instanceId===id&&!n.group);
      if(!node){
        pendingLocation={id,owner:book};
        return options.showArchitecture();
      }
      pendingLocation=null;editor.reset();
      // A zoomed or panned drawing can contain the node outside the viewport.
      // Recenter only then, retaining the user's zoom and layer.
      if(camera){
        const {x,y,width,height}=node;
        if(x<camera.x||y<camera.y||x+width>camera.x+camera.width||y+height>camera.y+camera.height){
          camera={...camera,x:x+(width-camera.width)/2,y:y+(height-camera.height)/2};
        }
      }
      select({kind:'node',key:node.key});
    }
    return {
      placementAnchor:()=>selection?.kind==='node'&&!selection.quiet?selectedNode()?.instanceId:null,
      currentLayer:()=>flow()?layer:'',
      showAll:()=>{if(!system){layer='all';focus='';}},
      editKey:e=>editor.editKey?.(e),addTop:()=>editor.addTop(),inspectTop,render,afterRender,exportPicture,getLayer:()=>flow()?layer:'',reveal(id,sketch,kind){
        editView=captureEditView(kind,sketch);
        editor.reset();model=null;focus='';mode='flow';filterOpen=false;viewport=scoped=returnScene=null;
        if(!editView)camera=null;
        if(kind==='add'&&id)editor.startLabel?.(id);
        if(!layer||!['all','path'].includes(layer))layer=Flow.defaultLayer(project());
        if(kind==='connect')layer='all';
        if(kind==='quick'&&!project().workbook.sketchLinks?.length&&layer!=='all'){
          const active=state().bundleLayouts?.[JSON.stringify(['flow','',layer,expand,false])];
          if(!active?.architecture)layer='all';
        }
        selection=sketch?{kind:'edge',key:JSON.stringify(['sketch',sketch]),quiet:true}:id&&project().instances.some(i=>i.id===id)?{kind:'node',key:JSON.stringify(['instance',id]),quiet:true}:null;
      },output:format=>format==='slide'?action(format):exportPicture(format),locateInstance,renamed(old,value){
        if(!chosenKey)return;
        const chosen=JSON.parse(chosenKey);
        if(chosen[0]!==old)return;
        chosen[0]=value;chosenKey=JSON.stringify(chosen);
        if(memberQuery&&!value.toLowerCase().includes(memberQuery.trim().toLowerCase()))memberQuery=value;
      },member:()=>q('[data-arch-action="pair"]')?.disabled?null:selectedMember(),selectedInstance:()=>selectedNode()?.instanceId,setViewport:v=>{viewport=v;},getViewport:()=>{const el=q('[data-group-picture]'),v=camera||picture?.scene?.viewBox;if(!el||!v)return null;return {x:v.x+v.width/2,y:v.y+v.height/2,scale:Math.min(el.clientWidth/v.width,el.clientHeight/v.height)};},selectAll:all=>filterSet(all?[]:model.groups.map(g=>g.key)),getHidden:()=>[...hidden()],getCamera:()=>mapMode()&&!focus&&camera?{...camera}:null,
      restoreEditCamera:value=>{
        if(!mapMode()||focus)return;
        editView=drawerView=viewport=null;
        camera=value?{...value}:null;
      },
      restore:(groups,view,storedLayer)=>{views.clear();viewKey='';model=null;restart();if(['all','path','aux','bus','clock'].includes(storedLayer))layer=storedLayer;owner=project().workbook.projectId;mode=focus=memberQuery=chosenKey='';members=[];returnScene=null;legacyHidden=Array.isArray(groups)?groups:[];camera=view&&['x','y','width','height'].every(k=>Number.isFinite(view[k]))&&view.width>0&&view.height>0?{...view}:null;selection=null;},getSelection:()=>selection&&{...selection}};
  }
  const api={create};root.WIUGroupDiagramUI=api;if(typeof module==='object')module.exports=api;
})(globalThis);
