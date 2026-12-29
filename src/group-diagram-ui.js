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
    // Inspector preference and the transient find view belong to this editor only.
    let drawerView=null,detailsOpen=false,searchView=null;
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
    const editor=!root.WIUArchitectureEditor?{reset(){},refresh(){},detail(){return '';},usage(){return '';}}:root.WIUArchitectureEditor.create(host,{project,esc,options,select,showDetails,placement,focusCanvas:()=>focusCanvas(),scene:()=>picture?.scene,node:selectedNode,edge:selectedEdge,selection:()=>selection,dragging:()=>!!drag});
    let nextInstance;
    function placement(e){
      const paper=q('[data-group-picture]'),box=paper.getBoundingClientRect();
      const m=paper.querySelector('svg')?.getScreenCTM();
      const scale=m?.a||1;
      const x=e.clientX-box.left,y=e.clientY-box.top;
      const loc=m?point(e,m.inverse()):{x:x+200,y:y+120};
      return {x:loc.x,y:loc.y,scale,offsetX:x,offsetY:y};
    }
    function placeAtPointer(book,id,at){
      const key=JSON.stringify(['instance',id]),layouts=book.groupDiagram?.bundleLayouts;
      const view=l=>layouts?.[JSON.stringify(['flow','',l,false,false])];
      const record=[view(layer),view('all'),view('path')].find(v=>v?.architecture?.[key]);
      if(!record)return;
      const node=record.architecture[key],w=node.fixedWidth,h=node.fixedHeight;
      const x=Math.round(at.x-w/2),y=Math.round(at.y-h/2);
      // If the new footprint overlaps a neighbor, retain the existing safe
      // placement chosen by refreshFixed. Do not move any other block.
      if(Object.entries(record.architecture).some(([k,n])=>k!==key&&n.fixed&&
        x<n.x+n.fixedWidth+8&&x+w+8>n.x&&y<n.y+n.fixedHeight+8&&y+h+8>n.y))return;
      D.setLayout(record,key,{x,y});
      const paper=q('[data-group-picture]'),scale=at.scale;
      const center=(pos,size,offset,space)=>pos+size/2+(space/2-Math.max(14,Math.min(space-14,offset)))/scale;
      return {scale,x:center(x,w,at.offsetX,paper.clientWidth),y:center(y,h,at.offsetY,paper.clientHeight)};
    }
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
    function showDetails(item=selection){
      if(!item)return;
      if(item!==selection){selection=item;chosenKey=memberQuery='';}
      detailsOpen=true;
      paint();focusCanvas();
    }
    function closeDetails(){
      detailsOpen=false;drawerView=null;
      paint();focusCanvas();
    }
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
      showDetails({kind:'top',key:id?'top:'+id:'',id});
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
      const hint=q('.arch-hint168');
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
      if(system||!options.inspector)return '';
      const fields=e&&flow()&&options.canQuick?.()?editor.wireFields(e):'';
      return fields+(options.inspector(n,e,p)||'');
    }

    // Browsing existing contents must never offer to create a child definition.
    function childTarget(){
      const node=selection?.kind==='node'&&selectedNode();
      if(!node?.instanceId||node.group||project().readOnlyDiagram)return null;
      return options.canEnter?.(node.instanceId)?node:null;
    }
    function objectCommands(n,wire){
      const items=[],editable=options.canQuick?.()&&!system&&flow()&&(!n||!n.group);
      if(editable){
        items.push(['rename',tr('改名','Rename'),'rename']);
        if(wire)items.push(['reverse',tr('反轉','Reverse'),'reverse'],['both',tr('雙向','Both ways'),'both']);
        else items.push(['copy',tr('複製','Copy'),'copy']);
      }
      if(n?.instanceId&&!n.group&&options.canEnter?.(n.instanceId))items.push(['enter',tr('進入','Enter'),'enter']);
      items.push(['details',tr('詳細','Details'),'details']);
      if(editable)items.push(['delete',tr('刪除','Delete'),'delete']);
      return items;
    }
    const actionName={copy:'copy-block',enter:'descend',delete:'delete-object'};
    function refreshActions(paper){
      q('.object-actions')?.remove();
      const n=selection?.kind==='node'&&selectedNode(),wire=selection?.kind==='edge'&&selectedEdge();
      const multi=options.canQuick?.()&&!system&&['many','frame','top'].includes(selection?.kind)&&selection.key!=='';
      if(!paper||!n&&!wire&&!multi||editor.currentTool?.()==='a')return;
      const commands=multi?[['delete',selection.kind==='frame'?tr('刪除外框','Remove frame'):tr('刪除','Delete'),'delete']]:objectCommands(n,wire);
      const buttons=commands.map(([command,label,symbol])=>{
        const attrs=command==='details'?'aria-keyshortcuts="Enter" title="'+label+' · Enter"':
          command==='rename'?'aria-keyshortcuts="F2" title="'+label+' · F2"':
          command==='both'?'aria-pressed="'+!!root.WIUArchitectureActions.wireData(project(),wire).bidirectional+'"':'';
        return btn(actionName[command]||command,icon(symbol)+label,attrs);
      });
      const toolbar=document.createElement('div');
      toolbar.className='object-actions';toolbar.setAttribute('role','group');
      toolbar.setAttribute('aria-label',n?tr('方塊動作','Block actions'):tr('線的動作','Wire actions'));
      toolbar.innerHTML=buttons.join('');
      q('[data-arch-workspace]').append(toolbar);
      positionActions(paper);
    }
    function positionActions(paper){
      const tools=q('.object-actions');if(!tools||!paper)return;
      const item=selection?.kind==='many'?paper.querySelector('.selected169'):
        selection?.kind==='frame'?paper.querySelector('.frame-selected171'):selectedElement(paper);
      const r=item?.getBoundingClientRect(),p=paper.getBoundingClientRect();
      tools.hidden=!r||r.right<p.left||r.left>p.right||r.bottom<p.top||r.top>p.bottom;
      if(tools.hidden)return;
      const workspace=tools.parentElement.getBoundingClientRect(),w=tools.offsetWidth,h=tools.offsetHeight;
      const x=(r.left+r.right-w)/2,y=(r.top+r.bottom-h)/2,g=8;
      // Prefer the top, then below or beside. Penalise obscuring another
      // block, particularly its centre, so the next click stays available.
      const nodes=[...paper.querySelectorAll('[data-arch-node]')].map(el=>el.getBoundingClientRect());
      if(selection?.kind==='edge')nodes.push(r);
      const clamp=(a,min,max)=>Math.max(min,Math.min(a,max));
      let best=null;
      for(const [cx,cy] of [[x,r.top-h-g],[x,r.bottom+g],[r.right+g,y],[r.left-w-g,y],[x,p.top],[x,p.bottom-h]]){
        const left=clamp(cx,p.left+3,p.right-w-3),top=clamp(cy,p.top,p.bottom-h);
        let cost=Math.abs(cx-left)+Math.abs(cy-top);
        for(const a of nodes){
          const dx=Math.min(a.right,left+w)-Math.max(a.left,left),dy=Math.min(a.bottom,top+h)-Math.max(a.top,top);
          if(dx>0&&dy>0)cost+=dx*dy+100;
        }
        if(!best||best.cost>cost)best={left,top,cost};
        if(!cost)break;
      }
      tools.style.left=Math.round(best.left-workspace.left)+'px';tools.style.top=Math.round(best.top-workspace.top)+'px';
    }
    function crumbs(){
      const names=options.path?.()||[];
      if(names.length<2)return '';
      return '<nav class="drawing-path" aria-label="'+tr('階層','Hierarchy')+'">'+names.map((name,i)=>
        i===names.length-1?'<strong aria-current="page">'+esc(name)+'</strong>':
        btn('ascend',esc(name),'data-depth="'+i+'" title="'+esc(name)+'"')+'<span aria-hidden="true">›</span>').join('')+'</nav>';
    }
    function canCopy(){
      return !!(picture?.scene?.sketchCount||picture?.count||flow()&&picture?.svg&&!model?.edges?.length);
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
        return '<strong>'+esc(n.title??n.name)+'</strong>'+presets+btn('zoom-node',tr('放大','Zoom'))+btn('neighbors',tr('只看相鄰方塊','Show neighbours'))+btn('settings',tr('方塊設定','Block settings'))+close;
      }
      if(selection?.kind==='port'){
        const p=selectedPort();if(!p)return '';
        return '<strong>'+esc((p.instanceName||p.instance)+' / '+p.name)+'</strong><span>'+(p.contact?p.keys.size+tr(' 個接腳',' pins'):tr('沿用介面上的位置與順序','Pin order follows this interface'))+'</span>'+close;
      }
      if(selection?.kind==='edge'||selection?.kind==='label'){
        const e=selectedEdge();if(!e)return '';
        if(e.sketch)return '<strong>'+tr('草圖線','Sketch wire')+'</strong>'+btn('issue',tr('轉成正式接線','Add pins'),'data-key="'+esc(e.key)+'"')+close;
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
      if(!detailsOpen)return '';
      const close=btn('close-details','×','aria-label="'+tr('關閉詳細','Close details')+'"');
      if(!selection||selection.kind==='many'||selection.kind==='frame'){
        return '<aside class="r141-details"><header><strong>'+tr('詳細','Details')+'</strong>'+close+'</header><p>'+tr('選取一個方塊或一條線查看詳細資料.','Select a block or a wire for details.')+'</p></aside>';
      }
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
        const extras=detailExtra(n),notes=project().workbook.architecture?.notes?.[n.instanceId];
        return '<aside class="r141-details r149-adj" aria-label="'+tr('方塊連線','Connected blocks')+'"><header><strong>'+esc(n.title??n.name)+'</strong>'+close+'</header>'+
          (n.module&&n.module!==(n.title??n.name)?'<p class="detail-module">'+esc(n.module)+'</p>':'')+extras+
          (notes?'<p>'+esc(notes)+'</p>':'')+
          '<div class="detail-connections"><strong>'+tr('連到','Connected to')+'</strong>'+
          (canOpen(n)?btn('enter',options.canEnter?.(n.instanceId)?tr('進入內部','Open inside'):tr('建立子圖','Create subdiagram'),'class="flow-enter"'):'')+'</div>'+
          (items||'<p>'+tr('還沒有相連的方塊。','No connected blocks yet.')+'</p>')+'</aside>';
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
    // One row per electrical path, even when a bus or fanout has just one
    // label. Keep its endpoint identity, never infer it from the SVG text.
    function findIndex(){
      const p=project(),source=model.partial?root.WIURtlTopImport.projectDiagram(p):p;
      const all=Flow.project(model,p,hidden(),'','all',false,true);
      const rows=[],connected=new Set(),blocks=new Map(),modules=new Map(source.modules.map(m=>[m.name,m]));
      const add=(target,caption,...terms)=>rows.push({target,caption,terms:terms.filter(Boolean).map(s=>s.toLowerCase())});
      for(const n of all.nodes){
        blocks.set(n.instanceId,n);
        add({kind:'node',key:n.key},n.title,n.name,n.title,n.module);
      }
      const drafts=new Map((p.workbook.sketchLinks||[]).map(d=>[d.id,d]));
      for(const e of all.edges){
        const target={kind:'edge',key:e.key,owner:e.a.owner==='["top"]'?e.b.owner:e.a.owner};
        if(!e.nets.has(e.label))add(target,e.label,e.label,drafts.get(e.sketch)?.name);
        for(const m of e.members){
          const terms=[m.net];
          for(const end of [m.from,m.to]){
            connected.add(end.key);
            const name=blocks.get(end.instance)?.title;
            terms.push(end.pin,end.instanceName+'.'+end.pin,name&&name+'.'+end.pin);
          }
          add({...target,member:memberKey(m),filter:e.members.length>2?m.net:''},m.net+' · '+m.from.instanceName+'.'+m.from.pin+' → '+m.to.instanceName+'.'+m.to.pin,...terms);
        }
      }
      for(const n of all.nodes){
        for(const pin of modules.get(n.module)?.ports||[]){
          if(connected.has(n.instanceId+'::'+pin.name))continue;
          add({kind:'node',key:n.key,pin:pin.id},n.title+'.'+pin.name,pin.name,n.name+'.'+pin.name,n.title+'.'+pin.name);
        }
      }
      for(const pin of source.nets){
        if(pin.direction==='wire'||connected.has('top::'+pin.id))continue;
        const name=p.workbook.displayNames?.nets?.[pin.id]||pin.name;
        add({kind:'top',key:'top:'+pin.id,pin:pin.id},'Top.'+name,name,pin.name,'Top.'+name);
      }
      return rows;
    }
    function locateMatch(target,bar){
      const {kind,key,member,pin}=target;
      const scale=Math.max(1,q('[data-group-picture] svg')?.getScreenCTM()?.a||1);
      editor.reset();
      detailsOpen=searchView.detailsOpen||!!pin||!!member||kind==='edge';
      drawerView=null;
      selection={kind,key};chosenKey=member||'';memberQuery=target.filter||'';
      // Use a temporary layer only for a result outside the current view.
      // Saved visibility, layout, connections and names are never changed.
      if(!flow()||!(kind==='node'?selectedNode():kind==='edge'?selectedEdge():picture.scene.portals?.some(x=>x.key===key))){
        mode='flow';layer='all';focus=model.nodes.length>32&&kind!=='top'?(target.owner||key):'';
        expand=model.nodes.length>14&&!focus;scoped=returnScene=camera=viewport=null;
        q('.r141-architecture').outerHTML=render();
        q('.drawing-surface').prepend(bar);
        afterRender();
      }else paintNow();
      // Locate the actual SVG shape after switching layers and laying out any
      // member list. The interactive result uses the visible canvas centre.
      const paper=q('[data-group-picture]'),box=selectedBounds(paper,scale);
      if(box){
        const width=paper.clientWidth/scale,height=paper.clientHeight/scale;
        camera={width,height,x:(box.left+box.right-width)/2,y:(box.top+box.bottom-height)/2};
        drawerView=null;applyCamera();
      }
      const row=pin?[...host.querySelectorAll('[data-pin169-row]')].find(r=>r.dataset.pin169Row===pin):
        member&&q('[data-arch-member][aria-pressed=true]');
      if(row){
        if(pin)row.setAttribute('aria-current','true');
        row.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    }
    function find(){
      const workspace=q('.work168 .drawing-surface');
      if(!workspace||system)return false;
      const active=q('.arch-find input');
      if(active){active.focus();active.select();return true;}
      sync();
      searchView={view:view(),detailsOpen,drawerView,geometry:options.geometryKey?.()};
      q('.drawing-layers[open]')?.removeAttribute('open');
      const bar=document.createElement('div'),label=tr('搜尋方塊、線名或接腳','Find a block, wire or pin');
      bar.className='arch-find';bar.setAttribute('role','search');
      const control=(dir,text,symbol)=>'<button type="button" data-find-step="'+dir+'" title="'+text+'" aria-label="'+text+'">'+symbol+'</button>';
      bar.innerHTML='<input type="search" autocomplete="off" spellcheck="false" aria-label="'+label+'" placeholder="'+label+'"><output aria-live="polite"></output>'+
        control(-1,tr('上一筆','Previous match')+' · Shift+Enter','↑')+control(1,tr('下一筆','Next match')+' · Enter','↓')+control(0,tr('關閉搜尋','Close search')+' · Esc','×');
      const input=bar.querySelector('input'),output=bar.querySelector('output'),rows=findIndex();
      let matches=[],position=-1;
      function update(){
        const match=matches[Math.max(position,0)];
        output.textContent=!input.value.trim()?tr('按 Enter 定位','Press Enter to locate'):
          !match?tr('找不到符合的項目','No matches'):(position<0?matches.length+tr(' 筆',' found'):(position+1)+' / '+matches.length)+' · '+match.caption;
        output.title=output.textContent;
        for(const b of bar.querySelectorAll('button:not([data-find-step="0"])'))b.disabled=!matches.length;
      }
      input.addEventListener('input',()=>{
        const text=input.value.trim().toLowerCase();
        const exact=[],partial=[];
        if(text)for(const r of rows){
          if(r.terms.includes(text))exact.push(r);
          // A block-only query should not produce an extra hit for every
          // pin on that block. A qualified query can still use prefixes.
          else if(r.terms.some(s=>s.includes(text)&&(!(r.target.member||r.target.pin)||text.includes('.')||!s.includes('.'))))partial.push(r);
        }
        matches=exact.concat(partial);position=-1;update();
      });
      bar.addEventListener('click',event=>{
        const button=event.target.closest('[data-find-step]');if(!button)return;
        const step=Number(button.dataset.findStep);
        if(!step){
          bar.remove();
          const saved=searchView;searchView=null;
          if(saved&&saved.geometry===options.geometryKey?.()){
            recall(saved.view);detailsOpen=saved.detailsOpen;drawerView=saved.drawerView;
            q('.r141-architecture').outerHTML=render();afterRender();
          }
          focusCanvas();return;
        }
        if(!matches.length)return;
        position=((position<0&&step<0?0:position)+step+matches.length)%matches.length;
        locateMatch(matches[position].target,bar);update();input.focus({preventScroll:true});
      });
      workspace.prepend(bar);update();input.focus({preventScroll:true});return true;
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
      if(nextInstance!==undefined){
        const n=model.nodes.find(row=>row.instanceId===nextInstance);
        selection=n?{kind:'node',key:n.key}:null;
        nextInstance=undefined;
      }
      picture=preview(true);
      if(selection?.kind==='many')selection=fromKeys(selection.keys.filter(k=>picture.scene.nodes.some(n=>n.key===k)||bundle(k)||project().nets.some(n=>'top:'+n.id===k)));
      if(selection?.kind==='frame'){if(!enclosure(selection.key))selection=null;}
      else if(selection&&!['many','top'].includes(selection.kind)&&!selectedNode()&&!selectedEdge()&&!selectedPort())selection=null;
      const hiddenSet=hidden();
      const owners=new Map();for(const g of model.groups){if(!owners.has(g.owner))owners.set(g.owner,[]);owners.get(g.owner).push(g);}
      checklist=()=>[...owners.values()].map(gs=>'<fieldset'+(gs[0].instance?.length>24?' class="wide169"':'')+'><legend>'+esc(gs[0].instance)+'</legend>'+(gs[0].owner!=='["top"]'?btn('neighbors','只看相鄰方塊','data-owner="'+esc(gs[0].owner)+'"'):'')+gs.map(g=>'<label><input type="checkbox" data-arch-visible="'+esc(g.key)+'" '+(hiddenSet.has(g.key)||hiddenSet.has(g.legacyKey)?'':'checked')+'>'+esc(g.name+(gs.filter(other=>other.name===g.name).length>1?' · '+sideLabel()[g.side]:''))+'</label>').join('')+'</fieldset>').join('');const filter=model.groups.length?'<details class="r141-filter" '+(filterOpen?'open':'')+'><summary title="'+tr('選擇顯示的分組','Choose visible groups')+'">'+icon('filter')+tr('分組篩選','Filter groups')+(hiddenSet.size?tr(' · 隱藏 ',' · Hidden: ')+hiddenSet.size:'')+'</summary><div class="r141-filter-content"><div class="r141-filter-tools"><input type="search" data-arch-search aria-label="'+tr('搜尋方塊或分組','Find blocks or groups')+'" placeholder="'+tr('搜尋方塊 / 分組','Find blocks or groups')+'" value="'+esc(filterQuery)+'">'+btn('all','勾選')+btn('none','取消勾選')+btn('reset-groups',tr('重設全部 ','Reset all ')+model.groups.length+tr(' 項',''))+'</div><div class="r141-choices">'+(filterOpen?checklist():'')+'</div><small>'+tr('連線兩端的分組都勾選才顯示. 未分組訊號依方塊與接腳側別彙整.','Select both groups to see a wire. Ungrouped signals are grouped by block and pin side.')+'</small></div></details>':'';
      const search=mapMode()&&model.nodes.length>3?'<select data-arch-pick aria-label="'+tr('聚焦方塊','Focus block')+'" title="'+tr('只看這個方塊和直接相連的鄰居','Show just this block and its neighbors')+'"><option value="">'+tr('聚焦方塊 · 全部 (','Focus · All (')+model.nodes.length+')</option>'+model.nodes.map(n=>'<option value="'+esc(n.key)+'" '+(focus===n.key?'selected':'')+'>'+esc(project().workbook.displayNames?.blocks?.[n.instanceId]??n.name)+'</option>').join('')+'</select>':'';
      const named={path:tr('主要路徑','Main paths'),bus:'Bus',clock:'Clock / Reset',aux:tr('控制與狀態','Control & status'),all:tr('全部','All')};
      const layers=flow()?['path','all','clock','bus','aux'].filter(k=>k==='all'||picture.scene.types.includes(k)):[];
      const actions=layers.map(k=>btn('layer',named[k],'data-layer="'+k+'" aria-pressed="'+(picture.scene.active===k)+'"')).join('');
      const choose=model.partial?'':scoped||focus?btn('back',tr('返回全圖','Back to full view')):
        '<select data-flow-mode aria-label="'+tr('圖面層次','Drawing level')+'">'+[['flow',tr('介面架構','Architecture')],['map',tr('方塊總覽','Block overview')],['groups',tr('展開全部介面','All interfaces')]].map(([k,t])=>'<option value="'+k+'" '+(k===(mode||'flow')?'selected':'')+'>'+t+'</option>').join('')+'</select>';
      const skipped=flow()?new Set((picture.scene.warnings||[]).filter(w=>w.key).flatMap(w=>[...bundle(w.key)?.groups||[]])).size:0;
      const audit=D.coverage(model,picture.scene),summary=audit.total?tr(' · 圖中接腳 ',' · Pins shown ')+audit.shown+'/'+audit.total:'';
      const hasRows=model.nodes.length||project().nets.some(n=>n.direction!=='wire'),can=!system&&options.canQuick?.();
      const alt=flow()&&model.nodes.length>14&&!focus&&(expand||picture.scene.collapse)?btn('expand-flow',expand?tr('收合分組','Collapse groups'):tr('全部方塊','All blocks')):'';
      const countText=skipped?(picture.count-skipped)+'/'+picture.scene.total+tr(' 組介面 · ',' interfaces · ')+skipped+tr(' 組未繪製',' not drawn'):
        [picture.count||!picture.scene.sketchCount?picture.count+(mapMode()&&!flow()?tr(' 組連線',' links'):tr(' 組介面',' interfaces')):'',
         picture.scene.sketchCount?picture.scene.sketchCount+tr(' 條草圖線',picture.scene.sketchCount===1?' sketch wire':' sketch wires'):''].filter(Boolean).join(' · ');
      const caption=flow()?named[picture.scene.active]||named.all:mapMode()?tr('方塊總覽','Block overview'):tr('全部介面','All interfaces');
      const menu='<details class="drawing-layers layer-menu" '+(filterOpen?'open':'')+'><summary><span>'+tr('顯示：','Show: ')+caption+'</span>'+icon('chevron')+'</summary>'+
        '<div class="drawing-options">'+actions+
        (can?'<button type="button" data-action="quick-link">'+icon('link')+tr('快速接線','Quick connect')+'</button>':'')+
        (hasRows?choose+search+filter+alt+(mapMode()?'':btn('wire-labels',tr('線上名稱','Wire labels'),'aria-pressed="'+!!state().showWireLabels+'"'))+
          btn('actual',tr('原始大小 1:1','Actual size 1:1'))+
          '<div class="drawing-selected" data-arch-selection>'+selectionMarkup()+'</div><small>'+esc(countText+(model.partial?'':summary))+'</small>':'')+'</div></details>';
      const zoomTools=btn('out',icon('minus'),'aria-label="'+tr('縮小','Zoom out')+'"')+
        '<output class="r142-zoom" data-arch-zoom aria-label="'+tr('縮放比例','Zoom level')+'">—</output>'+
        btn('in',icon('plus'),'aria-label="'+tr('放大','Zoom in')+'"')+btn('fit',tr('符合畫面','Fit view'));
      const welcome=!hasRows&&can&&!project().modules.length&&!project().nets.length?options.welcome?.()||'':'';
      const controls=welcome?'':'<div class="drawing-controls">'+menu+crumbs()+'</div>';
      const status='<span role="status" class="arch-hint168"></span>';
      const zoom=hasRows?'<div class="drawing-zoom">'+zoomTools+'</div>':'';
      options.copyReady?.(canCopy());
      return '<section class="r141-architecture'+(system?'':' work168')+(!hasRows?' blank168':'')+'" aria-label="'+tr('架構圖','Architecture')+'">'+
        '<div class="r141-workspace" data-arch-workspace><div class="drawing-surface">'+controls+
        '<div class="r141-picture" data-group-picture tabindex="0" aria-label="'+tr('架構畫布, 滾輪縮放, 拖曳空白框選, 按住空白鍵拖曳平移','Drawing. Scroll to zoom. Drag to select. Hold Space and drag to pan.')+'">'+pictureMarkup()+'</div>'+
        status+(system?'':editor.usage?.()||'')+zoom+'</div>'+welcome+detailMarkup()+'</div></section>';
    }
    function pictureMarkup(){
      if(!model.nodes.length&&!system&&options.canQuick?.()&&!project().nets.some(n=>n.direction!=='wire'))return '<div class="start168">'+tr('雙擊空白處新增方塊, 或按 B','Double-click to add a block, or press B')+'</div>';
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
      clearHandles();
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
        positionActions(canvas);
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
    // Opening the inspector takes pixels from the right of the viewport.
    // Keep the previous origin and scale. Shift only when the inspected
    // object would be clipped. Never save this offset to the workbook.
    function selectedElement(paper){
      if(!selection?.key||!paper)return null;
      const {kind,key,contact}=selection,attr='data-arch-'+kind;
      if(!['edge','node','top','port'].includes(kind))return null;
      const item=[...paper.querySelectorAll('['+attr+']')].reverse().find(el=>
        el.getAttribute(attr)===key&&(!contact||el.dataset.archContact===contact));
      if(!item)return null;
      item.setAttribute('aria-selected','true');
      return kind==='edge'?item.querySelector('[data-arch-part=label],text')||item:item;
    }
    function selectedBounds(paper,searchScale){
      const el=selectedElement(paper),matrix=paper?.querySelector('svg')?.getScreenCTM?.();
      if(!el||!matrix?.a)return null;
      let r=el.getBoundingClientRect();
      // Service strips can span the entire design. Prefer their label when the
      // whole strip cannot fit at the requested search zoom.
      if(searchScale&&el.hasAttribute('data-arch-node')&&
        (r.width*searchScale/matrix.a>paper.clientWidth-16||r.height*searchScale/matrix.d>paper.clientHeight-16)){
        const label=el.querySelector('text');
        if(label)r=label.getBoundingClientRect();
      }
      return {left:(r.left-matrix.e)/matrix.a,right:(r.right-matrix.e)/matrix.a,
        top:(r.top-matrix.f)/matrix.d,bottom:(r.bottom-matrix.f)/matrix.d};
    }
    function revealInInspector(paper){
      const drawer=q('.r141-details'),base=camera||picture?.scene?.viewBox;
      if(!base||!drawer||!paper?.clientWidth||!paper.clientHeight)return;
      const prior=drawerView?.base===camera?drawerView.visible:null;
      const d=drawer.getBoundingClientRect(),p=paper.getBoundingClientRect(),stacked=d.top>=p.bottom-1;
      const fullW=paper.clientWidth+(stacked?0:drawer.offsetWidth),fullH=paper.clientHeight+(stacked?drawer.offsetHeight:0);
      const scale=prior?Math.min(paper.clientWidth/prior.width,paper.clientHeight/prior.height):Math.min(fullW/base.width,fullH/base.height);
      const width=paper.clientWidth/scale,height=paper.clientHeight/scale;
      const x=prior?.x??base.x+(base.width-fullW/scale)/2,y=prior?.y??base.y+(base.height-fullH/scale)/2;
      const box=selectedBounds(paper),gap=6/scale;
      const pan=(pos,span,a,b)=>b-a+2*gap>span?(a+b-span)/2:Math.max(b+gap-span,Math.min(pos,a-gap));
      const visible={width,height,x:box?pan(x,width,box.left,box.right):x,y:box?pan(y,height,box.top,box.bottom):y};
      drawerView={base:camera,visible};applyCamera();
    }
    function afterRender(){
      observeSize?.disconnect();
      const paper=q('[data-group-picture]');if(paper)observeSize?.observe(paper);
      if(selection&&!filterOpen&&host.ownerDocument?.activeElement===host.ownerDocument?.body)focusCanvas();
      q('.object-actions')?.remove();
      applyCamera();revealInInspector(paper);filterChoices();searchMembers();
      q('.ref-list')?.remove();q('.r141-warning')?.remove();
      const warn=warningMarkup(),refs=references(),pop=q('.drawing-options');
      editor.refresh();annotateMany();selectedElement(paper);refreshActions(paper);
      options.copyReady?.(canCopy());
      if(q('.r141-details'))options.inspectorOpened?.();
      options.session?.mountInspector(q('.r141-details'),host);
      if(pop){
        pop.insertAdjacentHTML('afterbegin',warn+refs);
        const head=q('.drawing-layers>summary');
        head.classList.toggle('drawing-warning',!!warn);
      }
    }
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
      const summary=q('[data-arch-selection]');if(summary)summary.innerHTML=selectionMarkup();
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
    function exportArchitecture(format){
      // Rebuild stale table data through the normal drawing and coverage checks.
      switchView(false);
      sync();
      return format==='slide'?action('slide'):exportPicture(format);
    }
    async function exportPicture(format){
      const out=preview();if(!ready(out))return;if(format==='vbs')return options.drawingVBS(out.svg);if(format.startsWith('visio'))return options.drawingVSDX(out.svg,format);if(format==='copy')return root.WIUSlides.copyDrawing(out.svg,options.filename(),options.toast);const name=options.filename()+(mapMode()?'-architecture.':'-groups.')+format;
      if(format==='svg')return options.download(name,out.svg,'image/svg+xml;charset=utf-8');
      const url=URL.createObjectURL(new Blob([out.svg],{type:'image/svg+xml;charset=utf-8'}));
      try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(2,8192/out.width,8192/out.height,Math.sqrt(16000000/(out.width*out.height))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(out.width*scale));canvas.height=Math.max(1,Math.ceil(out.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG 編碼失敗');options.download(name,new Uint8Array(await blob.arrayBuffer()),'image/png');}catch(error){options.toast?.('無法產生 PNG, 可改下載 SVG. '+error.message);}finally{URL.revokeObjectURL(url);}
    }
    function action(name,button){
      if(!model)sync();
      if(['rename','copy-block','delete-object','reverse','both'].includes(name)){
        focusCanvas();
        if(name==='delete-object')return editor.context('delete-selected');
        return editor.context(name==='copy-block'?'copy':name,selectedNode(),selectedEdge());
      }
      if(name==='layer'){button.closest?.('details')?.removeAttribute('open');if(layer===button.dataset.layer)return;layer=button.dataset.layer;return changeMap('flow',focus);}
      if(name==='expand-flow'){expand=!expand;if(expand&&model.nodes.length>32){expand=false;return changeMap('map');}return changeMap('flow');}
      if(model.partial&&['settings','table','pair','enter','bundle'].includes(name))return;
      if(name==='ascend')return button?.dataset?.depth!=null?options.jump?.(Number(button.dataset.depth)):options.parent?.();
      if(name==='descend'){const n=childTarget();if(n)options.enter(n.instanceId);return;}
      if(name==='enter')return enterInside(selectedNode()?.instanceId);
      if(name==='bundle'){
        const e=selectedEdge();if(!e?.groups)return;
        const key=q('[data-arch-interface]')?.value;
        return changeMap('groups','',{key:e.key,keys:key?new Set([key]):new Set(e.groups)});
      }
      if(name==='details')return showDetails();
      if(name==='close-details')return closeDetails();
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
      if(name==='fit'){
        camera=drawerView=null;
        // Fit uses the space remaining beside the inspector. Keep that visible
        // viewport, including SVG letterboxing, for subsequent selections.
        const paper=q('[data-group-picture]'),fit=picture?.scene?.viewBox;
        if(fit&&paper?.clientWidth&&paper.clientHeight&&q('.r141-details')){
          const scale=Math.min(paper.clientWidth/fit.width,paper.clientHeight/fit.height);
          const width=paper.clientWidth/scale,height=paper.clientHeight/scale;
          drawerView={base:camera,visible:{width,height,x:fit.x+(fit.width-width)/2,y:fit.y+(fit.height-height)/2}};
        }
        applyCamera();options.stash?.();return;
      }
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
      if(!group&&!frame&&!wire&&!n)return;
      const items=[];
      if(group){
        items.push(['add-frame',tr('加外框','Add frame')],['delete-selected',tr('刪除所選','Delete selected')]);
      }else if(frame&&options.canQuick?.()){
        items.push(['remove-frame',tr('刪除外框','Remove frame')]);
      }else if(!frame)items.push(...objectCommands(n,wire));
      if(!items.length)return;
      e.preventDefault();closeInside();
      const menu=document.createElement('div');
      menu.className='inside169';menu.setAttribute('role','menu');
      menu.setAttribute('aria-label',group?tr('所選方塊','Selected blocks'):frame?frame.name:wire?wire.label||tr('線','Wire'):n.title??n.name);
      const buttons=items.map(([command,label,symbol])=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.context170=command;b.innerHTML=(symbol?icon(symbol):'')+esc(label);b.setAttribute('role','menuitem');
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
          if(command==='details')showDetails(wire?{kind:'edge',key:wire.key}:{kind:'node',key:n.key});
          else if(command==='enter')enterInside(n.instanceId);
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
    host.ownerDocument?.addEventListener?.('pointerdown',e=>{
      if(!e.target.closest?.('.inside169'))closeInside();
      if(!e.target.closest?.('.drawing-layers')){
        const menu=q('.drawing-layers[open]');if(menu){filterOpen=false;menu.open=false;}
      }
    },true);
    host.addEventListener('click',e=>{
      if(editor.click?.(e))return;
      const option=e.target.closest?.('.drawing-options button');
      if(option&&!option.closest?.('.r141-filter'))q('.drawing-layers')?.removeAttribute('open');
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
    // HTML controls stay in screen pixels, outside the exported SVG.
    let hoveredBlock=null,handles=[];
    function clearHandles(){
      for(const handle of handles)handle.remove();
      handles=[];hoveredBlock=null;
    }
    function hoverWires(e){
      if(drag||e.pointerType==='touch'||e.buttons||e.target.closest?.('[data-wire-handle]'))return;
      const block=e.target.closest?.('.work168 [data-arch-node]');
      if(!block||!mapMode()||!editor.canWire?.(block.dataset.archNode)){
        if(hoveredBlock)clearHandles();
        return;
      }
      if(block===hoveredBlock&&handles[0]?.isConnected)return;
      clearHandles();hoveredBlock=block;
      const paper=block.closest('[data-group-picture]'),rect=paper.getBoundingClientRect();
      const box=(block.querySelector('rect')||block).getBoundingClientRect();
      const y=(box.top+box.bottom)/2;
      for(const side of ['left','right']){
        const dot=document.createElement('span');
        dot.dataset.wireHandle=side;dot.setAttribute('aria-hidden','true');
        dot.style.left=(box[side]-rect.left+(side==='left'?-8:8))+'px';
        dot.style.top=(y-rect.top)+'px';
        paper.append(dot);handles.push(dot);
      }
    }
    host.addEventListener('pointerover',hoverWires);
    host.addEventListener('pointerleave',clearHandles);
    function beginWire(e,handle){
      const key=hoveredBlock?.dataset.archNode;
      if(e.button!==0||!key||drag||!editor.canWire?.(key))return;
      const paper=handle.closest('[data-group-picture]'),r=handle.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2,bounds=paper.getBoundingClientRect();
      const line=document.createElement('div');
      line.className='wire-preview';
      line.style.left=(x-bounds.left)+'px';line.style.top=(y-bounds.top)+'px';
      paper.append(line);
      drag={kind:'wire',pointer:e.pointerId,owner,key,x,y,line,paper,priorSelection:selection};
      editor.cancelGesture();clearHandles();paper.focus({preventScroll:true});
      host.setPointerCapture(e.pointerId);e.preventDefault();
    }
    function previewWire(d,e){
      const el=host.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest('[data-arch-node]');
      const key=el?.dataset.archNode;
      const next=key&&key!==d.key&&d.paper.contains(el)&&editor.canWire(key)?el:null;
      let dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(next){
        // Stop at the destination boundary. Keep the block name readable.
        const box=(next.querySelector('rect')||next).getBoundingClientRect();
        dx=box.left+box.width/2-d.x;dy=box.top+box.height/2-d.y;
        const fraction=Math.max(0,1-1/Math.max(2*Math.abs(dx)/box.width,2*Math.abs(dy)/box.height));
        dx*=fraction;dy*=fraction;
      }
      d.line.style.width=Math.hypot(dx,dy)+'px';
      d.line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      if(next===d.destination)return;
      d.destination?.classList.remove('wire-destination');
      d.destination=next;next?.classList.add('wire-destination');
    }
    function endWire(d,cancel){
      d.line.remove();d.destination?.classList.remove('wire-destination');
      if(!cancel&&d.owner===owner&&d.paper.isConnected&&d.destination?.isConnected)
        editor.wireBetween(d.key,d.destination.dataset.archNode);
    }
    host.addEventListener('pointerdown',e=>{
      if(e.defaultPrevented||e.target.closest?.('.inline168'))return;
      const handle=e.target.closest?.('[data-wire-handle]');
      if(handle)return beginWire(e,handle);
      clearHandles();
      if(e.pointerType==='touch'&&e.target.closest?.('[data-group-picture]')){
        touches.set(e.pointerId,e);
        if(touches.size>1){
          if(drag?.kind==='wire')finish(true);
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
      if(!drag)hoverWires(e);
      if(drag?.kind==='wire'){if(drag.pointer===e.pointerId)previewWire(drag,e);return;}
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
      if(d.kind==='wire')return endWire(d,cancel);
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
      if(drag?.pointer===e.pointerId){
        if(drag.kind==='wire'&&e.type==='pointerup')previewWire(drag,e);
        finish(e.type==='pointercancel');
      }
    }
    host.addEventListener('pointerup',release);host.addEventListener('pointercancel',release);
    host.addEventListener('lostpointercapture',e=>{if(drag?.kind==='wire'&&drag.pointer===e.pointerId)finish(true);});
    
    host.addEventListener('keydown',e=>{
      if(!e.target.closest?.('.r141-architecture'))return;
      const bar=e.target.closest('.arch-find');
      if(bar){
        if(e.isComposing||e.keyCode===229)return;
        if(e.key==='Escape'||e.key==='Enter'&&e.target.tagName==='INPUT'){
          e.preventDefault();
          bar.querySelector('[data-find-step="'+(e.key==='Escape'?0:e.shiftKey?-1:1)+'"]').click();
        }
        return;
      }
      if(e.key==='Enter'&&e.target===q('[data-group-picture]')&&selection){e.preventDefault();showDetails();return;}
      if(['Enter',' '].includes(e.key)){
        const group=e.target.closest?.('[data-arch-enclosure]');
        if(group&&editor.canBox?.()){e.preventDefault();select({kind:'frame',key:group.dataset.archEnclosure});return;}
        const top=e.target.closest?.('[data-arch-top]'),frame=e.target.closest?.('[data-arch-frame]');
        if(top||frame){e.preventDefault();inspectTop(top?.dataset.archTop?.slice(4));return;}
        if(e.target.closest?.('[data-arch-edge]')){e.preventDefault();select({kind:'edge',key:e.target.closest('[data-arch-edge]').dataset.archEdge});return;}
      }
      if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
      if(e.key==='Enter'||e.key===' '){const el=e.target.closest?.('[data-arch-node],[data-arch-port],[data-arch-label]');if(el){e.preventDefault();memberQuery=chosenKey='';selection=el.hasAttribute('data-arch-port')?portSelection(el):el.hasAttribute('data-arch-label')?{kind:'edge',key:el.dataset.archLabel}:{kind:'node',key:el.dataset.archNode};paint();q('[data-group-picture]')?.focus({preventScroll:true});return;}}
      if(e.key==='Escape'){e.preventDefault();if(drag)finish(true);else if(q('.arch-find'))q('[data-find-step="0"]').click();else if(detailsOpen)closeDetails();else{selection=null;paint();}return;}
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
      detailsOpen=true;
      if(!node){
        pendingLocation={id,owner:book};
        return options.showArchitecture();
      }
      pendingLocation=null;editor.reset();
      select({kind:'node',key:node.key});
    }
    return {
      canCopy,tool:mode=>editor.tool?.(mode),currentTool:()=>editor.currentTool?.()||'s',
      arrange:()=>{if(!model)sync();action(mapMode()?'reset-layout':'arrange');},control:action,
      selectInstance:id=>{nextInstance=id||null;},
      dismissInspector(){if(q('.r141-details'))closeDetails();},
      placeAtPointer,placementAnchor:()=>selection?.kind==='node'&&!selection.quiet?selectedNode()?.instanceId:null,
      find,exportArchitecture,currentLayer:()=>flow()?layer:'',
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
