/* Group architecture editor. Layout transactions are separate from electrical edits. */
(function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone=value=>JSON.parse(JSON.stringify(value));
  const sideLabel={left:'左側',right:'右側',top:'上緣',bottom:'下緣'};
  function create(host,options){
    const D=root.WIUGroupDiagram;
    let scoped=null,owner='',model=null,picture=null,selection=null,camera=null,drag=null,legacyHidden=[];
    let checklist=()=>'',viewport=null,filterOpen=false,filterQuery='',suppressClick=false,mode='',focus='',returnScene=null,memberQuery='',chosenKey='',members=[];
    const project=()=>options.getProject();
    const state=()=>({...clone(project().workbook?.groupDiagram||{}),hiddenGroups:[...(project().workbook?.groupDiagram?.hiddenGroups||(owner===project().workbook.projectId?legacyHidden:[]))]});
    const hidden=()=>new Set(state().hiddenGroups);
    const q=selector=>host.querySelector(selector);
    const btn=(action,label,attrs='')=>'<button type="button" data-arch-action="'+action+'" '+attrs+'>'+label+'</button>';
    function sync(){
      if(owner!==project().workbook.projectId){owner=project().workbook.projectId;scoped=null;selection=null;camera=null;viewport=null;legacyHidden=[];filterOpen=false;filterQuery='';mode=focus=memberQuery=chosenKey='';returnScene=null;}
      const key=options.geometryKey?.();
      if(!model||key===undefined||model.geometryKey!==key){model=D.model(project(),options.getIndex());model.geometryKey=key;}
      if(focus&&!model.nodes.some(n=>n.key===focus))focus='';if(scoped&&![...scoped.keys].some(k=>model.edges.some(e=>e.key===k)))scoped=null;
      if(selection&&!mapMode()&&!((selection.kind==='node'?model.nodes:selection.kind==='port'?model.groups:model.edges)||[]).some(x=>x.key===selection.key))selection=null;
    }
    function mapMode(){return mode!=='groups';}
    function detailState(display){
      if(!scoped||mapMode())return display;
      display.bundleLayouts||={};
      return display.bundleLayouts[scoped.key]||={compactSpacing:1.35};
    }
    function preview(interactive=false){
      if(mapMode())return D.blockMap(model,hidden(),focus,interactive?selection:null,interactive,state());
      const display=state();
      if(scoped){
        const detail=detailState(display);
        detail.showWireLabels=display.showWireLabels;
        return D.draw(D.subset(model,scoped.keys),hidden(),detail,interactive?{interactive:true,selection}:{});
      }
      return D.draw(model,hidden(),display,interactive?{interactive:true,selection}:{});
    }
    function bundle(key){return picture?.scene?.edges.find(e=>e.key===key);}
    const memberKey=m=>JSON.stringify([m.net,m.from.key,m.to.key]);
    function selectedMember(){return members.find(m=>memberKey(m)===chosenKey)||members[0];}
    function pickMember(i){
      const m=members[i];if(!m)return;
      chosenKey=memberKey(m);
      for(const b of host.querySelectorAll('[data-arch-member]'))b.setAttribute('aria-pressed',String(Number(b.dataset.archMember)===i));
    }
    function select(item){selection=item;chosenKey=memberQuery='';paint();}
    function centerNode(){
      const n=selectedNode();if(!n)return;
      const el=q('[data-group-picture]'),s=Math.min(1.9,el.clientWidth/(n.width+168),el.clientHeight/(n.height+100));
      if(!s)return;camera={x:n.x+n.width/2-el.clientWidth/s/2,y:n.y+n.height/2-el.clientHeight/s/2,width:el.clientWidth/s,height:el.clientHeight/s};
      applyCamera();options.stash?.();
    }
    function changeMap(next,local=''){
      if(local&&!focus)returnScene={mode,camera,selection,memberQuery,chosenKey,scoped};
      if(next==='map')scoped=null;
      if(next==='back'&&returnScene){
        ({mode,camera,selection,memberQuery,chosenKey,scoped}=returnScene);returnScene=null;focus='';
      }else{
        mode=next;focus=local;camera=null;selection=null;memberQuery=chosenKey='';
        if(!local)returnScene=null;
      }
      filterOpen=false;
      const old=q('.r141-architecture');if(old){old.outerHTML=render();afterRender();options.stash?.();}
    }
    function selectedNode(){return picture?.scene?.nodes.find(n=>n.key===selection?.key);}
    function selectedEdge(){return bundle(selection?.key);}
    function selectedPort(){return picture?.scene?.ports.find(p=>p.key===selection?.key&&(!selection.contact||selection.contact===p.endpointKey));}
    function portSelection(el){return {kind:'port',key:el.dataset.archPort,contact:el.dataset.archContact};}
    function selectionMarkup(){
      const close=btn('clear','×','aria-label="取消架構圖選取"');
      if(selection?.kind==='node'){
        const n=selectedNode();if(!n)return '';
        const presets=mapMode()?['box','vertical','horizontal'].map((s,i)=>btn('shape-'+s,['一般','直立','水平'][i],'aria-pressed="'+(n.shape===s)+'"')).join(''):'';
        return '<strong>'+esc(n.name)+'</strong>'+presets+(selection.quiet?btn('details','查看連線'):'')+btn('zoom-node','放大')+btn('neighbors','只看相鄰實例')+btn('settings','實例設定')+close;
      }
      if(selection?.kind==='port'){
        const p=selectedPort();if(!p)return '';
        return '<strong>'+esc((p.instanceName||p.instance)+' / '+p.name)+'</strong><span>沿用介面上的位置與順序</span>'+close;
      }
      if(selection?.kind==='edge'||selection?.kind==='label'){
        const e=selectedEdge();if(!e)return '';
        return '<strong>'+esc(e.a.name===e.b.name?e.a.name:e.a.name+' / '+e.b.name)+'</strong>'+(mapMode()?btn('bundle','只展開這兩端')+'<span>可從右側跳到接線圖或接線表</span>':btn('reset-label','重設標籤位置'))+close;
      }
      return '<span>'+(mapMode()?'拖曳方塊移動, 拉右下角調大小 · 數字為 net 數 · 點連線或 Top 查訊號':picture.count?'滾輪縮放 · 拖曳方塊排列 · 點線查訊號或點方塊看相鄰實例':model.groups.length?'目前篩選沒有可見的連線. 請重設群組或勾選連線兩端.':'沒有可彙整的直接連線. 可至接線表查看未接腳與運算式.')+'</span>';
    }
    const endpoint=end=>[end?.instanceName,end?.group==='—'?'':end?.group,end?.pin||end?.port?.name].filter(Boolean).map(esc).join(' / ');
    const memberRow=(m,i)=>'<li data-arch-row><button type="button" data-arch-action="member" data-arch-member="'+i+'" aria-pressed="'+(memberKey(m)===chosenKey)+'"><strong>'+esc(m.net)+'</strong><span><b>Driver</b> '+endpoint(m.from)+'</span><span><b>Load</b> '+endpoint(m.to)+'</span></button></li>';
    function detailMarkup(){
      members=[];
      const close=btn('clear','×','aria-label="關閉介面詳情"');
      if(selection?.kind==='node'){
        if(selection.quiet)return '';
        const n=selectedNode();if(!n)return '';
        const es=picture.scene.edges.filter(e=>e.a.owner===n.key||e.b.owner===n.key);
        const items=es.map(e=>{
          const dest=e.a.owner===n.key?e.b:e.a;
          const arrow=e.forward&&e.reverse?'↔':(e.a.owner===n.key)===!!e.forward?'→':'←';
          return btn('issue',arrow+' '+esc(dest.instance)+(mapMode()?'':' / '+esc(dest.name))+'<small>'+e.nets.size+' nets</small>','data-key="'+esc(e.key)+'"');
        }).join('');
        return '<aside class="r141-details r149-adj" aria-label="實例連線"><header><strong>'+esc(n.name)+'</strong>'+close+'</header><p>'+esc(n.module)+'</p>'+ (items||'目前沒有可見的相鄰連線')+'</aside>';
      }
      let title='',caption='',choices='';
      if(selection?.kind==='port'){
        const port=selectedPort();if(!port)return '';
        const branches=picture.scene.edges.filter(e=>port.bundleKeys.includes(e.key));
        members=branches.flatMap(e=>e.members);title=esc(port.instanceName+' / '+port.name);caption='接至 '+branches.length+' 個介面';
      }else if(['edge','label'].includes(selection?.kind)){
        const e=selectedEdge();if(!e)return '';
        title=esc(e.a.instance)+(e.forward&&e.reverse?' ↔ ':e.forward?' → ':' ← ')+esc(e.b.instance);
        caption=mapMode()?e.groups.size+' 組介面':esc(e.a.name)+' / '+esc(e.b.name);
        members=e.members||[];
        if(mapMode()&&e.groups.size>1){
          const interfaces=model.edges.filter(g=>e.groups.has(g.key));
          choices='<select data-arch-interface aria-label="篩選介面"><option value="">全部介面</option>'+interfaces.map(g=>{
            const a=g.a.owner===e.a.owner?g.a:g.b,b=a===g.a?g.b:g.a;
            return '<option value="'+esc(g.key)+'">'+esc(a.name+' / '+b.name)+' · '+g.nets.size+' nets</option>';
          }).join('')+'</select>';
        }
      }else return '';
      if(!members.length)return '';
      if(!members.some(m=>memberKey(m)===chosenKey))chosenKey=memberKey(members[0]);
      return '<aside class="r141-details" aria-label="Group 介面詳情"><header><strong>'+title+'</strong>'+close+'</header><p>'+caption+' · '+new Set(members.map(m=>m.net)).size+' nets · '+members.length+' 組端點</p>'+choices+'<div class="r149-arch-jump">'+(members.length>4?'<input data-arch-query type="search" aria-label="搜尋介面訊號或接腳" placeholder="搜尋 net 或接腳" value="'+esc(memberQuery)+'">':'')+btn('pair','只看兩端')+btn('table','接線表')+'</div><ul>'+members.map(memberRow).join('')+'</ul></aside>';
    }
    function searchMembers(reset=false){
      const field=q('[data-arch-query]'),iface=q('[data-arch-interface]');if(!field&&!iface)return;
      const text=(field?.value||'').trim().toLowerCase();let first=-1;
      for(const [i,item] of [...host.querySelectorAll('[data-arch-row]')].entries()){
        item.hidden=!!text&&!item.textContent.toLowerCase().includes(text)||!!iface?.value&&members[i]?.interfaceKey!==iface.value;
        if(!item.hidden&&first<0)first=i;
      }
      if(reset&&first>=0)pickMember(first);
      for(const b of host.querySelectorAll('.r149-arch-jump button'))b.disabled=first<0;
    }
    function render(){
      sync();picture=preview(true);if(selection&&!selectedNode()&&!selectedEdge()&&!selectedPort())selection=null;const hiddenSet=hidden();
      const owners=new Map();for(const g of model.groups){if(!owners.has(g.owner))owners.set(g.owner,[]);owners.get(g.owner).push(g);}
      checklist=()=>[...owners.values()].map(gs=>'<fieldset><legend>'+esc(gs[0].instance)+'</legend>'+(gs[0].owner!=='["top"]'?btn('neighbors','只看相鄰實例','data-owner="'+esc(gs[0].owner)+'"'):'')+gs.map(g=>'<label><input type="checkbox" data-arch-visible="'+esc(g.key)+'" '+(hiddenSet.has(g.key)||hiddenSet.has(g.legacyKey)?'':'checked')+'>'+esc(g.name+(gs.filter(other=>other.name===g.name).length>1?' · '+sideLabel[g.side]:''))+'</label>').join('')+'</fieldset>').join('');const filter=model.groups.length?'<details class="r141-filter" '+(filterOpen?'open':'')+'><summary>顯示的 Group</summary><div class="r141-filter-content"><div class="r141-filter-tools"><input type="search" data-arch-search aria-label="搜尋 instance 或 group" placeholder="搜尋 instance / group" value="'+esc(filterQuery)+'">'+btn('all','勾選')+btn('none','取消勾選')+btn('reset-groups','重設全部 '+model.groups.length+' 項')+'</div><div class="r141-choices">'+(filterOpen?checklist():'')+'</div><small>連線兩端的 Group 都勾選才顯示. 未分組訊號依實例與接腳側別彙整.</small></div></details>':'';
      return '<section class="r141-architecture" aria-label="架構圖"><div class="r141-toolbar">'+(options.navigation?.()||'')+'<button type="button" data-action="system-view" title="系統分區、階層與 RTL 追蹤">系統與階層</button>'+filter+(focus?btn('back','返回全部實例'):btn('toggle-map',mapMode()?'展開全部介面':'回到總覽'))+'<span class="r141-count">'+picture.count+(mapMode()?' 組連線':' 組介面')+'</span>'+(mapMode()?btn('reset-layout','自動排列','title="重設架構圖位置和尺寸, 可復原"'):btn('arrange',scoped?'重設兩端排版':'整理排版','title="整理介面排版, 可一次復原"')+btn('wire-labels','線上名稱','aria-pressed="'+!!state().showWireLabels+'" title="Group 名稱已顯示在接點旁, 可額外顯示線上名稱"'))+btn('fit','符合畫面')+btn('actual','1:1','title="以 100% 顯示架構圖" aria-label="以 100% 顯示架構圖"')+btn('out','−','aria-label="縮小架構圖"')+'<output class="r142-zoom" data-arch-zoom aria-label="架構圖縮放比例">—</output>'+btn('in','＋','aria-label="放大架構圖"')+'<span class="r141-toolbar-divider"></span>'+btn('svg','SVG',!picture.count?'disabled':'')+btn('png','PNG',!picture.count?'disabled':'')+'</div><div class="r141-selection" data-arch-selection>'+selectionMarkup()+'</div><div class="r141-workspace" data-arch-workspace><div class="r141-picture" data-group-picture tabindex="0" aria-label="架構畫布, 滾輪縮放, 拖曳空白平移, 選取方塊後可用方向鍵移動">'+pictureMarkup()+'</div>'+detailMarkup()+'</div></section>';
    }
    function pictureMarkup(){return picture.svg||'<p class="r141-empty">'+(model.groups.length?'目前勾選的 Group 之間沒有連線. 請勾選連線兩端的 Group.':'尚無可顯示的 Group 連線. 請先在模組介面中為已接線的 pin 指定 Group.')+'</p>';}
    function applyCamera(){
      const svg=q('[data-group-picture] svg');if(!svg)return;
      const canvasSize=q('[data-group-picture]');
      if(viewport&&canvasSize?.clientWidth&&canvasSize?.clientHeight){camera={x:viewport.x-canvasSize.clientWidth/viewport.scale/2,y:viewport.y-canvasSize.clientHeight/viewport.scale/2,width:canvasSize.clientWidth/viewport.scale,height:canvasSize.clientHeight/viewport.scale};viewport=null;}
      const v=camera||picture.scene?.viewBox||{x:0,y:0,width:picture.width,height:picture.height};
      svg.setAttribute('viewBox',[v.x,v.y,v.width,v.height].join(' '));svg.setAttribute('width','100%');svg.setAttribute('height','100%');
      const canvas=q('[data-group-picture]'),output=q('[data-arch-zoom]');
      if(canvas.clientWidth&&canvas.clientHeight){
        const scale=Math.min(canvas.clientWidth/v.width,canvas.clientHeight/v.height);
        svg.style?.setProperty('--arch-pixel',1/scale+'px');
        const labelScale=Math.round(scale*1000);
        if(svg.dataset.zoomLevel!==String(labelScale)){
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
            title.textContent=D.shortLabel(n.name,n.width*scale*(14/cap),i);
            const pixels=n.width*scale-7,ctx=captionMeasure;ctx.font='700 '+cap+'px Arial';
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
      for(const [k,t] of [['all','勾選'],['none','取消勾選']]){
        const b=q('[data-arch-action="'+k+'"]');if(b){b.textContent=t+(query?'搜尋結果 ':'全部 ')+count+' 項';b.disabled=!count;}
      }
    }
    function warningMarkup(){
      const warnings=picture?.scene?.warnings||[];if(!warnings.length)return '';
      const ids=[...new Set(warnings.flatMap(w=>w.key?[w.key]:w.keys||[]))];
      if(mapMode())return '<details class="r141-warning"><summary>'+warnings.length+' 處需調整方塊間距</summary><p>請拉開下列方塊或選擇自動排列. 無法避開方塊的線仍可從相鄰清單查看.</p><ul>'+warnings.map(w=>{const e=bundle(w.key);return '<li>'+esc(w.message||[e?.a.instance,e?.b.instance].join(' / '))+'</li>';}).join('')+'</ul></details>';
      const namedEdges=new Map(picture.scene.edges.map(e=>[e.key,e]));const items=ids.map(key=>{const e=namedEdges.get(key);return e?'<li>'+btn('issue',esc(e.a.instance+' / '+e.a.name+' → '+e.b.instance+' / '+e.b.name),'data-key="'+esc(key)+'"')+'</li>':'';}).join('');
      return '<details class="r141-warning"><summary>'+warnings.length+' 處圖面間距或標籤待調整 · 展開查看</summary><p>保留詳細圖的群組側別與順序, 尺寸與距離已收緊. 可拖曳方塊, 或使用「整理排版」預覽調整. 無安全路徑的介面不畫穿過方塊的假線.</p><ul>'+items+'</ul></details>';
    }
    function afterRender(){applyCamera();filterChoices();searchMembers();q('.r141-warning')?.remove();q('.r141-toolbar')?.insertAdjacentHTML('beforeend',warningMarkup());}
    function paint(){
      if(!q('[data-group-picture]'))return;
      picture=preview(true);const canvas=q('[data-group-picture]');canvas.innerHTML=pictureMarkup();
      q('[data-arch-selection]').innerHTML=selectionMarkup();
      q('.r141-details')?.remove();q('[data-arch-workspace]').insertAdjacentHTML('beforeend',detailMarkup());
      afterRender();
    }
    function transaction(next,label){options.commit(next,label);}
    function positionedState(){return state();}
    function editNode(patch,label){const n=selectedNode();if(!n)return;moveNode(n,patch,label);}
    function moveNode(node,patch,label){
      const next=state();
      if(mapMode()){
        if(patch.x!==undefined)patch.x=Math.max(48,patch.x);
        if(patch.y!==undefined)patch.y=Math.max(68,patch.y);
        D.setLayout(next,node.key,patch);
      }else{
        const layer=detailState(next);layer.compactNodes||={};layer.compactNodes[node.key]={x:patch.x,y:patch.y};
      }
      transaction(next,label);
    }
    function filterSet(keys){const next=picture?.scene?.nodes?.length?positionedState():state();next.hiddenGroups=[...keys];transaction(next,'顯示的 Group');}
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
      const out=preview();if(!out.count)return;const name=options.filename()+(mapMode()?'-architecture.':'-groups.')+format;
      if(format==='svg')return options.download(name,out.svg,'image/svg+xml;charset=utf-8');
      const url=URL.createObjectURL(new Blob([out.svg],{type:'image/svg+xml;charset=utf-8'}));
      try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(2,8192/out.width,8192/out.height,Math.sqrt(16000000/(out.width*out.height))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(out.width*scale));canvas.height=Math.max(1,Math.ceil(out.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG 編碼失敗');options.download(name,new Uint8Array(await blob.arrayBuffer()),'image/png');}catch(error){options.toast?.('無法產生 PNG, 可改下載 SVG. '+error.message);}finally{URL.revokeObjectURL(url);}
    }
    function action(name,button){
      if(name==='bundle'){
        const e=selectedEdge();if(!e?.groups)return;
        const key=q('[data-arch-interface]')?.value;
        returnScene=null;
        scoped={key:e.key,keys:key?new Set([key]):new Set(e.groups)};return changeMap('groups');
      }
      if(name==='details'){select({kind:'node',key:selection.key});return;}
      if(name==='reset-layout'){const next=state();delete next.architecture;camera=null;transaction(next,'自動排列架構圖');return;}
      if(name.startsWith('shape-')){editNode({shape:name.slice(6)},'架構圖方塊形狀');return;}
      if(name==='issue')return select({kind:'edge',key:button.dataset.key});
      if(name==='zoom-node')return centerNode();
      if(name==='neighbors')return changeMap('map',button.dataset.owner||selection?.key);
      if(name==='back')return changeMap('back');
      if(name==='toggle-map')return changeMap(mapMode()?'groups':'map');
      if(name==='member')return pickMember(Number(button.dataset.archMember));
      if(name==='pair'||name==='table'){const m=selectedMember();if(m)options.navigate(m,name);return;}
      if(name==='clear'){selection=null;paint();return;}
      if(name==='wire-labels'){const next=state();next.showWireLabels=!next.showWireLabels;transaction(next,'線上 Group 名稱');return;}
      if(name==='fit'){camera=null;applyCamera();options.stash?.();return;}
      if(name==='arrange'&&scoped){
        const next=state();if(next.bundleLayouts)delete next.bundleLayouts[scoped.key];camera=null;
        transaction(next,'重設兩端排版');return;
      }
      if(name==='arrange'){options.arrange?.()?.catch(error=>options.toast?.('無法完成間距預覽: '+error.message));return;}
      if(name==='settings'){const n=selectedNode();if(n)options.settings?.(n.instanceId);return;}
      if(name==='actual'){const el=q('[data-group-picture]'),v=picture.scene.viewBox;camera={x:v.x+v.width/2-el.clientWidth/2,y:v.y+v.height/2-el.clientHeight/2,width:el.clientWidth,height:el.clientHeight};applyCamera();options.stash?.();return;}
      if(name==='in'||name==='out'){zoom(name==='in'?.8:1.25);return;}
      if(name==='svg'||name==='png')return exportPicture(name);
      if(name==='reset-groups'){filterQuery='';filterSet([]);return;}
      if(name==='all'||name==='none'){
        const current=hidden(),keys=new Set(model.groups.filter(g=>current.has(g.key)||current.has(g.legacyKey)).map(g=>g.key));
        for(const el of host.querySelectorAll('.r141-choices label:not([hidden]) [data-arch-visible]'))name==='all'?keys.delete(el.dataset.archVisible):keys.add(el.dataset.archVisible);
        filterSet(keys);return;
      }
      if(name==='reset-label'){const next=state();const layer=detailState(next);if(layer.labels?.[selection.key]){delete layer.labels[selection.key];transaction(next,'重設 Group 標籤位置');}}
    }
    host.addEventListener('click',e=>{
      const b=e.target.closest?.('[data-arch-action]');if(b){e.preventDefault();action(b.dataset.archAction,b);return;}
      if(suppressClick){suppressClick=false;return;}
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
      else selection={kind:'node',key:el.dataset.archNode};paint();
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
    host.addEventListener('change',e=>{const el=e.target;if(el.hasAttribute?.('data-arch-interface')){searchMembers(true);return;}if(el.hasAttribute?.('data-arch-visible')){const keys=hidden();el.checked?keys.delete(el.dataset.archVisible):keys.add(el.dataset.archVisible);const g=model.groups.find(g=>g.key===el.dataset.archVisible);if(g)keys.delete(g.legacyKey);filterSet(keys);}});
    function point(e,inverse){return new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);}
    host.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.target.closest?.('[data-group-picture]'))return;
      const svg=q('[data-group-picture] svg');if(!svg)return;
      const resize=e.target.closest('[data-arch-resize]'),label=e.target.closest('[data-arch-label]'),node=e.target.closest('[data-arch-node]');
      if(e.target.closest('[data-arch-port],[data-arch-junction]')||mapMode()&&e.target.closest('[data-arch-edge]')||(!label&&!node&&e.target.closest('[data-arch-edge]')))return;
      const kind=resize?'resize':label?'label':node?'node':'pan',key=resize?.dataset.archResize||label?.dataset.archLabel||node?.dataset.archNode;
      const inverse=svg.getScreenCTM()?.inverse();if(!inverse)return;
      const start=point(e,inverse),v=svg.viewBox.baseVal;
      const item=kind==='label'?picture.scene.edges.find(x=>x.key===key)?.label:picture.scene.nodes.find(x=>x.key===key);
      drag={kind,key,start,inverse,item:item&&{...item},view:{x:v.x,y:v.y,width:v.width,height:v.height},moved:false,pointer:e.pointerId,drawer:!!q('.r141-details'),owner:project().workbook.projectId};
      // Keep the canvas dimensions stable during the gesture. Opening the
      // endpoint drawer on pointerdown would change the drag coordinate scale.
      if(kind!=='pan')selection={kind:kind==='label'?'edge':'node',key};
      q('[data-group-picture]')?.focus({preventScroll:true});
      host.setPointerCapture(e.pointerId);e.preventDefault();
    });
    host.addEventListener('pointermove',e=>{
      if(!drag||drag.pointer!==e.pointerId)return;const p=point(e,drag.inverse),dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(!drag.moved&&Math.hypot(dx,dy)<3)return;drag.moved=true;drag.dx=dx;drag.dy=dy;
      if(drag.kind==='pan'){camera={...drag.view,x:drag.view.x-dx,y:drag.view.y-dy};applyCamera();return;}
      // A light ghost keeps large diagrams responsive; routing runs once on release.
      const svg=q('[data-group-picture] svg');let ghost=svg.querySelector('[data-arch-ghost]');
      if(!ghost){ghost=document.createElementNS('http://www.w3.org/2000/svg',drag.kind==='label'?'text':'rect');ghost.setAttribute('data-arch-ghost','');ghost.setAttribute('pointer-events','none');ghost.setAttribute('fill',drag.kind==='label'?'#176d70':'#dff3f1');ghost.setAttribute('fill-opacity','.8');ghost.setAttribute('stroke','#176d70');ghost.setAttribute('stroke-dasharray','6 4');ghost.setAttribute('stroke-width','2');svg.append(ghost);}
      const i=drag.item;if(!i)return;
      ghost.setAttribute('x',i.x+(drag.kind==='resize'?0:dx));ghost.setAttribute('y',i.y+(drag.kind==='resize'?0:dy));
      if(drag.kind==='label'){ghost.textContent=i.text;ghost.setAttribute('font-size','15');ghost.setAttribute('stroke','none');ghost.setAttribute('text-anchor','middle');}
      else{ghost.setAttribute('width',Math.max(i.minWidth||120,i.width+(drag.kind==='resize'?dx:0)));ghost.setAttribute('height',Math.max(i.minHeight||60,i.height+(drag.kind==='resize'?dy:0)));}
    });
    function finish(cancel=false){
      const d=drag;if(!d)return;drag=null;try{host.releasePointerCapture(d.pointer);}catch{}
      if(!d.moved){if(d.kind!=='pan'&&!cancel)paint();return;}
      suppressClick=true;setTimeout(()=>suppressClick=false,0);
      if(cancel||owner!==d.owner){camera=d.view;paint();return;}
      if(d.kind==='pan'){options.stash?.();return;}
      const next=positionedState(),dx=d.dx||0,dy=d.dy||0;
      if(mapMode()&&!d.drawer&&selection?.kind==='node')selection.quiet=true;
      if(d.kind==='label'){const layer=detailState(next);layer.labels||={};layer.labels[d.key]={x:Math.round(d.item.x+dx),y:Math.round(d.item.y+dy)};transaction(next,'移動 Group 標籤');}
      else if(d.kind==='resize')moveNode(d.item,{x:d.item.x,y:d.item.y,width:Math.max(d.item.minWidth,d.item.width+dx),height:Math.max(d.item.minHeight,d.item.height+dy)},'調整架構圖尺寸');
      else moveNode(d.item,{x:Math.round(d.item.x+dx),y:Math.round(d.item.y+dy)},'移動架構圖方塊');
    }
    host.addEventListener('pointerup',()=>finish());host.addEventListener('pointercancel',()=>finish(true));
    host.addEventListener('keydown',e=>{
      if(!e.target.closest?.('.r141-architecture'))return;if(['Enter',' '].includes(e.key)&&e.target.closest?.('[data-arch-edge]')){e.preventDefault();select({kind:'edge',key:e.target.closest('[data-arch-edge]').dataset.archEdge});return;}
      if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
      if(e.key==='Enter'||e.key===' '){const el=e.target.closest?.('[data-arch-node],[data-arch-port],[data-arch-label]');if(el){e.preventDefault();selection=el.hasAttribute('data-arch-port')?portSelection(el):el.hasAttribute('data-arch-label')?{kind:'edge',key:el.dataset.archLabel}:{kind:'node',key:el.dataset.archNode};paint();q('[data-group-picture]')?.focus({preventScroll:true});return;}}
      if(e.key==='Escape'){e.preventDefault();if(drag)finish(true);else{selection=null;paint();}return;}
      if(selection?.kind==='node'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const n=selectedNode(),step=e.shiftKey?20:5;editNode({x:n.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),y:n.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)},'移動架構方塊');q('[data-group-picture]')?.focus({preventScroll:true});}
    });
    return {render,afterRender,exportPicture,renamed(old,value){
        if(!chosenKey)return;
        const chosen=JSON.parse(chosenKey);
        if(chosen[0]!==old)return;
        chosen[0]=value;chosenKey=JSON.stringify(chosen);
        if(memberQuery&&!value.toLowerCase().includes(memberQuery.trim().toLowerCase()))memberQuery=value;
      },member:()=>q('[data-arch-action="pair"]')?.disabled?null:selectedMember(),selectedInstance:()=>selectedNode()?.instanceId,setViewport:v=>{viewport=v;},getViewport:()=>{const el=q('[data-group-picture]'),v=camera||picture?.scene?.viewBox;if(!el||!v)return null;return {x:v.x+v.width/2,y:v.y+v.height/2,scale:Math.min(el.clientWidth/v.width,el.clientHeight/v.height)};},selectAll:all=>filterSet(all?[]:model.groups.map(g=>g.key)),getHidden:()=>[...hidden()],getCamera:()=>mapMode()&&!focus&&camera?{...camera}:null,restore:(groups,view)=>{scoped=null;owner=project().workbook.projectId;mode=focus=memberQuery=chosenKey='';members=[];returnScene=null;legacyHidden=Array.isArray(groups)?groups:[];camera=view&&['x','y','width','height'].every(k=>Number.isFinite(view[k]))&&view.width>0&&view.height>0?{...view}:null;selection=null;},getSelection:()=>selection&&{...selection}};
  }
  const api={create};root.WIUGroupDiagramUI=api;if(typeof module==='object')module.exports=api;
})(globalThis);
