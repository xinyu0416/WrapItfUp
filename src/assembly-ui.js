(function () {
  'use strict';
  const C=window.WIUCore, P=window.WIUParser, A=window.WIUActions, L=window.WIULearning, D=window.WIUDefines, E=window.WIUExperience, K=window.WIUCompany;
  let defineUI, flowUI;

  const H=window.WIUHierarchy,HU=window.WIUHierarchyUI;
  let hRoot=null,hPath=[],hViews=new Map(),hPending=false;
  const whole=()=>hRoot||project;
  const hKey=path=>JSON.stringify(path);
  function hCamera(){
    return {tab:currentView==='assembly'&&['groupGraph','system','graph','connections','nets','assigns','ports'].includes(tab)?tab:'graph',
      graphZoom:graphReadablePending?null:graphZoom,graphPan:{...graphPan},filter,instanceFilter,onlyUnbound,
      selected:[...selected],connectionView,portTable:window.WIUPortTableUI.snapshot(),
      object:graphObject?.kind==='instance'?graphObject.id:null};
  }
  function hWorkspace(){
    if(!whole().hierarchy)return {};
    return {scopePath:hPath,scopeViews:[...hViews].filter(([k])=>k!==hKey(hPath)).concat([[hKey(hPath),hCamera()]])};
  }
  function hRestore(ws){
    const p=whole();hRoot=null;hPath=[];project=p;graphNeedsPrepare=true;graphObject=null;
    hViews=new Map(Array.isArray(ws.scopeViews)?ws.scopeViews.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[1]&&typeof x[1]==='object'):[]);
    if(p.hierarchy&&Array.isArray(ws.scopePath)&&ws.scopePath.length){
      try{project=H.view(p,ws.scopePath);hPath=ws.scopePath.slice();hRoot=p;}
      catch{toast('儲存的路徑已失效，回到根層。');}
    }
  }
  function hMove(path,destination){
    if(!destination&&path.length<hPath.length){
      const savedTab=hViews.get(hKey(path))?.tab;
      if(['groupGraph','system','graph','connections','nets','assigns','ports'].includes(savedTab))destination=savedTab;
    }
    if(!destination&&(tab==='system'||tab==='groupGraph'))destination=tab;
    if(hPending)return;
    if(!finishEdit())return;
    document.activeElement?.blur();window.WIUBridge?.finish();saveState();
    if(pendingField||hPending){toast('請先完成目前修改。');return;}
    const root=whole(),next=H.view(root,path);
    hViews.set(hKey(hPath),hCamera());
    const ws=hViews.get(hKey(path))||{};
    pauseGraph('navigation');graphJob=null;graphNeedsPrepare=true;graphStart='';graphConnectMode=false;
    graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();graphPinSelection.clear();
    graphObject=null;graphTableOrigin=null;graphPinHint='';graphQuickConnect=false;graphGroupPanel=false;
    previousGraphView=null;lastPanel='';focusedPin='';activeModule='top';lastDesignModule='top';
    connectionScope=null;issueQueueOpen=false;issueQueue.hidden=true;rtlOpen=false;
    hRoot=path.length?root:null;hPath=path.slice();project=next;
    graphPan={x:Number(ws.graphPan?.x)||0,y:Number(ws.graphPan?.y)||0};
    graphReadablePending=graphViewportAuto=!Number.isFinite(ws.graphZoom);
    graphZoom=graphReadablePending?1:ws.graphZoom;
    graphFocus=false;graphArtwork=false;
    tab=destination||(['groupGraph','system','graph','connections','nets','assigns','ports'].includes(ws.tab)?ws.tab:'graph');
    lastDesignTab=tab;filter=String(ws.filter||'');instanceFilter=String(ws.instanceFilter||'');
    onlyUnbound=!!ws.onlyUnbound;selected=new Set(Array.isArray(ws.selected)?ws.selected:[]);
    connectionView=['multi','cards'].includes(ws.connectionView)?ws.connectionView:'table';
    window.WIUPortTableUI.restore(ws.portTable,project.workbook.projectId);
    if(ws.object&&project.instances.some(i=>i.id===ws.object))graphObject={kind:'instance',id:ws.object,projectId:project.workbook.projectId};
    if(dialog.open)dialog.close();
    view('assembly');render();stash();
  }
  function hRecord(before,after,label){
    past.push({scope:'project',label,at:new Date().toISOString(),patch:window.WIUHistory.changes(before,after)});
    if(past.length>100)past.shift();future=[];
  }
  function hEnter(id){
    if(hPending)return;
    document.activeElement?.blur();window.WIUBridge?.finish();saveState();
    if(hPending||pendingField)return;
    const path=hPath.concat(id),root=whole(),{m,scope,names}=H.resolve(root,path);
    if(scope){hMove(path);return;}
    const real=H.external(m);
    const paths=real&&hPath.length?H.uses(root,H.resolve(root,hPath).m.id).map(x=>({names:x.names.concat(names.at(-1))})):
      real?[{names}]:H.uses(root,m.id);
    const prompt=real?'<p>這是匯入的 RTL。原始碼維持唯讀。建立新的空白結構模組只複製接腳與參數，原行為不會移入。以下方塊會改用新模組。</p><label>新模組名稱<input id="h-copy-name" value="'+esc(m.name+'_struct')+'"></label>':
      '<p>沿用 '+m.ports.length+' 個邊界接腳建立空白子圖。所有引用這份定義的方塊會共用內部設計。關閉即可保持黑盒。</p>';
    openDialog(esc(m.name)+' · 建立子圖',prompt+HU.pathList(paths),real?'建立副本並改綁':'沿用接腳建立',()=>{
      const next=H.create(root,path,$('#h-copy-name',dialog)?.value.trim());
      hRecord(root,next,'建立子圖 '+m.name);
      if(tab==='graph')past.at(-1).parentCamera={pan:{...graphPan},zoom:graphZoom};
      if(hRoot){hRoot=next;project=H.view(next,hPath);}else project=next;
      dialog.close();hMove(path,'graph');
    });
  }
  let reportOwner,reportCache;
  function hReport(){
    if(reportOwner!==whole()){reportCache=H.report(whole());reportOwner=whole();}
    return reportCache;
  }
  function hReview(){
    if(hPending)return;
    document.activeElement?.blur();saveState();
    if(hPending||pendingField){toast('請先完成目前欄位。');return;}
    const p=whole(),r=hReport(),bad=r.problems.some(x=>x.severity==='error');
    openDialog('階層檢查與匯出',HU.summary(p,r),bad?'':'下載完整 RTL ZIP',()=>{
      if(p!==whole())throw Error('工程已變更，請重新檢查。');
      const files=H.files(p);
      download(p.top+'-rtl.zip',window.WIUBundle.zip(files),'application/zip');dialog.close();
    });
  }
  function showTrace(name){
    if(!name||hPending||pendingField)return;
    const T=window.WIUTracePath,base=whole();
    try{
      const ui=T.panel(T.trace(base,hPath,name),hPath);
      openDialog('跨層追線 · '+esc(name),ui.html);
      for(const button of dialog.querySelectorAll('button[data-tn]')){
        const d=ui.buttons[Number(button.dataset.tn)];
        button.onclick=()=>safe(()=>{
          if(base!==whole()){dialog.close();toast('工程已更新, 請重新追線.');return;}
          dialog.close();
          hMove(d.path,d.instance?'connections':'graph');
          if(hKey(hPath)!==hKey(d.path))return;
          if(d.instance){
            resetFilters();connectionView='table';instanceFilter=d.instance;filter=d.pin;
            goToConnection=d.instance+'::'+d.pin;render();
          }else{
            selectGraphNet(d.net);applyGraphNetFocus();
          }
        });
      }
    }catch(error){openDialog('無法完成追線','<p>'+esc(error.message)+'</p>');}
  }
  function hLocation(b){
    const path=JSON.parse(b.dataset.path),ref=JSON.parse(b.dataset.ref);
    const target=ref.type==='connection'||ref.type==='instance'?'connections':ref.type==='assign'?'assigns':ref.type==='net'?'nets':'graph';
    dialog.close();hMove(path,target);
    if(target==='connections'){
      const c=project.connections.find(c=>c.id===ref.id);
      resetFilters();instanceFilter=c?.instance||ref.id;filter=c?.port||ref.port||'';connectionView='table';goToConnection=filter?instanceFilter+'::'+filter:'';render();
    }else if(target==='nets'&&project.nets.find(n=>n.id===ref.id)?.direction!=='wire')go('ports');
  }
  function hApplyHistory(next){
    const p=W.normalize(next);
    H.assertTree(p);
    if(hRoot){
      while(hPath.length){
        try{project=H.view(p,hPath);hRoot=p;return;}catch{hPath=hPath.slice(0,-1);}
      }
      hRoot=null;graphObject=null;graphNeedsPrepare=true;tab='graph';activeModule='top';view('assembly');
    }
    project=p;
  }
  function hCommit(previous,next,msg,opts){
    const before=hRoot,updated=H.put(before,hPath,next);
    const electrical=x=>JSON.stringify([x.instances,x.nets,x.connections,x.assigns,x.parameters]);
    const paths=H.uses(before,H.resolve(before,hPath).m.id);
    const apply=()=>{
      if(hRoot!==before)throw Error('工程已變更，請重新操作。');
      hRecord(before,updated,opts?.label||'修改 '+next.top);
      project=next;hRoot=updated;stash();
    };
    if(paths.length>1&&electrical(previous)!==electrical(next)){
      project=previous;
      const errors=H.report(updated).problems.filter(x=>x.severity==='error');
      const markup=HU.impact(previous,next,paths,errors);
      hPending=true;
      // Source actions may own a modal until the current event finishes.
      queueMicrotask(()=>safe(()=>{
        let accepted=false;
        openDialog('共用定義 · '+paths.length+' 條路徑',markup,'套用到 '+paths.length+' 條路徑',()=>{
          apply();accepted=true;hPending=false;dialog.close();render();refreshSheet();
          toast('已更新 '+paths.length+' 條路徑，可一次復原。');
        });
        const onClose=()=>{
          if(dialog.open)return;
          dialog.removeEventListener('close',onClose);
          if(!accepted){hPending=false;render();refreshSheet();toast('已取消，保留原接線。');}
        };
        dialog.addEventListener('close',onClose);
      }));
      return;
    }
    apply();
    if(!opts?.deferRender){if(quietEdit)refreshMeta();else render();}
    if(msg)toast(msg);
  }

  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid=()=> 'a_'+Math.random().toString(36).slice(2,11);
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  let project=C.newProject(), tab='groupGraph', selected=new Set(), filter='', onlyUnbound=false, instanceFilter='', exportTab='verilog';
  let connectionView='table', focusedPin='', lessonTask='', helpQuery='', lastPanel='', priorWorkTab='setup', rtlOpen=false;
  let past=[],future=[],saved='', draft=null, saveTimer, toastTimer, modalAction=null, currentView='assembly', quietEdit=false;
  let dialogOpener=null, searchTimer, downloadState={},topEditBefore=null,exportSnapshot='',focusTaskAfterClose=false;
  const saveRecords=new Map(),fieldDrafts=new Map();let pendingField=null,issueQueueOpen=false,issueQueueKey='',issueQueueIndex=0;
  const HF=window.WIUHistoryFlow,R119=window.WIUWorkflowR119;
  const intakeDrafts=new Map();let railQuery='',railUsage='all',checkScope='top',lastHistoryEffect=null;
  const UX=window.WIUInteractionR124;
  let railDisclosures={},railOwner='',railScroll=0,nameRefreshPending=false,namePointer=false;
  const VERSION=window.WIURelease.label;
  const key='WrapItfUp-public-user-draft';
  const switchbar=document.createElement('nav'); switchbar.className='a-switch'; switchbar.setAttribute('aria-label','WrapItfUp 工作區');
  document.body.append(switchbar);
  const shell=document.createElement('section'); shell.className='a-shell fg-shell';shell.setAttribute('aria-label','Top 組裝工作區');document.body.append(shell);
  const dialog=document.createElement('dialog');dialog.className='a-dialog';dialog.id='a-dialog';document.body.append(dialog);
  const issueQueue=document.createElement('aside');issueQueue.className='r118-issue-queue';issueQueue.hidden=true;issueQueue.setAttribute('aria-label','Top 接線問題清單');document.body.append(issueQueue);
  const toastEl=document.createElement('div');toastEl.className='a-toast';toastEl.hidden=true;toastEl.setAttribute('role','status');document.body.append(toastEl);
  const fileInput=document.createElement('input');fileInput.type='file';fileInput.hidden=true;document.body.append(fileInput);let fileMode='project';
  const shelf=window.WIUDraftShelf.create(key);
  saved=JSON.stringify(whole());
  // v64: one project, module sheets and isolated practice sessions.
  const W=window.WIUWorkbook,V=window.WIUWorkbookView;
  let activeModule='top',sessionKind='user',practiceReturn=null,graphStart='',diagramGuard=false,tourStep=-1,tourReturn=null;
  const rail=document.createElement('aside');rail.className='wb-rail';rail.setAttribute('aria-label','專案模組頁');document.body.append(rail);
  const diagramBar=document.createElement('div');diagramBar.className='r107-module-scope';diagramBar.hidden=true;
  const nativeToolbar=document.querySelector('.app .desk-switchbar');if(nativeToolbar?.before)nativeToolbar.before(diagramBar);else document.body.append(diagramBar);
  const lockedStructure=()=>currentView==='diagram'&&!!W.portEditStatus(project,W.moduleOf(project,activeModule)).reason;
  const coach=document.createElement('aside');coach.className='wb-tour';coach.hidden=true;document.body.append(coach);
  const practiceCoach=document.createElement('aside');practiceCoach.className='wb-practice-coach';practiceCoach.hidden=true;document.body.append(practiceCoach);
  const exampleStrip=document.createElement('aside');
  exampleStrip.className='example-strip';exampleStrip.hidden=true;document.body.append(exampleStrip);
  let graphNeedsPrepare=true,lastInterfaceImpact=null;
  const graphRunner=window.WIUGraphBackground.createRunner();
  const drawingRunner=window.WIUGraphBackground.createRunner({timeout:30000});
  let graphJob=null,drawingBusy=false,viewportFrame=null;
  function graphProgress(progress){
    if(!graphJob)return;graphJob.message=progress.phase+(progress.total?' · '+progress.done+' / '+progress.total:progress.done?' · '+progress.done+' 條':'');
    const el=$('[data-graph-background-message]',shell);if(el)el.textContent=graphJob.message;
  }
  function pauseGraph(reason='user'){if(graphJob?.status==='running'){graphJob.reason=reason;graphJob.status='paused';graphJob.message='走線已暫停';}graphRunner.cancel();}
  function backgroundScene(){
    const S=window.WIUTopScene,key=S.sceneKey(project);
    const B=window.WIUGraphBackground;
    let scene=S.peek(project);
    if((!scene||scene.previewOnly)&&B.canDrawNow(project)){
      scene=B.drawNow(project,S);
      graphNeedsPrepare=false;
    }
    if(!scene)scene=S.create(project,{fast:true});
    // Undo can return to cached geometry before a worker finishes. Invalidate
    // both the runner AND its token so Redo can start a fresh job for that key.
    if(!scene.previewOnly){
      graphJob=null;graphRunner.cancel();return scene;
    }
    const same=graphJob?.key===key;
    const paused=same&&graphJob.status==='paused'&&graphJob.reason!=='navigation';
    const live=same&&graphJob.status==='running'&&graphRunner.running;
    if(!paused&&!live){
      graphRunner.cancel();const job=graphJob={key,status:'running',message:'正在整理接線'};
      graphRunner.run({kind:'route',project,options:{prepare:graphNeedsPrepare}},graphProgress).then(result=>{
        if(graphJob!==job||job.status!=='running'||S.sceneKey(project)!==key)return;
        // Derived geometry stays outside the undoable document. Save/export
        // attach a snapshot to a copy, so late results cannot break Undo.
        S.prime(project,result.scene);graphNeedsPrepare=false;graphJob=null;stash();
        if(currentView==='assembly'&&tab==='graph')render();
      }).catch(error=>{
        if(graphJob!==job||job.status==='paused'||error.code==='CANCELLED')return;
        job.status='paused';job.message=error.message+'（請按繼續整理重試）';
        if(currentView==='assembly'&&tab==='graph')render();
      });
    }
    return scene;
  }
  function graphWindow(scene,padding=180){
    const count=Object.keys(scene.points).length;
    if(count<240)return null;
    const sc=$('.wb-canvas-scroll',shell),width=sc?.clientWidth||Math.max(400,window.innerWidth-270),height=sc?.clientHeight||Math.max(300,window.innerHeight-220);
    const camera=(graphReadablePending||graphViewportAuto)?window.WIUSceneViewport.fit(scene,width,height):{zoom:graphZoom,pan:graphPan};
    const rect=window.WIUSceneViewport.windowRect(scene,width,height,camera.zoom,camera.pan,padding);
    if(count<400&&camera.zoom>=.22)rect.overview=false;
    return rect;
  }
  function scheduleGraphViewport(){
    if(viewportFrame)return;
    viewportFrame=requestAnimationFrame(()=>{viewportFrame=null;
      if(currentView!=='assembly'||tab!=='graph'||graphDrag||topPortDrag)return;
      const canvas=$('.wb-canvas',shell),scene=window.WIUTopScene.peek(project);if(!canvas||!scene)return;
      const view=graphWindow(scene,0);if(!view)return;
      const prior=JSON.parse(canvas.dataset.renderWindow||'null');if(prior?.overview===view.overview&&window.WIUSceneViewport.contains(prior,view))return;
      const active=document.activeElement;if(active?.matches('input:not([readonly]),textarea')&&canvas.contains(active))return;
      window.WIUInteractionR128.paint('graph-viewport',()=>{
        if(!canvas.isConnected)return;
        const viewport=graphWindow(scene),drafts=[...fieldDrafts.values()].filter(d=>d.element.dataset.wireName).map(d=>({...d,value:d.element.value,invalid:d.element.getAttribute('aria-invalid'),readonly:d.element.readOnly}));
        canvas.innerHTML=V.drawing(project,graphStart,{scene,viewport,connectMode:graphConnectMode,keepNets:new Set(drafts.map(d=>d.element.dataset.wireName))});canvas.dataset.renderWindow=JSON.stringify(viewport);updateBlockTitles(canvas,graphZoom);
        for(const d of drafts){const next=$$('input[data-wire-name]',canvas).find(el=>window.WIUInteractionR128.key(el)===d.domKey);if(next){next.value=d.value;next.readOnly=d.readonly;if(d.invalid)next.setAttribute('aria-invalid',d.invalid);const saved=fieldDrafts.get(d.key);if(saved)saved.element=next;}}
        applyGraphNetFocus();if(graphFindVisible())refreshGraphFind();
      });
    });
  }
  function backgroundStatus(scene){
    if(!scene.previewOnly)return '';
    return '<span class="r134-route-progress" role="status"><strong>虛線為暫時路徑</strong><span data-graph-background-message>'+esc(graphJob?.message||'正在整理接線')+'</span><button data-action="graph-background-toggle">'+(graphJob?.status==='running'?'暫停整理':'繼續整理')+'</button></span>';
  }
  async function drawingTask(kind,options={}){
    if(drawingBusy){toast('圖面工作正在執行，可在視窗內取消。');return null;}
    drawingBusy=true;pauseGraph();const started=Date.now();let failure=null;
    openDialog('背景處理圖面','<p data-drawing-progress>正在計算，可以取消後繼續編輯。</p><button type="button" data-action="graph-drawing-cancel">取消計算</button>');
    const close=()=>drawingRunner.cancel('已取消圖面工作');dialog.addEventListener('close',close,{once:true});
    try{return await drawingRunner.run({kind,project:kind==='atlas'?whole():window.WIUTopScene.withDrawingSnapshot(project,{forWorker:true}),options},v=>{const el=$('[data-drawing-progress]',dialog);if(el)el.textContent=v.phase+(v.total?' · '+v.done+' / '+v.total:v.done?' · '+v.done+' 條':'')+' · '+Math.round((Date.now()-started)/1000)+' 秒；可隨時取消。';});}
    catch(e){if(e.code!=='CANCELLED')failure=e.message;return null;}
    finally{drawingBusy=false;dialog.removeEventListener('close',close);dialog.close();if(failure)openDialog('圖面工作未完成','<p>'+esc(failure)+'</p><p>未套用任何結果，原圖與接線資料保留。可繼續編輯、儲存或匯出 RTL。</p>');}
  }
  let graphGroupPanel=false,graphArtwork=false,graphFocus=false,focusRail=true;
  let practiceCoachExpanded=false, railOpen=!window.matchMedia("(max-width:850px)").matches, graphZoom=1,graphPan={x:0,y:0},lastDesignTab='graph',lastDesignView='assembly',lastDesignModule='top';
  let graphReadablePending=true, previousGraphView=null,graphViewportAuto=true;
  const sheetViews=new Map();
  project=W.normalize(project);saved=JSON.stringify(whole());
  function openReadOnlyDiagram(p){
    // Only raw source records and geometry are saved. Guessed directions and
    // behavioral nodes are reconstructed for the drawing, never for Top RTL.
    const next=W.normalize(p);
    window.WIUPartialDrawing.model(next);
    dialog.close();graphNeedsPrepare=true;rtlOpen=false;
    commit(()=>{project=next;resetFilters();activeModule='top';tab='groupGraph';},null,{deferRender:true,scope:'project',newDocument:true,label:'開啟唯讀圖'});
    groupUI.restore([],null);view('assembly');render();stash();
  }
  function drawingVBS(svg){
    try{
      const bytes=window.WIUDrawingVisio.export(svg,project.top);
      download(filename()+(tab==='system'?'-system':'-architecture')+'.vbs',bytes,'application/octet-stream');
    }catch(error){toast('無法轉成 Visio, 請選擇 SVG. '+error.message);}
  }
  async function drawingVSDX(svg,format){
    const all=format.endsWith('All'),picture=format.startsWith('visioImage');
    const name=all?window.WIUArchitectureActions.filename(whole()):filename();
    try{
      const pages=all?window.WIUDrawingPages.hierarchy(whole(),{current:project.top,svg}):
        [{name:drawingTitle()||project.top,svg}];
      const writer=window.WIUVisioVSDX,bytes=picture?await writer.picture(pages):writer.export(pages);
      download(name+(all?'-hierarchy':tab==='system'?'-system':'-architecture')+(picture?'-picture':'')+'.vsdx',bytes,'application/vnd.ms-visio.drawing');
    }catch(err){
      openDialog(wireText('無法匯出 Visio','Visio export failed'),'<p>'+esc(err.message)+'</p><p>'+wireText('請檢查圖面, 或從進階選單匯出 VBS.','Check the drawing or use VBS in Advanced.')+'</p>');
    }
  }
  let revision=0;
  const editSession=window.WIUEditSession.create({version:()=>({project:project.workbook.projectId,scope:JSON.stringify(hPath),revision})});
  const finishEdit=()=>editSession.canContinue(editSession.finish());
  const groupUI=window.WIUGroupDiagramUI.create(shell,{session:editSession,drawingVBS,drawingVSDX,canQuick:()=>!project.readOnlyDiagram&&!hRoot&&!project.hierarchy,
    welcome:showWelcome,toolChanged:syncToolStack,
    path:()=>hPath.length?H.resolve(whole(),hPath).names:[],jump:index=>hMove(hPath.slice(0,index),'groupGraph'),
    copyReady:ready=>{const copy=$('[data-output=copy]',switchbar);if(copy&&tab==='groupGraph')copy.disabled=!ready;},
    inspectorOpened:()=>{if(issueQueueOpen)toggleIssueQueue(false);},
    activeEditor:()=>currentView==='assembly'&&tab==='groupGraph'&&!shell.hidden,
    getProject:()=>project,getIndex:()=>netReview(),filename,download,toast,stash,navigate:followMember,
    navigation:()=>topViewTabs('groupGraph'),showArchitecture:()=>actions['group-view'](),
    blocked:issues=>openDialog('圖面尚未完整 · 暫停出圖','<p>重疊請用自動排列. 若有無法核對的接腳, 請在表格修正宣告或運算式. 目前有 '+issues.length+' 處待處理.</p><ul class="export-issues">'+issues.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><p>專案仍可儲存. 接線檢查與 RTL 匯出獨立判定.</p>'),
    canEnter:id=>!!H.body(whole(),H.definition(project,project.instances.find(i=>i.id===id))?.id),
    scope:()=>hPath.length?H.resolve(whole(),hPath).names.join(' / '):'',
    enter:id=>hMove(hPath.concat(id),tab==='system'?'system':'groupGraph'),parent:()=>hPath.length&&hMove(hPath.slice(0,-1),'groupGraph'),
    geometryKey:()=>project.readOnlyDiagram?'partial:'+project.workbook.projectId+document.documentElement.lang:window.WIUTopScene.sceneKey(project)+JSON.stringify([project.workbook.sketchLinks,project.workbook.displayNames,project.workbook.wireStyles,project.workbook.frames,document.documentElement.lang]),
    openInside:hEnter,inspector:diagramInspector,change:changeArchitecture,canUndo:()=>historyCan(past),
    renameWire:(name,value)=>{const net=project.nets.find(n=>n.name===name);if(!net||!C.validName(value))throw Error('請輸入有效線名.');if(value!==name)commit(()=>{A.renameNet(project,net.id,value);project.orgEdited=true;},'已改為 '+value+'. 點線可查看接腳',{scope:'top',label:'改線名 '+name});},
    settings:id=>{graphObject={kind:'instance',id};go('graph');selectGraphInstance(id);},
    arrange:()=>previewGroupSpacing(),
    commit:(layout,label,frames)=>commit(()=>{
      project.workbook.groupDiagram=layout;
      if(frames!==undefined){
        if(frames.length)project.workbook.frames=frames;
        else delete project.workbook.frames;
      }
    },document.documentElement.lang==='en'?(/[\u3400-\u9fff]/.test(label)?'Layout updated':label)+'. Undo available.':'已'+label+'. 可復原',{scope:'top',label,presentationOnly:true})
  });
  const UI=window.WIUWorkspaceView;
  let connectionScope=null,scopeOwner='';
  const pairUI=window.WIUPairWiringUI.create(shell,{
    navigation:()=>topViewTabs('pairGraph'),
    getProject:()=>project,getIndex:()=>netReview(),stash,
    canTrace:()=>!!whole().hierarchy,tracePath:showTrace,
    connect:(from,to,done)=>connectGraphEndpoints(from,to,done,error=>pairUI.fail(error)),
    settings:key=>connectionChooser(key),
    instance:id=>actions['instance-edit']({dataset:{id}}),
    renameNet:(name,value)=>{
      const net=project.nets.find(n=>n.name===name&&n.direction==='wire');
      if(!net)throw Error('請從 Top 對外接腳修改這個名稱');
      if(value===name)return;
      commit(()=>{A.renameNet(project,net.id,value);project.orgEdited=true;},'已更新線名',{scope:'top',label:'修改線名 '+name+' → '+value});groupUI.renamed(name,value);
    }
  });
  const systems=window.WIUSystemWorkspace.create({
    flow:groupUI,
    architecture:groupUI.locateInstance,
    editableHierarchy:()=>whole().hierarchy?{project:whole(),path:hPath}:null,
    get:()=>project,openDialog,dialog,toast,download,stash,
    change:(label,fn)=>commit(()=>fn(project),'已套用 · '+label,{scope:'top',label,presentationOnly:true}),
    inspect:(s,dest)=>{
      if(dest==='all')return showTrace(s.name);
      const rev=netReview(),ends=rev.net(s.name);
      const match=(id,pin)=>e=>(id==='@top'?e.top:e.instance===id)&&e.pin===pin;
      const origin=s.sourceNet?rev.net(s.sourceNet):ends;
      const from=[...origin.drivers,...origin.bidirectional].find(match(s.from,s.src)),to=[...ends.loads,...ends.bidirectional].find(match(s.to,s.dst));
      if(s.sourceNet&&dest==='pair'&&origin.net?.range!==ends.net?.range){dest='table';toast('跨別名的宣告範圍不同，已在表格定位兩端。');}
      if(from&&to&&followMember({from,to,net:s.name},dest))return;
      resetFilters();filter=s.name;focusedPin='';connectionView='table';go('connections');
    },
    pair:(left,right)=>{pairUI.focusBoundary(left,right);activeModule='top';go('pairGraph');},
    table:id=>openGraphTable({id}),
    openSheet:id=>openSheet(id),
    diagram:()=>go('graph')
  });
  function workspace(){return {...hWorkspace(),...(tab==='connections'&&connectionView==='multi'?{portTable:window.WIUPortTableUI.snapshot()}:{}),system:systems.snapshot(),tablePosition:tab==='connections'&&tableProjection?.node?.isConnected?{key:tableProjection.key,top:tableProjection.node.scrollTop,x:tableProjection.node.scrollLeft}:null,connectionScope:tab==='connections'?connectionScope:null,pairWiring:pairUI.snapshot(),groupCameraVersion:158,groupLayer:groupUI.getLayer(),groupCamera:groupUI.getCamera(),hiddenGroups:groupUI.getHidden(),railDisclosures:{...railDisclosures},railScroll,railQuery,railUsage,graphArtwork,graphFocus,focusRail,graphPan:{...graphPan},graphZoom:graphReadablePending?null:graphZoom,lastDesignTab,lastDesignView,lastDesignModule,railOpen,activeModule,view:currentView,tab,priorWorkTab,connectionView,focusedPin,instanceFilter,filter,onlyUnbound,rtlOpen,selected:[...selected],scroll:$('.a-panel',shell)?.scrollTop||0,diagramUi:window.WIUBridge?.uiSnapshot()||null};}
  function restoreWorkspace(ws={}){
    if(project.readOnlyDiagram)ws={...ws,tab:'groupGraph',view:'assembly',activeModule:'top',hPath:[],rtlOpen:false};
    tableProjection?.edited.clear();
    hRestore(ws);
    window.WIUPortTableUI.restore(ws.portTable,project.workbook.projectId);
    scopeOwner=project.workbook.projectId;
    systems.restore(ws.system);pairUI.restore(ws.pairWiring);lastTablePos=ws.tablePosition||null;
    connectionScope=ws.tab==='connections'&&ws.connectionScope?(ws.connectionScope.keys?.length===2?{...ws.connectionScope}:pairUI.scope()):null;
    issueQueueOpen=false;issueQueue.hidden=true;
    groupUI.restore(ws.hiddenGroups,ws.groupCameraVersion===158?ws.groupCamera:null,ws.groupLayer);railOwner=project.workbook.projectId;railDisclosures=UX.disclosures(ws.railDisclosures);railScroll=Number(ws.railScroll)||0;railQuery=ws.railQuery||'';railUsage=['all','used','unused'].includes(ws.railUsage)?ws.railUsage:'all';sheetViews.clear();previousGraphView=null;graphArtwork=!!ws.graphArtwork;graphFocus=!!ws.graphFocus;focusRail=ws.focusRail!==false;graphPan={x:Number(ws.graphPan?.x)||0,y:Number(ws.graphPan?.y)||0};graphReadablePending=!Number.isFinite(ws.graphZoom);graphViewportAuto=graphReadablePending;graphZoom=Number.isFinite(ws.graphZoom)?ws.graphZoom:1;lastDesignTab=ws.lastDesignTab||'graph';lastDesignView=ws.lastDesignView||ws.view||'assembly';lastDesignModule=ws.lastDesignModule||ws.activeModule||'top';railOpen=!graphFocus&&!window.matchMedia("(max-width:850px)").matches;activeModule=ws.activeModule==='top'||project.modules.some(m=>m.id===ws.activeModule)?ws.activeModule:'top';tab=labels[ws.tab]?ws.tab:'graph';priorWorkTab=ws.priorWorkTab||'graph';connectionView=ws.tab==='connections'&&['multi','cards'].includes(ws.connectionView)?ws.connectionView:'table';focusedPin=ws.focusedPin||'';instanceFilter=ws.instanceFilter||'';filter=ws.filter||'';onlyUnbound=!!ws.onlyUnbound;rtlOpen=!!ws.rtlOpen;selected=new Set(ws.selected||[]);currentView=ws.view==='diagram'?'diagram':'assembly';if(currentView==='diagram')openSheet(activeModule);else{view('assembly');render();}if(ws.diagramUi)window.WIUBridge?.restoreUi(ws.diagramUi);const panel=$('.a-panel',shell);if(panel)panel.scrollTop=ws.scroll||0;}
  let startedDrawing=false;
  function showWelcome(){
    if(startedDrawing||hRoot||sessionKind==='practice'||project.readOnlyDiagram||tab!=='groupGraph')return '';
    return UI.welcome();
  }
  function dismissWelcome(){
    if(!$('.welcome',shell))return;
    startedDrawing=true;
    render();
    $('[data-group-picture]',shell)?.focus({preventScroll:true});
  }
  function toggleModules(){
    const open=rail.querySelector('.modules169');
    if(!open){
      const partial=rail.querySelector('.partial-rail');
      if(partial)partial.hidden=!partial.hidden;
      syncToolStack();
      return;
    }
    open.open=!open.open;
    railDisclosures.modules=open.open;
    syncToolStack();
  }
  function syncToolStack(mode=groupUI.currentTool?.()||'s'){
    const drawer=rail.querySelector('.modules169[open],.partial-rail:not([hidden])');
    const toggle=rail.querySelector('[data-action=rail-toggle]');
    if(toggle){toggle.setAttribute('aria-expanded',String(!!drawer));toggle.setAttribute('aria-pressed',String(!!drawer));}
    for(const b of rail.querySelectorAll('[data-tool168]'))b.setAttribute('aria-pressed',String(tab==='groupGraph'&&b.dataset.tool168===mode));
  }
  function toolStack(){
    return UI.toolbox({tool:groupUI.currentTool?.(),drawing:tab==='groupGraph'&&currentView==='assembly',open:!!railDisclosures.modules,
      readOnly:!!project.readOnlyDiagram,locked:!!(hRoot||project.hierarchy||project.readOnlyDiagram)});
  }
  function projectSettings(target){
    const info={readOnly:!!project.readOnlyDiagram,nested:!!hRoot,version:'WrapItfUp '+VERSION,
      sources:sourceFiles().map(f=>f.path).join('\n')||wireText('尚未匯入 RTL','No RTL imported'),
      modules:project.modules.map(m=>m.name+'  ·  '+m.ports.length+' '+wireText('接腳','pins')).join('\n')||wireText('目前沒有方塊','No blocks'),
      defines:(project.defineConfig?.rows||[]).map(x=>x.name+' = '+(x.value||'')).join('\n')||wireText('尚未啟用 Defines','No active defines'),
      profiles:wireText('儲存或載入不同的參數與條件設定.','Save or load alternate parameter configurations.'),
      org:wireText('檢視自訂指令、解析結果與匯出選項.','Review custom directives, parsing results and export options.'),
      history:past.slice(-15).reverse().map(x=>x.label).join('\n')||wireText('尚無操作紀錄','No history')};
    const html=UI.settings(info,target);
    if(target&&dialog.open&&$('.project-settings',dialog)){
      $('.project-settings',dialog).outerHTML=html;
      $('.project-settings [aria-current]',dialog)?.focus();
    }else openDialog(wireText('設定','Settings'),html);
  }
  function selectWorkspaceView(action){
    if(!finishEdit())return;
    const old=currentView==='diagram'?'sheet':tab;
    const selectedId=old==='groupGraph'?groupUI.selectedInstance():old==='system'?systems.snapshot()?.id:
      old==='graph'&&graphObject?.kind==='instance'?graphObject.id:old==='connections'?instanceFilter:null;
    const id=project.instances.find(i=>i.id===selectedId)?.id;
    if(action==='graph-table'){
      sketchTable.only(false);
      return openGraphTable(id?{id}:{});
    }
    if(action==='group-view'&&old!=='groupGraph')groupUI.selectInstance?.(id||'');
    if(action==='system-view'&&id)systems.restore({...systems.snapshot(),id});
    actions[action]();
    if(id&&action==='wb-graph'&&tab==='graph')selectGraphInstance(id);
  }
  function moreFormats(){
    openDialog(wireText('更多格式','More formats'),UI.moreFormats({nested:!!hRoot,readOnly:!!project.readOnlyDiagram,hasBodies:!!whole().hierarchy?.bodies?.length,sheet:currentView==='diagram',child:activeModule!=='top'}));
  }
  function renderRail(){
    if(railOwner!==project.workbook.projectId){railOwner=project.workbook.projectId;railDisclosures={};railScroll=0;railQuery='';railUsage='all';}
    const context={tab,multi:tab!=='pairGraph'&&hasRepeatedModules(),connectionView,nested:!!hRoot,query:railQuery,usage:railUsage,disclosures:railDisclosures};
    rail.innerHTML=toolStack()+'<div class="module-drawer">'+(hRoot?HU.rail(hRoot,project):V.rail(project,activeModule,currentView,context))+'</div>';
    if(!hRoot&&project.hierarchy){
      rail.querySelector('.modules169>summary')?.insertAdjacentHTML('afterend',HU.children(project,project));
      const counts=new Map();
      for(const b of project.hierarchy.bodies)for(const i of b.instances)counts.set(i.defId,(counts.get(i.defId)||0)+1);
      for(const node of $$('.wb-module-entry',rail)){
        const n=counts.get($('.wb-module-open',node)?.dataset.id),label=$('.wiu-unused',node);
        if(label&&n)label.textContent='子圖引用 · '+n+' 個方塊';
      }
    }
    if(hRoot&&rail.querySelector('.modules169'))rail.querySelector('.modules169').open=!!railDisclosures.modules;
    for(const b of $$('[data-tab]',rail))if(currentView==='assembly'&&b.dataset.tab===tab)b.setAttribute('aria-current','page');
    const scroll=$('.module-drawer',rail);if(scroll)scroll.scrollTop=railScroll;syncToolStack();
  }
  rail.addEventListener('scroll',e=>{if(e.target.matches('.module-drawer'))railScroll=e.target.scrollTop;},{capture:true,passive:true});
  rail.addEventListener('toggle',e=>{if(e.target.matches('.modules169'))syncToolStack();},true);
  rail.addEventListener('click',e=>{
    const summary=e.target.closest('summary'),details=summary?.parentElement;
    if(!details||!rail.contains(details))return;
    const key=details.dataset.moduleInstances?'module:'+details.dataset.moduleInstances:details.dataset.railDisclosure;
    if(!key)return;e.preventDefault();railDisclosures[key]=!details.open;details.open=railDisclosures[key];stash();
  });
  const drawingActions=window.WIUArchitectureActions,connection=window.WIUCommands.connection;
  const drawingTitle=()=>drawingActions.drawingTitle?.(project)??project.top;
  function applyTitle(value){
    const name=String(value).trim();
    if(name===drawingTitle())return name;
    const next=drawingActions.title(project,name).project;
    commit(()=>{project=next;graphNeedsPrepare=true;},null,{label:wireText('修改圖名','Rename drawing'),scope:'project',deferRender:true});
    nameRefreshPending=true;return drawingTitle();
  }
  function headerName(id){
    if(id==='top'&&!hRoot&&!project.readOnlyDiagram&&currentView!=='diagram'){
      const title=wireText('圖名','Drawing title');
      return '<div class="r124-name-wrap"><input id="r124-name" data-drawing-title data-module-id="top" data-project-id="'+esc(project.workbook.projectId)+'" value="'+esc(drawingTitle())+'" placeholder="'+wireText('未命名','Untitled')+'" aria-label="'+title+'" aria-describedby="r124-name-help" spellcheck="false" autocomplete="off" title="'+title+'"><small id="r124-name-help" role="status"></small></div>';
    }
    const m=W.moduleOf(project,id),reason=W.editCapabilities(project,id).renameReason;
    return '<div class="r124-name-wrap"><input id="r124-name" data-module-id="'+esc(id)+'" data-project-id="'+esc(project.workbook.projectId)+'" value="'+esc(m.name)+'" aria-label="'+(id==='top'?'Top 模組名稱':'子模組名稱')+'" aria-describedby="r124-name-help" spellcheck="false" autocomplete="off" '+(reason?'readonly ':'')+'title="'+esc(reason||'直接編輯 · Enter 或點外面套用 · Esc 取消')+'"><small id="r124-name-help" role="status">'+(reason?'名稱由 RTL 來源管理':'')+'</small></div>';
  }
  function nameFeedback(el,error=''){
    el.setAttribute('aria-invalid',String(!!error));const note=$('#r124-name-help',switchbar);if(note)note.textContent=error;return !error;
  }
  function finishNameRender(){
    if(!nameRefreshPending)return;nameRefreshPending=false;
    const menus=$$('details[open]',switchbar).map(m=>$('summary',m)?.textContent),focused=document.activeElement;
    const focus=focused&&switchbar.contains(focused)&&focused.id!=='r124-name'?{action:focused.dataset.action,tab:focused.dataset.tab,summary:focused.tagName==='SUMMARY'?focused.textContent:null}:null;
    render();refreshSheet();
    for(const m of $$('details',switchbar))if(menus.includes($('summary',m)?.textContent))m.open=true;
    if(focus){const target=$$('button,summary',switchbar).find(el=>focus.action?el.dataset.action===focus.action:focus.tab?el.dataset.tab===focus.tab:focus.summary&&el.tagName==='SUMMARY'&&el.textContent===focus.summary);target?.focus({preventScroll:true});}
  }
  // A definition rename can update several RTL files even without a Top
  // instance. Both title editors commit one project-wide undo step.
  function commitModuleName(id,value){
    const old=W.moduleOf(project,id).name,name=String(value).trim();
    if(name===old)return old;
    if(bulkPending||diagramGuard)throw Error('正在更新圖面, 請稍後再改名。');
    const next=UX.rename(project,id,name);
    commit(()=>{project=next;},null,{label:'模組改名：'+old+' → '+name,scope:'project',deferRender:true});
    nameRefreshPending=true;
    if(project.companyConfig?.sources?.some(row=>row.path&&row.renameReview)){
      toast('已同步模組名稱。Linux 外部檔案未變更, 請在「修改工具路徑」核對設定。');
    }
    return name;
  }
  function applyHeaderName(el){
    if(el.readOnly||el.value===el.defaultValue)return true;
    const id=el.dataset.moduleId;
    if(el.dataset.projectId!==project.workbook.projectId)return nameFeedback(el,'專案已切換，請重新編輯名稱。');
    try{
      const name=el.hasAttribute('data-drawing-title')?applyTitle(el.value):commitModuleName(id,el.value);
      el.value=el.defaultValue=name;clearPendingField(el);nameFeedback(el);return true;
    }catch(error){setPendingField(el);return nameFeedback(el,error.message);}
  }
  function focusHeaderName(id){
    dialog.close();if(id==='top'&&currentView==='diagram'&&activeModule!=='top')go('graph');else if(tab==='home')go('graph');
    const el=$('#r124-name',switchbar);el?.focus();el?.select();
  }
  switchbar.addEventListener('input',e=>{if(e.target.id!=='r124-name')return;setPendingField(e.target);nameFeedback(e.target,e.target.hasAttribute('data-drawing-title')?'':UX.nameError(project,e.target.dataset.moduleId,e.target.value));});
  // Apply before an outside pointer action, keeping its actual target in the DOM.
  document.addEventListener('pointerdown',e=>{
    const el=$('#r124-name',switchbar);namePointer=!!el&&document.activeElement===el&&e.target!==el;
    if(namePointer&&!applyHeaderName(el)){namePointer=false;e.preventDefault();e.stopImmediatePropagation();}
  },true);
  document.addEventListener('click',()=>{namePointer=false;if(nameRefreshPending)setTimeout(finishNameRender,0);});
  document.addEventListener('pointercancel',()=>{namePointer=false;if(nameRefreshPending)setTimeout(finishNameRender,0);});
  switchbar.addEventListener('focusout',e=>{if(e.target.id!=='r124-name')return;applyHeaderName(e.target);if(!namePointer&&nameRefreshPending)setTimeout(finishNameRender,0);});
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    if(editSession.key(e)||groupUI.editKey?.(e))return;
    const el=e.target;if(e.isComposing||e.keyCode===229)return;
    if(el?.dataset?.net||el?.dataset?.assign||el?.id==='a-top-name'){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();el.value=el.defaultValue;clearPendingField(el);window.WIUTextEditing?.reset(el);el.blur();inlineTop();}
      else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();el.blur();}
      return;
    }
    if(el.id!=='r124-name')return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();el.value=el.defaultValue;clearPendingField(el);nameFeedback(el);el.blur();}
    else if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();if(applyHeaderName(el)){el.blur();finishNameRender();}}
    else if(e.key==='Tab'&&!applyHeaderName(el)){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  function workbookSnapshot(){window.WIUBridge?.finish();return W.envelope((whole().readOnlyDiagram?whole():window.WIUTopScene.withDrawingSnapshot(whole())),workspace(),sessionKind);}
  function isConnectionExample(){return sessionKind==='practice'&&(['public-example'].includes(project.workbook?.example)||(project.top==='dual_lane_wrapper'&&project.modules.some(m=>m.name==='mac_pair')));}
  function exampleInfo(){openDialog('公開版完整範本','<p>learn_source 輸出固定的 8-bit 資料給 learn_sink；Top 引出 clk 與 done。enable 接 1，debug 刻意留空。可直接編輯並匯出。</p>','回到畫布',()=>dialog.close());}
  function startTemplate(){beginPractice(window.WIUFocusGuide.createTemplate(),'graph');setGraphZoom('all',null,true);}

  function outputTarget(){
    if(currentView==='diagram')return {kind:'diagram',id:activeModule,name:W.moduleOf(project,activeModule).name};
    return {kind:'graph',id:'top',name:project.top};
  }
  const workspaceDesign=()=>currentView==='diagram'||!['check','bundle','export','help','lesson'].includes(tab);
  function headerReview(list){
    if(tab==='groupGraph'&&!project.hierarchy){
      const count=project.workbook?.sketchLinks?.length||0;
      if(!list.some(i=>i.code!=='SKETCH_LINK'&&i.code!=='NO_INSTANCES')){
        return {errorCount:count,checkLabel:count?wireText(count+' 條線還沒轉成正式接線',count+' pending '+(count===1?'wire':'wires')):'接線檢查',checkTitle:wireText('接線檢查','Review wiring')};
      }
    }
    if(project.hierarchy){
      const problems=hReport().problems,errors=problems.filter(x=>x.severity==='error').length;
      return {errorCount:problems.length,checkLabel:'全案 '+errors+' 錯誤 · '+(problems.length-errors)+' 提醒',checkTitle:'檢查全部子圖與根層'};
    }
    const {wiring,delivery}=window.WIUNetReview.reviewGroups(list),c=window.WIUCheckDisplay.counts(wiring);
    const suffix='';
    return {errorCount:wiring.length,checkLabel:wiring.length?c.text:'接線檢查',checkTitle:'Top 接線檢查 · '+project.instances.length+' 個方塊 · '+c.text+suffix+(suffix?' 項命名相容性提醒':'')};
  }
  function globalHeader(){

    const state=saveState(),diagram=currentView==='diagram';
    const defines=(project.defineConfig?.rows||[]).filter(r=>r.enabled!==false&&r.name).map(r=>r.name);
    return UI.header({tab,nested:!!hRoot,empty:tab==='groupGraph'&&!project.instances.length&&!project.nets.length&&!project.modules.length&&!project.readOnlyDiagram,readOnly:!!project.readOnlyDiagram,hasBodies:!!(hRoot||project).hierarchy?.bodies?.length,working:tab!=='home'||diagram,diagram,railOpen,save:state,saveText:saveStatusText(state),practice:sessionKind==='practice',
      design:workspaceDesign(),version:VERSION,child:diagram&&activeModule!=='top',target:outputTarget(),bodyName:hRoot?'<strong class="read-name">'+esc(hRoot.top)+'</strong>':project.readOnlyDiagram?'<strong class="read-label">'+wireText('唯讀 · 部分還原','Read-only · Partial')+'</strong><b class="read-name">'+esc(project.top)+'</b>':headerName(diagram?activeModule:'top'),
      history:historyState(),...(project.readOnlyDiagram?{}:headerReview(issues())),
      config:defines.length?defines.slice(0,2).join(', ')+(defines.length>2?' ＋'+(defines.length-2):''):'未啟用'});
  }
  // The net focus set belongs to the viewport, never to project, undo, VBS or RTL.
  const graphNetFocus=new Set(),graphDirectNetFocus=new Set(),graphGroupFocus=new Set(),graphPinSelection=new Set();
  let graphConnectMode=false,graphQuickConnect=false,graphPinHint='',graphObject=null,graphTableOrigin=null,graphPinOwner='';
  // One graph search session and one set of commands for GUI and keyboard.
  let graphFindPanel=null,graphFindMode='find',graphFindIndex=0,graphFindFresh=false,graphFindPlan=null,graphFindOwner='',graphClipboard=null;
  function graphFindVisible(){return !!graphFindPanel&&!graphFindPanel.hidden&&currentView==='assembly'&&tab==='graph';}
  function closeGraphFind(){if(graphFindPanel)graphFindPanel.hidden=true;for(const e of $$('.r111-found,.r111-current',shell))e.classList.remove('r111-found','r111-current');}
  function graphFindNodes(row){
    if(!row)return [];
    if(row.kind==='instance')return $$('[data-graph-drag]',shell).filter(e=>e.dataset.graphDrag===row.id).map(e=>e.closest('.wb-block')||e);
    if(row.kind==='net'||row.target==='net'){const n=project.nets.find(n=>n.id===(row.targetId||row.id));if(!n)return [];const pin=$$('[data-action="wb-pin"]',shell).filter(e=>e.dataset.id==='top::'+n.id);return pin.concat($$('[data-wire-name],[data-wire-net]',shell).filter(e=>e.dataset.wireNet===n.name||e.dataset.wireName===n.name).sort((a,b)=>Number(!a.dataset.wireName)-Number(!b.dataset.wireName)));}
    const m=project.modules.find(m=>m.id===row.moduleId),port=m?.ports.find(p=>p.id===row.portId);
    if(port){const keys=(row.instances||[]).map(id=>id+'::'+port.name);const exact=$$('[data-action="wb-pin"]',shell).filter(e=>keys.includes(e.dataset.id));if(exact.length)return exact;}
    return $$('[data-graph-drag]',shell).filter(e=>(row.instances||[]).includes(e.dataset.graphDrag)).map(e=>e.closest('.wb-block')||e);
  }
  function locateGraphFind(){const row=graphFindPlan?.matches[graphFindIndex];if(!row)return;const sc=$('.wb-canvas-scroll',shell);if(!sc)return;
    const scene=window.WIUTopScene.peek(project);let point=null;
    if(row.kind==='net'||row.target==='net'){const n=project.nets.find(n=>n.id===(row.targetId||row.id)),label=scene?.labels.find(t=>t.net===n?.name);point=scene?.points['top::'+n?.id]||(label?{x:label.x,y:label.y}:null);}
    else if(row.portId){const m=project.modules.find(m=>m.id===row.moduleId),port=m?.ports.find(p=>p.id===row.portId);point=scene?.points[row.instances?.[0]+'::'+port?.name];}
    const node=graphFindNodes(row)[0],v=sc.getBoundingClientRect(),panel=graphFindPanel.getBoundingClientRect(),right=Math.min(v.right,panel.left-20),width=Math.max(160,right-v.left);
    if(!point&&node?.getBoundingClientRect){const r=node.getBoundingClientRect();point={x:(r.left+r.width/2-v.left-graphPan.x)/graphZoom,y:(r.top+r.height/2-v.top-graphPan.y)/graphZoom};}
    if(!point)return;previousGraphView={zoom:graphZoom,pan:{...graphPan}};graphReadablePending=graphViewportAuto=false;graphZoom=Math.max(.85,Math.min(1.25,graphZoom));graphPan={x:width/2-point.x*graphZoom,y:v.height/2-point.y*graphZoom};applyGraphZoom();
  }
  function refreshGraphFind(locate=false){
    if(!graphFindVisible())return;if(graphFindOwner!==project.workbook.projectId){closeGraphFind();return;}
    const query=$('#r111-query',graphFindPanel).value,replacement=$('#r111-replacement',graphFindPanel).value,kind=$('#r111-kind',graphFindPanel).value;
    graphFindPlan=window.WIUGraphEdit.plan(project,{query,replacement,kind,findOnly:graphFindMode==='find'});
    graphFindIndex=Math.max(0,Math.min(graphFindIndex,graphFindPlan.matches.length-1));
    const {matches,changes,errors}=graphFindPlan,current=matches[graphFindIndex],locked=matches.filter(r=>r.readonly).length;
    for(const el of $$('.r111-found,.r111-current',shell))el.classList.remove('r111-found','r111-current');
    for(const r of matches)for(const el of graphFindNodes(r))el.classList.add(r.key===current?.key?'r111-current':'r111-found');
    $('#r111-count',graphFindPanel).textContent=query?(matches.length?(graphFindIndex+1)+' / '+matches.length+' 個物件'+(locked?' · '+locked+' 個唯讀欄位':''):'找不到符合的物件'):'搜尋目前 Top 圖的名稱、接腳、參數或分組';
    $('#r111-results',graphFindPanel).innerHTML=matches.map((r,i)=>{const c=changes.find(c=>c.key===r.key);return '<button type="button" data-find-index="'+i+'" aria-current="'+(i===graphFindIndex)+'"><strong>'+esc(r.label)+'</strong><span>'+esc(r.value)+'</span>'+(graphFindMode==='replace'?(r.readonly?'<small>'+esc(r.readonly)+'</small>':c?'<span>→ '+esc(c.after)+'</span>':''):'')+'</button>';}).join('');
    $('#r111-errors',graphFindPanel).textContent=graphFindMode==='replace'?errors.join('；'):'';
    for(const b of $$('[data-r111-apply]',graphFindPanel))b.disabled=!changes.length||!!errors.length||(b.dataset.r111Apply==='one'&&!changes.some(c=>c.key===current?.key));
    if(locate){
      locateGraphFind();
      const list=$('#r111-results',graphFindPanel),hit=$('[aria-current=true]',list);
      if(hit){const r=hit.getBoundingClientRect(),v=list.getBoundingClientRect();if(r.top<v.top)list.scrollTop+=r.top-v.top;else if(r.bottom>v.bottom)list.scrollTop+=r.bottom-v.bottom;}
    }
  }
  function nextGraphFind(delta){if(!graphFindVisible())return;graphFindFresh=false;refreshGraphFind();const n=graphFindPlan.matches.length;if(n){graphFindIndex=(graphFindIndex+delta+n)%n;refreshGraphFind(true);}}
  function applyGraphFind(all){refreshGraphFind();const p=window.WIUGraphEdit.plan(project,{query:$('#r111-query',graphFindPanel).value,replacement:$('#r111-replacement',graphFindPanel).value,kind:$('#r111-kind',graphFindPanel).value,onlyKey:all?null:graphFindPlan.matches[graphFindIndex]?.key});if(p.errors.length||!p.changes.length)return;
    if(p.before!==JSON.stringify(project))throw Error('內容已變更，請重新搜尋。');commit(()=>{project=p.project;},'已取代 '+p.changes.length+' 個名稱；Ctrl+Z 可整筆復原。');refreshGraphFind(true);
  }
  function openGraphFind(mode='find'){
    window.WIUFindReplace?.close();if(!graphFindPanel){graphFindPanel=document.createElement('section');graphFindPanel.id='r111-find';graphFindPanel.setAttribute('role','dialog');graphFindPanel.setAttribute('aria-label','搜尋目前 Top 接線圖');document.body.append(graphFindPanel);
      graphFindPanel.innerHTML='<header><strong>搜尋目前 Top 圖</strong><button data-r111-mode="find">尋找</button><button data-r111-mode="replace">取代</button><button data-r111-close aria-label="關閉搜尋">×</button></header><label>尋找<input id="r111-query" spellcheck="false" placeholder="Instance、訊號、接腳…"></label><label data-r111-replace>取代為<input id="r111-replacement" spellcheck="false"></label><label>範圍<select id="r111-kind"><option value="all">圖上全部物件</option><option value="instance">方塊名稱</option><option value="net">Top 接腳與內部線</option><option value="port">子模組接腳（共用介面）</option><option value="detail">參數、分組與註解（尋找）</option></select></label><p id="r111-count" role="status"></p><nav><button data-r111-next="-1">↑ 上一個</button><button data-r111-next="1">↓ 下一個</button></nav><div id="r111-results"></div><p id="r111-errors" role="alert"></p><footer data-r111-replace><p>先核對下方結果。子模組接腳改名會同步更新所有方塊；唯讀欄位會略過。</p><button data-r111-apply="one">取代目前</button><button data-r111-apply="all">全部取代</button></footer>';
      graphFindPanel.addEventListener('input',e=>{
        if(e.target.id!=='r111-replacement'){graphFindIndex=0;graphFindFresh=true;}
        refreshGraphFind(e.target.id!=='r111-replacement');
      });
      graphFindPanel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;safe(()=>{if(b.hasAttribute('data-r111-close'))closeGraphFind();else if(b.dataset.r111Mode)openGraphFind(b.dataset.r111Mode);else if(b.dataset.r111Next)nextGraphFind(Number(b.dataset.r111Next));else if(b.dataset.findIndex!==undefined){graphFindFresh=false;graphFindIndex=Number(b.dataset.findIndex);refreshGraphFind(true);}else if(b.dataset.r111Apply)applyGraphFind(b.dataset.r111Apply==='all');});});
      graphFindPanel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closeGraphFind();$('.wb-canvas-scroll',shell)?.focus();}else if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&e.target.tagName==='INPUT'){
        e.preventDefault();
        if(graphFindFresh&&!e.shiftKey){graphFindFresh=false;refreshGraphFind(true);}
        else nextGraphFind(e.shiftKey?-1:1);
      }});
    }
    if(!graphFindVisible()){graphFindIndex=0;graphFindFresh=true;}
    graphFindMode=mode;graphFindOwner=project.workbook.projectId;graphFindPanel.hidden=false;for(const e of $$('[data-r111-replace]',graphFindPanel))e.hidden=mode!=='replace';refreshGraphFind(true);$('#r111-query',graphFindPanel).focus();return true;
  }
  function copyGraphInstance(){const i=graphObject?.kind==='instance'&&project.instances.find(i=>i.id===graphObject.id);if(!i)return false;const m=project.modules.find(m=>m.name===i.module);graphClipboard={instance:A.clone(i),module:W.interfaceKey(m),projectId:project.workbook.projectId,inputs:A.clone(project.connections.filter(c=>c.instance===i.id&&m.ports.some(p=>p.name===c.port&&p.direction==='input')))};return true;}
  function graphSignalPayload(){
    if(graphPinOwner!==project.workbook.projectId)graphPinSelection.clear();
    const scene=graphGroupFocus.size?window.WIUTopScene.create(project):null;
    const rows=window.WIUGraphClipboard.rows(project,{object:graphObject,pins:[...graphPinSelection],nets:[...graphNetFocus],groups:(scene?.groups||[]).filter(g=>graphGroupFocus.has(g.key))});
    if(!rows.length)return null;
    const native=graphObject?.kind==='instance'&&copyGraphInstance()?{format:'WrapItfUp.GraphInstance',...graphClipboard}:undefined;
    return {text:window.SignalClipboard.encode('WrapItfUp',rows,native),count:rows.length};
  }
  async function copyGraphSelection(){
    const payload=graphSignalPayload();if(!payload)return false;
    try{await navigator.clipboard.writeText(payload.text);toast('已複製 '+payload.count+' 個訊號。');return true;}
    catch{toast('請在所選訊號上按 Ctrl+C 複製。');return false;}
  }
  function pasteGraphText(text){
    const data=window.SignalClipboard.decode(text);if(!data)return false;
    const native=data.native;
    if(data.source==='WrapItfUp'&&native?.format==='WrapItfUp.GraphInstance'&&native.instance&&Array.isArray(native.inputs)){
      graphClipboard=A.clone(native);pasteGraphInstance();return true;
    }
    openSheet('top');return window.WIUPortEditing.pasteText(text)!==false;
  }
  async function pasteGraphSelection(){
    const owner=project.workbook.projectId;
    try{const text=await navigator.clipboard.readText();if(!graphActive()||project.workbook.projectId!==owner)return;if(!pasteGraphText(text))toast('請先複製整個訊號或方塊。');}
    catch{toast('請在畫布按 Ctrl+V 貼上。');}
  }
  function pasteGraphInstance(){if(!graphClipboard){toast('請先選取方塊並複製。');return;}const m=project.modules.find(m=>m.name===graphClipboard.instance.module);if(!m||W.interfaceKey(m)!==graphClipboard.module){toast('目的專案缺少相同介面的模組，請先匯入來源。');return;}
    const next=A.clone(graphClipboard.instance),base=next.name.replace(/_copy\d*$/,'')+'_copy',used=new Set(project.instances.map(i=>i.name).concat(project.nets.map(n=>n.name),(project.parameters||[]).map(p=>p.name)));let name=base,n=2;while(used.has(name))name=base+n++;next.id=uid();next.name=name;next.nameBinding={mode:'custom',lastGenerated:name};
    commit(()=>{project.instances.push(next);if(graphClipboard.projectId===project.workbook.projectId)for(const c of graphClipboard.inputs)project.connections.push({...c,id:uid(),instance:next.id});const pos=project.workbook.graphPositions?.[graphClipboard.instance.id];if(pos)project.workbook.graphPositions[next.id]={x:pos.x+48,y:pos.y+48};project.orgEdited=true;},'已貼上 '+name+'；輸出保持未接，可直接接線。');selectGraphInstance(next.id);
  }
  const editorText=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  function editGraphTitle(t){
    if(!graphActive()||project.readOnlyDiagram||!editSession.current(t)||t.field!=='label')return;
    const handle=$$('[data-graph-drag]',shell).find(b=>b.dataset.graphDrag===t.id);
    const instance=project.instances.find(b=>b.id===t.id);
    if(!handle||!instance||editSession.active)return;
    const original=project.workbook.displayNames?.blocks?.[t.id]??instance.module;
    const r=handle.getBoundingClientRect(),field=document.createElement('input');
    field.id='wiu-graph-title-editor';field.value=original;field.spellcheck=false;
    field.setAttribute('aria-label',editorText('方塊圖上名稱','Block display name'));
    const width=Math.min(innerWidth-16,Math.max(156,r.width-18));
    Object.assign(field.style,{position:'fixed',zIndex:1200,left:Math.max(8,Math.min(r.left+9,innerWidth-width-8))+'px',
      top:Math.max(4,Math.min(r.top+2,innerHeight-36))+'px',width:width+'px',height:'30px',boxSizing:'border-box',
      border:'2px solid #00786e',borderRadius:'3px',background:'#fff',color:'#143447',padding:'0 6px',font:'600 14px Consolas, Microsoft JhengHei, monospace'});
    document.body.appendChild(field);
    editSession.begin({el:field,target:t,select:true,errorView:msg=>{if(msg)toast(msg);},
      submit(name,target){
        const {project:next}=drawingActions.label(project,target.id,name,{aliasOnly:!!(project.hierarchy||hRoot)});
        const visual=next.instances.find(i=>i.id===target.id)?.module===instance.module;
        commit(()=>{project=next;},editorText('已修改圖上名稱','Display name changed'),
          {scope:'top',label:editorText('修改圖上名稱','Rename block on drawing'),presentationOnly:visual,command:drawingActions.label});
      },
      close(reason){field.remove();if(reason!=='leave'&&handle.isConnected)handle.focus({preventScroll:true});}
    });
  }
  function graphCommand(command){if(command==='inside'&&graphObject?.kind==='instance'&&graphActive())return hEnter(graphObject.id);if(command==='copy')return copyGraphSelection();if(command==='paste')return pasteGraphSelection();if(command==='duplicate'){if(copyGraphInstance())pasteGraphInstance();return;}if(command==='cut'){const id=graphObject?.kind==='instance'&&graphObject.id,owner=project.workbook.projectId;if(id)return copyGraphSelection().then(done=>{if(done&&graphActive()&&project.workbook.projectId===owner)actions['instance-delete']({dataset:{id}});});return;}if(command==='delete'){if(graphObject?.kind==='instance')actions['instance-delete']({dataset:{id:graphObject.id}});else if(graphNetFocus.size===1){const n=project.nets.find(n=>n.name===[...graphNetFocus][0]);if(n)actions['net-delete']({dataset:{id:n.id}});}return;}if(command==='edit'&&graphObject?.kind==='instance')instanceForm(graphObject.id);}
  window.WIUGraphFind={open:openGraphFind,close:closeGraphFind,isOpen:graphFindVisible,next:nextGraphFind,refresh:refreshGraphFind};
  window.WIUGraphCommands={run:graphCommand,selection:()=>graphObject?A.clone(graphObject):null,can:command=>command==='paste'?true:command==='copy'?!!(graphObject||graphPinSelection.size||graphGroupFocus.size||graphNetFocus.size):command==='delete'?(graphObject?.kind==='instance'||graphNetFocus.size===1):graphObject?.kind==='instance'};
  let objectMenu=null;
  function closeObjectMenu(){if(objectMenu)objectMenu.hidden=true;}
  shell.addEventListener('contextmenu',e=>{if(!graphActive())return;const block=e.target.closest('.wb-block'),handle=e.target.closest('[data-graph-drag]')||block?.querySelector('[data-graph-drag]');if(!handle)return;e.preventDefault();selectGraphInstance(handle.dataset.graphDrag);
    if(!objectMenu){objectMenu=document.createElement('div');objectMenu.id='r111-object-menu';objectMenu.setAttribute('aria-label','所選方塊操作');document.body.append(objectMenu);objectMenu.addEventListener('click',e=>{const b=e.target.closest('[data-command]');if(b){closeObjectMenu();safe(()=>graphCommand(b.dataset.command));}});}
    objectMenu.innerHTML=[['inside',editorText('進入內部 / 建立子圖','Open / create subdiagram')],['edit','編輯 · F2'],['copy','複製 · Ctrl+C'],['cut','剪下 · Ctrl+X'],['paste','貼上 · Ctrl+V'],['duplicate','建立副本 · Ctrl+D'],['delete','刪除 · Delete']].map(([key,label])=>'<button type="button" data-command="'+key+'">'+label+'</button>').join('');objectMenu.hidden=false;objectMenu.style.left=Math.max(8,Math.min(e.clientX,window.innerWidth-210))+'px';objectMenu.style.top=Math.max(8,Math.min(e.clientY,window.innerHeight-240))+'px';objectMenu.querySelector('button').focus();
  });
  window.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#r111-object-menu'))closeObjectMenu();},true);
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;if(e.key==='Escape')closeObjectMenu();},true);


  let netNavigation=null,netReviewCache=null;
  function netReview(){const key=JSON.stringify([project.workbook.projectId,project.modules,project.instances,project.nets,project.connections,project.assigns,project.parameters,project.defineConfig,project.workbook.diagrams]);if(netReviewCache?.key!==key)netReviewCache={key,value:window.WIUNetReview.index(project)};return netReviewCache.value;}
  function navigationNet(){return graphNetFocus.size===1?[...graphNetFocus][0]:null;}
  function navigationTools(hasHierarchy=!!project.hierarchy){
    const name=navigationNet();
    if(!name)return '';
    const net=netReview().net(name);
    const nav=netNavigation?.name===name && netNavigation.owner===project.workbook.projectId ? netNavigation : null;
    function endpoint(kind,title){
      const rows=net[kind];
      const row=(nav?.kind===kind && rows.find(e=>e.key===nav.key)) || rows[0];
      const pos=row?rows.indexOf(row)+1:0;
      const who=kind==='drivers'?'Driver':kind==='loads'?'Load':'雙向';
      const index=rows.length>1?' <small>'+(nav?.kind===kind?pos+' / '+rows.length:rows.length+' 個 · 首筆')+'</small>':'';
      const path=row?[row.instanceName,row.group==='—'?null:row.group,row.pin].filter(Boolean).map(esc).join('<wbr> / '):'尚無端點';
      const label=who+' '+pos+' / '+rows.length;
      return '<div class="r134-end"><button type="button" class="r134-endpoint" data-action="net-nav-list" data-kind="'+kind+'" '+(!row?'disabled ':'')+'title="'+esc(label)+'" aria-label="'+esc(label+(row?' · '+[row.instanceName,row.group,row.pin].join(' / '):''))+'"><span>'+title+index+'</span><code>'+path+'</code></button>'+
        (kind==='loads'&&rows.length>1?'<div class="r134-cycle"><button data-action="net-nav-step" data-delta="-1" aria-label="上一個 Load" title="上一個 Load">‹</button><button data-action="net-nav-step" data-delta="1" aria-label="下一個 Load" title="下一個 Load">›</button></div>':'')+'</div>';
    }
    return (hasHierarchy?'<button class="r155-trace" data-action="trace-path">跨層追線</button>':'')+'<div class="r134-paths">'+endpoint('drivers','Driver 驅動')+endpoint('loads','Load 接收')+(net.bidirectional.length?endpoint('bidirectional','雙向端點'):'')+'</div>'+
      (net.drivers.length>1?'<small class="r134-driver-warning">多個 Driver，請核對切片與驅動。</small>':'')+
      (nav?.origin?'<button data-action="net-nav-back">返回原視野</button>':'');
  }
  function navigateEndpoint(kind,key){
    const name=navigationNet();if(!name)return;
    const rows=netReview().net(name)[kind]||[],i=rows.findIndex(e=>e.key===key),e=rows[i];if(!e)return;
    if(e.assign){openDialog('assign 中間節點','<p>這條線經過運算或轉接，以下不是直接接腳-to-pin。</p><pre>'+esc(e.label)+'</pre><button data-action="net-nav-assign">查看 assign 表</button>');return;}
    const point=window.WIUTopScene.peek(project)?.points[key],sc=$('.wb-canvas-scroll',shell);if(!point||!sc){toast('目前圖面沒有此端點，請先完成背景整理。');return;}
    if(!netNavigation||netNavigation.name!==name||netNavigation.owner!==project.workbook.projectId)netNavigation={name,owner:project.workbook.projectId,origin:{zoom:graphZoom,pan:{...graphPan},scrollLeft:sc.scrollLeft,scrollTop:sc.scrollTop}};
    Object.assign(netNavigation,{kind,key,index:i,label:(kind==='loads'?'Load ':kind==='drivers'?'Driver ':'雙向 ')+(i+1)+' / '+rows.length+' · '+e.instanceName+' / '+e.group+' / '+e.pin});
    const v=window.WIUNetReview.viewAt(point,sc.clientWidth,sc.clientHeight,graphZoom);graphZoom=v.zoom;graphPan=v.pan;sc.scrollLeft=0;sc.scrollTop=0;graphReadablePending=false;graphViewportAuto=false;dialog.close();applyGraphZoom();applyGraphNetFocus();
  }
  function chooseEndpoint(kind){const name=navigationNet();if(!name)return;const rows=netReview().net(name)[kind]||[];if(rows.length===1)return navigateEndpoint(kind,rows[0].key);if(!rows.length)return;
    openDialog((kind==='drivers'?'Driver':kind==='loads'?'Load':'雙向')+' · '+name,'<p>完整接線端點，包含畫面外的接腳。請選擇要定位的端點。</p><div class="r132-endpoint-list">'+rows.map(e=>'<button data-action="net-nav-go" data-kind="'+kind+'" data-id="'+esc(e.key)+'">'+window.WIUNetReview.endpointHTML(e)+'<small>'+esc(e.direction)+' · '+esc(e.range||'1 bit')+(e.via&&e.via!==name?' · '+esc(e.via):'')+'</small></button>').join('')+'</div>');
  }
  function stepLoad(delta){const name=navigationNet();if(!name)return;const rows=netReview().net(name).loads;if(!rows.length)return;const index=netNavigation?.name===name&&netNavigation.kind==='loads'?rows.findIndex(e=>e.key===netNavigation.key):-1;const next=index<0?(delta<0?rows.length-1:0):(index+delta+rows.length)%rows.length;navigateEndpoint('loads',rows[next].key);}
  function returnNetView(){const nav=netNavigation;if(!nav?.origin||nav.owner!==project.workbook.projectId)return;graphZoom=nav.origin.zoom;graphPan={...nav.origin.pan};const sc=$('.wb-canvas-scroll',shell);if(sc){sc.scrollLeft=nav.origin.scrollLeft;sc.scrollTop=nav.origin.scrollTop;}graphReadablePending=false;graphViewportAuto=false;netNavigation=null;applyGraphZoom();applyGraphNetFocus();}
  function graphNetDetails(){const review=netReview();return [...graphNetFocus].map(name=>{const n=review.net(name),label=e=>e.instanceName+' / '+e.group+' / '+e.pin+(e.assign?' ('+e.label+')':'');return {name,range:n.net?.range||'',from:n.drivers.map(label),to:n.loads.map(label),bidirectional:n.bidirectional.map(label)};});}
  function recomputeGraphNetFocus(){
    graphNetFocus.clear();
    for(const n of graphDirectNetFocus)if(project.nets.some(x=>x.name===n))graphNetFocus.add(n);
    if(graphGroupFocus.size){
      const scene=window.WIUTopScene.create(project),helper=window.WIUGroupFocusR100;
      for(const key of [...graphGroupFocus]){
        const selected=helper.forKey(scene,key,project);
        if(!selected){graphGroupFocus.delete(key);continue;}
        for(const n of selected.nets)graphNetFocus.add(n);
      }
    }
  }
  function graphObjectCommands(pin){
    if(!graphObject||graphObject.projectId!==project.workbook.projectId)return '';
    const button=(action,label,id,extra='')=>'<button type="button" data-action="'+action+'" data-id="'+esc(id)+'" '+extra+'>'+label+'</button>';
    const caption=text=>'<strong class="r107-object r118-selection-name">'+esc(text)+'</strong>';
    if(graphObject.kind==='instance'){
      const i=project.instances.find(v=>v.id===graphObject.id),m=i&&project.modules.find(v=>v.name===i.module);
      if(!i)return '';
      const layout=window.WIUInstanceLayout.settings(project,i.id),bar=layout.shape==='bar';
      const layouts='<span class="r128-layout-tools" role="group" aria-label="方塊圖面版型">'+button('instance-shape','一般方塊',i.id,'data-shape="box" aria-pressed="'+!bar+'"')+button('instance-shape','水平長條',i.id,'data-shape="bar" aria-pressed="'+bar+'"')+(bar?button('instance-bottom','放到底部',i.id)+button('instance-compact',layout.compact?'展開全部訊號':'精簡標籤',i.id)+'<label>最小寬度 <input type="number" min="580" step="100" data-layout-width="'+esc(i.id)+'" value="'+(layout.width||580)+'" aria-label="長條最小寬度"></label>':'')+'</span>';
      return caption(i.name)+(m?button('h-in','進入內部',i.id,'class="h-enter"'):'')+layouts+(m?button('wb-open','編輯共用介面',m.id):'')+button('instance-edit','方塊參數／名稱',i.id)+button('graph-duplicate','建立副本',i.id)+button('graph-table','查看接線',i.id)+button('instance-delete','移除此方塊',i.id);
    }
    const e=pin||window.WIUGraphWiring.endpoints(project).find(v=>v.key===graphObject.id);
    if(!e)return '';
    if(e.top)return caption(e.label)+button('graph-start-at-pin','從此接線',e.key)+button('net-inspect','查看接線',e.net.id);
    const binding=e.expr===null||e.expr===undefined?'未設定':e.expr===''?'刻意不接 NC':e.expr;
    return caption(e.label+' · '+binding)+button('graph-start-at-pin',e.expr==null?'從此接線':'從此改接',e.key)+
      (window.WIUInstanceLayout.settings(project,e.instance).shape==='bar'?button('bar-pin-side','移到上緣',e.key,'data-side="top"')+button('bar-pin-side','移到下緣',e.key,'data-side="bottom"'):'')+button('pin-connect','設定接線',e.key)+(e.port.direction!=='output'?button('pin-quick-constant','接 0',e.key,'data-value="0"')+button('pin-quick-constant','接 1',e.key,'data-value="1"')+button('connection-choice','其他常數',e.key,'data-kind="constant"'):'')+
      button('connection-choice','刻意不接 NC',e.key,'data-kind="open"')+button('graph-table','查看表格',e.instance,'data-pin="'+esc(e.key)+'"');
  }
  function selectGraphInstance(id){
    if(!project.instances.some(i=>i.id===id))return;
    graphPinSelection.clear();
    graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();graphPinHint='';
    graphObject={kind:'instance',id,projectId:project.workbook.projectId};
    if(graphStart){finishGraphConnection();refreshGraphConnection();}else applyGraphNetFocus();
  }
  function locateGraphInstance(id){
    if(!finishEdit()||!project.instances.some(i=>i.id===id))return;
    const source=project;go('graph');
    // Use the queued pin canvas's preview or cache, never route just to locate a block.
    window.WIUInteractionR128.paint('pin-location',()=>{
      if(project!==source||!graphActive())return;
      const b=window.WIUTopScene.peek(project)?.placed.find(x=>x.instance.id===id),sc=$('.wb-canvas-scroll',shell);
      if(!b||!sc)return;
      selectGraphInstance(id);
      previousGraphView={zoom:graphZoom,pan:{...graphPan}};
      graphZoom=Math.max(Math.min(1,(sc.clientWidth-64)/b.width),graphZoom||1);sc.scrollLeft=0;sc.scrollTop=0;
      graphViewportAuto=false;graphPan={x:sc.clientWidth/2-(b.x+b.width/2)*graphZoom,y:Math.min(80,sc.clientHeight/4)-b.y*graphZoom};applyGraphZoom();
      $$('[data-graph-drag]',shell).find(h=>h.dataset.graphDrag===id)?.focus({preventScroll:true});
    });
  }
  function showGroupPorts(){
    const scene=window.WIUTopScene.create(project),sections=[];
    for(const key of graphGroupFocus){
      const g=window.WIUGroupFocusR100.forKey(scene,key,project);if(!g)continue;
      const members=[...new Set(g.groups.flatMap(x=>x.members||[]))],inst=project.instances.find(i=>i.id===g.group.instance);
      sections.push('<h3>'+esc((inst?.name||'Top')+' / '+g.group.name)+'</h3><ul>'+members.map(n=>'<li><code>'+esc(n)+'</code></li>').join('')+'</ul>');
    }
    if(sections.length)openDialog('選取分組的接腳',sections.join(''));
  }
  function removeGraphInstance(id){
    if(project.hierarchy||hRoot){W.removeInstanceWithLayout(project,id);project.orgEdited=true;}
    else project=drawingActions.remove(project,{blocks:[id],keepDefinitions:true}).project;
    const owns=key=>String(key||'').startsWith(id+'::');
    if(graphObject?.id===id||graphObject?.id.startsWith(id+'::'))graphObject=null;
    if(owns(graphStart))finishGraphConnection();
    selected.clear();instanceFilter='';
  }
  function followSelectedNet(destination){
    if(tab!=='graph'||!navigationNet())return false;
    const name=navigationNet(),review=netReview();
    const edges=window.WIUGroupDiagram.model(project,review).edges;
    const matches=edges.flatMap(e=>e.members.filter(m=>m.net===name));
    if(!matches.length){
      if(destination==='table'){resetFilters();filter=name;connectionView='table';go('connections');return true;}
      toast('此線沒有直接的兩端. 請到表格確認運算式與接腳.');return true;
    }
    const pin=netNavigation?.name===name?netNavigation.key:graphObject?.kind==='pin'?graphObject.id:'';
    const subset=matches.filter(m=>[m.from.key,m.to.key].includes(pin));
    const choices=subset.length===1?subset:matches;
    if(choices.length===1)return followMember(choices[0],destination);
    openDialog('選擇 '+name+' 的分支','<div class="r149-paths">'+choices.map((m,i)=>'<button type="button" data-route-choice="'+i+'">'+esc(m.from.label)+' → '+esc(m.to.label)+'</button>').join('')+'</div>');
    for(const b of dialog.querySelectorAll('[data-route-choice]'))b.onclick=()=>followMember(choices[+b.dataset.routeChoice],destination);
    return true;
  }
  function followMember(m,destination){
    if(!m)return false;
    const review=netReview(),from=review.byKey.get(m.from.key),to=review.byKey.get(m.to.key);
    if(!from||!to)return false;
    const left=from.top?'@top':from.instance,right=to.top?'@top':to.instance;
    activeModule='top';
    if(destination==='pair'&&left!==right){
      pairUI.trace(from,to,m.net);
      go('pairGraph');return true;
    }
    resetFilters();connectionScope={left,right,keys:[from.key,to.key],net:m.net};scopeOwner=project.workbook.projectId;
    focusedPin='';connectionView='table';go('connections');return true;
  }
  function openGraphTable(data={},mode='table'){
    if(currentView==='diagram'){
      // Table navigation from a sheet must not inherit a hidden canvas selection.
      go('connections',mode);return;
    }
    if(tab==='connections'){
      if(connectionView==='cards'&&mode==='table'){connectionView='table';if(!graphTableOrigin?.pinKey)instanceFilter='';render();return;}
      if(connectionView==='multi'&&mode==='table'&&finishEdit()&&!hPending){connectionView='table';render();}
      return;
    }
    if(mode==='table'&&!data.pin&&!data.id&&followSelectedNet('table'))return;
    if(mode==='table'&&tab==='groupGraph'&&followMember(groupUI.member(),'table'))return;
    if(tab==='pairGraph'&&followMember(pairUI.member(),'table'))return;
    if(tab==='pairGraph'){
      resetFilters();connectionScope=pairUI.scope();scopeOwner=project.workbook.projectId;
      focusedPin='';connectionView='table';go('connections');return;
    }
    const sc=$('.wb-canvas-scroll',shell);
    if(sc)graphTableOrigin={projectId:project.workbook.projectId,scrollX:sc.scrollLeft,scrollY:sc.scrollTop,filter,instanceFilter,onlyUnbound,selected:[...selected],connectionView,focusedPin};
    const obj=tab==='graph'&&graphObject?.projectId===project.workbook.projectId?graphObject:null;
    const pin=mode==='multi'?'':data.pin||(!data.id&&obj?.kind==='pin'?obj.id:'');
    const row=pin&&A.pinRows(project).find(r=>r.key===pin);
    const id=data.id||row?.instance||(obj?.kind==='instance'?obj.id:'');
    resetFilters();connectionView='table';
    if(project.instances.some(i=>i.id===id))instanceFilter=id;
    focusedPin=row?.key||'';
    if(row){filter=row.port.name;selected.add(row.key);if(graphTableOrigin)graphTableOrigin.pinKey=row.key;}
    go('connections',mode);
  }
  function selectGraphGroup(key,append=false){
    graphPinSelection.clear();
    graphObject=null;graphPinHint='';
    if(!append){graphDirectNetFocus.clear();graphGroupFocus.clear();}
    if(append&&graphGroupFocus.has(key))graphGroupFocus.delete(key);
    else graphGroupFocus.add(key);
    recomputeGraphNetFocus();applyGraphNetFocus();
  }
  function applyGraphNetFocus(){
    const canvas=$('.wb-canvas',shell);if(!canvas)return;
    if(graphPinOwner!==project.workbook.projectId)graphPinSelection.clear();
    for(const el of $$('[data-graph-copy-pin]',canvas))el.setAttribute('aria-pressed',String(graphPinSelection.has(el.dataset.graphCopyPin)));
    let inspected;
    if(graphObject?.kind==='pin'&&graphObject.projectId===project.workbook.projectId){
      inspected=window.WIUGraphWiring.endpoints(project).find(e=>e.key===graphObject.id);
      if(!inspected){graphObject=null;graphPinHint='';}
      else {
        const net=inspectedNet(inspected)?.name||'';
        if(net!==graphObject.net){
          if(graphObject.net)graphDirectNetFocus.delete(graphObject.net);
          if(net)graphDirectNetFocus.add(net);
          graphObject.net=net;recomputeGraphNetFocus();
        }
      }
    }
    const existing=new Set(project.nets.map(n=>n.name));
    for(const n of [...graphNetFocus])if(!existing.has(n))graphNetFocus.delete(n);
    const active=graphNetFocus.size>0||graphGroupFocus.size>0;canvas.classList.toggle('r86-net-focus',active);
    for(const el of $$('[data-wire-net]',canvas))el.classList.toggle('r86-net-chosen',graphNetFocus.has(el.getAttribute('data-wire-net')));
    for(const el of $$('[data-net-label]',canvas))el.classList.toggle('r86-net-chosen',graphNetFocus.has(el.getAttribute('data-net-label')));
    for(const el of $$('[data-wire-name]',canvas))el.classList.toggle('r86-net-chosen',graphNetFocus.has(el.dataset.wireName));
    for(const el of $$('[data-graph-group],[data-graph-group-select]',shell)){
      const chosen=graphGroupFocus.has(el.dataset.graphGroup||el.dataset.graphGroupSelect);
      el.classList.toggle('r100-group-chosen',chosen);
      if(el.hasAttribute('aria-pressed'))el.setAttribute('aria-pressed',String(chosen));
    }
    const groupPicker=$('[data-graph-group-picker]',shell);
    if(groupPicker){
      const multi=groupPicker.querySelector('[data-multi-group]'),count=graphGroupFocus.size;
      if(multi){multi.hidden=count<2;multi.textContent='已追蹤 '+count+' 個分組';}
      groupPicker.value=count>1?'__multiple__':count===1?[...graphGroupFocus][0]:'';
    }
    const instanceId=graphObject?.kind==='instance'&&graphObject.projectId===project.workbook.projectId?graphObject.id:'';
    for(const b of $$('[data-graph-drag]',canvas))b.setAttribute('aria-pressed',String(b.dataset.graphDrag===instanceId));
    const instancePicker=$('#r95-instance-select',shell);if(instanceId&&instancePicker)instancePicker.value=instanceId;
    const located=netNavigation?.owner===project.workbook.projectId&&netNavigation?.name===navigationNet()?netNavigation.key:null;
    for(const el of $$('[data-action="wb-pin"]',canvas))el.classList.toggle('r132-located',el.dataset.id===located);
    for(const el of $$('[data-graph-drag]',canvas))el.closest('.wb-block')?.classList.toggle('r132-located-block',!!located&&located.split('::')[0]===el.dataset.graphDrag);
    const commands=graphStart?'':graphObjectCommands(inspected);
    const status=$('[data-net-focus-status]',shell),tip=$('.r87-canvas-tip',shell);
    if(tip)tip.hidden=active||!!graphPinHint||!!commands;
    if(status){
      status.hidden=!active&&!graphPinHint&&!commands;
      if(active){
        const info=project.nets.filter(n=>graphNetFocus.has(n.name));
        const tools=commands?'<div class="r118-object-tools">'+commands+'</div>':'';
        const title=info.length===1?'Net':(graphGroupFocus.size?'Group '+graphGroupFocus.size+' 個 · ':'')+'追蹤 '+info.length+' 條線';
        const names=info.slice(0,4).map(x=>'<code>'+esc(x.name+(x.range||''))+'</code>').join(' ')+(info.length>4?' <small>＋'+(info.length-4)+'</small>':'');
        const groupActions=graphGroupFocus.size?'<button data-action="graph-group-ports">組內接腳</button><button data-action="graph-group-batch">批次設定組內接腳</button>':'';
        const body=tools+'<div class="r134-net-name"><div><span>'+title+'</span>'+names+'</div>'+(info.length===1?'<div class="wiu-wire-actions"><button data-branch-edit="net">改線名</button><button data-branch-edit="label">線段標籤</button></div>':'')+'</div>'+navigationTools(!!whole().hierarchy)+groupActions+'<button data-graph-net-details>端點詳情</button><button data-graph-clear-net title="取消追蹤" aria-label="取消追蹤">×</button>';
        if(status._traceMarkup!==body || !status.querySelector('.r134-net-name')){
          const focus=status.contains(document.activeElement)?document.activeElement.dataset:null;
          status.innerHTML=body;status._traceMarkup=body;
          if(focus){const keys=Object.entries(focus);if(keys.length)[...status.querySelectorAll('button')].find(b=>keys.every(([k,v])=>b.dataset[k]===v))?.focus({preventScroll:true});}
        }
      }else if(commands){status.innerHTML='<span class="r118-object-tools">'+commands+'</span><button type="button" data-graph-clear-net aria-label="取消選取">×</button>';}
      else if(graphPinHint){status.innerHTML='<span class="r87-net-names">'+esc(graphPinHint)+'<\/span><button data-graph-clear-net aria-label="關閉提示">×<\/button>';}
      else status.innerHTML='';
    }
  }
  function selectGraphNet(name,append=false,object=null){
    const exists=project.nets.some(n=>n.name===name);if(!exists)return;
    graphPinSelection.clear();
    if(navigationNet()!==name)netNavigation=null;graphObject=object;graphPinHint='';
    if(!append){graphDirectNetFocus.clear();graphGroupFocus.clear();}
    if(append&&graphDirectNetFocus.has(name))graphDirectNetFocus.delete(name);else graphDirectNetFocus.add(name);
    recomputeGraphNetFocus();applyGraphNetFocus();
  }
  function clearGraphNetFocus(){
    graphPinSelection.clear();
    graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();netNavigation=null;
    graphObject=null;graphPinHint='';applyGraphNetFocus();
  }
  function selectGraphPinForCopy(key,append=false){
    if(graphPinOwner!==project.workbook.projectId)graphPinSelection.clear();
    graphPinOwner=project.workbook.projectId;
    const end=window.WIUGraphWiring.endpoints(project).find(e=>e.key===key);if(!end)return;
    if(graphStart||graphConnectMode){finishGraphConnection();refreshGraphConnection();}
    graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();netNavigation=null;
    if(!append)graphPinSelection.clear();
    if(append&&graphPinSelection.has(key))graphPinSelection.delete(key);else graphPinSelection.add(key);
    graphObject=graphPinSelection.size===1?{kind:'pin',id:[...graphPinSelection][0],projectId:project.workbook.projectId}:null;
    graphPinHint=graphPinSelection.size?'已選 '+graphPinSelection.size+' 個訊號 · Ctrl+C 複製':'';
    applyGraphNetFocus();
  }
  function showAtlas(){
    if(hPending||pendingField){toast('請先完成目前修改.');return;}
    const root=whole(),pages=window.WIUPageAtlas.plan(root);
    const preview=pages.map(r=>'<li><b>P'+String(r.index+1).padStart(3,'0')+'</b><span class="at-path">'+r.names.map(esc).join(' › ')+'</span></li>').join('');
    openDialog('多頁 Visio · '+pages.length+' 頁','<div class="atlas155"><p>每條方塊路徑各一頁. 用方塊標題開啟子頁, 用「上一層」回到原方塊.</p><ol>'+preview+
      '</ol><p>在安裝 Visio 的 Windows 執行下載的 VBS, 會在同一資料夾建立 .vsdx. 既有檔案會保留.</p><small>使用固定圖形和快速走線. 不包含動態黏合, 不取代 RTL 檢查. 黑盒只畫在父頁.</small></div>',
      '下載多頁 VBS',async()=>{
       if(root!==whole())throw Error('設計已變更, 請重新預覽.');
       const result=await drawingTask('atlas');
       if(!result)return;
       const s=result.vbs,a=new Uint8Array(2+2*s.length),dv=new DataView(a.buffer);
       dv.setUint16(0,0xfeff,true);
       for(let i=0;i<s.length;i++)dv.setUint16(i*2+2,s.charCodeAt(i),true);
       download(root.top+'-hierarchy-'+window.WIURelease.label.split(' ').at(-1)+'.vbs',a,'application/octet-stream');
       toast('已匯出 '+result.pages+' 頁. 在 Visio 中可用方塊標題上的超連結切換頁面.');
      });
  }
  async function downloadVisioWithGates(mode='native-routed'){
    let result;
    try{result=await drawingTask('export',{mode});if(!result)return false;}
    catch(error){
      openDialog('無法產生 VBS 圖面','<p>原生與固定圖形的產生流程未能完成。這不是要求先排除電氣或跳線警告：</p><pre style="white-space:pre-wrap">'+esc(error.message||error)+'</pre>');
      return false;
    }
    if(result.preparedSnapshot)commit(()=>{project.workbook.graphAutoR99=result.preparedSnapshot;});
    const content=result.vbs,bytes=new Uint8Array(2+content.length*2),data=new DataView(bytes.buffer);data.setUint16(0,0xfeff,true);
    for(let i=0;i<content.length;i++)data.setUint16(2+i*2,content.charCodeAt(i),true);
    download(filename()+'-top-visio-'+VERSION+'-'+(result.actualMode==='fixed-fallback'?'fixed-fallback':mode)+'.vbs',bytes,'application/octet-stream');
    const d=result.diagnostics,n=d.warnings.reduce((n,x)=>n+(x.count||1),0);
    toast('VBS 已產生並送出下載'+(result.fallbackError?'（固定圖形備用，沒有動態 GlueTo）':'')+'。'+(n?n+' 項提醒已保留在檢查與 VBS 檔頭；不阻擋下載。':'')+(d.electricalIssues.length?'電氣檢查未通過，這份檔案只是目前圖面。':'')+' Windows Visio 尚待實機核對。');
    return true;
  }
  async function previewGroupSpacing(){
    if(drawingBusy){toast('圖面工作正在執行');return;}
    const D=window.WIUGroupDiagram,before=JSON.stringify(project),hidden=new Set(groupUI.getHidden()),state=project.workbook.groupDiagram||{},model=D.model(project,netReview());
    const current=D.draw(model,hidden,state),summary=s=>{const q=D.quality(s);return '方塊重疊 '+q.blocks+' · 線距不足 '+q.spacing+' · 異網重疊 '+q.overlaps+' · 未完成跳線 '+q.unresolved+' · 無安全路徑 '+q.blocked;};
    drawingBusy=true;let canceled=false,best=null;
    openDialog('整理簡化排版','<p data-group-spacing-progress>依分組數量收緊方塊, 保留側別與順序. 可關閉取消.</p>');
    const cancel=()=>{canceled=true;};dialog.addEventListener('close',cancel,{once:true});
    try{
      for(const factor of [1,1.15,1.35,1.5,1.8]){
        await new Promise(resolve=>setTimeout(resolve,20));if(canceled||before!==JSON.stringify(project))return;
        const next={...A.clone(state),compactNodes:{},labels:{},compactSpacing:factor};
        const picture=D.draw(model,hidden,next);
        if(!best||D.score(picture.scene)<D.score(best.picture.scene))best={state:next,picture};
        if(!D.score(best.picture.scene))break;
      }
    }finally{drawingBusy=false;dialog.removeEventListener('close',cancel);}
    if(canceled||before!==JSON.stringify(project)||!best)return;
    const svg=p=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(p.svg);
    openDialog('簡化排版 · 變更預覽','<p>保留分組的側別與順序. 方塊大小依分組數量收緊, 不修改詳細圖或電氣連線. 套用可一次復原.</p><p>圖面尺寸: '+Math.round(current.width)+' × '+Math.round(current.height)+' → '+Math.round(best.picture.width)+' × '+Math.round(best.picture.height)+'</p><div class="r118-layout-compare"><figure><figcaption>目前 · '+esc(summary(current.scene))+'</figcaption><img alt="目前分組排列" src="'+svg(current)+'"></figure><figure><figcaption>預覽 · '+esc(summary(best.picture.scene))+'</figcaption><img alt="緊湊分組排列" src="'+svg(best.picture)+'"></figure></div>','套用簡化排版',()=>{if(before!==JSON.stringify(project))throw Error('專案已變更, 請重新預覽');commit(()=>{project.workbook.groupDiagram=best.state;},'已套用簡化排版, 可一次復原.',{scope:'top',label:'整理簡化排版',presentationOnly:true});dialog.close();});
  }
  async function previewGraphLayout(kind){
    if(kind==='arrange'&&(project.workbook.layoutLocks||[]).length){scopedLayoutForm();return;}
    const G=window.WIUTopScene,before=JSON.stringify(project),plan=await drawingTask('layout',{kind});if(!plan)return;if(JSON.stringify(project)!==before){toast('專案已變更，請重新預覽。');return;}
    const title={arrange:'整理 Block 與 Top ports',repair:'修復線距與擴大空間',fine:'精細局部修復',optimize:'重新自動走線'}[kind];
    const picture=scene=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(G.svg(scene));
    const summary=scene=>{const q=scene.routeQualityR98?.summary||{};return '安全衝突 '+(q.finalInvalid||0)+' · 線距不足 '+(q.parallelSpacing?.count||0)+' · 異網重疊 '+(scene.crossingSummary?.overlaps||0)+' · 跳線 '+(scene.crossingSummary?.bridges||0)+' · 未完成 '+(scene.crossingSummary?.unresolved||0);};
    openDialog(title+' · 變更預覽','<p>'+esc(kind==='arrange'?'重新安排 Block 與 Top ports，並整理接線。':kind==='fine'?'每輪約 8 秒的局部線距與轉角搜尋；完成檢查後顯示結果，可隨時取消。':kind==='optimize'?'重新計算路徑，取代手動走線；需要時擴大空間，保留鎖定 Block。':'先擴大不足的走線空間，再比較重排結果；保留手動線與鎖定 Block，不修改電氣接線。')+'</p><p>'+esc(plan.note||'')+'</p><p>圖面尺寸：'+Math.round(plan.before.width)+' × '+Math.round(plan.before.height)+' → '+Math.round(plan.after.width)+' × '+Math.round(plan.after.height)+'</p><p>將移動 '+plan.moved+' 個 Block。套用是一筆可復原操作；取消不變更設計。</p><div class="r118-layout-compare"><figure><figcaption>目前 · '+summary(plan.before)+'</figcaption><img alt="目前排列" src="'+picture(plan.before)+'"></figure><figure><figcaption>預覽 · '+summary(plan.after)+'</figcaption><img alt="變更後排列" src="'+picture(plan.after)+'"></figure></div>',plan.unchanged?null:'套用 '+title,()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新預覽。');commit(()=>{project=plan.project;},'已套用 '+title+'，可一次復原。',{label:title,scope:'top'});dialog.close();});
  }
  function optimizeGraphRoutes(){previewGraphLayout('optimize');}
  function repairGraphJumps(){previewGraphLayout('repair');}
  function showGraphCrossingReview(){
    if(!window.WIUTopScene.peek(project)||window.WIUTopScene.peek(project).previewOnly){go('graph');toast('圖面目前為快速預覽，請先完成背景整理，再查看交叉檢查。');return;}
    const scene=window.WIUTopScene.create(project),summary=scene.crossingSummary,issueList=scene.crossingIssues,quality=scene.routeQualityR98?.summary,spacing=quality?.parallelSpacing?.count||0;
    const locate=issue=>Number.isFinite(issue.x)&&Number.isFinite(issue.y)?'<button type="button" data-action="graph-jump" data-graph-x="'+Math.round(issue.x)+'" data-graph-y="'+Math.round(issue.y)+'">定位 ('+Math.round(issue.x)+', '+Math.round(issue.y)+')</button>':'';
    const gapIssues=quality?.parallelSpacing?.issues||[];
    const gapRows=gapIssues.slice(0,40).map((issue,index)=>'<tr><td>'+(index+1)+'</td><td><code>'+esc(issue.netA)+' / '+esc(issue.netB)+'</code></td><td>'+(issue.horizontal?'水平':'垂直')+'</td><td>'+issue.gap.toFixed(1)+' / '+issue.required+'</td><td>'+locate(issue)+'</td></tr>').join('');
    const clearanceDetail=issue=>{
      const c=issue.clearances?.find(v=>Number.isFinite(v.gap));
      return c?'（'+esc(c.netA)+' / '+esc(c.netB)+'，淨距 '+c.gap.toFixed(1)+'，需求 '+c.required+'）':'';
    };
    const rows=issueList.slice(0,150).map((issue,index)=>'<tr><td>'+(index+1)+'</td><td>'+esc(issue.reason||(issue.kind==='overlap'?'不同線共線':'跳線排版尚未完成'))+clearanceDetail(issue)+'</td><td><code>'+esc(issue.nets.join(' / '))+'</code></td><td>'+locate(issue)+'</td></tr>').join('');
    const gates=window.WIUTopScene.exportDiagnostics(project);
    const gatesMarkup='<p><b>VBS 下載：</b>'+(gates.canExport?'目前圖面可產生 VBS；電氣與幾何提醒都不阻擋下載。':'圖面產生失敗：'+esc(gates.blockers.map(x=>x.message).join('；')))+'</p>'+(gates.electricalIssues.length?'<p class="a-note a-warn"><b>電氣檢查：</b>'+esc(gates.electricalIssues.slice(0,10).map(x=>x.code+' '+x.message).join('；'))+'。圖面可下載不代表設計通過。</p>':'');
    const count=V.geometryCount(scene);
    const body=gatesMarkup+'<p><b>圖面品質 · '+count.toLocaleString('en-US')+' 項幾何提醒</b> · 僅供排版參考，不影響 RTL 匯出。</p><p>相同線的分岔才畫接點；不同線正交跨線由連續線路本體形成跳線。不同線共用同一條線段不能用半圓表示，需調整線路。<\/p>'+
      '<p><b>本張圖：<\/b>'+summary.branches+' 條可繪製分支、'+summary.bridges+' 個正交／曲線交叉跳線、'+summary.junctions+' 個接點、'+summary.overlaps+' 處異源共線、'+(summary.sharedSourceLeads||0)+' 處同源短引出、'+summary.unresolved+' 處無法安全放置跳線；自動改道 '+summary.trackMoves+' 段。<\/p>'+
      '<p>相鄰線的外緣淨距：水平至少 2 pad（28 單位），垂直至少 1 pad（14 單位）。線距不足 '+spacing+' 項，接腳或 Block 安全距離不足 '+(quality?.finalInvalid||0)+' 條。</p>'+
      (scene.autoSize?.active?'<p><b>Top 自動排版／擴張：<\/b>寬度 +'+scene.autoSize.widthAdded+'，高度 +'+scene.autoSize.heightAdded+'，重排 '+scene.autoSize.changedInstances+' 個 Block。網站及 Visio 使用同一份座標。<\/p>':'')+
      '<p>點「定位」直接跳到交叉處，不必自己找座標；這是圖面品質警告，不代表 RTL 線斷開，也不要求先手動整理才能下載 VBS。<\/p><button type="button" data-tool-tab="check">前往設計檢查</button><button type="button" data-action="graph-visio-routed">下載目前 VBS<\/button><button type="button" data-action="graph-repair-jumps">修復線距與擴大空間<\/button>'+
      (gapRows?'<h3>平行線間距不足（前 40 組）<\/h3><div class="a-tablebox"><table class="a-table"><thead><tr><th>#<\/th><th>訊號 A / B<\/th><th>方向<\/th><th>淨距 / 需求<\/th><th>位置<\/th><\/tr><\/thead><tbody>'+gapRows+'<\/tbody><\/table><\/div>':'')+
      (rows?'<div class="a-tablebox" style="max-height:400px;overflow:auto"><table class="a-table"><thead><tr><th>#<\/th><th>狀態<\/th><th>線名稱<\/th><th>圖面座標<\/th><\/tr><\/thead><tbody>'+rows+'<\/tbody><\/table><\/div>':'<p>未偵測到無法安全繪製的交叉或共線。<\/p>')+
      (issueList.length>150?'<p>僅列出前 150 項；所有衝突仍計入總數。<\/p>':'');
    openDialog('Top 路由與交叉檢查',body);
  }
  function jumpGraphIssue(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    if(dialog.open)dialog.close();
    if(currentView!=='assembly'||tab!=='graph'){
      tab='graph';view('assembly');render();
    }
    const sc=$('.wb-canvas-scroll',shell),canvas=$('.wb-canvas',shell);
    if(!sc||!canvas){toast('無法定位：Top 接線圖尚未開啟');return;}
    graphReadablePending=graphViewportAuto=false;graphZoom=Math.max(.7,Math.min(1.5,Number(graphZoom)||1));
    graphPan={x:(sc.clientWidth||800)/2-x*graphZoom,y:(sc.clientHeight||600)/2-y*graphZoom};
    applyGraphZoom();
    const dot=document.createElement('div');dot.className='r102-issue-marker';
    dot.style.cssText='position:absolute;z-index:999;left:'+(x-12)+'px;top:'+(y-12)+'px;width:24px;height:24px;border:4px solid #dd394d;border-radius:50%;box-shadow:0 0 0 10px rgba(221,57,77,.14);background:rgba(221,57,77,.15);pointer-events:none;';
    canvas.append(dot);
    setTimeout(()=>dot.remove(),5000);
    toast('已定位 ('+Math.round(x)+', '+Math.round(y)+')；紅圈為原始檢查位置。');
  }
  function showGraphNetDetails(){
    const lines=graphNetDetails().map(x=>'<div class="r87-net-detail"><h3><code>'+esc(x.name+x.range)+'<\/code><\/h3><p><b>起點：<\/b>'+esc(x.from.join('、')||'尚未辨識')+'<\/p><p><b>終點：<\/b>'+esc(x.to.join('、')||'尚未辨識')+'<\/p>'+(x.bidirectional.length?'<p><b>雙向：</b>'+esc(x.bidirectional.join('、'))+'</p>':'')+'<\/div>').join('');
    openDialog('目前追蹤的線',lines||'<p>尚未選取連線。<\/p>');
  }
  let selectedBranch,branchEditor;
  function branchAt(hit,event){
    const edge=window.WIUTopScene.peek(project)?.edges.find(e=>e.routeKey===hit.dataset.branchKey);
    if(!edge)return;
    const svg=hit.ownerSVGElement,point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(hit.getScreenCTM().inverse());
    selectedBranch={routeKey:edge.routeKey,net:edge.net,at:window.WIUWireLabels.fraction(edge,local),
      clientX:event.clientX,clientY:event.clientY};
  }
  function closeBranchEditor(){const current=branchEditor;branchEditor=null;if(current){document.removeEventListener('pointerdown',current.outside,true);current.form.remove();}}
  function editBranch(mode,anchor,existing){
    if(branchEditor&&!branchEditor.finish())return;
    const name=existing?project.nets.find(n=>n.id===existing.netId)?.name:navigationNet();
    const net=project.nets.find(n=>n.name===name),scene=window.WIUTopScene.peek(project);
    const edge=scene?.edges.find(e=>e.routeKey===(existing?.routeKey||selectedBranch?.routeKey)&&e.net===name)||scene?.edges.find(e=>e.net===name);
    if(!net||!edge)return;
    const selection=selectedBranch?.routeKey===edge.routeKey?selectedBranch:null;
    const label=existing||{id:'label_'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)),routeKey:edge.routeKey,netId:net.id,at:selection?.at??.5};
    const initial=mode==='net'?name:existing?.text||'',form=document.createElement('form');
    form.className='wire-inline-editor';form.setAttribute('aria-label',mode==='net'?'編輯整條線名稱':'編輯線段標籤');
    form.innerHTML='<label><strong></strong><input autocomplete="off" spellcheck="false"></label><small role="status"></small>';
    const input=form.querySelector('input'),hint=form.querySelector('small');
    form.querySelector('strong').textContent=mode==='net'?'整條線名稱':'此線段的圖面標籤';
    hint.textContent=mode==='net'?'連動端點、RTL 與 org · Enter 套用 · Esc 取消':'只顯示在這個分支 · 清空可移除 · Esc 取消';
    input.value=initial;if(mode!=='net')input.maxLength=120;
    const where=anchor?.getBoundingClientRect(),svg=shell.querySelector('#topSceneSvg');
    let x=where?.left??innerWidth/2,y=where?.bottom??innerHeight/2;
    if(svg){
      const at=window.WIUWireLabels.position(edge,label.at),matrix=svg.getScreenCTM();
      if(at&&matrix){
        const pt=svg.createSVGPoint();pt.x=at.x;pt.y=at.y;
        const screen=pt.matrixTransform(matrix);
        if(screen.x>0&&screen.x<innerWidth&&screen.y>0&&screen.y<innerHeight){x=screen.x;y=screen.y;}
      }
    }
    if(!anchor&&selection){x=selection.clientX;y=selection.clientY;}
    form.style.left=Math.max(6,Math.min(x,innerWidth-302))+'px';form.style.top=Math.max(6,Math.min(y+5,innerHeight-112))+'px';
    (document.fullscreenElement||document.body).append(form);
    function finish(){
      if(branchEditor?.form!==form)return true;
      const value=input.value.trim();
      if(value===initial){closeBranchEditor();return true;}
      try{
        commit(()=>{
          if(mode==='net'){A.renameNet(project,net.id,value);project.orgEdited=true;}
          else window.WIUWireLabels.set(project,label,value);
        },'',{label:mode==='net'?'線名 '+name+' → '+value:'編輯線段標籤'});
        closeBranchEditor();selectGraphNet(mode==='net'?value:name);return true;
      }catch(error){hint.textContent=error.message;input.setAttribute('aria-invalid','true');return false;}
    }
    function outside(event){if(!form.contains(event.target)&&!finish()){event.preventDefault();event.stopImmediatePropagation();input.focus();}}
    branchEditor={form,finish,outside};document.addEventListener('pointerdown',outside,true);form.onsubmit=e=>{e.preventDefault();finish();};
    input.oninput=()=>input.removeAttribute('aria-invalid');
    input.onkeydown=e=>{e.stopPropagation();if(e.isComposing||e.keyCode===229){if(e.key==='Enter')e.preventDefault();return;}
      if(e.key==='Escape'){e.preventDefault();closeBranchEditor();}else if(e.key==='Enter'){e.preventDefault();finish();}};
    form.onfocusout=e=>{if(!form.contains(e.relatedTarget))finish();};input.focus({preventScroll:true});input.select();
  }
  function beginGraphLabelEdit(label){
    if(!label||!label.isConnected)return;
    label.readOnly=false;label.dataset.wireEditing='true';
    label.focus({preventScroll:true});label.select();
  }
  shell.addEventListener('pointerdown',e=>{
    const label=e.target.closest?.('[data-wire-name]');if(!label||e.button!==0)return;
    e.stopImmediatePropagation();
    if(e.ctrlKey||e.metaKey){e.preventDefault();selectGraphNet(label.dataset.wireName,true);return;}
    if(label.readOnly){e.preventDefault();document.activeElement?.blur();selectGraphNet(label.dataset.wireName,false);beginGraphLabelEdit(label);}
  },true);
  // Don't allow canvas pan/pointer capture to swallow a Group title click.
  // This must run in capture phase, before normal panning can claim the pointer.
  shell.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.target.closest?.('[data-graph-group],[data-graph-group-select],[data-graph-copy-pin]'))return;
    e.stopImmediatePropagation();
  },true);
  shell.addEventListener('click',e=>{
    const portName=e.target.closest('[data-graph-copy-pin]');
    if(portName&&graphActive()){e.preventDefault();e.stopImmediatePropagation();selectGraphPinForCopy(portName.dataset.graphCopyPin,e.ctrlKey||e.metaKey);return;}
    const group=e.target.closest('[data-graph-group],[data-graph-group-select]');
    if(group){e.preventDefault();e.stopImmediatePropagation();selectGraphGroup(group.dataset.graphGroup||group.dataset.graphGroupSelect,e.ctrlKey||e.metaKey);return;}
    const clear=e.target.closest('[data-graph-clear-net]');if(clear){e.preventDefault();e.stopImmediatePropagation();clearGraphNetFocus();return;}
    if(e.target.closest('[data-graph-net-details]')){e.preventDefault();e.stopImmediatePropagation();showGraphNetDetails();return;}
    const label=e.target.closest('[data-wire-name]');
    if(label&&label.readOnly){e.preventDefault();e.stopImmediatePropagation();return;}
    const tag=e.target.closest('[data-branch-label]');if(tag){const label=project.workbook.wireLabels?.find(l=>l.id===tag.dataset.branchLabel);if(label){e.preventDefault();e.stopImmediatePropagation();editBranch('label',tag,label);}return;}
    const edit=e.target.closest('[data-branch-edit]');if(edit){e.preventDefault();e.stopImmediatePropagation();editBranch(edit.dataset.branchEdit,edit);return;}
    const hit=e.target.closest('[data-wire-hit]');if(hit){branchAt(hit,e);e.preventDefault();e.stopImmediatePropagation();selectGraphNet(hit.dataset.wireHit,e.ctrlKey||e.metaKey);return;}
    if((graphObject||graphNetFocus.size||graphGroupFocus.size||graphPinSelection.size)&&e.target.closest('.wb-canvas')&&!e.target.closest('button,input,[data-graph-drag],[data-top-drag]'))clearGraphNetFocus();
  },true);
  shell.addEventListener('dblclick',e=>{const hit=e.target.closest?.('[data-wire-hit]');if(hit){e.preventDefault();e.stopImmediatePropagation();branchAt(hit,e);selectGraphNet(hit.dataset.wireHit);editBranch('label');return;}
    const label=e.target.closest?.('[data-wire-name]');
    if(label){e.preventDefault();e.stopImmediatePropagation();beginGraphLabelEdit(label);}
  },true);
  shell.addEventListener('keydown',e=>{
    if(e.isComposing||e.keyCode===229)return;
    const label=e.target.closest?.('[data-wire-name]');
    if(label&&label.readOnly){
      if(e.key==='F2'){e.preventDefault();e.stopImmediatePropagation();beginGraphLabelEdit(label);return;}
      if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();selectGraphNet(label.dataset.wireName,e.ctrlKey||e.metaKey);return;}
    }
    if(['Enter',' '].includes(e.key)){
      const tag=e.target.closest?.('[data-branch-label]');
      if(tag){e.preventDefault();e.stopImmediatePropagation();tag.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
      const group=e.target.closest?.('[data-graph-group],[data-graph-group-select]');
      if(group){e.preventDefault();e.stopImmediatePropagation();selectGraphGroup(group.dataset.graphGroup||group.dataset.graphGroupSelect,e.ctrlKey||e.metaKey);return;}
      const hit=e.target.closest?.('[data-wire-hit]');if(!hit)return;
      e.preventDefault();e.stopImmediatePropagation();selectGraphNet(hit.dataset.wireHit,e.ctrlKey||e.metaKey);
    }
  },true);
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    const portName=e.target.closest?.('[data-graph-copy-pin]');
    if(portName&&graphActive()&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)selectGraphPinForCopy(portName.dataset.graphCopyPin,e.ctrlKey||e.metaKey);return;}
    const group=e.target.closest?.('[data-graph-group],[data-graph-group-select]');
    if(group&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)selectGraphGroup(group.dataset.graphGroup||group.dataset.graphGroupSelect,e.ctrlKey||e.metaKey);return;}
    if(e.key==='F2'&&graphNetFocus.size===1&&!dialog.open&&!e.target.closest?.('input:not([readonly]),textarea,select,[contenteditable="true"]')){
      e.preventDefault();e.stopImmediatePropagation();editBranch('net',shell.querySelector('[data-branch-edit="net"]'));
    }
    if(e.key==='Escape'&&!dialog.open&&graphActive()&&(graphObject||graphNetFocus.size||graphGroupFocus.size||graphPinSelection.size)&&!e.target.closest?.('input:not([readonly]),textarea,select,[contenteditable="true"]'))clearGraphNetFocus();
  },true);
  let childSourceView=true;
  function activeChildFile(){
    if(currentView!=='diagram'||activeModule==='top')return null;
    return window.WIUBundle.moduleFile(project,W.moduleOf(project,activeModule));
  }
  function renderChildSource(){
    const file=activeChildFile(), child=currentView==='diagram'&&activeModule!=='top', raw=child&&childSourceView;
    const panel=$('#rtlPanel'), pre=$('#r134-source-text');
    panel.classList.toggle('r134-source-view',raw);
    $('#r134-source-tabs').hidden=!child;
    $('#r134-show-file').setAttribute('aria-pressed',String(raw));
    $('#r134-show-ports').setAttribute('aria-pressed',String(!raw));
    $('#r134-source-actions').hidden=!raw;
    $('#r134-file-copy').disabled=$('#r134-file-download').disabled=!file;
    $('#r134-header-download').hidden=!child||raw;
    const text=raw?(file?.text||'沒有已保存的 RTL 來源檔。請先匯入子模組 RTL。'):'';
    if(pre.textContent!==text)pre.textContent=text;
    const name=$('#r134-source-name');if(name.textContent!==(file?.name||''))name.textContent=file?.name||'';
  }
  function downloadChildSource(){
    window.WIUBridge?.finish();
    const file=activeChildFile();if(!file){toast('沒有已保存的 RTL 來源檔。');return;}
    download(file.name.split('/').pop(),file.text);
  }
  $('#r134-show-file').onclick=()=>{childSourceView=true;renderChildSource();};
  $('#r134-show-ports').onclick=()=>{childSourceView=false;renderChildSource();};
  $('#r134-file-download').onclick=downloadChildSource;
  $('#r134-header-download').onclick=()=>{
    window.WIUBridge.finish();if(currentView!=='diagram'||activeModule==='top')return;
    if(window.WIUBridge.getPorts().issues.some(i=>i.severity==='error')){toast('請先修正介面宣告錯誤。');return;}
    download(W.moduleOf(project,activeModule).name+'.interface.v',window.WIUBridge.rtl());
  };
  $('#r134-file-copy').onclick=async()=>{
    window.WIUBridge?.finish();
    renderChildSource();
    const file=activeChildFile();if(!file)return;
    try{await navigator.clipboard.writeText(file.text);toast('已複製完整 '+file.name);}
    catch{const r=document.createRange();r.selectNodeContents($('#r134-source-text'));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(r);toast('已選取完整檔案，請按 Ctrl+C 複製。');}
  };
  function renderWorkbook(){
    exampleStrip.hidden=!practiceReturn?.example;
    if(!exampleStrip.hidden)exampleStrip.innerHTML='<strong>'+wireText('這是範例，不會存檔','Example only. Changes are not saved.')+'</strong>'+
      '<button data-action="wb-practice-exit">'+wireText('離開範例','Leave example')+'</button>'+
      '<button data-action="use-example">'+wireText('用這個範例開始','Use this example')+'</button>';
    if(!project.workbook)project=W.normalize(project);
    if(activeModule!=='top'&&!project.modules.some(m=>m.id===activeModule))activeModule='top';
    const working=tab!=='home'||currentView==='diagram',design=workspaceDesign();
    if(scopeOwner!==project.workbook.projectId){scopeOwner=project.workbook.projectId;connectionScope=null;issueQueueOpen=false;issueQueue.hidden=true;issueQueueKey='';issueQueueIndex=0;graphTableOrigin=null;}
    document.body.classList.toggle('first-wire-lesson',sessionKind==='practice'&&project.workbook?.example==='first-wire'&&!project.connections.some(c=>c.instance==='rx'&&c.port==='data'&&c.expr));
    document.body.dataset.workspace=currentView==='diagram'?'diagram':tab;
    document.body.classList.toggle('wb-active',working);
    document.body.classList.toggle('r81-graph',currentView==='assembly'&&tab==='graph');
    document.body.classList.toggle('r81-focus',currentView==='assembly'&&tab==='graph'&&graphFocus);
    document.body.classList.toggle('r69-with-rail',working&&design&&railOpen);
    document.body.classList.toggle('wiu-side-nav',working&&design&&railOpen);
    document.body.classList.toggle('r69-delivery',['bundle','export'].includes(tab)&&currentView==='assembly');
    document.body.classList.toggle('readonly168',!!project.readOnlyDiagram);
    rail.hidden=!working||!design||!railOpen;
    if(project.instances.length||project.modules.length||project.nets.length)startedDrawing=true;
    document.body.classList.toggle('blank169',!project.readOnlyDiagram&&tab==='groupGraph'&&!project.modules.length&&!project.instances.length&&!project.nets.length);
    if(project.readOnlyDiagram){
      rail.innerHTML=toolStack()+'<div class="partial-rail" hidden><b>'+esc(project.top)+'</b><p>'+wireText('灰色方塊標示未解析的內容. 可拖曳排版, 儲存專案或複製圖片.','Grey blocks show unresolved logic. Drag to arrange, save the project or copy the image.')+'</p>'+window.WIUPartialDrawing.list(project)+'</div>';
      switchbar.innerHTML=globalHeader();
      diagramBar.hidden=practiceCoach.hidden=true;return;
    }
    renderRail();
    if(!$('#r124-name:focus',switchbar)&&!pendingField?.element?.matches('#r124-name'))switchbar.innerHTML=globalHeader();
    const m=W.moduleOf(project,activeModule);
    renderChildSource();
    diagramBar.hidden=currentView!=='diagram'||activeModule==='top';
    document.body.classList.toggle('r107-rtl-owned',lockedStructure());
    if(!diagramBar.hidden){
      const n=project.instances.filter(i=>i.module===m.name).length;
      diagramBar.innerHTML='<strong class="a-mono">'+esc(m.name)+'</strong><span>共用介面 · '+(m.interfaceOnly?'介面骨架，可編輯 I/O':'編輯 I/O 時同步更新 RTL')+'</span><button data-action="module-usage" data-id="'+esc(m.id)+'">Top 直接使用 '+n+' 顆</button>'+(m.interfaceOnly?'':'<button data-action="module-update-rtl" data-id="'+esc(m.name)+'">更新 RTL</button>');
    }
    if(lastInterfaceImpact&&JSON.stringify(project.modules.find(m=>m.id===lastInterfaceImpact.moduleId)?.ports)!==lastInterfaceImpact.signature)lastInterfaceImpact=null;
    if(!diagramBar.hidden&&lastInterfaceImpact?.moduleId===activeModule)diagramBar.innerHTML+='<button data-action="interface-impact">最近修改：'+lastInterfaceImpact.ports.length+' 個接腳 · '+lastInterfaceImpact.instances.length+' 顆方塊</button>';
    document.title='WrapItfUp '+VERSION+' · '+project.top+(currentView==='diagram'&&activeModule!=='top'?' / '+m.name:'')+(sessionKind==='practice'?(isConnectionExample()?' · 內建範例':' · 練習'):'');
    renderPracticeCoach();inlineTop();disabledReasons(switchbar);
  }
  rail.addEventListener('input',e=>{if(e.target.id!=='r119-rail-search')return;railQuery=e.target.value;const caret=e.target.selectionStart;renderRail();const input=$('#r119-rail-search',rail);input.focus();input.setSelectionRange(caret,caret);stash();});
  rail.addEventListener('change',e=>{if(e.target.id!=='r119-rail-usage')return;railUsage=e.target.value;renderRail();stash();});
  function renderPracticeCoach(){
    practiceCoach.hidden=sessionKind!=='practice'||tab==='lesson'||tab==='home'||tab==='help'||tourStep>=0||!L.isLearning(project);
    if(practiceCoach.hidden)return;
    const state=window.WIUFocusGuide.current(project),needs=['ports','data','cfg-ack','cfg-stat','cfg-done'].includes(state.id),done=!needs||state.done;
    const hint='依照目前步驟操作，或切換自由編輯；目前接線會保留。';
    practiceCoach.innerHTML='<div class="wb-coach-heading"><strong>練習 '+(state.index+1)+' / '+state.total+' · '+esc(state.short)+'<\/strong><button data-action="wb-coach-toggle">'+(practiceCoachExpanded?'收合':'展開')+'<\/button><\/div>'+(practiceCoachExpanded?'<p>'+esc(state.blocked?state.blockedReason:state.effect)+'<\/p><small>'+esc(hint)+'<\/small><div class="wb-coach-actions">'+(state.ready?'<button data-action="guide-download">下載完成的工作包<\/button>':state.blocked?'':'<button class="a-primary" data-action="wb-practice-check" '+(!done?'disabled':'')+'>確認並下一步 →<\/button>'+(!done?'<button data-action="wb-practice-demo">示範這一步<\/button>':''))+'<button data-tab="lesson">回到導讀<\/button><\/div>':'');
  }
  function practiceStep(demo=false){const state=window.WIUFocusGuide.current(project);if(!demo&&['ports','data','cfg-ack','cfg-stat','cfg-done'].includes(state.id)&&!state.done)throw Error('這一步尚未完成，請先依提示操作，或查看示範。');commit(()=>{project=window.WIUFocusGuide.advance(project,state.id);});refreshSheet();}
  function openSheet(id){if(!exitView.hidden)setViewFocus(false);toggleIssueQueue(false);window.WIUBridge?.finish();if(currentView==='diagram')sheetViews.set(project.workbook.projectId+'::'+activeModule,window.WIUBridge?.uiSnapshot());const m=W.moduleOf(project,id);if((m.parameters||[]).some(x=>x.local))throw Error('這個介面含 localparam，請在參數設定與 RTL 來源編輯；接線與原文保留。');const prior=activeModule;diagramGuard=true;try{activeModule=id;window.WIUBridge?.loadSheet(W.makeDiagram(project,id));}catch(error){activeModule=prior;throw error;}finally{diagramGuard=false;}view('diagram');renderWorkbook();if(sheetViews.has(project.workbook.projectId+'::'+id))window.WIUBridge?.restoreUi(sheetViews.get(project.workbook.projectId+'::'+id));else window.WIUBridge?.workspaceZoom?.('all');}
  function interfaceImpactBody(x,pending=false){
    const show=p=>p?esc(p.direction+' '+(p.range||'1 bit')+' '+p.name):'—';
    return '<p>'+x.instances.length+' 顆方塊 · '+x.bindings+' 筆受影響接線。'+(pending?'尚未套用；關閉可取消。':'已同步核對；新接腳保持未設定。')+'</p><table><thead><tr><th>修改前</th><th>修改後</th></tr></thead><tbody>'+x.ports.map(p=>'<tr><td>'+show(p.before)+'</td><td>'+show(p.after)+'</td></tr>').join('')+'</tbody></table><p>'+x.instances.map(i=>esc(i.name)).join('、')+'</p>';
  }
  function removalBody(plan){
    const names=plan.nets.map(n=>esc(n.name)).join('、');
    return '<p>刪除 '+plan.nets.length+' 個宣告：'+names+'</p><p><b>'+plan.connections.length+' 筆接線、'+plan.assigns.length+' 條 assign、'+plan.ties.length+' 筆 Empty 設定</b> 將一起移除。原方塊接腳改為「未設定」，不會自動改接或當成 NC。整批可一次復原。</p><details><summary>查看受影響項目</summary><ul>'+plan.connections.map(c=>'<li>接線 '+esc(project.instances.find(i=>i.id===c.instance)?.name+'.'+c.port)+' ← '+esc(c.expr)+'</li>').join('')+plan.assigns.map(a=>'<li>assign '+esc(a.target+' = '+a.expr)+'</li>').join('')+plan.ties.map(t=>'<li>Empty '+esc(t.port+' = '+t.expr)+'</li>').join('')+'</ul></details>';
  }
  let bulkPending=false;
  function diagramChanged(raw,parsed,deferred=false){
    if(diagramGuard||currentView!=='diagram')return;
    if(bulkPending&&!deferred)return {status:'pending',message:'正在處理上一批，請稍候。'};
    const oldPorts=W.moduleOf(project,activeModule).ports,nextNames=new Set(parsed.ports.map(p=>p.name));
    const changed=oldPorts.filter(p=>!nextNames.has(p.name)).length+parsed.ports.filter(p=>!oldPorts.some(o=>o.name===p.name)).length;
    if(changed>=8&&!deferred){
      bulkPending=true;const before=JSON.stringify(project);refreshSheet();
      openDialog('處理 '+changed+' 個接腳','<p role="status">正在準備整批修改；完成後統一檢查。可關閉取消。</p><progress aria-label="準備整批修改"></progress>');
      const marker=$('progress',dialog);
      setTimeout(()=>{try{if(!marker?.isConnected||!dialog.open)return;if(JSON.stringify(project)!==before)throw Error('專案已變更，請重試。');dialog.close();diagramChanged(raw,parsed,true);}catch(e){toast(e.message);}finally{bulkPending=false;}},32);
      return {status:'pending',message:'正在處理整批接腳。'};
    }
    try{
      const id=activeModule,result=W.applyDiagram(project,id,raw,parsed),impact=window.WIUWorkflowR118.interfaceImpact(project,result.project,id),before=JSON.stringify(project);
      if(JSON.stringify(result.project)!==before){
        const apply=()=>{
          if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新修改介面。');
          commit(()=>{if(id!=='top'){const old=project.modules.find(m=>m.id===id),f=project.rtlSources.find(f=>f.name===(old?.sourceFilename||old?.filename));if(f&&result.project.rtlSources.find(x=>x.name===f.name)?.text!==f.text){result.project.workbook.guiEditedSources||={};result.project.workbook.guiEditedSources[f.name]||={baseText:f.text,module:old.name};}}project=result.project;},undefined,{label:'修改 '+W.moduleOf(result.project,id).name+' 共用介面',scope:id});
          if(impact.ports.length){lastInterfaceImpact={...impact,moduleId:id,signature:JSON.stringify(W.moduleOf(project,id).ports)};toast('已同步 '+impact.instances.length+' 顆方塊、核對 '+impact.bindings+' 筆接線；可復原。');}
          else if(result.changes.length)toast(result.changes.join('；'));
          refreshSheet();
        };
        const uses=id!=='top'&&whole().hierarchy&&impact.ports.length?H.uses(whole(),id):[];
        if(uses.length>1){
          refreshSheet();
          openDialog('共用介面 · '+uses.length+' 條路徑',HU.pathList(uses)+interfaceImpactBody(impact,true),
            '套用到 '+uses.length+' 條路徑',()=>{apply();dialog.close();});
          return {status:'pending',message:'請確認共用介面修改的影響範圍。'};
        }
        if(result.removal){
          refreshSheet();openDialog('刪除 Top 接腳與相關設定？',removalBody(result.removal),'刪除並清理相關設定',()=>{apply();dialog.close();});
          return {status:'pending',message:'請核對整批刪除的影響。'};
        }else if(impact.bindings&&impact.ports.some(p=>p.before)){
          refreshSheet();
          openDialog('套用共用介面修改？',interfaceImpactBody(impact,true)+'<p>改名會同步更新接線；刪除接腳會保留原接線並標記失去端點，需修正。整批可用一次 Undo 復原。</p>','確認套用',()=>{apply();dialog.close();});
          return {status:'pending',message:'尚未套用；請在視窗核對後確認。'};
        }else apply();
      }
    }catch(e){toast(e.message);refreshSheet();renderWorkbook();return {status:'rejected',message:e.message};}
    renderWorkbook();return {status:'accepted'};
  }
  function refreshSheet(){if(currentView==='diagram'){const ui=window.WIUBridge?.uiSnapshot();diagramGuard=true;try{window.WIUBridge?.loadSheet(W.makeDiagram(project,activeModule));window.WIUBridge?.restoreUi(ui,{preserveEditView:true});}finally{diagramGuard=false;}}renderWorkbook();}

  let foldedByViewport=null;
  window.matchMedia('(max-width:850px)').addEventListener?.('change',ev=>{
    if(ev.matches&&railOpen){
      foldedByViewport=project.workbook?.projectId;railOpen=false;renderWorkbook();
    }else if(!ev.matches&&foldedByViewport!=null){
      const restore=foldedByViewport===project.workbook?.projectId;
      foldedByViewport=null;
      if(restore&&!railOpen&&!graphFocus){railOpen=true;renderWorkbook()}
    }
  });
  function practicePreview(){
  const detail=window.WIUFirstWire.completed(project);
  if(!detail)return;
  const rtl=C.renderVerilog(project), pins=new Set(detail.names.map(n=>n.slice(n.lastIndexOf('.')+1)));
  const lines=rtl.split('\n').map(line=>{
    const trimmed=line.replace(/\s+/g,'');
    return [...pins].some(pin=>trimmed.includes('.'+pin+'('+detail.net+')'))?'<mark>'+esc(line)+'</mark>':esc(line);
  });
  openDialog(filename()+'.v · Top RTL','<p><code>'+esc(detail.names[0])+'</code> 和 <code>'+esc(detail.names[1])+'</code> 都接到 <code>'+esc(detail.net)+'</code>.</p><pre class="wiu-practice-code" tabindex="0">'+lines.join('\n')+'</pre><p class="a-hint">這是網站產生的 RTL. 編譯及模擬需另行執行.</p><div class="a-actions"><button data-action="guide-own">匯入自己的 RTL</button><button data-action="wb-practice-save">另存練習專案</button></div>', '前往匯出',()=>{dialog.close();go('export');});
  const preview=$('.wiu-practice-code',dialog),first=$('mark',preview);
  if(first)preview.scrollTop+=first.getBoundingClientRect().top-preview.getBoundingClientRect().top-preview.clientHeight*.23;
}
function practiceImport(){
  if(!practiceReturn||sessionKind!=='practice')return;
  const prev=practiceReturn, restoreDraft=!!(prev.draft?.project&&prev.workspace.tab==='home'&&!prev.project.modules.length&&!prev.project.instances.length&&!prev.project.nets.length);
  const target=restoreDraft?prev.draft.project:prev.project;
  const targetName=esc(target.top);
  openDialog('匯入自己的 RTL','<p>離開後會回到'+(restoreDraft?'本機草稿':'原專案')+' <b>'+targetName+'</b> ('+target.instances.length+' 顆方塊), 再開啟匯入視窗. 練習內容不會帶入.</p><p>要保留這次的接線, 請先下載練習專案. 按「關閉」可以繼續練習.</p><button type="button" data-action="wb-practice-save">另存練習專案 .wiu.json</button>', '離開練習並匯入',()=>{
    endPractice();
    if(restoreDraft)actions.restore();
    if(sessionKind!=='user')return;
    clearTimeout(toastTimer);toastEl.hidden=true;importDialog('rtl');
  });
}
  async function nicExample(button){
    if(button.disabled)return;
    button.disabled=true;button.setAttribute('aria-busy','true');
    try{
      const bytes=Uint8Array.from(atob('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'),c=>c.charCodeAt(0));
      const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
      if(!button.isConnected||tab!=='home')return;
      const demo=W.read(data).project;
      demo.workbook.example='multilane';
      beginPractice(demo,'groupGraph');graphConnectMode=false;
    }catch(err){toast('範例未開啟, 請用新版 Chrome 或 Edge 開啟本檔. '+err.message);}
    finally{button.removeAttribute('aria-busy');button.disabled=false;}
  }
  function beginPractice(next,nextTab='lesson',example=false){
    if(hRoot)throw Error('請先回根層再開啟另一個工程。');hViews.clear();
    clearTimeout(toastTimer);toastEl.hidden=true;
    window.WIUBridge?.finish();if(!practiceReturn){if(dirty()||project.instances.length||project.nets.length||project.modules.length||project.readOnlyDiagram)writeDraft();practiceReturn={startedDrawing,project:A.clone(project),workspace:workspace(),past:past.slice(),future:future.slice(),saved,draft,downloadState:A.clone(downloadState)};}
    practiceReturn.example=example;clearTimeout(saveTimer);groupUI.restore([],null);sessionKind='practice';if(window.matchMedia('(max-width:850px)').matches)railOpen=false;graphReadablePending=true;project=W.normalize(next);past=[];future=[];saved=JSON.stringify(whole());draft=null;downloadState={};activeModule='top';graphStart='';graphConnectMode=!example&&!['first-wire','gen-top-complete','public-example'].includes(project.workbook?.example);graphObject=null;graphNetFocus.clear();graphGroupFocus.clear();graphDirectNetFocus.clear();graphPinSelection.clear();graphQuickConnect=false;practiceCoachExpanded=false;resetFilters();lessonTask='';focusedPin='';rtlOpen=false;dialog.close();view('assembly');tab=nextTab;render();focusStep();
  }
  // All isolated canvases retain one return point. Restore it before
  // switching documents so snapshotBeforeSwitch sees only the user's work.
  function endPractice(silent=false){
    if(!practiceReturn)return false;
    lesson169?.stop();graphConnectMode=false;window.WIUBridge?.finish();clearTimeout(saveTimer);
    const back=practiceReturn;practiceReturn=null;startedDrawing=back.startedDrawing;
    sessionKind='user';project=back.project;past=back.past;future=back.future;
    saved=back.saved;draft=back.draft;downloadState=back.downloadState;
    dialog.close();restoreWorkspace(back.workspace);
    if(!silent)toast('已回到你的專案；原本內容、復原紀錄與畫面位置已恢復。');
    return true;
  }
  function startExample(){beginPractice(window.WIUFirstWire.socExample(),'groupGraph',true);}
  function useExample(){
    if(!practiceReturn?.example||!finishEdit())return;
    const own=W.asUser(whole()),ws=workspace();
    endPractice(true);
    snapshotBeforeSwitch();
    project=own;past=[];future=[];draft=null;graphNeedsPrepare=true;resetFilters();
    saved='';startedDrawing=true;
    restoreWorkspace({...ws,tab:'groupGraph',view:'assembly',activeModule:'top',hPath:[],rtlOpen:false});
    writeDraft();
  }
  function practiceIntro(){startTemplate();}
  function moduleParameters(){
    window.WIUBridge?.finish();
    const m=W.moduleOf(project,activeModule),pw=window.WIUPortWidths,readonly=activeModule!=='top'&&!m.interfaceOnly;
    const params=m.parameters||[],reserved=m.ports.map(p=>p.name).concat(activeModule==='top'?[...project.nets.filter(n=>n.direction==='wire').map(n=>n.name),...project.instances.map(i=>i.name)]:[]);
    const body='<p>只編輯 <strong>'+esc(m.name)+'<\/strong> 的 parameter；宣告在此模組的 input / output 前，不會使用其他模組的同名參數。位寬可填 <code>DATA_W<\/code>、<code>DATA_W / 8<\/code> 或 <code>[31:16]<\/code>。<\/p>'+
      (readonly?'<p class="a-note">此模組已有 RTL 實作，預設參數由來源定義。要改預設值，請更新並匯入 RTL；單個方塊可在「設定」覆寫。<\/p>':'')+
      (activeModule==='top'?'<p class="a-note a-warn">請保留 Top 參數, 並在執行 gen_top 後核對參數映射與產出的 RTL. 工作包會列出待驗證事項.<\/p>':'')+
      '<label>模組參數（每行一個 NAME = expression）<textarea id="r72-parameters" rows="5" spellcheck="false" '+(readonly?'readonly class="r119-readonly"':'')+' placeholder="DATA_W = 512&#10;KEEP_W = DATA_W / 8">'+esc(params.map(p=>(p.local?'localparam ':'')+(p.type?p.type+' ':'')+p.name+' = '+p.value).join('\n'))+'<\/textarea><\/label>'+
      '<div id="r72-param-preview" class="r72-param-preview" role="status"><\/div><p>放入 Top 後，在接線頁點「方塊參數」填入覆寫值，例如 <code>DATA_W = 256<\/code>。未填的參數沿用預設值；改值後請檢查既有接線。<\/p>';
    const read=()=>{const definitions=readonly?params:pw.parseDefinitions($('#r72-parameters',dialog).value,reserved);return {definitions,context:pw.defaults(definitions,project)};};
    openDialog(m.name+' · 參數與位寬',body,readonly?null:'套用參數',readonly?null:()=>{
      const {definitions}=read(),raw=window.WIUBridge.raw(),ui=window.WIUBridge.uiSnapshot();
      raw.parameters=definitions.map(p=>'parameter '+(p.type?p.type+' ':'')+p.name+' = '+p.value).join(', ');
      const result=W.applyDiagram(project,activeModule,raw,window.WIUBridge.parseSheet(raw,project.defineConfig));
      commit(()=>{project=result.project;},'已更新模組參數；可用復原還原。');dialog.close();refreshSheet();window.WIUBridge.restoreUi(ui);
    });
    if(readonly){const nav=document.createElement('div');nav.className='a-actions';nav.innerHTML='<button data-action="module-update-rtl" data-id="'+esc(m.name)+'">更新來源 RTL</button><button data-action="module-usage" data-id="'+esc(m.id)+'">選擇方塊覆寫</button>';$('.a-dialog-content',dialog).prepend(nav);}
    const target=$('#r72-param-preview',dialog);
    target.innerHTML='<div data-param-status role="status"><\/div><table><thead><tr><th>接腳<\/th><th>原始範圍<\/th><th>預設位寬<\/th><\/tr><\/thead><tbody>'+m.ports.map((p,i)=>'<tr><td>'+esc(p.name)+'<\/td><td><code>'+esc(p.range||'1')+'<\/code><\/td><td data-param-port="'+i+'"><\/td><\/tr>').join('')+'<\/tbody><\/table>';
    const preview=()=>{const result=readonly?{errors:[],ports:m.ports.map(p=>({...p,info:pw.width(p.range,params,project)}))}:pw.previewDefinitions($('#r72-parameters',dialog).value,m.ports,project,reserved),apply=$('[data-dialog="apply"]',dialog),status=$('[data-param-status]',dialog);
      status.classList.toggle('r73-error',!!result.errors.length);status.textContent=result.errors.length?result.errors.map(e=>(e.line?'第 '+e.line+' 行：':'')+e.message).join('；'):'下表即時使用本模組的參數。Ctrl/Cmd+Z 撤回最近一次文字修改。';
      result.ports.forEach((p,i)=>{const cell=$('[data-param-port="'+i+'"]',dialog);cell.textContent=p.info.error?'未解析：'+p.info.error:p.info.width+' bits';cell.classList.toggle('r73-error',!!p.info.error);});
      if(apply){apply.disabled=!!result.errors.length;apply.title=result.errors.length?'請修正上方紅色參數錯誤':'';}
    };
    $('#r72-parameters',dialog).addEventListener('input',preview);preview();
  }
  function createSheet(name){
    const result=W.createModule(project,name.trim());
    commit(()=>{project=result.project;},null,{deferRender:true});
    railQuery='';railUsage='all';
    if(dialog.open)dialog.close();
    openSheet(result.id);
  }
  function newSheet(){
    const trigger=$('[data-action="wb-add"]',rail);
    if(!trigger||rail.hidden||dialog.open){
      openDialog('新增子模組','<label>模組名稱<input id="wb-module-name" placeholder="例如 fifo_ctrl" spellcheck="false"></label>',
        '建立介面',()=>createSheet($('#wb-module-name',dialog).value));
      return;
    }
    const form=document.createElement('form');
    form.className='wiu-create-module';
    form.innerHTML='<label>子模組名稱<input name="module" placeholder="例如 fifo_ctrl" autocomplete="off" spellcheck="false" required></label>'+
      '<small role="alert"></small><div><button type="button">取消</button><button type="submit">建立介面</button></div>';
    const input=$('input',form),message=$('small',form);
    const dismiss=()=>{form.replaceWith(trigger);trigger.focus();};
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      try{createSheet(input.value);}
      catch(error){message.textContent=error.message;input.setAttribute('aria-invalid','true');input.focus();input.select();}
    };
    input.oninput=()=>{message.textContent='';input.removeAttribute('aria-invalid');};
    form.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss();}};
    $('button[type=button]',form).onclick=dismiss;
    trigger.replaceWith(form);input.focus();
  }
  function previewWorkbook(raw){const incoming=W.read(raw);endPractice(true);
    const savedView=incoming.workspace;
    const large=incoming.project.instances.length>0&&savedView.view!=='diagram'&&!savedView.hPath?.length&&
      (savedView.tab==='graph'||savedView.tab==='system');
    const jump=large;
    const startChoice=large?'<label class="r149-arch-first"><input type="checkbox" id="r149-arch-first" '+(jump?'checked':'')+'> 先看架構圖</label><p class="a-hint">共 '+incoming.project.connections.length.toLocaleString('en-US')+' 筆接線. 拖曳方塊排版, 點連線查訊號. 取消勾選可開啟上次儲存的檢視.</p>':'';
    openDialog('開啟 '+esc(incoming.project.top),'<p>'+incoming.project.modules.length+' 個模組定義 · '+incoming.project.instances.length+' 顆方塊 · '+(incoming.origin==='practice'?'練習專案：會在隔離環境開啟':'完整專案')+'<\/p>'+startChoice+incoming.warnings.map(x=>'<p class="a-note">'+esc(x)+'<\/p>').join(''),'開啟專案',()=>{dialog.close();if(incoming.origin==='practice'&&sessionKind==='user')beginPractice(incoming.project,incoming.workspace.tab||'graph');else commit(()=>{project=incoming.project;graphNeedsPrepare=true;draft=null;},null,{deferRender:true,newDocument:true,scope:'project',label:'載入專案'});const startSystem=large&&$('#r149-arch-first',dialog)?.checked;
      const firstMap=!raw.workspace?.tab&&incoming.workspace.view!=='diagram'&&incoming.project.instances.length>0;
      restoreWorkspace(startSystem||firstMap?{...incoming.workspace,tab:'groupGraph'}:incoming.workspace);
      // On old projects the saved crop can miss every block. Keep it one Back away.
      if(startSystem&&jump&&Number.isFinite(incoming.workspace.graphZoom)){
        previousGraphView={zoom:graphZoom,pan:{...graphPan}};
        graphReadablePending=graphViewportAuto=true;
      }
      saved=JSON.stringify(whole());renderWorkbook();if(sessionKind==='user')stash();});}
  function readLegacyDiagram(raw){if(raw.version!==undefined&&(!Number.isInteger(raw.version)||raw.version<1||raw.version>5))throw Error('不支援這個舊圖檔版本。');openDialog('匯入舊版介面圖','<p>保留圖面原文並加入目前專案的「舊版保留圖面」，不會取代 Top 接線。<\/p>','保留圖面',()=>{commit(()=>{project.workbook.recovered.push({id:uid(),label:(raw.state||raw).moduleName||'舊版圖面',diagram:A.clone(raw)});});dialog.close();go('modules');});}
  function recoveredSheet(id){const entry=project.workbook.recovered.find(x=>x.id===id);if(!entry)return;const raw=entry.diagram.state||entry.diagram;openDialog('核對舊圖面 '+esc(raw.moduleName),'<p>請為這份介面設定不重複的 module 名稱。舊版圖面將成為可放入 Top 的介面骨架；現有接線不變。<\/p><label>Module 名稱<input id="wb-recovered-name" value="'+esc(C.validName(raw.moduleName)?raw.moduleName:'recovered_module')+'"><\/label><button data-action="discard-recovered" data-id="'+esc(id)+'">捨棄這份保留圖面…</button>','加入模組頁',()=>{const made=W.createModule(project,$('#wb-recovered-name',dialog).value.trim()),d=A.clone(raw);d.moduleName=made.project.modules.find(m=>m.id===made.id).name;const parsed=window.WIUBridge?.parseSheet(d,project.defineConfig);if(!parsed)throw Error('介面圖解析器尚未就緒。');const result=W.applyDiagram(made.project,made.id,d,parsed);result.project.workbook.recovered=result.project.workbook.recovered.filter(x=>x.id!==id);commit(()=>{project=result.project;});dialog.close();openSheet(made.id);});}
  function fitGraphBounds(canvas,sc){
    const scene=window.WIUTopScene.peek(project)||{width:Number(canvas.dataset.graphWidth)||1400,height:parseFloat(canvas.style.height)||600};
    const next=window.WIUSceneViewport.fit(scene,sc.clientWidth,sc.clientHeight);
    graphZoom=next.zoom;graphPan=next.pan;
  }
  function updateBlockTitles(canvas,zoom){
    canvas.dataset.smallTitles=String(zoom<.68);
    if(zoom>=.68)return;
    const list=canvas.querySelectorAll('.r107-block-title[data-arch-width]');
    const labels=[...list].map((b,i)=>window.WIUGroupDiagram.shortLabel(b.dataset.fullName||b.title,Number(b.dataset.archWidth)*zoom,i));
    const used=new Set(),repeated=new Set();
    for(const label of labels){if(used.has(label))repeated.add(label);used.add(label);}
    for(const [i,b] of [...list].entries()){
      const t=b.querySelector('.wiu-instance-name');
      const next=repeated.has(labels[i])?'#'+(i+1):labels[i];
      if(t&&t.textContent!==next)t.textContent=next;if(t){const width=Number(b.dataset.archWidth)*zoom,size=Math.max(10,Math.min(13,(width-3)/Math.max(1,next.length*.57)));t.style.fontSize=size/zoom+'px';t.style.letterSpacing=width<34?(-.4/zoom)+'px':'';}
    }
  }
  function applyGraphZoom(){
    const canvas=$('.wb-canvas',shell),sc=$('.wb-canvas-scroll',shell);if(!canvas||!sc||sc.clientWidth<50||sc.clientHeight<50)return;
    if(graphReadablePending){graphReadablePending=false;graphViewportAuto=true;}
    if(graphViewportAuto)fitGraphBounds(canvas,sc);
    const zoom=graphZoom||Math.max(.08,Math.min(1,(sc.clientWidth||1100)/Number(canvas.dataset.graphWidth||1400),(sc.clientHeight||600)/(parseFloat(canvas.style?.height)||600)));
    if(!canvas.style)return;updateBlockTitles(canvas,zoom);canvas.style.zoom=String(zoom);canvas.style.setProperty('--r128-edit-scale',String(1/zoom));canvas.style.transformOrigin='0 0';canvas.style.transform='translate('+graphPan.x/zoom+'px,'+graphPan.y/zoom+'px)';
    sc.scrollLeft=0;sc.scrollTop=0;
    const scroll=$('.wb-canvas-scroll',shell);if(scroll)scroll.dataset.overview=String(!!graphWindow(window.WIUTopScene.peek(project)||{points:{}})?.overview);const label=$('[data-graph-zoom-label]',shell);if(label)label.textContent=Math.round(zoom*100)+'%';scheduleGraphViewport();
  }
  function setGraphZoom(mode,anchor,automatic=false){
    graphViewportAuto=mode==='all'||automatic;
    const canvas=$('.wb-canvas',shell),sc=$('.wb-canvas-scroll',shell);if(!canvas||!sc)return;
    if(mode==='back'){if(previousGraphView){const next={zoom:graphZoom,pan:{...graphPan}};graphZoom=previousGraphView.zoom;graphPan={...previousGraphView.pan};previousGraphView=next;applyGraphZoom();}return;}
    previousGraphView={zoom:graphZoom,pan:{...graphPan}};graphReadablePending=false;
    if(mode==='all'){fitGraphBounds(canvas,sc);}
    else if(mode==='selection'){const scene=window.WIUTopScene.create(project),b=graphObject?.kind==='instance'?scene.placed.find(x=>x.instance.id===graphObject.id):null;if(!b){toast('請先選取要定位的 Block。');return;}graphZoom=Math.min(1.5,Math.max(1,sc.clientWidth-100)/b.width,Math.max(1,sc.clientHeight-100)/b.height);graphPan={x:sc.clientWidth/2-(b.x+b.width/2)*graphZoom,y:sc.clientHeight/2-(b.y+b.height/2)*graphZoom};}else if(mode==='read'){graphZoom=1;graphPan={x:24,y:24};}
    else if(mode==='fit'){
      const scene=window.WIUTopScene.peek(project),box=scene?.placed.find(b=>b.instance.id===graphObject?.id)||scene?.placed[0];
      fitGraphBounds(canvas,sc);
      if(box&&graphZoom<.85){
        graphZoom=Math.min(1,Math.max(.85,(sc.clientWidth-80)/box.width));
        graphPan={x:sc.clientWidth/2-(box.x+box.width/2)*graphZoom,y:Math.min(56,Math.max(32,(sc.clientHeight-box.height*graphZoom)/2))-box.y*graphZoom};
      }
    }
    else if(mode==='width'){graphZoom=Math.max(.08,Math.min(8,(sc.clientWidth||1100)/Number(canvas.dataset.graphWidth||1400)));graphPan={x:0,y:0};}
    else {const now=Number(canvas.style.zoom)||1,r=canvas.getBoundingClientRect(),v=sc.getBoundingClientRect(),point=anchor||{x:v.left+sc.clientWidth/2,y:v.top+sc.clientHeight/2};graphZoom=Math.max(Math.min(.08,window.WIUSceneViewport.fit(window.WIUTopScene.peek(project)||{width:1400,height:600},sc.clientWidth,sc.clientHeight).zoom),Math.min(8,typeof mode==='number'?mode:mode==='in'?now*1.2:mode==='out'?now/1.2:1));graphPan.x+=(point.x-r.left)*(1-graphZoom/now);graphPan.y+=(point.y-r.top)*(1-graphZoom/now);}
    applyGraphZoom();
  }
  function graphRender(){const scroll=$('.wb-canvas-scroll',shell),x=scroll?.scrollLeft||0,y=scroll?.scrollTop||0;render();const next=$('.wb-canvas-scroll',shell);if(next){next.scrollLeft=x;next.scrollTop=y;}}
  function setViewFocus(on){
    document.body.classList.toggle('wiu-view-focus',on);
    document.querySelector('.wiu-exit-view').hidden=!on;
    if(on)toggleIssueQueue(false);
    requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
  }
  const exitView=document.createElement('button');exitView.type='button';exitView.className='wiu-exit-view';
  exitView.textContent='離開專注　Esc';exitView.hidden=true;exitView.onclick=()=>setViewFocus(false);document.body.append(exitView);
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    if(e.key==='Escape'&&issueQueueOpen&&!dialog.open&&!e.isComposing){
      toggleIssueQueue(false);e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(e.key==='Escape'&&!exitView.hidden&&!dialog.open&&!window.WIUPresentation?.isOpen()&&!e.isComposing){
      e.preventDefault();e.stopImmediatePropagation();setViewFocus(false);
    }
  },true);
  function presentDrawing(){
    if(!finishEdit())return;
    const presentation=window.WIUPresentation;
    if(presentation?.isOpen()){presentation.fit();return true;}
    const nativeDialog=['quickHelp','rtlImportBackdrop','r74-find'].some(id=>{const panel=document.getElementById(id);return panel&&!panel.hidden;});
    if(dialog.open||nativeDialog||window.WIUManualOpen||tourStep>=0){toast('請先套用或關閉目前視窗，再按 F5 看圖。');return false;}
    if(!presentation){toast('看圖模式尚未就緒，請稍後再按 F5。');return false;}
    if(window.WIUBridge?.prepareSave?.()===false)return false;
    const active=document.activeElement;
    if(currentView==='assembly'&&active?.dataset.wireName&&!active.readOnly&&!applyWireField(active))return false;
    document.activeElement?.blur();
    try{
      if(currentView==='assembly'&&tab!=='graph'){
        if(tab==='home')return false;
        setViewFocus(exitView.hidden);return true;
      }
      if(currentView==='diagram')return presentation.open(null,{returnFocus:document.getElementById('canvas'),label:W.moduleOf(project,activeModule).name+' 介面看圖模式'});
      const scene=window.WIUTopScene.peek(project)||window.WIUTopScene.create(project,{fast:true});
      return presentation.open(scene,{returnFocus:$('.wb-canvas-scroll',shell),label:project.top+' TOP 接線看圖模式'});
    }catch(error){toast('看圖模式無法開啟，'+error.message);return false;}
  }
  function refreshGraphConnection(){
    const canvas=$('.wb-canvas',shell);if(!canvas)return;
    const G=window.WIUGraphWiring,ends=G.endpoints(project),byKey=new Map(ends.map(e=>[e.key,e]));
    const chosen=byKey.get(graphStart);
    canvas.classList.toggle('r89-connect-mode',graphConnectMode);
    for(const button of $$('[data-action="wb-pin"]',canvas)){
      const end=byKey.get(button.dataset.id),selected=!!end&&end.key===graphStart;
      const compatible=!!(chosen&&end&&!G.compatibility(chosen,end));
      button.classList.toggle('is-selected',selected);
      button.classList.toggle('is-compatible',!selected&&compatible);
      button.classList.toggle('is-incompatible',!!chosen&&!selected&&!compatible);
      button.setAttribute('aria-pressed',String(selected));
    }
    const mode=$('[data-action="graph-connect-mode"]',shell);
    if(mode){mode.setAttribute('aria-pressed',String(graphConnectMode));mode.textContent=graphConnectMode?'結束接線':'連續接線';}
    const status=$('.r82-status',shell);
    if(status)status.innerHTML=V.connectionStatus(ends,graphStart,graphConnectMode,!!project.workbook.graphAutoR99?.pendingRouting,window.WIUFirstWire.hint(project),project.instances.length);
    applyGraphNetFocus();
  }
  function finishGraphConnection(){
    graphStart='';
    if(graphQuickConnect)graphConnectMode=false;
    graphQuickConnect=false;
  }
  function inspectedNet(end){
    const expr=end.top?end.net.name:end.expr?.trim();
    return project.nets.find(n=>n.name===expr)||project.nets.find(n=>expr?.startsWith(n.name+'['));
  }
  function graphPin(key,event,wirePad=false){
    const G=window.WIUGraphWiring,ends=G.endpoints(project),end=ends.find(e=>e.key===key);if(!end)return;
    if(wirePad&&!graphConnectMode&&!event?.ctrlKey&&!event?.metaKey){
      graphQuickConnect=true;
      graphConnectMode=true;
    }
    if(!graphConnectMode||!wirePad){
      if(graphStart){finishGraphConnection();refreshGraphConnection();}
      // Inspect a connected pin as its net; the connection workflow only starts on request.
      const expr=end.top?end.net.name:end.expr?.trim(),net=inspectedNet(end);
      const object={kind:'pin',id:key,projectId:project.workbook.projectId,net:net?.name||''};
      if(net)selectGraphNet(net.name,!!(event?.ctrlKey||event?.metaKey),object);
      else{graphPinSelection.clear();graphObject=object;graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();graphPinHint=end.label+' · '+(expr?'常數／運算式：'+expr:'尚未接線');applyGraphNetFocus();}
      return;
    }
    clearGraphNetFocus();
    if(graphStart===key){finishGraphConnection();refreshGraphConnection();return;}
    if(!ends.some(e=>e.key===graphStart)){graphStart=key;refreshGraphConnection();return;}
    connectGraphEndpoints(graphStart,key);
  }
  function connectGraphEndpoints(from,to,done,onError){
    try{const plan=window.WIUGraphWiring.plan(project,from,to);if(!plan.changed){done?.();finishGraphConnection();render();toast('這兩端已連接');return;}const before=JSON.stringify(project),apply=()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更, 請重新接線');done?.();finishGraphConnection();commit(()=>{project=plan.project;project.orgEdited=true;},'已接線: '+plan.label+' · Ctrl+Z 復原',{scope:'top',label:'接線 '+plan.label});dialog.close();};
      if(plan.replacements.length)openDialog('取代既有接線？','<p>'+esc(plan.label)+'</p>'+plan.replacements.map(r=>'<p><b>'+esc(r.label)+'</b><br>'+esc(r.before||'刻意不接 NC')+' → '+esc(r.after)+'</p>').join(''),'取代接線',apply);else apply();
    }catch(error){if(onError)onError(error);else toast(error.message);}
  }

  function graphPortMove(id,side,index){const sc=$('.wb-canvas-scroll',shell),x=sc?.scrollLeft||0,y=sc?.scrollTop||0;commit(()=>window.WIUGraphLayout.moveTop(project,id,side,index),'已更新 Top 介面排列；接線不變');const next=$('.wb-canvas-scroll',shell);if(next){next.scrollLeft=x;next.scrollTop=y;}}
  function graphPortStep(id,action){const sides=window.WIUGraphLayout.topPorts(project),side=['left','right'].find(k=>sides[k].some(p=>p?.id===id));if(!side)return;const index=sides[side].findIndex(p=>p?.id===id);graphPortMove(id,action==='flip'?(side==='left'?'right':'left'):side,action==='flip'?sides[side==='left'?'right':'left'].length:index+(action==='up'?-1:1));}

  const tourStops=[['專案與模組頁','左邊每一頁是一個模組定義。相同 RTL 可以在 Top 放入多個方塊。','.wb-rail'],['介面圖','開啟模組頁設計 input、output 與位寬；畫好的模組可直接放入 Top。','.wb-rail'],['Top 接線圖','點選接腳連到另一端，或引出為 Top port、設定常數與刻意不接 NC。','.a-panel'],['即時 RTL','右上方 RTL 預覽可展開或收合目前 Top 的 RTL。','.wiu-graph-tools'],['保存與下載','專案檔保存全部編輯資料；Linux 工作包提供目前設計所需的 org、RTL、cfg、defines 與腳本。','.wiu-graph-tools']];
  function showTour(){if(tourStep<0){tourReturn=workspace();tourStep=0;go('graph');}const s=tourStops[tourStep];document.querySelectorAll('.wb-tour-target').forEach(x=>x.classList.remove('wb-tour-target'));document.querySelector(s[2])?.classList.add('wb-tour-target');coach.hidden=false;coach.innerHTML='<small>快速導覽 '+(tourStep+1)+' / '+tourStops.length+'<\/small><h3>'+s[0]+'<\/h3><p>'+s[1]+'<\/p><div><button data-action="wb-tour-prev" '+(!tourStep?'disabled':'')+'>上一步<\/button><button class="a-primary" data-action="wb-tour-next">'+(tourStep===tourStops.length-1?'完成':'下一步')+'<\/button><button data-action="wb-tour-close">離開<\/button><\/div>';}
  function closeTour(){coach.hidden=true;document.querySelectorAll('.wb-tour-target').forEach(x=>x.classList.remove('wb-tour-target'));tourStep=-1;const ws=tourReturn;tourReturn=null;if(ws)restoreWorkspace(ws);}

  // A partial Top stays navigable. Explain an attempted edit where all
  // other architecture feedback appears, without opening a modal.
  function readOnlyAttempt(e){
    if(!project.readOnlyDiagram||currentView!=='assembly'||tab!=='groupGraph'||dialog.open||
       window.WIUManualOpen||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||
       e.target.closest?.('input,textarea,select,button,summary,a,[contenteditable],.wiu-deck'))return;
    if(e.type==='dblclick'){
      if(!e.target.closest?.('[data-group-picture]'))return;
    }else{
      if(e.target!==document.body&&!e.target.closest?.('[data-group-picture]'))return;
      if(e.repeat||e.isComposing||e.key===' '||!(e.key.length===1||['Delete','Backspace','F2'].includes(e.key)))return;
    }
    toast(editorText('唯讀圖不能改名或接線. 請補齊 RTL 後重新匯入.','Read-only drawing. Import complete RTL to rename or reconnect.'));
  }
  shell.addEventListener('dblclick',readOnlyAttempt,true);
  window.addEventListener('keydown',readOnlyAttempt,true);
  function toast(msg){
    if(/^(已複製圖面, 可直接貼到投影片|Image copied\. Paste it into your slides)/.test(msg))lesson169?.copied();
    if(document.documentElement.lang==='en')msg=window.WIUTranslate170?.(String(msg))||msg;
    if(tab==='groupGraph'&&currentView==='assembly'&&!dialog.open){
      clearTimeout(toastTimer);toastEl.hidden=true;
      window.WIUInteractionR128.paint('architectureNote',()=>{
        const hint=shell.querySelector('.arch-hint168');
        if(hint){hint.textContent=msg;hint.title=msg;toastTimer=setTimeout(()=>{if(hint.textContent===msg){hint.textContent='';hint.title='';}},4200);}
      });
      return;
    }document.getElementById('toast')?.classList.remove('show');toastEl.dataset.tone=/失敗|無效|無法|校驗|錯誤|不合法/.test(msg)?'error':'info';toastEl.textContent=msg;toastEl.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.hidden=true,6500);}
  function safe(fn){const report=e=>{if(dialog.open){const box=$('#a-dialog-error',dialog);if(box){box.textContent=e.message||String(e);box.hidden=false;}}toast(e.message||String(e));};try{const result=fn();return result?.then?result.catch(report):result;}catch(e){report(e);}}

  function dirty(){return JSON.stringify(whole())!==saved;}
  function saveRecord(){const id=whole().workbook?.projectId||'initial';if(!saveRecords.has(id))saveRecords.set(id,{draftStatus:'idle',draftAt:null,downloadAt:null,downloadName:null});return saveRecords.get(id);}
  function saveState(){for(const [key,d] of fieldDrafts)if(d.projectId!==project.workbook.projectId||!R119.dirtyField(d.element))fieldDrafts.delete(key);if(!pendingField||!fieldDrafts.has(pendingField.key))pendingField=[...fieldDrafts.values()].at(-1)||null;const r=saveRecord();return {...r,example:!!practiceReturn?.example,practice:sessionKind==='practice',changedSinceDownload:dirty(),pendingEdit:pendingField?{label:pendingField.label,value:pendingField.element?.value||''}:null};}
  function saveStatusText(state=saveState()){const parts=[];if(state.pendingEdit)parts.push('欄位待套用');parts.push(state.practice?'範例練習':state.draftStatus==='failed'?'草稿暫存失敗':state.draftStatus==='pending'?'草稿暫存中':state.draftStatus==='saved'&&state.draftAt?'草稿已暫存':'草稿尚未暫存');parts.push(state.downloadAt?(state.changedSinceDownload?'下載後有修改':'下載已送出'):(state.practice?'尚未另存':'尚未下載專案'));return parts.join(' · ');}
  function refreshSaveStatus(state=saveState()){
    const alert=$('.r134-save-alert',switchbar);
    if(alert){const message=state.draftStatus==='failed'?wireText('草稿暫存失敗','Save failed'):state.pendingEdit?wireText('欄位待套用','Editing'):'';alert.hidden=!message;if(alert.textContent!==message)alert.textContent=message;}
    const status=$('.r118-save-status',switchbar);if(!status)return;status.textContent=UI.statusText(state);status.dataset.state=state.draftStatus==='failed'?'failed':state.pendingEdit?'editing':state.draftStatus||'idle';const detail=[];if(state.pendingEdit)detail.push(state.pendingEdit.label+'：Enter／Tab 套用，Esc 取消');if(state.draftStatus==='failed')detail.push('最新修改尚未成功暫存；請修正待套用欄位並下載專案保留修改');else if(state.draftStatus==='pending')detail.push('正在等待本機草稿寫入');if(state.draftAt)detail.push('上次成功暫存：'+state.draftAt);if(state.downloadAt)detail.push('專案下載已送出：'+state.downloadName+'（'+state.downloadAt+'）；請在裝置下載列表確認');else detail.push('本機草稿與下載專案分開保存');status.title=detail.join('\n');}
  window.addEventListener('wiu-status-change',e=>refreshSaveStatus(e.detail||saveState()));
  function notifySaveState(){refreshSaveStatus();window.dispatchEvent(new CustomEvent('wiu-status-change',{detail:saveState()}));}
  let draftReady=false,writeGeneration=0;
  function draftBody(p){
    return p.readOnlyDiagram?p:window.WIUTopScene.withDrawingSnapshot(p);
  }
  function writeDraft(){
    clearTimeout(saveTimer);saveTimer=0;
    if(sessionKind==='practice'||!draftReady)return;
    const r=saveRecord(),generation=++writeGeneration;
    function failed(){
      r.draftStatus='failed';notifySaveState();
      toast('本機草稿未能儲存, 請下載專案檔保留修改.');
    }
    try{
      const ws=workspace(),p=draftBody(whole());
      return shelf.save(p,ws).then(at=>{
        if(generation===writeGeneration){r.draftStatus='saved';r.draftAt=at;notifySaveState();}
      },failed);
    }catch{failed();}
  }
  function stash(){
    clearTimeout(saveTimer);if(sessionKind==='practice'||!draftReady)return;
    saveRecord().draftStatus='pending';notifySaveState();saveTimer=setTimeout(writeDraft,360);
  }
  function snapshotBeforeSwitch(){
    if(sessionKind==='practice'||!draftReady)return;
    clearTimeout(saveTimer);saveTimer=0;
    const p=whole();
    if(p.modules.length||p.nets.length||p.instances.length||dirty()||p.readOnlyDiagram)writeDraft();
    shelf.rotate();
  }
  function resumeDraft(row,initial=false){
    const p=W.normalize(row.project);
    if(p.readOnlyDiagram)window.WIUPartialDrawing.model(p);
    if(!initial)snapshotBeforeSwitch();
    dialog.close();hRoot=null;project=p;graphNeedsPrepare=true;past=[];future=[];resetFilters();
    saved=JSON.stringify(whole());shelf.adopt(row);draft=null;
    const r=saveRecord();r.draftStatus='saved';r.draftAt=row.at;
    restoreWorkspace({...row.workspace,tab:'groupGraph',view:'assembly',activeModule:'top',rtlOpen:false,scopePath:[]});
    const notify=()=>{
      toast('已還原上次的圖');
      const hint=shell.querySelector('.arch-hint168');
      if(hint&&!shell.querySelector('[data-action="blank-draft"]'))hint.insertAdjacentHTML('afterend','<button data-action="blank-draft">開新圖</button>');
    };
    window.WIUInteractionR128.paint('architecture-resume',notify);
  }
  function startBlank(){
    endPractice(true);
    startedDrawing=true;
    if(hRoot)hMove([],'groupGraph');if(hRoot)return;
    dialog.close();graphNeedsPrepare=true;rtlOpen=false;draft=null;
    commit(()=>{project=C.newProject();resetFilters();focusedPin=lessonTask='';tab='groupGraph';activeModule='top';},
      null,{scope:'project',label:'開新圖',newDocument:true,deferRender:true});
    groupUI.restore([],null);view('assembly');render();stash();
    toast('已開新圖. 之前的圖可從「專案 → 最近草稿」找回');
  }
  async function recentDrawings(){
    endPractice(true);
    if(saveTimer)await writeDraft();
    const rows=await shelf.recent(),current=shelf.current();
    const entries=rows.map((row,k)=>{
      const p=row.project,labels=p.instances.slice(0,4).map(i=>p.workbook.displayNames?.blocks?.[i.id]||i.name);
      return '<button class="draft-row169" data-draft-index="'+k+'"><b>'+esc(p.top)+(row.id===current?' · 目前圖面':'')+(p.readOnlyDiagram?' · 唯讀':'')+'</b><time>'+esc(new Date(row.at).toLocaleString())+'</time><span>'+p.instances.length+' 個方塊　'+esc(labels.join(', '))+'</span></button>';
    });
    openDialog('最近草稿',entries.length?'<div class="draft-list169">'+entries.join('')+'</div>':'<p>尚無本機草稿.</p>');
    for(const b of dialog.querySelectorAll('[data-draft-index]'))b.addEventListener('click',()=>safe(()=>resumeDraft(rows[+b.dataset.draftIndex])));
  }
  async function resumeOnOpen(){
    let restored=false;
    try{
      const row=await shelf.start();
      if(row){resumeDraft(row,true);restored=true;}
    }catch(error){
      project=W.normalize(C.newProject());saved=JSON.stringify(project);hRoot=null;
      view('assembly');render();toast('無法開啟上一次的草稿. 請從專案選單檢查其他草稿.');
      restored=true;
    }finally{
      draftReady=true;
      if(!restored){view('assembly');render();}
    }
  }
  window.addEventListener('pagehide',()=>{if(saveTimer)writeDraft();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&saveTimer)writeDraft();});

  const historyScope=()=>currentView==='diagram'?activeModule:'top';
  const historyIndex=list=>HF.historyEntry(list,historyScope())?.index??-1;
  const historyCan=list=>historyIndex(list)>=0;
  function historyState(){const describe=list=>{const item=HF.historyEntry(list,historyScope());if(!item)return null;const e=item.entry;return {label:e.label||'修改設計',scope:HF.scopeName(project,e.scope),scopeId:e.scope,at:e.at||null};};return {scope:HF.scopeName(project,historyScope()),scopeId:historyScope(),undo:describe(past),redo:describe(future)};}
  function remember(before,options={}){
    if(before===JSON.stringify(project))return;
    let old=JSON.parse(before);
    const first=options.initialLabel,previous=past.at(-1);
    // Only the naming session opened by this exact placement can complete it.
    // Rebase the history patch, not the validated rename command.
    const joined=first&&first.id===previous?.placedBlock&&first.revision+1===revision;
    if(joined)old=window.WIUHistory.apply(old,previous,true);
    const scope=HF.actionScope(old,project,historyScope(),options.scope);
    const entry={scope,newDocument:!!options.newDocument,label:options.label||HF.historyLabel(old,project,scope),
      at:new Date().toISOString(),patch:window.WIUHistory.changes(old,project)};
    if(options.placement)entry.placedBlock=options.placement.id;
    const camera=joined?previous.drawingCamera:options.drawingCamera;
    if(camera!==undefined)entry.drawingCamera=camera;
    if(joined)past.pop();
    past.push(entry);if(past.length>100)past.shift();
    future=scope==='project'?[]:future.filter(e=>e.scope!==scope&&e.scope!=='project');
  }
  function openHistory(){const state=historyState(),rows=past.slice(-15).reverse();openDialog('復原與重做','<p>目前範圍：<b>'+esc(state.scope)+'</b>。跨模組操作標示「整個專案」；相依變更會保護原資料，不會強制覆蓋。</p><div class="a-actions"><button data-action="history-undo" '+(!state.undo?'disabled':'')+'>復原'+(state.undo?'：'+esc(state.undo.label):'')+'</button><button data-action="history-redo" '+(!state.redo?'disabled':'')+'>重做'+(state.redo?'：'+esc(state.redo.label):'')+'</button></div><ol class="r118-history-list">'+rows.map(e=>'<li><b>'+esc(e.label||'修改設計')+'</b><small>'+esc(HF.scopeName(project,e.scope))+(e.scope!==historyScope()&&e.scope!=='project'?' · 切換至該頁可復原':'')+'</small></li>').join('')+'</ol>'+(!rows.length?'<p>尚無已套用的修改。</p>':''));}
  function commit(fn,msg,historyOptions){
    if(hPending)throw Error('請先確認共用模組的修改。');
    const before=JSON.stringify(project),previous=JSON.parse(before);
    if(historyOptions?.newDocument)snapshotBeforeSwitch();
    try{
      fn();
      if(!historyOptions?.newDocument&&previous.readOnlyDiagram&&previous.workbook.projectId===project.workbook?.projectId&&!historyOptions?.presentationOnly)throw Error('唯讀圖只允許修改排版.');
      // The checked command returns the final workbook. Do not derive a
      // second layout or an unrelated electrical change after validation.
      if(![drawingActions.label,drawingActions.updateSketch,drawingActions.useRTLWidth,drawingActions.remove,connection].includes(historyOptions?.command)){
        project=W.normalize(project,previous);
        if(!historyOptions?.presentationOnly&&project.workbook?.sketchLinks?.length)window.WIUArchitectureActions.reconcile(project);
        if(!historyOptions?.newDocument&&!historyOptions?.presentationOnly&&!project.readOnlyDiagram&&!hRoot&&!project.hierarchy){
          window.WIUArchitectureFlow.refreshFixed(project,previous,{
            anchor:historyOptions?.anchor||groupUI.placementAnchor?.(),layer:groupUI.currentLayer?.()||window.WIUArchitectureFlow.defaultLayer(project)
          });
          if(historyOptions?.placement){
            const {id,at}=historyOptions.placement;
            historyOptions.placement.view=groupUI.placeAtPointer(project.workbook,id,at);
          }
        }
        if(!hRoot&&project.hierarchy){
          if(project.workbook.projectId===previous.workbook?.projectId)H.sync(project,previous);else H.assertTree(project);
        }
        if(!historyOptions?.presentationOnly&&!graphNeedsPrepare)window.WIUTopScene.deferConnections(previous,project);
        // Record graph capture in the same action as a source/port edit, so Undo
        // restores routing metadata as well as the renamed RTL and connections.
        // Editing a table must not run the hidden Top router. It can take minutes
        // on a dense design. Preserve saved positions; route when the graph opens.
        if(!historyOptions?.presentationOnly&&!graphNeedsPrepare&&window.WIUTopScene.peek(project)&&!window.WIUTopScene.peek(project).previewOnly)project.workbook.graphAutoR99=window.WIUTopScene.capture(project);
      }
      if(hRoot&&before!==JSON.stringify(project))return hCommit(previous,project,msg,historyOptions);
    }catch(e){project=previous;throw e;}
    if(before!==JSON.stringify(project)){
      revision++;
      remember(before,historyOptions||{});stash();
      if(L.isLearning(project)&&L.tasks(project).some(t=>t.id===lessonTask&&t.done))lessonTask='';
    }
    if(!historyOptions?.deferRender){if(quietEdit)refreshMeta();else render();}
    if(msg)toast(msg);
  }
  function reconcileHistoryView(){
    if(activeModule!=='top'&&!project.modules.some(m=>m.id===activeModule)){
      activeModule='top';lastDesignModule='top';lastDesignView='assembly';lastDesignTab='graph';tab='graph';view('assembly');
    }
    if(graphObject?.kind==='instance'&&!project.instances.some(i=>i.id===graphObject.id))graphObject=null;
  }
  function undo(){if(['pin','sketch'].includes(editSession.active?.kind)&&!finishEdit())return;saveState();if(pendingField){toast('目前正在輸入：Ctrl+Z 先復原文字；Enter 套用或 Esc 取消後再復原設計。');return;}const index=historyIndex(past);if(index<0)return;const prior=project,entry=past[index];let next;try{next=window.WIUHistory.apply(whole(),entry,true);}catch(e){toast(e.message);return;}past.splice(index,1);future.push(entry);if(entry.newDocument)snapshotBeforeSwitch();
    if(entry.drawingCamera!==undefined&&tab==='groupGraph')entry.redoCamera=groupUI.getCamera();
    hApplyHistory(next);revision++;
    if(entry.drawingCamera!==undefined&&tab==='groupGraph')groupUI.restoreEditCamera(entry.drawingCamera);
    if(entry.parentCamera&&tab==='graph'){
      graphZoom=entry.parentCamera.zoom;graphPan={...entry.parentCamera.pan};
      graphReadablePending=graphViewportAuto=false;
    }
    reconcileHistorySelection();reconcileHistoryView();stash();render();refreshSheet();showHistoryEffect(entry,prior);toast('已復原：'+entry.label+'。');}
  function redo(){if(['pin','sketch'].includes(editSession.active?.kind)&&!finishEdit())return;saveState();if(pendingField){toast('請先 Enter 套用或 Esc 取消目前輸入，再重做設計。');return;}const index=historyIndex(future);if(index<0)return;const prior=project,entry=future[index];let next;try{next=window.WIUHistory.apply(whole(),entry,false);}catch(e){toast(e.message);return;}future.splice(index,1);past.push(entry);if(entry.newDocument)snapshotBeforeSwitch();hApplyHistory(next);revision++;
    if(entry.redoCamera!==undefined&&tab==='groupGraph')groupUI.restoreEditCamera(entry.redoCamera);
    reconcileHistorySelection();reconcileHistoryView();stash();render();refreshSheet();showHistoryEffect(entry,prior);toast('已重做：'+entry.label+'。');}

  function asciiJson(value){return JSON.stringify(value,null,2).replace(/[\u007f-\uffff]/g,ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));}
  function download(name,text,type='text/plain'){const bytes=typeof text==='string'?new TextEncoder().encode(text):text;recentDownload={name,data:text,type,bytes:bytes.byteLength??bytes.length??0,text:typeof text==='string'?text:/\.vbs$/i.test(name)&&text instanceof Uint8Array?new TextDecoder('utf-16le').decode(text.subarray(2)):null};const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);renderWorkbook();}
  function filename(){return window.WIUArchitectureActions.filename?.(project)||project.top||'wrapper_top';}
  function view(v){if(v!=='assembly'||tab!=='graph')pauseGraph('navigation');if(v!=='assembly'||tab!=='graph')closeGraphFind();if(currentView==='diagram'&&v!=='diagram')sheetViews.set(project.workbook.projectId+'::'+activeModule,window.WIUBridge?.uiSnapshot());if(v!=='assembly'||tab!=='graph')finishGraphConnection();currentView=v;diagramBar.hidden=v!=='diagram';window.WIUAssemblyActive=v==='assembly';document.body.classList.toggle('a-assembly',v==='assembly');shell.hidden=v!=='assembly';$$('[data-view]',switchbar).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));if(v==='diagram')window.__WSS_TEST__?.render();else requestAnimationFrame(applyGraphZoom);}

  const topReason=value=>C.validName(value.trim())?'':'Top 名稱需以英文字母或底線開頭，後面可用字母、數字、底線或 $；不可含減號或空白。例如 bad_name、mac_top。';
  function inlineTop(){const field=$('#a-top-name',switchbar),note=$('#r68-top-help',switchbar);if(!field||!note){document.body.classList.remove('r69-top-invalid');return;}const reason=topReason(field.value);note.textContent=reason;document.body.classList.toggle('r69-top-invalid',!!reason);if(!reason)field.classList.remove('r68-located');field.setAttribute('aria-invalid',String(!!reason));field.setAttribute('aria-describedby','r68-top-help');}
  function bindInlineDialog(){
    const field=$('#f-script-top',dialog)||$('#f-top-name',dialog);if(field){
      const note=document.createElement('p');note.className='r68-inline-error';note.id='r68-dialog-top-help';note.setAttribute('role','status');field.parentNode.append(note);field.setAttribute('aria-describedby',note.id);
      const update=()=>{const reason=topReason(field.value)||(project.modules.some(m=>m.name===field.value.trim())?'Top 名稱不能與子模組相同。請使用另一個名稱，例如 mac_top。':'');note.textContent=reason;field.setAttribute('aria-invalid',String(!!reason));const apply=$('[data-dialog="apply"]',dialog);if(apply){apply.disabled=!!reason;apply.title=reason?'先修正 Top 名稱欄位':'預覽目前設定';}};
      field.addEventListener('input',update);update();
    }
    for(const id of ['f-script-python','f-script-gen-top']){const field=$('#'+id,dialog);if(!field)continue;const note=document.createElement('p');note.className='a-hint';field.parentNode.append(note);const update=()=>{note.textContent=/\s+-\w/.test(field.value)?'這看起來包含參數。若你要執行 python -u，請將 -u 移到參數欄；若整串確實是檔案路徑，可原樣保留，Linux 會檢查檔案。':'';};field.addEventListener('input',update);update();}
  }
  function disabledReasons(container){

    const reasons={'download-output':'請修正本頁列出的錯誤；按「前往修正」定位欄位',undo:'尚無可復原的修改',redo:'尚無可重做的修改','bundle-download':'先修正頁面列出的錯誤；按「定位接線問題」或「修改執行設定」','linux-transfer':'先修正頁面列出的錯誤，才能建立可交付檔案','bundle-readme':'先修正頁面列出的錯誤，才能產生與工作包一致的 README','bundle-stub-edit':'尚無 Top output；請到「對外接腳」建立輸出','bundle-cfg-import':'尚無 Top output；請到「對外接腳」建立輸出'};
    for(const el of $$('button',container)){if(!el.disabled)continue;const reason=reasons[el.dataset.action]||el.title||el.getAttribute('title');if(reason){el.setAttribute('title',reason);if(!el.hasAttribute('aria-label'))el.setAttribute('aria-label',(el.textContent?el.textContent+'：':'')+reason);}}
  }

  let dialogGeneration=0,dialogBusy=false;
  function openDialog(title,body,actionLabel,action){dialogGeneration++;dialogBusy=false;if(!dialog.open)dialogOpener=document.activeElement;modalAction=action||null;window.WIUAssemblyDialogOpen=true;dialog.innerHTML='<div class="a-dialog-head"><h2>'+esc(title)+'<\/h2><button data-dialog="close" aria-label="關閉視窗">✕<\/button><\/div><div class="a-dialog-content">'+body+'<div id="a-dialog-error" class="a-note a-warn" role="alert" hidden><\/div><\/div><div class="a-dialog-foot"><button data-dialog="close">關閉<\/button>'+(actionLabel?'<button class="a-primary" data-dialog="apply">'+esc(actionLabel)+'<\/button>':'')+'<\/div>';bindInlineDialog();disabledReasons(dialog);if(!dialog.open)dialog.showModal();$('.a-dialog-content',dialog).scrollTop=0;($('input',dialog)||$('textarea',dialog)||$('select',dialog)||$('[data-dialog="apply"]',dialog)||$('[data-dialog="close"]',dialog))?.focus({preventScroll:true});$('.a-dialog-content',dialog).scrollTop=0;}
  dialog.addEventListener('close',()=>{if(dialog.open)return;window.WIUAssemblyDialogOpen=!!window.WIUManualOpen;if(focusTaskAfterClose){focusTaskAfterClose=false;focusStep();}else if(dialogOpener?.isConnected)dialogOpener.focus({preventScroll:true});});
  function readme(){openDialog('README · 先完成第一個 Top',document.getElementById('a-readme-content').innerHTML);}
  function confirmAction(title,body,actionLabel,fn){openDialog(title,body,actionLabel,()=>{dialog.close();fn();});}
  let issueCacheKey='',issueCache=new Map();
  function issues(target='all'){
    const {workbook,...electrical}=project,key=JSON.stringify([electrical,workbook?.sketchLinks]);
    if(key!==issueCacheKey){issueCacheKey=key;issueCache.clear();}
    if(!issueCache.has(target))try{issueCache.set(target,C.validate(project,{target,editing:target==='all'}));}catch(e){issueCache.set(target,[{severity:'error',code:'INVALID_MODEL',message:e.message}]);}
    const list=issueCache.get(target);
    if(target!=='all')return list;
    // Deferred geometry is a pending connection. Naming restrictions apply to org only.
    const rows=window.WIUNetReview.reviewGroups(list).wiring;
    return rows.map(i=>i.code==='SKETCH_LINK'?{...i,severity:'warning',count:project.workbook.sketchLinks.length,message:'還沒轉成正式接線. 點線選「轉成正式接線」後才可匯出 RTL.'}:i);
  }
  function badge(text,kind=''){return '<span class="a-badge '+(kind?'a-'+kind:'')+'">'+esc(text)+'<\/span>';}
  const issueHelp={MODULE_FILENAME:'這個 module 的來源檔名不同。請使用 工作包 下載，內含 gen_top 所需的同名副本；README 會說明，編譯只選一份。',MODULE_FILENAME_ALIAS:'完整工具包會建立模組同名檔案別名；若只下載 org，請自行準備這個別名。',UNCONFIGURED_PIN:'這個接腳尚未設定，不能把省略當成空接。請選接線、固定值或刻意不接 NC；留空會在 org 明寫 conn ""。',UNDRIVEN_NET:'這條線有接收端，但沒有完整的訊號來源。檢查 Top input、子模組 output 或 assign。',WIDTH_MISMATCH:'兩端位寬不同。請改正宣告，或明確指定 bus 切片。',MULTIPLE_DRIVERS:'同一段線被多個來源驅動。請檢查 output 是否接在一起。',CONNECTION_EXPRESSION:'連線名稱或運算式無法使用。先確認訊號已宣告，再檢查切片與語法。',MISSING_MODULE:'缺少子模組介面。請匯入對應 RTL。',MISSING_PORT:'原有接腳已不存在。請核對更新後的子模組介面。',OUTPUT_LVALUE:'子模組的輸出需要接到線，不能接固定值或運算結果。',TOP_NAME:'請在專案 → 修改 Top 名稱填入有效名稱。',NET_NAME:'請修正線名：使用英文字母、數字或底線，且不能以數字開頭。',NET_RANGE:'請確認位寬格式，例如 [7:0]；純量不需要填範圍。',OPEN_INPUT:'這是刻意懸空的輸入。請確認設計允許浮接；通常應接外部訊號或明確閒置值。',UNUSED_DRIVER:'這個來源沒有接收端。請確認是否漏接，或改為刻意不接 NC。',RAW_ACK_REQUIRED:'含有工具尚未理解的進階文字。請到進階 org 核對後，再選候選檔匯出。',IMPORT_ACK_REQUIRED:'匯入檔仍有待確認的內容。請先補齊子模組或處理原始指令。'};
  function resetFilters(){if(connectionView==='multi')connectionView='table';connectionScope=null;if(graphTableOrigin)delete graphTableOrigin.pinKey;filter='';instanceFilter='';onlyUnbound=false;selected.clear();}
  function workflow(){const rows=A.pinRows(project),pending=rows.filter(r=>r.expr==null).length,errors=issues().filter(i=>i.severity==='error').length;
    const stage=!project.instances.length?0:pending?1:errors?2:3;
    return '<div class="a-workflow" aria-label="組裝流程">'+['匯入與建立','完成接線','檢查問題','匯出與保存'].map((s,i)=>'<button data-action="workflow" data-stage="'+i+'" '+(i===stage?'aria-current="step"':'')+'><span>'+ (i<stage?'✓':i+1)+'<\/span>'+s+'<\/button>').join('')+'<\/div>';
  }
  function learningBanner(){
    if(tab==='lesson')return '';
    if(flowUI&&project.flow?.tutorial)return flowUI.banner();
    return '';
  }
  function startLearning(){startTemplate();}
  function focusStep(){const el=$('.fg-screen h2',shell)||$('.a-panel h2',shell);el?.setAttribute('tabindex','-1');el?.focus({preventScroll:true});$('.a-panel',shell)?.scrollTo?.(0,0);}
  function rtlDock(){
    if(!rtlOpen)return '';
    let code='',note='展開查看目前的 Top RTL';
    if(rtlOpen){try{code=C.renderVerilog(project);const n=issues('verilog').filter(i=>i.severity==='error').length;note=n?'設計尚未完成 · '+n+' 項待處理；這是即時預覽':'目前組態的 RTL 預覽 · 尚未執行編譯器';}catch(e){note='目前無法產生預覽：'+e.message;}}
    return '<section class="fg-rtl-dock'+(rtlOpen?' is-open':'')+'" aria-label="即時 RTL 預覽"><button class="fg-rtl-handle" data-action="rtl-preview-toggle" aria-expanded="'+rtlOpen+'" aria-controls="fg-rtl-content"><span aria-hidden="true">'+(rtlOpen?'▾':'▸')+'<\/span><strong>RTL 預覽<\/strong><code>'+esc(filename())+'.v<\/code><span>'+ (rtlOpen?'收合':'展開')+'<\/span><\/button>'+(rtlOpen?'<div id="fg-rtl-content"><div class="fg-rtl-meta"><span>'+esc(note)+'<\/span><button data-action="rtl-preview-copy">複製預覽<\/button><\/div><pre class="fg-rtl-code" tabindex="0">'+esc(code)+'<\/pre><\/div>':'<div id="fg-rtl-content" hidden><\/div>')+'<\/section>';
  }
  function refreshRtlDock(){const dock=$('.fg-rtl-dock',shell);if(dock){const box=document.createElement('div');box.innerHTML=rtlDock();dock.innerHTML=box.querySelector('.fg-rtl-dock').innerHTML;}}
  function guideDownload(){
    const state=window.WIUFocusGuide.current(project);
    if(!L.tasks(project).at(-1).done||state.blocked)throw Error('請先完成導讀接線並修正檢查項目。');
    const used=new Set(project.instances.map(i=>i.module));
    const fixtures=L.fixtures();
    if([...used].some(name=>!fixtures.some(f=>f.name===name)))throw Error('設計已加入其他模組，請到「取得成果」下載完整Linux 工作包。');
    const sourceNames=new Set(fixtures.map(f=>f.filename));
    const sources=(project.rtlSources||[]).filter(f=>sourceNames.has(f.name));
    if(sources.length!==2)throw Error('範例的子模組原文不完整。請重新匯入來源，或使用Linux 工作包檢查。');
    if(fixtures.some(f=>sources.find(s=>s.name===f.filename)?.text!==f.source))throw Error('子模組已修改，請使用「取得成果」的Linux 工作包帶齊目前來源。');
    const B=window.WIUBundle,cfg={...B.normalize(project.bundleConfig),includeReferences:false,dualMode:true};
    const list=K.files(project,cfg);
    download(filename()+'-design.zip',B.zip(list),'application/zip');
    toast('已下載工作包：包含 FPGA／ASIC 雙分支 RTL、子模組、org 與英文 README；附設定好的 C-shell 執行腳本。');
  }
  function constantForm(keys=selected,value="1'b0",direct){const rows=selectedRows(keys);if(rows.some(r=>r.port.direction==='output'))throw Error('輸出不能接常數，請接到線或刻意不接 NC。');openDialog('接到固定值','<p>依接腳用途選擇閒置值。例如 ready 可能接 1；位寬要與接腳一致。可輸入已定義的數值巨集，例如 <code>`IDLE_VAL<\/code>；無值旗標不能當常數。<\/p><label>常數<input id="a-constant" value="'+esc(value)+'" spellcheck="false"><\/label>',direct?'套用':'預覽接線',()=>{const expr=$('#a-constant',dialog).value.trim();if(direct)return direct(expr);C.parseExpression(C.expandDefines(expr,project));changePlan('預覽常數接線',rows.map(r=>({instance:r.instance,port:r.port.name,expr})));});}
  function learningNext(button){
    const tasks=L.tasks(project),requested=button?.dataset?.id||lessonTask;
    const task=tasks.find(t=>t.id===requested)||tasks.find(t=>!t.done)||tasks[tasks.length-1];
    if(task.kind==='export'){tab='check';render();return;}
    if(!task.keys.length){toast('練習需要資料來源與接收模組各一份。請到「放入模組」補齊，或重新開始範例。');tab='modules';render();return;}
    const keys=new Set(task.keys);resetFilters();selected=keys;lessonTask=task.id;tab='lesson';render();
    if(task.kind==='net')newNetForm(task.direction,keys,{name:task.name,range:task.range});
    else if(task.kind==='constant')constantForm(keys,task.expr);
    else changePlan('確認 debug 不需要使用',selectedRows(keys).map(r=>({instance:r.instance,port:r.port.name,expr:''})));
  }
  function pairForm(key){const row=A.pinRows(project).find(r=>r.key===key);if(!row)return;const peers=A.pinRows(project).filter(r=>{if(r.key===key||!((r.port.direction==='input'&&row.port.direction==='output')||(r.port.direction==='output'&&row.port.direction==='input')))return false;try{return C.parseRange(effectiveRange(r),{}).width===C.parseRange(effectiveRange(row),{}).width;}catch{return false;}});if(!peers.length){openDialog('沒有同位寬的另一端','<p>目前沒有可直接連接的相反方向接腳。請先加入另一個方塊；若需要切片或拼接，可使用連線欄輸入運算式。<\/p>');return;}openDialog('把 '+row.instanceName+'.'+row.port.name+' 接到另一個接腳','<p>列出方向相反、位寬相同的接腳。下一步會一起建立命名線並連接兩端。<\/p><label>另一端<select id="a-peer">'+peers.map(r=>'<option value="'+esc(r.key)+'">'+esc(r.instanceName+'.'+r.port.name+' · '+r.port.direction+' · '+pinRange(r)+(r.expr!=null?' · 已有設定':''))+'<\/option>').join('')+'<\/select><\/label>','設定共用線名',()=>{const peer=peers.find(r=>r.key===$('#a-peer',dialog).value),out=row.port.direction==='output'?row:peer;const simple=out.expr&&project.nets.find(n=>n.name===out.expr);newNetForm(simple?.direction||'wire',new Set([key,peer.key]),{name:simple?.name||out.port.name,range:simple?.range??effectiveRange(out)});});}
  let liveEditBefore=null;
  let rowIssues=[];
  let tableProblems;
  function pinProblem(row){
    if(tableProblems?.source!==rowIssues){
      const nets=new Map(project.nets.map(n=>[n.id,n.name]));
      const problems={source:rowIssues,connection:new Map(),instance:new Map(),net:new Map()};
      for(const issue of rowIssues){
        if(!issue.ref||issue.code==='ORG_CUSTOM_INSTANCE'||issue.code==='UNCONFIGURED_PIN')continue;
        const {type,id}=issue.ref;
        if(!['connection','instance','net'].includes(type))continue;
        const key=type==='net'?nets.get(id):id;
        if(key&&(!problems[type].has(key)||issue.severity==='error'))problems[type].set(key,issue);
      }
      tableProblems=problems;
    }
    const found=[tableProblems.connection.get(row.connection?.id),tableProblems.instance.get(row.instance)];
    if(tableProblems.net.size&&row.expr){
      for(const name of row.expr.match(/[A-Za-z_$][\w$]*/g)||[])found.push(tableProblems.net.get(name));
    }
    return found.find(i=>i?.severity==='error')||found.find(Boolean);
  }
  function pinStatus(row){
    if(row.expr==null)return badge('待設定','warning');
    const problem=pinProblem(row);
    if(problem){
      const localized=window.WIUCheckDisplay.message(problem);
      const reason=document.documentElement.lang==='en'?(({WIDTH_MISMATCH:'Width',CONNECTION_EXPRESSION:'Expression',UNDRIVEN_NET:'No driver',OPEN_INPUT:'Open input',MULTIPLE_DRIVERS:'Drivers',UNUSED_DRIVER:'No load'})[problem.code]||'Check'):({WIDTH_MISMATCH:'位寬不符',CONNECTION_EXPRESSION:'運算式錯誤',UNDRIVEN_NET:'缺少驅動',OPEN_INPUT:'輸入浮接',MULTIPLE_DRIVERS:'多重驅動',BIDIRECTIONAL_DRIVERS:'確認三態',UNUSED_NET:'無負載'})[problem.code]||(problem.severity==='error'?'需修正':'請確認');
      return '<button type="button" data-action="pin-reason" data-id="'+esc(row.key)+'" title="'+esc(localized)+'" aria-label="'+esc(reason+' '+localized)+'" class="r149-reason '+(problem.severity==='error'?'is-error':'is-warning')+'">'+esc(reason)+'</button>';
    }
    return badge(row.expr===''?'刻意不接 NC':'已設定','good');
  }
  function refreshConnectionCells(){
    const table=$('.r132-review-table',shell);
    if(!table)return;
    const review=netReview(),NR=window.WIUNetReview;
    if(tableProjection){
      const m=tableProjection;
      m.review=review;
      // While typing, update the marker without replacing inputs or moving the caret.
      const prior=m.retained.size;
      for(const key of m.edited){
        const end=review.byKey.get(key);
        if(end&&!NR.matchesFilter(end,review.peers(key),onlyUnbound,filter))m.retained.add(key);
        else m.retained.delete(key);
      }
      if(prior!==m.retained.size){
        const summary=$('.r146-context',shell);
        if(summary)summary.outerHTML=connectionScopeSummary(m.all,m.shown);
        syncSelectAll($('#a-select-all',shell));
      }
    }
    for(const tr of $$('tbody tr',table)){
      const row=review.byKey.get(tr.dataset.rowKey||tr.dataset.topKey);
      if(!row)continue;
      tr.toggleAttribute('data-retained',!!tableProjection?.retained.has(row.key));
      const links=review.peers(row.key);
      const dest=$('.r132-destinations',tr),status=$('[data-row-status]',tr);
      // Refresh the affected labels without replacing any live binding inputs.
      const open=$('.r146-fanout',dest)?.open;
      const html=NR.destinationHTML(row,links,connectionScope);
      if(dest.innerHTML!==html)dest.innerHTML=html;
      if(open){const more=$('.r146-fanout',dest);if(more)more.open=true;}
      status.innerHTML=row.top?topPeerStatus(links):pinStatus(row);
      const input=$('[data-connection]',tr);
      if(!input)continue;
      const problem=row.expr!=null&&pinProblem(row);
      const bad=problem?.severity==='error'&&problem.code!=='UNDRIVEN_NET';
      input.setAttribute('aria-invalid',String(bad));
      if(!bad)input.classList.remove('r68-located');
    }
  }


  function repairDriver({kind,id,netId}){
    const isAssign=kind==='assign',item=(isAssign?project.assigns:project.connections).find(x=>x.id===id);
    const net=project.nets.find(x=>x.id===netId),owner=!isAssign&&item&&project.instances.find(x=>x.id===item.instance);
    if(!item||!net||(!isAssign&&!owner))throw Error('這個衝突屬於其他組態, 請先切換到該組態再修改.');
    const label=isAssign?'assign '+item.target+' = '+item.expr:owner.name+'.'+item.port,expr=isAssign?item.target:item.expr;
    const before=JSON.stringify(project);
    const key=i=>JSON.stringify([i.code,i.ref?.type,i.ref?.id,i.message]);
    const original=new Set(issues().filter(i=>i.severity==='error').map(key));
    const same=i=>i.code==='MULTIPLE_DRIVERS'&&i.ref?.id===netId&&i.ref.drivers?.some(d=>d.type===kind&&d.id===id);
    if(!issues().some(same))throw Error('這個驅動衝突未出現在目前組態, 請核對來源和模式.');
    openDialog('修改驅動端 · '+label,'<p>只修改 <code>'+esc(label)+'</code>. 其他端點保持原接線.</p>'+
       '<label>改接到已宣告的線、切片或拼接<input id="wiu-driver-value" list="wiu-driver-targets" value="'+esc(expr)+'" spellcheck="false"></label>'+
       '<datalist id="wiu-driver-targets">'+project.nets.filter(n=>n.direction!=='input').map(n=>'<option value="'+esc(n.name)+'">'+esc(n.range||'1 bit')+'</option>').join('')+'</datalist>'+
       (!isAssign?'<label class="wiu-driver-nc"><input id="wiu-driver-nc" type="checkbox"> 刻意空接此輸出 (NC)</label>':'')+
       '<p>套用前會重查位寬和驅動. 若新增錯誤, 會保留原接線.</p>','套用並重查',()=>{
       if(before!==JSON.stringify(project))throw Error('專案已變動, 請重新開啟修改視窗.');
       const nc=$('#wiu-driver-nc',dialog)?.checked,value=nc?'':$('#wiu-driver-value',dialog).value.trim();
       if(!value&&!nc)throw Error('請輸入接線式'+(isAssign?'.':', 或勾選刻意空接.'));
       const trial=isAssign?A.clone(project):connection.apply(project,[{instance:item.instance,port:item.port,expr:value}]).project;
       if(isAssign)trial.assigns.find(x=>x.id===item.id).target=value;
       trial.orgEdited=true;
       const check=C.validate(trial,{target:'all'}),bad=check.find(i=>i.severity==='error'&&(!original.has(key(i))||same(i)));
       if(bad)throw Error(window.WIUCheckDisplay.message(bad));
       commit(()=>{project=trial;},'已修改 '+label+' · '+window.WIUCheckDisplay.counts(check).text,{command:isAssign?null:connection,scope:'top',label:'修改驅動端 '+label});
       dialog.close();
    });
    const nc=$('#wiu-driver-nc',dialog),field=$('#wiu-driver-value',dialog);
    if(nc)nc.onchange=()=>{field.disabled=nc.checked;};
    field.select();
  }
  function connectionChooser(key){const row=A.pinRows(project).find(r=>r.key===key);if(!row)return;if(graphStart){finishGraphConnection();refreshGraphConnection();}openDialog('設定 '+row.instanceName+'.'+row.port.name,'<p><b>'+esc(row.port.direction.toUpperCase())+'<\/b> · '+esc(pinRange(row))+'。這個訊號要從哪裡來，或送到哪裡？<\/p><div class="a-choice-grid">'+[['expression','接到線／切片／拼接','在此選擇線或輸入接線式，不必切到表格。'],['peer','接到另一個接腳','選另一端，工具替你建立共用的命名線。'],['external','接到 Top port','讓這個接腳出現在最外層介面。'],['internal','接到內部線','與另一個子模組相接，或接到已命名的線。'],...(row.port.direction==='output'?[]:[['constant','接到固定值','依用途指定 0、1 或有位寬的常數。']]),['open',row.port.direction==='input'?'刻意浮接輸入…':'刻意不接 NC',row.port.direction==='input'?'需確認設計允許浮接；不會替你選閒置值。':'org 明寫 conn ""，RTL 輸出 .pin()，不提升成 Top port。']].map(([kind,title,desc])=>'<button data-action="connection-choice" data-kind="'+kind+'" data-id="'+esc(key)+'"><b>'+title+'<\/b><span>'+desc+'<\/span><\/button>').join('')+'<\/div><p class="a-hint">Bus 切片／拼接請選「接到線／切片／拼接」，例如 data_link[7:0]。<\/p>');}
  // One pending row per sketch in the inspector. Keep the electrical report intact.
  function queueGroups(){
    const rows=issues().flatMap(issue=>issue.code!=='SKETCH_LINK'?[issue]:
      window.WIUSketchTable170.rows(project).map(row=>({...issue,count:1,sketch:row,ref:{type:'sketch',id:row.id}})));
    return window.WIUNetReview.reviewGroups(rows);
  }
  function orderedIssues(){return queueGroups().ordered;}
  function deliveryDisclosure(count,content,open=false){
    if(!count||tab!=='bundle'||exportTab!=='org')return '';
    return '<details '+(open?'open':'')+'><summary>gen_top 命名相容性 · '+count+' 項</summary><p class="a-hint">自訂方塊名稱與來源檔名只影響外部 gen_top 交付，請在交付前核對。</p>'+content+'</details>';
  }
  function refreshIssueQueue(){
    // Only the drawing area makes room for reviews. The toolbar and action
    // row always retain the full workspace width.
    const slot=issueQueueOpen&&currentView==='assembly'&&tab==='groupGraph'&&$('.work168 [data-arch-workspace]',shell);
    const owner=slot||document.body;
    if(issueQueue.parentNode!==owner)owner.append(issueQueue);
    issueQueue.hidden=!issueQueueOpen||(currentView!=='diagram'&&tab==='home')||!!window.WIUManualOpen;if(issueQueue.hidden)return;
    const {wiring,delivery,ordered:list}=queueGroups(),previous=issueQueueKey,index=list.findIndex(i=>HF.issueKey(i)===previous);
    if(index>=0)issueQueueIndex=index;else issueQueueIndex=Math.min(issueQueueIndex,Math.max(0,list.length-1));
    const current=list[issueQueueIndex];issueQueueKey=current?HF.issueKey(current):'';
    const done=previous&&index<0?'<p class="r118-issue-resolved">上一項已不在問題清單，請繼續核對下一項。</p>':'';
    const errors=list.filter(i=>i.severity==='error').length;
    const html=window.WIUIssueReview.rows(project,list).map((r,i)=>{
      const draft=r.issue.sketch;
      const label=draft?draft.from+' → '+draft.to+' · '+(draft.label||wireText('未命名','Untitled')):
        [r.owner,r.group,r.signal==='—'?'':r.signal].filter(Boolean).join(' / ');
      const text=draft?(draft.width==null?wireText('位寬未填 · 前往表格','Width not set · Open table'):
        draft.width+'b · '+wireText('還沒轉成正式接線 · 前往表格','Pending wire · Open table')):
        r.issue.code==='UNCONFIGURED_PIN'?wireText('接腳尚未接線','Pin not connected'):r.reason;
      return '<button type="button" class="wiu-issue" data-issue-queue="locate" data-index="'+i+'" '+(i===issueQueueIndex?'aria-current="true"':'')+'><strong>'+esc(label)+'</strong><small>'+esc(text)+'</small></button>';
    });
    const scroll=issueQueue.querySelector('.wiu-issue-list')?.scrollTop||0;
    const warnings=wiring.length-errors;
    const pending=wiring.filter(i=>i.sketch).length;
    const queueSummary=pending?wireText('待接與提醒','Pending wires and warnings'):wireText('提醒 ','Warnings ')+warnings;
    const counts=wireText(window.WIUCheckDisplay.counts(wiring).text,errors+' errors · '+pending+' pending · '+(warnings-pending)+' warnings');
    issueQueue.innerHTML='<header><b>'+wireText('Top 接線檢查','Wiring review')+' · '+counts+'</b><button data-issue-queue="close" aria-label="'+wireText('收合問題清單','Close review')+'">×</button></header>'+done+
      '<div class="wiu-issue-list">'+(errors?html.slice(0,errors).join(''):'<p>'+(pending?wireText('可先匯出圖片. 點選下方草圖線, 到表格轉成正式接線.','Images can be exported. Select a wire below to add pins in the table.'):wireText('目前沒有待修正的接線項目。','No outstanding wiring errors.'))+'</p>')+
      (warnings?'<details '+(issueQueueIndex>=errors&&issueQueueIndex<wiring.length?'open':'')+'><summary>'+queueSummary+'</summary>'+html.slice(errors,wiring.length).join('')+'</details>':'')+
      deliveryDisclosure(delivery.length,html.slice(wiring.length).join(''),issueQueueIndex>0&&issueQueueIndex>=wiring.length)+'</div>'+
      (current&&wiring.length?'<div class="a-actions"><button data-issue-queue="prev" '+(!issueQueueIndex?'disabled':'')+'>'+wireText('上一項','Previous')+'</button><button data-issue-queue="locate">'+wireText('定位','Go to')+' '+(issueQueueIndex+1)+' / '+list.length+'</button><button data-issue-queue="next" '+(issueQueueIndex>=list.length-1?'disabled':'')+'>'+wireText('下一項','Next')+'</button></div>':'')+
      '<div class="a-actions"><button data-issue-queue="all">'+wireText('完整檢查','Full review')+'</button><button data-issue-queue="export">'+wireText('匯出檢查','Export checks')+'</button></div>';
    issueQueue.querySelector('.wiu-issue-list').scrollTop=scroll;
  }
  function toggleIssueQueue(force){
    issueQueueOpen=typeof force==='boolean'?force:!issueQueueOpen;
    if(issueQueueOpen&&currentView==='assembly'&&tab==='groupGraph')groupUI.dismissInspector();
    refreshIssueQueue();return issueQueueOpen;
  }
  function locateQueuedIssue(delta=0){
    const list=orderedIssues();if(!list.length){refreshIssueQueue();return;}
    issueQueueIndex=Math.max(0,Math.min(list.length-1,issueQueueIndex+delta));
    const issue=list[issueQueueIndex];issueQueueKey=HF.issueKey(issue);
    if(issue.sketch){
      if(!finishEdit())return;
      toggleIssueQueue(false);sketchTable.only(true);resetFilters();go('connections','table');
      window.WIUInteractionR128.paint('pin-location',()=>{
        const row=$$('[data-sketch170]',shell).find(el=>el.dataset.sketch170===issue.sketch.id);
        const field=row?.querySelector(issue.sketch.width==null?'[data-cell170="width"]':'[data-cell170="label"]');
        if(field){field.scrollIntoView({block:'nearest'});field.focus();field.select();}
      });
      return;
    }
    if(!delta&&issue.code==='MULTIPLE_DRIVERS'&&issue.ref?.drivers?.length){
      toggleIssueQueue(false);
      openDialog('修改驅動端','<p>'+esc(window.WIUCheckDisplay.message(issue))+'</p>'+window.WIUCheckDisplay.driverButtons(issue,esc));
      return;
    }
    if(!issue.ref){toggleIssueQueue(false);checkScope='top';go('check');return;}
    const {key}=window.WIUIssueReview.rows(project,[issue])[0];
    if(currentView==='assembly'&&tab==='pairGraph'&&key&&pairUI.locate(key)){
      toggleIssueQueue(false);return;
    }
    const sc=currentView==='assembly'&&tab==='graph'&&key&&$('.wb-canvas-scroll',shell);
    const pt=sc&&window.WIUTopScene.peek(project)?.points[key];
    if(pt){
      const v=window.WIUNetReview.viewAt(pt,sc.clientWidth,sc.clientHeight,graphZoom);
      graphPan=v.pan;graphZoom=v.zoom;graphReadablePending=graphViewportAuto=false;
      applyGraphZoom();graphPin(key,{},false);toggleIssueQueue(false);return;
    }
    actions['issue-locate']({dataset:{ref:JSON.stringify(issue.ref),issueKey:issueQueueKey}});
    toggleIssueQueue(false);
  }
  issueQueue.addEventListener('click',e=>safe(()=>{
    const item=e.target.closest('[data-issue-queue]'),action=item?.dataset.issueQueue;
    if(action==='close')toggleIssueQueue(false);
    else if(action==='all'||action==='export'){toggleIssueQueue(false);checkScope='top';go(action==='all'?'check':'bundle');}
    else if(action){if(item.dataset.index!==undefined)issueQueueIndex=Number(item.dataset.index);
      locateQueuedIssue(action==='prev'?-1:action==='next'?1:0);}
  }));
  function issueList(list){return window.WIUIssueReview.render(project,list,{help:issueHelp,issueKey:HF.issueKey});}
  function refreshMeta(){
    rowIssues=issues();inlineTop();
    refreshSaveStatus();
    const counter=$('.a-counter',shell);
    if(counter)counter.innerHTML='<button data-tab="check">'+badge(window.WIUCheckDisplay.counts(rowIssues).text)+'<\/button>';
    const foot=$('.a-footer span',shell);if(foot)foot.textContent=project.top+'.v / '+project.top+'.v.org';
    document.title='WrapItfUp '+VERSION+' · '+project.top;const check=$('[data-action="review-queue"]',switchbar);
    if(check){const {errorCount:count,checkLabel,checkTitle}=headerReview(rowIssues);check.innerHTML=UI.icon(count?'warn':'check')+wireText('檢查','Check');check.title=checkTitle;check.setAttribute('aria-label',checkTitle);check.className=count?'wiu-issues':'wiu-pass';}const hs=historyState();for(const action of ['undo','redo']){const entry=hs[action],button=$('[data-action="'+action+'"]',switchbar);if(button){const verb=action==='undo'?'復原':'重做';button.disabled=!entry;button.setAttribute('aria-label',verb);button.setAttribute('title',entry?verb+'：'+entry.label+' · '+entry.scope:'尚無可'+verb+'的修改');}}disabledReasons(switchbar);
    const un=$('[data-action="undo"]',shell),re=$('[data-action="redo"]',shell);if(un)un.disabled=!historyCan(past);if(re)re.disabled=!historyCan(future);
    refreshConnectionCells();
    for(const el of $$('[data-net],[data-assign]',shell)){const type=el.dataset.net?'net':'assign',id=el.dataset.net||el.dataset.assign;const bad=rowIssues.some(i=>i.severity==='error'&&i.ref?.type===type&&i.ref.id===id&&(!i.ref.field||i.ref.field===el.dataset.field));el.setAttribute('aria-invalid',String(bad));if(!bad)el.classList.remove('r68-located');}
    refreshContext();
    refreshRtlDock();disabledReasons(shell);refreshIssueQueue();notifySaveState();
  }
  function refreshContext(){
    const snapshot=JSON.stringify(project);
    if(['export','bundle','check'].includes(tab)&&snapshot!==exportSnapshot){
      const panel=$('.a-panel',shell);if(!panel)return;const scroll=panel.scrollTop,previewOpen=$('.a-code-preview',panel)?.open;
      panel.innerHTML=renderPanel(A.pinRows(project),rowIssues)+stepFooter();panel.scrollTop=scroll;
      const preview=$('.a-code-preview',panel);if(preview)preview.open=!!previewOpen;exportSnapshot=snapshot;
    }
  }
  const labels={system:'架構圖 · 系統與階層',pairGraph:'接線圖 · 雙端接線',groupGraph:'架構圖',graph:'Top 結構與接線',home:'首頁',start:'建立設計',setup:'建立設計',modules:'放入模組',lesson:'第一個 Top',bundle:'RTL 與外部工具工作包',connections:'接腳與連線',defines:'條件與位寬',ports:'Top 對外接腳',nets:'內部接線',assigns:'訊號運算',advanced:'進階 org',check:'檢查設計',export:'取得成果',sources:'來源檔案',help:'說明中心'};
  function go(next,tableMode){
    if(!finishEdit())return;
    if(['bundle','export'].includes(next)&&project.workbook?.sketchLinks?.length){
      const rows=project.workbook.sketchLinks.map(s=>'<li>'+esc(s.label||s.name)+' · '+(s.width==null?(document.documentElement.lang==='en'?'Width not set':'位寬未填'):s.width+'b')+'</li>').join('');
      openDialog('草圖線尚未接好, 無法匯出 RTL','<p>下列線還缺實際接腳或接線. 在架構圖點線, 開啟「詳細」後選「轉成正式接線」. 你仍可複製圖片或匯出 PNG、SVG.</p><ul>'+rows+'</ul>');
      return;
    }
    if(project.readOnlyDiagram&&next!=='groupGraph')return actions['read-block']();
    if(whole().hierarchy&&['bundle','export','check'].includes(next)){hReview();return;}
    if(hRoot&&['home','setup','lesson','start','sources','defines','advanced'].includes(next)){
      toast('請先回到根層管理工程。');return;
    }
    if(!exitView.hidden)setViewFocus(false);
    if(next==='export'||(next==='bundle'&&!project.instances.length)){flowUI?.selectPurpose?.('rtl');next='bundle';}
    if(next!=='connections'&&!['check','help','bundle','export'].includes(next))connectionScope=null;
    if(next!==tab&&tab==='pairGraph')pairUI.clear?.();
    if(next!==tab&&connectionView==='multi')connectionView='table';
    // Enter a different drawing or table with a normal view. Explicit
    // Driver/Load navigation and edit dialogs keep their own focus.
    if(tab==='graph'&&['connections','groupGraph','pairGraph','system'].includes(next)&&graphNetFocus.size)clearGraphNetFocus();
    if(next==='graph'&&tab==='pairGraph'){graphReadablePending=true;graphViewportAuto=true;}
    if(next!==tab||currentView==='diagram')toggleIssueQueue(false);
    const back=graphTableOrigin?.projectId===project.workbook.projectId?graphTableOrigin:null;
    if((tab==='connections'||graphTableOrigin)&&!['connections','bundle','export','check','help'].includes(next)){
      graphTableOrigin=null;
      if(back){filter=back.filter;instanceFilter=back.instanceFilter;onlyUnbound=back.onlyUnbound;selected=new Set(back.selected);connectionView=back.connectionView;focusedPin=back.focusedPin;}
    }
    window.WIUBridge?.finish();if(currentView==='diagram'){lastDesignView='diagram';lastDesignModule=activeModule;}else if(!['home','help','bundle','export','check','lesson'].includes(tab)){lastDesignView='assembly';lastDesignTab=tab;}if(dialog.open)focusTaskAfterClose=true;dialog.close();if(next==='connections'&&tableMode)connectionView=tableMode;tab=next==='start'?'setup':next;if(!['home','help','bundle','export','check','lesson'].includes(tab))lastDesignTab=tab;if(tab!=='home'&&tab!=='help')priorWorkTab=tab;view('assembly');render();focusStep();
    if(back&&tab==='graph'){const sc=$('.wb-canvas-scroll',shell);if(sc){sc.scrollLeft=back.scrollX;sc.scrollTop=back.scrollY;}}
  }
  function stepFooter(){return '';}
  function render(){return window.WIUInteractionR128.paint('assembly',()=>{renderNow();editSession.restore();});}
  function renderNow(){saveState();const drafts=[...fieldDrafts.values()].map(d=>({...d,value:d.element.value,invalid:d.element.getAttribute('aria-invalid'),readonly:d.element.readOnly}));renderMain();lesson169?.update();for(const d of drafts){if(d.element.isConnected)continue;const next=$$('input,textarea,select').find(el=>window.WIUInteractionR128.key(el)===d.domKey);if(next){next.value=d.value;next.readOnly=d.readonly;if(d.invalid)next.setAttribute('aria-invalid',d.invalid);const saved=fieldDrafts.get(d.key);if(saved)saved.element=next;}} if(graphFindVisible())refreshGraphFind();else closeGraphFind();refreshIssueQueue();refreshSaveStatus();}
  function renderMain(){
    if(project.readOnlyDiagram){currentView='assembly';tab='groupGraph';activeModule='top';rtlOpen=false;}
    // r102: A Module Sheet edit must not reconstruct the hidden Top workspace.
    // Rendering that invisible scene is unnecessary for direction/comment edits;
    // the Top scene is refreshed when the user explicitly opens that tab.
    if(currentView==='diagram'){pauseGraph('navigation');renderWorkbook();refreshIssueQueue();return;}
    if(tab==='export'){flowUI?.selectPurpose?.('rtl');tab='bundle';}
    if(tab!=='graph')pauseGraph('navigation');
    const priorCanvas=currentView==='assembly'&&tab==='graph'&&lastPanel==='graph'?$('.wb-canvas',shell):null;
    const anchor=priorCanvas?.getBoundingClientRect?.(),scrollNodes=[];
    if(anchor){if(!graphReadablePending&&!graphViewportAuto)graphZoom=Number(priorCanvas.style.zoom)||graphZoom;for(let n=shell.parentElement;n;n=n.parentElement)scrollNodes.push([n,n.scrollLeft,n.scrollTop]);}
    renderWorkbook();
    if(tab==='start')tab='setup';
    rowIssues=issues();
    const oldScroll=lastPanel===tab?$('.a-panel',shell)?.scrollTop||0:0;
    const all=rowIssues,rows=tab==='connections'?A.pinRows(project):[],errors=all.filter(i=>i.severity==='error').length;
    const recovery='';
    shell.classList.toggle('ux-is-home',tab==='home');shell.classList.toggle('fg-home-mode',tab==='home');shell.classList.toggle('fg-guide-mode',tab==='lesson');shell.classList.toggle('fg-free-mode',tab!=='home'&&tab!=='lesson');
    document.title='WrapItfUp '+VERSION+(tab==='home'?' · Top Design Workspace':' · '+project.top);
    if(tab==='home'){tableObserver?.disconnect();tableProjection=null;shell.innerHTML=recovery+V.home(project,{example:isConnectionExample()});lastPanel=tab;return;}
    if(tab!=='help')priorWorkTab=tab;
    const guided=tab==='lesson',location=guided?'入門導讀':tab==='help'?'使用說明':'Top 工作區 / '+(labels[tab]||tab);
    shell.innerHTML=recovery+'<main class="a-main fg-main"><section class="a-panel ux-panel fg-panel" aria-label="'+esc(labels[tab]||tab)+'">'+(project.flow?.tutorial?learningBanner():'')+renderPanel(rows,all)+'<\/section><\/main>'+rtlDock();
    $('.a-panel',shell).classList.toggle('r155-pair-panel',tab==='pairGraph');
    mountWindow();if(tab==='connections'&&connectionView==='multi')mountPorts();$('.a-panel',shell).scrollTop=oldScroll;exportSnapshot=JSON.stringify(project);lastPanel=tab;inlineTop();disabledReasons(shell);applyGraphZoom();applyGraphNetFocus();if(tab==='system')systems.mount($('.wiu-system',shell));if(tab==='groupGraph')groupUI.afterRender();if(tab==='pairGraph')pairUI.afterRender();
    refreshIssueQueue();
    // Preserve the explicit viewport transform. DOM auto-scroll must not accumulate into graphPan.
    if(anchor)for(const [n,x,y] of scrollNodes){n.scrollLeft=x;n.scrollTop=y;}

  }
  function renderModuleWorkspace(){
    const topDown=project.entryRoute==='top-down';
    return E.heading('','放入模組',project.instances.length?'選左側「圖」, 按 A 連接方塊.':project.modules.length?'介面已讀入。按「增加份數」，把模組放進這個 Top。':topDown?'先放入暫代子模組；正式 RTL 完成後可再匯入替換。':'讀入子模組 RTL，網站會帶入接腳與位寬。')+
      '<div class="a-actions"><button '+(!project.modules.length?'class="a-primary" ':'')+'data-action="'+(topDown?'flow-module-interface':'import-rtl')+'">'+(topDown?'定義暫代子模組':'匯入子模組 RTL')+'<\/button><button data-action="'+(topDown?'import-rtl':'flow-module-interface')+'">'+(topDown?'匯入正式 RTL':'RTL 未完成？先定義介面')+'<\/button><\/div><h3>可用的模組 <small>'+project.modules.length+' 種<\/small><\/h3><div class="fg-module-list">'+renderModules()+'<\/div>'+(project.instances.length?'<details class="a-reference-details"><summary>已放入 Top · '+project.instances.length+' 份（查看名稱與參數）<\/summary><div class="fg-module-list">'+renderInstances()+'<\/div><\/details>':'');
  }
  function renderCheck(all){
    const nav='<nav class="r119-check-tabs" aria-label="檢查範圍">'+[['top','Top 接線'],['modules','模組介面'],['drawing','圖面幾何']].map(([id,label])=>'<button data-action="check-scope" data-id="'+id+'" aria-pressed="'+(checkScope===id)+'">'+label+'</button>').join('')+'</nav>';
    if(checkScope==='modules'){return nav+E.heading('','模組介面檢查','名稱、方向、預設位寬與解析結果；方塊覆寫及驅動請看 Top 接線。')+'<div class="r119-check-summary">'+project.modules.map(m=>{const problems=(m.issues||[]).filter(i=>i.severity==='error').map(i=>i.message),names=new Set(),ctx=C.resolveParameters(m,{},topContext());for(const p of m.ports){if(names.has(p.name)||!C.validName(p.name))problems.push(p.name+'：名稱重複或不合法');names.add(p.name);if(!['input','output','inout'].includes(p.direction))problems.push(p.name+'：方向無法辨識');try{C.parseRange(C.expandDefines(p.range,project),ctx.context);}catch(e){problems.push(p.name+'：'+e.message);}}problems.push(...ctx.errors.map(e=>e.message));return '<section class="a-card"><b>'+esc(m.name)+'</b><p>'+m.ports.length+' pins · '+(problems.length?problems.length+' 項待核對':'未發現介面結構錯誤')+'</p>'+problems.map(x=>'<p class="a-note a-warn">'+esc(x)+'</p>').join('')+'<button data-action="module-view" data-id="'+esc(m.name)+'">開啟介面</button></section>';}).join('')+'</div>'+(project.modules.length?'':'<p>尚未建立子模組。</p>');}
    if(checkScope==='drawing')return nav+E.heading('','圖面幾何檢查','檢查線距、轉角、交叉與 Block 安全距離；結果與電氣檢查分開。')+'<button class="a-primary" data-action="graph-crossing-review">執行並查看圖面檢查</button><button data-action="wb-graph">返回接線圖</button>';

    const {errors,warnings,wiring,delivery}=window.WIUNetReview.reviewGroups(all);
    if(!project.instances.length)return nav+E.heading('Top 接線檢查 · '+window.WIUCheckDisplay.counts(all).text,'目前有 0 個方塊','尚未放入子模組. 可先匯出介面, 或將模組加入 Top.')+issueList(all)+'<button data-action="delivery-rtl">查看輸出</button>'+'<button class="a-primary" data-tab="modules">前往放入模組 →<\/button>';
    const readiness='<div class="wiu-readiness">'+flowUI.deliverySummary(null).map(r=>{
      const c=window.WIUCheckDisplay.counts(r.errors),label=r.deferred?'點選檢查':r.errors.length?[c.errors?c.errors+' 項阻擋':'',c.pending?c.pending+' 待接':''].filter(Boolean).join(' · '):'可下載';
      return '<button data-action="'+(r.id==='linux'?'bundle-open':'delivery-'+r.id)+'"><b>'+esc(r.label)+'</b><span>'+label+'</span></button>';
    }).join('')+'</div>';
    return nav+E.heading('Top 接線檢查',window.WIUCheckDisplay.counts(wiring).text,errors.length?'下表直接列出每個方塊、訊號、目前設定與問題原因；需要編輯時再按「前往修正」。':'現在可以選擇要下載的成果。')+
      '<div class="a-actions r69-review-next"><button '+(errors.length?'data-action="review-first-error"':'data-tab="bundle"')+' class="a-primary">'+(errors.length?'依序修正問題':'前往交付')+'<\/button><\/div><div class="ux-review-summary"><span>'+project.instances.length+' 個方塊<\/span><span>'+project.nets.filter(n=>n.direction!=='wire').length+' 個對外接腳<\/span><span>'+project.nets.filter(n=>n.direction==='wire').length+' 條內部線<\/span><\/div>'+readiness+(errors.length||!warnings.length?issueList(errors):'')+(warnings.length?'<h3>'+warnings.length+' 項提醒 · 可繼續操作<\/h3>'+issueList(warnings):'')+
      deliveryDisclosure(delivery.length,delivery.length?issueList(delivery):'')+
      '<p class="a-hint">此處檢查宣告、位寬與驅動等結構問題，尚未執行 RTL 編譯器或外部 gen_top。<\/p>';
  }
  function renderModules(){return project.modules.map(m=>'<div class="a-card fg-module-row"><div><strong class="a-mono">'+esc(m.name)+'<\/strong><small>'+m.ports.length+' 個接腳 · 已放入 '+project.instances.filter(i=>i.module===m.name).length+' 份'+(m.placeholder?' · 暫代介面':'')+'<\/small><\/div><div class="a-actions"><button data-action="flow-instances" data-id="'+esc(m.name)+'">增加份數<\/button><button data-action="module-view" data-id="'+esc(m.name)+'">查看介面<\/button><details><summary>更多<\/summary><button data-action="instance-add" data-id="'+esc(m.name)+'">加入並自訂名稱<\/button><button data-action="module-delete" data-id="'+esc(m.name)+'">移除定義<\/button><\/details><\/div><\/div>').join('')||'<div class="a-empty-small">匯入後，這裡會列出可用的模組。<\/div>';}
  function renderInstances(){return project.instances.map(i=>'<div class="a-card"><strong class="a-mono">'+esc(i.name)+'<\/strong><small>'+esc(i.module)+'<\/small><div class="a-actions"><button data-action="instance-filter" data-id="'+esc(i.id)+'">連線<\/button><button data-action="instance-edit" data-id="'+esc(i.id)+'">設定<\/button><button data-action="instance-delete" data-id="'+esc(i.id)+'" aria-label="刪除 '+esc(i.name)+'">✕<\/button><\/div><\/div>').join('')||'<div class="a-empty-small">匯入後，按「加入方塊」建立實際子模組。<\/div>';}
  function renderPanel(rows,all){
    if(tab==='system')return '<div class="wiu-system"></div>';
    if(tab==='pairGraph')return pairUI.render();
    if(tab==='groupGraph')return groupUI.render(false);
    if(tab==='graph'){
      const scene=backgroundScene();
      return V.graph(project,graphStart,{scene,multi:hasRepeatedModules(),routingStatus:backgroundStatus(scene),viewport:graphWindow(scene),artwork:graphArtwork,focus:graphFocus,groups:graphGroupPanel,connectMode:graphConnectMode});
    }
    if(tab==='setup')return flowUI.start();
    if(tab==='modules')return renderModuleWorkspace();
    if(tab==='help')return E.help(helpQuery);
    if(tab==='lesson')return L.isLearning(project)?window.WIUFocusGuide.render(project):E.heading('LEARN','先建立一個小範例','沿用原始兩個模組，逐步完成正常 Top、Empty 覆寫與Linux 工作包。','<button class="a-primary" data-action="learning-start">開始練習<\/button>');
    if(tab==='check')return renderCheck(all);
    if(tab==='bundle')return flowUI.bundle();
    if(tab==='defines')return '<div class="a-toolbar"><button data-tab="sources">來源檔案</button><button data-action="config-profiles">具名組態</button></div>'+defineUI.render();
    if(tab==='connections')return '<div class="r119-connections table169">'+renderConnections(rows)+'</div>';
    if(tab==='sources')return renderSources();
    if(tab==='ports'||tab==='nets')return topViewTabs(tab)+renderNets(tab==='ports');
    if(tab==='assigns')return topViewTabs(tab)+E.heading('SIGNAL EXPRESSIONS','訊號運算','用於反相、常數驅動、切片與簡單組合運算。')+'<div class="a-toolbar"><button class="a-primary" data-action="assign-add">＋ 新增運算<\/button><\/div><div class="a-tablebox"><table class="a-table"><thead><tr><th>目的訊號／切片<\/th><th>運算式<\/th><th><\/th><\/tr><\/thead><tbody>'+project.assigns.map(a=>'<tr><td><input data-assign="'+esc(a.id)+'" data-field="target" value="'+esc(a.target)+'" aria-label="Assign 目的"><\/td><td><input class="a-expr" data-assign="'+esc(a.id)+'" data-field="expr" value="'+esc(a.expr)+'" aria-label="Assign 運算式"><\/td><td><button data-action="assign-delete" data-id="'+esc(a.id)+'">移除<\/button><\/td><\/tr>').join('')+'<\/tbody><\/table><\/div><p class="a-hint">例如 srst_etn = ~fpga_rstb。請先宣告使用的訊號。<\/p>';
    if(tab==='advanced')return renderAdvanced();
    return renderExport(all);
  }
  function emptyStart(){if(flowUI&&!project.modules.length)return flowUI.start();if(project.modules.length)return '<div class="a-empty"><span class="a-eyebrow">RTL 已匯入<\/span><h2>接著，把模組加入這個 Top。<\/h2><p>module 是介面定義；方塊是這個 Top 裡實際使用的一份模組。選一個加入後，就會看到它的接腳。<\/p>'+project.modules.map(m=>'<div class="a-card"><b>'+esc(m.name)+'<\/b> · '+m.ports.length+' ports <button data-action="instance-add" data-id="'+esc(m.name)+'">＋ 加入方塊<\/button><\/div>').join('')+'<\/div>';return '<div class="a-empty"><div class="a-eyebrow">WRAPITFUP · TOP 組裝<\/div><h2>先完成一個 Top，再處理大型設計。<\/h2><p>工具幫你宣告線名、展開接線並生成 .v 與 .org。第一次使用，可以用兩個小模組練習，不必先學 gen_top 語法。<\/p><div class="a-actions"><button class="a-primary" data-action="learning-start">開始 5 分鐘練習 →<\/button><button data-action="readme">先讀操作說明<\/button><\/div><div class="a-choice-grid a-start-options"><button data-action="import-rtl"><b>用我的子模組 RTL<\/b><span>匯入 .v／.sv，確認後直接建立方塊。<\/span><\/button><button data-action="load"><b>繼續上次的 WIU 專案<\/b><span>開啟 .wiu.json，恢復名稱、接線與設定。<\/span><\/button><button data-action="import-org"><b>從既有 org 開始<\/b><span>先備好子模組 RTL，再核對匯入結果。<\/span><\/button><\/div><p class="a-hint">選「介面圖」編輯接腳. 使用外部產生器前, 可在 Linux 工作包預覽 org 和設定檔.<\/p><\/div>';}
  function renderOrphans(){const keys=new Set(A.pinRows(project).map(r=>r.key));const lost=project.connections.filter(c=>!keys.has(c.instance+'::'+c.port));return lost.length?'<div class="a-note a-warn"><b>'+lost.length+' 個既有接線找不到有效接腳<\/b><p>可能由 define 切換造成。先確認組態；也可以明確移除下面不再需要的接線。<\/p>'+lost.map(c=>'<div class="a-include-row"><code>'+esc((project.instances.find(i=>i.id===c.instance)?.name||c.instance)+'.'+c.port+' → '+(c.expr||'刻意不接 NC'))+'<\/code><button data-action="orphan-remove" data-id="'+esc(c.id)+'">移除接線…<\/button><\/div>').join('')+'<\/div>':'';}
  function connectionScopeSummary(rows,shown,kept=tableProjection?.retained.size||0){
    const names=new Map(project.instances.map(i=>[i.id,i.name]));names.set('@top','Top');
    const valid=new Set(rows.filter(r=>!r.top).map(r=>r.key)),visible=new Set(shown.map(r=>r.key));
    const chosen=[...selected].filter(k=>valid.has(k)),count=chosen.length,hidden=chosen.filter(k=>!visible.has(k)).length;
    const cell=graphTableOrigin?.pinKey,one=cell&&rows.find(r=>r.key===cell);
    const scope=connectionScope,filtered=!!(cell||instanceFilter||onlyUnbound||filter||scope);
    const pair=scope?[scope.left,scope.right].map(id=>esc(names.get(id)||id)).join(' ↔ ')+(scope.net?' · '+esc(scope.net):''):'';
    const controls=[
      pair?'<button class="r146-filter-chip" data-action="clear-connection-scope" title="移除兩端範圍">'+pair+' ×</button>':'',
      cell?'<button class="r146-filter-chip" data-action="clear-pin-scope" title="取消指定接腳">只看 '+esc(one?one.instanceName+'.'+one.port.name:cell)+' ×</button>':'',
      '<span class="r146-row-count">顯示 '+shown.length+' / '+rows.length+' 筆</span>',
      kept?'<span class="wiu-kept" title="變更篩選後移除. 全選只勾選符合條件的列.">含 '+kept+' 筆已改動，暫留至下次篩選</span>':'',
      filtered&&!scope?'<button data-action="clear-filters">顯示全部</button>':''
    ];
    if(count){
      controls.push('<strong>已選 '+count+' 筆</strong>');
      if(hidden){
        controls.push('<span class="r146-hidden-count">'+hidden+' 筆在篩選外</span><button data-action="clear-hidden-selection">取消篩選外選取</button>');
      }else{
        const batch=[['batch-net','接到線／新建線'],['batch-slices','分配切片'],['batch-expose','升為 Top 接腳'],['batch-tie','常數'],['batch-open','刻意不接 NC'],['batch-unset','清除設定']];
        for(const [action,label] of batch)controls.push('<button data-action="'+action+'" title="套用至所選 '+count+' 筆">'+label+'</button>');
      }
      controls.push('<button data-action="clear-selection">取消選取</button>');
    }else if(!filtered){
      controls.push('<span class="r146-hint">點列選取 · Ctrl 加選 · Shift 連選 · 點線名欄或選一列按 F2 編輯</span>');
    }
    controls.push('<button class="studio-jump" type="button" aria-label="切換接腳與接線欄">接線欄 →</button>');
    return '<div class="r118-connection-scope r146-context" role="region" aria-label="接線範圍與選取">'+controls.join('')+'</div>';
  }
  // Select rows in the filtered model, including rows outside the virtual DOM.
  // Never turn an expression change into a multi-row edit.
  let pinAnchor=null;
  shell.addEventListener('mousedown',e=>{
    if(e.button!==0||!(e.shiftKey||e.ctrlKey||e.metaKey||e.detail>1))return;
    if(e.target.closest('.r132-review-table tr[data-row-key]')&&!e.target.closest('a,button,input,textarea,select,label,[data-action]'))e.preventDefault();
  });
  function chooseRow(row,e,check){
    const key=row.dataset.rowKey,keys=filteredKeys(),end=keys.indexOf(key);
    if(end<0)return;
    const add=e.ctrlKey||e.metaKey,anchor=pinAnchor?.project===project?keys.indexOf(pinAnchor.key):-1;
    if(e.shiftKey&&anchor>=0){
      if(!add&&!check)selected.clear();
      for(const id of keys.slice(Math.min(anchor,end),Math.max(anchor,end)+1))selected.add(id);
    }else{
      if(!add&&!check)selected.clear();
      if(add&&selected.has(key))selected.delete(key);else selected.add(key);
      pinAnchor={key,project};
    }
    focusedPin=key;
    updateConnectionSelection();
    if(!check)row.focus({preventScroll:true});
  }
  function editRow(row){
    const field=row.querySelector('input[data-connection]');
    if(!field||field.disabled||field.readOnly)return;
    field.focus();field.select();
  }
  shell.addEventListener('click',e=>{
    const row=e.target.closest?.('.r132-review-table tr[data-row-key]');
    if(!row||row.dataset.retained||e.altKey)return;
    const check=e.target.matches('[data-pin-select]');
    if(check){
      if(e.shiftKey&&pinAnchor?.project===project){
        chooseRow(row,e,true);
        e.target.checked=true;
      }else pinAnchor={key:row.dataset.rowKey,project};
      return;
    }
    if(e.target.closest('a,button,select,input,textarea,summary,label,[contenteditable],[data-action]')||(!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&e.detail<2&&!window.getSelection()?.isCollapsed))return;
    // A descriptive cell selects the row, never the expression in another column.
    if(e.detail>1){row.focus({preventScroll:true});return;}
    chooseRow(row,e,false);
  });
  function rowKeyAction(e){
    const row=e.target.closest?.('.r132-review-table tr[data-row-key]');
    if(!row||row.dataset.retained||e.isComposing||e.altKey)return false;
    if(e.target!==row&&!e.target.matches('[data-pin-select]'))return false;
    if(e.key==='Escape'){selected.clear();pinAnchor=null;updateConnectionSelection();return true}
    if(e.ctrlKey||e.metaKey)return false;
    if(e.key==='F2'){
      if(selected.size===1&&selected.has(row.dataset.rowKey))editRow(row);
      return true;
    }
    return false;
  }
  function updateConnectionSelection(){
    // Keep the table nodes, keyboard focus and scroll positions in place.
    const summary=$('.r146-context',shell),all=$('#a-select-all',shell);
    if(!summary||!all){render();return;}
    const checkboxes=$$('[data-pin-select]',shell);
    let n=0;
    for(const box of checkboxes){
      const checked=selected.has(box.dataset.pinSelect);
      if(box.checked!==checked)box.checked=checked;
      if(checked)n++;
    }
    syncSelectAll(all);
    const rows=A.pinRows(project);
    if(connectionScope&&[connectionScope.left,connectionScope.right].includes('@top')||instanceFilter==='@top'){
      for(const net of project.nets)if(net.direction!=='wire')rows.push({top:true,key:'top::'+net.id});
    }
    const shown=tableProjection?.shown||[];
    summary.outerHTML=connectionScopeSummary(rows,shown);
    stash();
  }
  function hasRepeatedModules(){
    return !connectionScope&&!graphTableOrigin?.pinKey&&window.WIUPortTable.modules(project).length>0;
  }
  function mountPorts(){
    const host=$('.pt-sheet',shell);
    if(!host)return;
    window.WIUPortTableUI.mount(host,{project,preferred:instanceFilter,toast,openDialog,dialog,esc,shell,
      session:editSession,save:saveProject,getProject:()=>project,parallel:pinEditors.parallel,
      commit:changes=>applyPins(connection.apply(project,changes).project,'並排接線 '+changes.length+' 格',changes.length>1?'已更新 '+changes.length+' 格，可一次復原。':'')
    });
  }
  const sketchTable=window.WIUSketchTable170?.create({
    shell,session:editSession,project:()=>project,commit:(next,label,command)=>{
      if((next.workbook.sketchLinks?.length||0)<(project.workbook.sketchLinks?.length||0))groupUI.showAll();
      commit(()=>{project=next;if(!command)graphNeedsPrepare=true;},label,{label,scope:'top',command,presentationOnly:!!command,deferRender:!!command});
    },
    render,undo,redo,toast,nav:()=>topViewTabs('table')
  });
  function renderConnections(rows){
    if(sketchTable?.active(connectionView,rows))return sketchTable.html();
    const back=topViewTabs('table');
    if(hRoot&&!project.instances.length)return back+'<div class="a-empty"><h2>這層還沒有方塊</h2><button data-action="h-add">放入方塊</button><button data-tab="assigns">新增訊號運算</button></div>';
    if(!project.instances.length)return back+E.heading('Top','先加入方塊','在圖上加入方塊或匯入 RTL, 再回來設定接腳.','<button class="a-primary" data-action="group-view">回到圖</button> <button data-action="import-rtl">匯入 RTL</button>');
    const heading=back+renderOrphans();
    if(connectionView==='multi'){
      if(hasRepeatedModules())return heading+'<div class="pt-sheet"></div>';
      connectionView='table';
    }
    if(connectionView!=='cards')return (sketchTable?.switcher()||'')+renderOrphans()+renderConnectionTable(rows);
    const choices=project.instances.filter(i=>!connectionScope||[connectionScope.left,connectionScope.right].includes(i.id));
    if(!choices.length)return renderOrphans()+renderConnectionTable(rows);
    if(!choices.some(i=>i.id===instanceFilter))instanceFilter=choices[0].id;
    const shown=window.WIUNetReview.tableProjection(netReview(),rows,{scope:connectionScope,instance:instanceFilter,query:filter,unbound:onlyUnbound,pin:graphTableOrigin?.pinKey}).visible;
    if(!shown.some(r=>r.key===focusedPin))focusedPin=(shown.find(r=>r.expr==null)||shown[0])?.key||'';
    const focus=shown.find(r=>r.key===focusedPin);
    const toolbar='<div class="a-toolbar r146-table-tools"><button data-action="ux-connection-view" data-kind="table">← 返回接線表</button><select id="a-instance-filter" aria-label="選擇方塊">'+choices.map(i=>'<option value="'+esc(i.id)+'" '+(i.id===instanceFilter?'selected':'')+'>'+esc(i.name)+'</option>').join('')+'</select><input type="search" id="a-filter" placeholder="搜尋接腳或線名" value="'+esc(filter)+'" aria-label="搜尋連線"><label><input type="checkbox" id="a-unbound" '+(onlyUnbound?'checked':'')+'> 只看未設定</label><button data-action="clear-filters">清除篩選</button></div>';

    const cards=project.instances.map(inst=>{
      const pins=shown.filter(r=>r.instance===inst.id);if(!pins.length)return '';
      const done=rows.filter(r=>r.instance===inst.id&&r.expr!=null).length,total=rows.filter(r=>r.instance===inst.id).length;
      return '<article class="ux-module-card"><header><div><h3>'+esc(inst.name)+'<\/h3><span>'+esc(inst.module)+'<\/span><\/div><small>'+done+' / '+total+' 已設定<\/small>'+((project.modules.find(m=>m.name===inst.module)?.parameters||[]).some(p=>!p.local)?'<button data-action="instance-edit" data-id="'+esc(inst.id)+'" title="設定 '+esc(inst.name)+' 的參數覆寫">方塊參數<\/button>':'')+'<\/header>'+pins.map(r=>'<button class="ux-pin-row'+(focusedPin===r.key?' is-selected':'')+(r.expr==null?' is-pending':'')+'" data-action="ux-pin" data-id="'+esc(r.key)+'" aria-pressed="'+(focusedPin===r.key)+'"><span class="ux-pin-direction">'+esc(({input:'IN',output:'OUT',inout:'I/O'})[r.port.direction]||r.port.direction)+'<\/span><span class="ux-pin-name"><strong>'+esc(r.port.name)+'<\/strong><small>'+esc(pinRange(r))+'<\/small><\/span><span class="ux-pin-binding">'+esc(r.expr==null?'○ 尚未設定':r.expr===''?'— 刻意不接 NC':r.expr)+'<\/span><\/button>').join('')+'<\/article>';
    }).join('');
    return heading+toolbar+'<div class="ux-wiring-layout"><div class="ux-pin-board">'+(cards||'<p class="a-note">沒有符合的接腳。<button data-action="clear-filters">清除篩選<\/button><\/p>')+'<\/div><aside class="ux-pin-inspector" aria-label="目前接腳設定">'+(focus?renderPinInspector(focus):'<div class="ux-inspector-empty"><span class="ux-kicker">CONNECT A SIGNAL<\/span><h3>從一個接腳開始<\/h3><p>點選左側接腳，就能看到目前用途與可用的接線方式。<\/p><p class="a-hint">○ 尚未設定：會擋住匯出，不能視為空接<br>— 刻意不接 NC：org 寫 conn ""，RTL 寫 .pin()<\/p><\/div>')+'<\/aside><\/div><p class="a-hint">顯示 '+shown.length+' / '+rows.length+' 個接腳。需要切片、運算式或多選時，返回接線表。<\/p>';
  }
  function renderPinInspector(row){
    const peers=row.expr?A.pinRows(project).filter(r=>r.key!==row.key&&r.expr===row.expr):[];
    const net=project.nets.find(n=>n.name===row.expr);
    const choices=[['expression','選擇既有線／運算式','先核對方向、位寬與既有驅動。'],['peer','接到其他接腳','選另一端，建立有名字的內部線。'],['external','接到 Top 外部','建立或使用最外層 input／output。'],['internal','使用命名接線','連到既有線，或建立中間線。'],...(row.port.direction==='output'?[]:[['constant','接固定值','明確指定 0、1 或有位寬的常數。']]),['open',row.port.direction==='input'?'刻意不接 NC…':'刻意不接',row.port.direction==='input'?'先確認設計允許浮接。':'org 明寫 conn ""，RTL 輸出 .pin()。']];
    return '<span class="ux-kicker">SELECTED PIN<\/span><h3>'+esc(row.port.name)+'<\/h3><p class="a-mono">'+esc(row.instanceName)+'<\/p><p>'+badge(row.port.direction.toUpperCase())+' '+esc(pinRange(row))+'<\/p><div class="ux-current-connection"><small>目前設定<\/small><strong>'+esc(row.expr==null?'尚未決定用途':row.expr===''?'刻意不接 NC':row.expr)+'<\/strong>'+(net?'<span>'+esc(({wire:'Top 內部線',input:'來自 Top 外部',output:'送到 Top 外部',inout:'Top 雙向接腳'})[net.direction])+'<\/span>':'')+(peers.length?'<p>同一接線：'+peers.map(r=>esc(r.instanceName+'.'+r.port.name)).join('、')+'<\/p>':'')+'<\/div><div class="a-choice-grid">'+choices.map(([kind,title,desc])=>'<button data-action="connection-choice" data-kind="'+kind+'" data-id="'+esc(row.key)+'"><b>'+title+'<\/b><span>'+desc+'<\/span><\/button>').join('')+'<\/div>'+(row.expr!=null?'<button class="ux-unset" data-action="ux-unset" data-id="'+esc(row.key)+'">清除設定，待處理<\/button>':'');
  }
  // r149. One projection of the full review drives bulk actions and row rendering.
  // Keep inputs alive during scrolling. Physical table rows have variable height.
  let tableProjection=null,tableObserver=null,goToConnection='',lastTablePos=null;
  function filteredKeys(){return (tableProjection?.shown||[]).filter(r=>!r.top&&!tableProjection.retained.has(r.key)).map(r=>r.key);}
  function syncSelectAll(box){
    if(!box)return;
    const keys=filteredKeys(),count=keys.filter(k=>selected.has(k)).length;
    box.checked=keys.length>0&&count===keys.length;
    box.indeterminate=count>0&&count<keys.length;
    box.disabled=!keys.length;
    box.title='選取所有符合篩選的 '+keys.length+' 個方塊接腳';
    box.setAttribute('aria-label',box.title);
  }
  function projectionKey(){
    return JSON.stringify([project.workbook?.projectId,instanceFilter,filter,onlyUnbound,connectionScope,graphTableOrigin?.pinKey]);
  }
  function rememberEdit(key){
    const m=tableProjection;
    if(m?.node?.isConnected&&(filter||onlyUnbound)&&m.key===projectionKey())m.edited.add(key);
  }
  function focusLocatedRow(row){
    const field=row?.querySelector('input[data-connection]');
    if(!field)return;
    row.scrollIntoView({block:'center',inline:'nearest'});
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function rangePlaceholder(size){return '<tr class="wiu-pad" aria-hidden="true"><td colspan="8" style="height:'+Math.max(0,size)+'px"></td></tr>';}
  function startWindow(all,shown,review,line,edited,retained){
    const prev=tableProjection,box=$('.r146-table-box',shell);
    const key=projectionKey();
    const n=shown.length,estimate=38,rs=Array.from({length:n},()=>estimate);
    let scroll=0,x=0;
    if(box&&prev&&prev.key===key&&prev.node===box){
      scroll=box.scrollTop;x=box.scrollLeft;
      if(n===prev.shown.length)for(let i=0;i<n;i++)if(shown[i].key===prev.shown[i].key)rs[i]=prev.rs[i];
    }else if(lastTablePos?.key===key&&lastTablePos.top>0){scroll=lastTablePos.top;x=lastTablePos.x;}
    lastTablePos=null;
    const jump=goToConnection;goToConnection='';
    const idx=jump?shown.findIndex(r=>r.key===jump):-1;
    if(idx>=0)scroll=Math.max(0,rs.slice(0,idx).reduce((a,b)=>a+b,0)-150);
    const expanded=new Set();
    const model=tableProjection={all,shown,key,review,rs,scroll,x,idx,expanded,edited,retained,active:n>90,line};
    if(!model.active)return shown.map(line).join('');
    return rangePlaceholder(n*estimate);
  }
  function mountWindow(){
    if(tableObserver){tableObserver.disconnect();tableObserver=null;}
    const box=$('.r146-table-box',shell),m=tableProjection;
    if(!box||!m){tableProjection=null;return;}
    m.node=box;
    const table=$('.r132-review-table',box),body=table.tBodies[0],n=m.shown.length;
    syncSelectAll($('#a-select-all',box));
    if(!m.active){box.scrollTop=m.scroll;box.scrollLeft=m.x;if(m.idx>=0)focusLocatedRow(body.rows[m.idx]);return;}
    table.setAttribute('aria-rowcount',n+1);
    const nodes=new Map(),offset=new Float64Array(n+1);
    const calc=()=>{for(let i=0;i<n;i++)offset[i+1]=offset[i]+m.rs[i];};
    const indexAt=y=>{let lo=0,hi=n;while(lo+1<hi){const mid=(lo+hi)>>1;if(offset[mid]<=y)lo=mid;else hi=mid;}return lo;};
    let from=-1,to=-1,frame=0,forceMeasure=true;
    function draw(){
      frame=0;if(!box.isConnected||m!==tableProjection)return;
      let y=box.scrollTop;const height=box.clientHeight;
      const bottom=y>0&&box.scrollHeight-height-y<2;
      calc();
      const idx=indexAt(y),end=indexAt(y+height);
      const pin=document.activeElement?.closest?.('tr[data-n]');
      if(!forceMeasure&&(from===0||idx>=from+5)&&(to===n||end<to-5))return;
      forceMeasure=false;
      const lo=Math.max(0,idx-12),hi=Math.min(n,end+14);
      if(lo!==from||hi!==to){
        from=lo;to=hi;
        // A focused or uncommitted input is never recycled, even on scrollbar jumps.
        const keep=new Set();for(let i=from;i<to;i++)keep.add(i);
        if(editSession.active?.field==='expression'){
          const index=m.shown.findIndex(r=>r.key===editSession.active.id);
          if(index>=0)keep.add(index);
        }
        for(const [i,tr] of nodes)if(tr===pin||tr.contains(editSession.field))keep.add(i);
        for(const [i,tr] of nodes)if(!keep.has(i)){tr.remove();nodes.delete(i);}
        for(const spacer of body.querySelectorAll('.wiu-pad'))spacer.remove();
        const order=Array.from(keep).sort((a,b)=>a-b);
        const temp=document.createElement('tbody');
        const missing=order.filter(i=>!nodes.has(i));
        if(missing.length){
          temp.innerHTML=missing.map(i=>m.line(m.shown[i])).join('');
          for(const i of missing){
            const tr=temp.firstElementChild;temp.removeChild(tr);
            tr.dataset.n=i;tr.setAttribute('aria-rowindex',i+2);
            if(m.expanded.has(m.shown[i].key)){const d=tr.querySelector('details');if(d)d.open=true;}
            nodes.set(i,tr);
          }
        }
        // Keep existing nodes in order without reparenting active input.
        let cursor=body.firstElementChild,prev=0;
        const gap=(a,b)=>{if(b<=a)return;const tr=document.createElement('tr');tr.className='wiu-pad';tr.setAttribute('aria-hidden','true');tr.dataset.a=a;tr.dataset.b=b;const cell=tr.insertCell();cell.colSpan=8;cell.style.height=(offset[b]-offset[a])+'px';body.insertBefore(tr,cursor);};
        for(const i of order){
          gap(prev,i);const tr=nodes.get(i);if(tr!==cursor)body.insertBefore(tr,cursor);else cursor=cursor.nextElementSibling;prev=i+1;
        }
        gap(prev,n);
      }
      const old=offset[idx];
      for(const [i,tr] of nodes){const h=tr.getBoundingClientRect().height;if(h>0)m.rs[i]=h;}
      calc();
      for(const s of body.querySelectorAll('.wiu-pad'))s.firstElementChild.style.height=(offset[+s.dataset.b]-offset[+s.dataset.a])+'px';
      const delta=offset[idx]-old;
      if(bottom)box.scrollTop=box.scrollHeight;else if(Math.abs(delta)>.5)box.scrollTop=Math.max(0,y+delta);
      if(indexAt(box.scrollTop+height)>=to&&to<n)request();
    }
    function request(){if(!frame)frame=requestAnimationFrame(draw);}
    box.addEventListener('scroll',request,{passive:true});
    box.addEventListener('toggle',e=>{const tr=e.target.closest('tr[data-n]');if(tr){const key=m.shown[+tr.dataset.n].key;if(e.target.open)m.expanded.add(key);else m.expanded.delete(key);forceMeasure=true;request();}},true);
    box.scrollTop=m.scroll;box.scrollLeft=m.x;draw();
    // Pointer actions may defer rendering until after the original click handler.
    if(m.idx>=0)focusLocatedRow(nodes.get(m.idx));
    tableObserver=new ResizeObserver(()=>{forceMeasure=true;request();});tableObserver.observe(box);
  }
  // Only touch result nodes. A search keeps the input, composition, caret and toolbar alive.
  function filterTable(){
    tableProjection?.edited.clear();
    const host=$('.r119-connections',shell),old=$('.r146-context',shell);
    if(!host||!old||fieldDrafts.size||connectionView==='cards'){render();return;}
    const partial=document.createElement('div');
    partial.innerHTML=renderConnectionTable(A.pinRows(project));
    const fresh=$('.r146-context',partial);if(!fresh){render();return;}
    let tail=old;while(tail){const next=tail.nextElementSibling;tail.remove();tail=next;}
    while(partial.firstElementChild!==fresh)partial.firstElementChild.remove();
    host.append(...partial.children);mountWindow();editSession.restore();
  }
  // Connect a native datalist only to the editor being used. Thousands of
  // list observers on a single option collection stall Chromium on each repaint.
  shell.addEventListener('focusin',e=>{
    const el=e.target;
    if(!el.matches('.r132-review-table input[data-connection]'))return;
    const list=$('#a-net-list',shell);
    if(list&&!list.hasChildNodes()){
      list.innerHTML=project.nets.map(n=>'<option value="'+esc(n.name)+'">'+esc(n.direction+' '+n.range)+'</option>').join('');
    }
    el.setAttribute('list','a-net-list');el.title=(el.value?el.value+' · ':'')+'輸入新線名會建立內部 wire，Enter 向右，Tab 向下，Esc 取消';
  });
  shell.addEventListener('focusout',e=>{
    if(e.target.matches('.r132-review-table input[data-connection]'))e.target.removeAttribute('list');
  });

  function renderConnectionTable(rows){
    if(!project.instances.length)return emptyStart();
    const review=netReview(),NR=window.WIUNetReview,scope=typeof connectionScope==='undefined'?null:connectionScope;
    // Retain edited rows only in the current live sheet. No project or saved filter changes.
    const prev=tableProjection;
    const edited=prev?.node?.isConnected&&prev.key===projectionKey()&&!goToConnection?prev.edited:new Set();
    const {all,visible:shown,peers,retained}=NR.tableProjection(review,rows,{scope,instance:instanceFilter,pin:graphTableOrigin?.pinKey,unbound:onlyUnbound,query:filter,edited,lazyPeers:true});
    const owners=[{id:'@top',name:'Top 對外接腳'},...project.instances].filter(i=>!scope||[scope.left,scope.right].includes(i.id));
    const tools=`<div class="a-toolbar r146-table-tools">${topViewTabs("table")}
      <input type="search" id="a-filter" placeholder="搜尋方塊、分組、接腳或線名" value="${esc(filter)}" aria-label="搜尋連線">
      <select id="a-instance-filter" aria-label="依方塊篩選"><option value="">${scope?'兩端':'全部方塊'}</option>${owners.map(i=>'<option value="'+esc(i.id)+'" '+(i.id===instanceFilter?'selected':'')+'>'+esc(i.name)+'</option>').join('')}</select>
      <label><input type="checkbox" id="a-unbound" ${onlyUnbound?'checked':''}> 只看未接</label>
      <button data-action="suggest" title="檢視同名建議，確認後才接線">同名建議</button>
      <button data-action="paste-connections">貼上接線表</button>
      <details class="r69-menu"><summary>更多接線工具</summary><div>
        <button data-action="group-match">分組配對</button>
        <button data-tab="defines">Defines</button>
      </div></details>
    </div>`;
    const inputs=shown.filter(r=>!r.top&&!retained.has(r.key)),allSelected=inputs.length&&inputs.every(r=>selected.has(r.key));
    const selectAll='<input type="checkbox" id="a-select-all" aria-label="選取目前顯示的方塊接腳" '+(allSelected?'checked':'')+(inputs.length?'':' disabled')+'>';
    function line(r){
      const live=tableProjection?.review||review,e=live.byKey.get(r.key),links=(live===review?peers.get(r.key):null)??live.peers(r.key),key=esc(r.key),label=esc(e.label);r=e;
      const dest=NR.destinationHTML(e,links,scope);
      const width=e.width==null?(e.range||'未解析'):e.width+' bit';
      const direction=badge(e.direction.toUpperCase());
      const title=esc(r.top?e.range:pinRange(r));
      const start=`<td>${NR.endpointHTML(e)}</td><td data-port-direction="${esc(e.direction)}">${direction}</td><td><span class="a-mono" title="${title}">${esc(width)}</span></td>
        <td><div class="r132-destinations">${dest}</div></td>`;
      if(r.top)return `<tr data-top-key="${key}"><td></td>${start}<td><code>${esc(e.pin)}</code></td>
        <td data-row-status>${topPeerStatus(links)}</td><td><button data-action="wb-open" data-id="top">Top 介面</button></td></tr>`;
      const options=[['unset','未設定'],['net','接線'],...(e.direction==='output'?[]:[['constant','常數']]),['open','空接 NC']];
      const mode=HF.bindingKind(r.expr);
      return `<tr tabindex="-1" data-row-key="${key}"${retained.has(r.key)?' data-retained="true"':''}>
        <td><input type="checkbox" data-pin-select="${key}" ${selected.has(r.key)?'checked':''} aria-label="選取 ${label}"></td>${start}
        <td><div class="r119-binding">
          <select class="r118-binding-mode" data-binding-mode="${key}" aria-label="${label} 接線狀態">${options.map(([v,t])=>'<option value="'+v+'" '+(mode===v?'selected':'')+'>'+t+'</option>').join('')}</select>
          <input class="a-expr" data-connection="${key}" value="${esc(r.expr??'')}" placeholder="${r.expr===''?'刻意不接':'新線名或運算式'}" title="新線名會建立內部 wire。Enter 向右，Tab 向下，Shift 反向，Esc 取消。清空內容會回到未設定。" spellcheck="false" autocomplete="off" aria-label="${label} 連線">
          <small data-r118-edit-status role="status"></small>
        </div></td>
        <td data-row-status>${pinStatus(r)}</td><td><button data-action="pin-connect" data-id="${key}" aria-label="設定接線 ${label}">設定</button></td>
      </tr>`;
    }
    return tools+connectionScopeSummary(all,shown,retained.size)+`<div class="a-tablebox r146-table-box"><table class="a-table r132-review-table" aria-label="接線對照表">
      <thead><tr><th>${selectAll}</th><th>方塊 / 分組 / 接腳</th><th>方向</th><th>位寬</th><th>連到方塊 / 分組 / 接腳</th><th>線名／運算式</th><th>狀態</th><th>操作</th></tr></thead>
      <tbody>${startWindow(all,shown,review,line,edited,retained)}</tbody></table></div>`+
      (!shown.length?'<div class="a-note">'+(all.length?'沒有符合篩選條件的接腳。':'目前沒有可用的接腳。')+' <button data-action="clear-filters">顯示全部</button></div>':'')+
      '<datalist id="a-net-list"></datalist>'+
      '<div class="studio-foot"><p class="a-hint studio-readout" tabindex="0">清空接線會回到未設定。明確選擇「空接 NC」才會產生 .pin()。Top 對外接腳請從 Top 介面編輯。</p><button type="button" class="studio-copyrow" hidden>複製這列</button><small class="usage-slot170"><span>'+(window.WIUUsageNotice?wireText(window.WIUUsageNotice.shortZH,window.WIUUsageNotice.shortEN):'')+'</span></small></div>';
  }
  function topPeerStatus(peers){return peers.length?badge('已連接','good'):badge('無對端','warning');}

  let rangeView;
  function widthView(){
    if(rangeView?.project===project)return rangeView;
    const effective=C.projectView(project),raw=effective.parameters||[];
    const defs=Array.isArray(raw)?raw:Object.entries(raw).map(([name,value])=>({name,value:String(value)}));
    const top=C.resolveParameters({parameters:defs},{}).context;
    const modules=new Map(effective.modules.map(m=>[m.name,m])),instances=new Map();
    for(const inst of effective.instances){
      const m=modules.get(inst.module);if(!m)continue;
      instances.set(inst.id,{ports:new Map(m.ports.map(p=>[p.name,p.range])),
        context:C.resolveParameters(m,inst.parameters,top).context});
    }
    rangeView={project,top,instances,ranges:new Map()};
    return rangeView;
  }
  function topContext(){return widthView().top;}
  function resolvedPinRange(row){
    const view=widthView();
    if(!view.ranges.has(row.key)){
      const inst=view.instances.get(row.instance);
      view.ranges.set(row.key,C.parseRange(inst.ports.get(row.port.name),inst.context));
    }
    return view.ranges.get(row.key);
  }
  function pinRange(row){try{const r=resolvedPinRange(row);return (row.port.range||'1 bit')+(r.width>1?' · '+r.width+' bits':'');}catch{return row.port.range||'1 bit';}}
  function effectiveRange(row){const r=resolvedPinRange(row);return r.width===1?'':'['+r.msb+':'+r.lsb+']';}
  function renderNets(top){const nets=project.nets.filter(n=>top?n.direction!=='wire':n.direction==='wire');return '<h2>'+(top?(hRoot?'邊界接腳 · '+esc(project.top):'Top ports · 最上層對外介面'):'內部線 · 中間接線')+'<\/h2><p class="a-lead">'+(top?hRoot?'邊界接腳與父層共用同一份介面。修改後請核對使用路徑。':'名稱、方向與位寬決定最外層介面。範圍可填 [`DATA_W-1:0]，使用 Defines 中的數值巨集。':'把中間線命名並明確宣告。可用 [63:0] 切片，位寬也可填 [`DATA_W-1:0]，macro 在 Defines 設定。')+'<\/p><div class="a-toolbar"><button class="a-primary" data-action="net-add" data-kind="'+(top?'input':'wire')+'">＋ '+(top?'新增 Top port':'新增內部線')+'<\/button>'+(!top?'<span class="a-hint">驅動／接收數是端點數；切片重疊由檢查器判定。<\/span>':'<button data-action="flow-top-interface">批次貼上 Top 介面<\/button><button data-action="flow-parameters">Top 參數<\/button>')+'<\/div><div class="a-tablebox"><table class="a-table"><thead><tr><th>名稱<\/th><th>方向<\/th><th>範圍<\/th><th>Signed<\/th><th>分組 / 備註<\/th><th>驅動 / 接收<\/th><th><\/th><\/tr><\/thead><tbody>'+nets.map(n=>{const u=A.netUsage(project,n.name);return '<tr><td><input class="a-name" data-net="'+esc(n.id)+'" data-field="name" value="'+esc(n.name)+'" aria-label="線名稱"><\/td><td><select data-net="'+esc(n.id)+'" data-field="direction" aria-label="線方向">'+['wire','input','output','inout'].map(d=>'<option '+(d===n.direction?'selected':'')+'>'+d+'<\/option>').join('')+'<\/select><\/td><td><input class="a-range" data-net="'+esc(n.id)+'" data-field="range" value="'+esc(n.range)+'" placeholder="純量或 [7:0]" aria-label="線範圍"><\/td><td><input type="checkbox" data-net="'+esc(n.id)+'" data-field="signed" '+(n.signed?'checked':'')+' aria-label="Signed"><\/td><td><input data-net="'+esc(n.id)+'" data-field="group" value="'+esc(n.group||'')+'" placeholder="分組" aria-label="線分組"><input data-net="'+esc(n.id)+'" data-field="comment" value="'+esc(n.comment||'')+'" placeholder="備註" aria-label="線備註"><\/td><td>'+u.drivers+' / '+u.sinks+' <button data-action="net-inspect" data-id="'+esc(n.id)+'">查看<\/button><\/td><td><button data-action="net-delete" data-id="'+esc(n.id)+'">移除<\/button><\/td><\/tr>';}).join('')+'<\/tbody><\/table><\/div>'+(!nets.length?'<div class="a-note">尚未建立'+(top?'對外 port。可在連線表選取接腳，按「提升為 Top ports」。':'內部線。可在連線表選取要相接的接腳，按「接到線／新建線」。')+'<\/div>':'');}
  function renderAdvanced(){return '<h2>進階 org · 自訂指令<\/h2><p class="a-lead">WIU 能理解的接線由結構化資料生成；尚未解析的指令保留在這裡。保留原文不代表 WIU 已驗證它的作用。<\/p><div class="a-note a-warn">啟用不透明進階語法後，完整 Verilog 匯出會暫停，避免兩種輸出產生不同硬體。可明確下載帶原文的 org 候選檔，再交由外部 gen_top 驗證。<\/div><h3>gen_top format<\/h3><p class="a-hint">匯出使用原始範例的五個基本選項；有大寫接腳時保留 case_sensitive。其他項目影響外部工具輸出，不保證 WIU 的文字排版相同。<\/p><div class="a-advanced-formats">'+C.FORMAT_OPTIONS.map(f=>'<label><input type="checkbox" data-format="'+f+'" '+(project.formats.includes(f)||['commented_inst_pin','commented_port','constraint_port_order','keep_inst_port_order','disable_unconstraint_port'].includes(f)?'checked':'')+' '+(['commented_inst_pin','commented_port','constraint_port_order','keep_inst_port_order','disable_unconstraint_port'].includes(f)?'disabled':'')+'> <span class="a-mono">'+f+'<\/span><\/label>').join('')+'<\/div><label>未解析／手寫 realtek 指令<textarea id="a-advanced" spellcheck="false" placeholder="例如 empty、empty_out、empty_port 或 c_code。原文保留，不在瀏覽器執行。">'+esc(project.advanced)+'<\/textarea><\/label><label>其他手寫前置內容<textarea id="a-prelude" spellcheck="false" placeholder="未建模的原始文字，請勿當作已驗證的 Verilog。">'+esc(project.prelude)+'<\/textarea><\/label><p class="a-hint">完整支援清單與命令列選項請見 README。<\/p>'+(project.originalOrg?'<button data-action="original-org">下載匯入時的原始 org<\/button>':'');}
  function exportPreview(target){
    return target==='org'?K.org(project,{allowErrors:true,allowRaw:true}):K.verilog(project,{allowErrors:true});
  }
  function renderExport(all){
    const verilogErrors=issues('verilog').filter(i=>i.severity==='error'),target=exportTab==='org'?'org':'verilog';
    let code='';try{code=exportPreview(target);}catch(e){code='// 無法建立預覽：'+e.message;}
    const ready=!verilogErrors.length&&project.instances.length>0;
    return E.heading('05 / DELIVERY','取得你的設計成果','選擇這次要交付的成果，設計仍可隨時返回修改。')+E.deliveryChoices('rtl')+
      '<section class="ux-rtl-delivery"><span class="ux-kicker">VERILOG TOP<\/span><h3>'+esc(filename())+'.v<\/h3><p>此檔案是目前組態的 Top 接線，編譯時需一併提供子模組 RTL 與相同 Defines。<\/p>'+
      (verilogErrors.length?'<div class="a-note a-warn">還有 '+verilogErrors.length+' 項問題，修正後可下載。<button data-tab="check">前往檢查設計 →<\/button><\/div>':!project.instances.length?'<p class="a-note">先放入子模組並完成接線。<\/p>':'<p class="ux-success">✓ 網站結構檢查通過'+(downloadState.verilog===JSON.stringify(project)?' · 此版本已送出下載':'')+'<\/p>')+
      '<div class="ux-delivery-actions"><button class="a-primary" data-action="download-output" data-kind="verilog" '+(!ready?'disabled':'')+'>下載目前單一組態 Top<\/button><button data-action="save">保存可續編專案<\/button><\/div><p class="a-hint">此處只下載目前單一組態。要取得同檔 FPGA／ASIC、子模組與腳本，請選「工作包 工作檔案」。<\/p><\/section>'+
      '<details class="a-reference-details a-code-preview"><summary>檢視產生的程式碼<\/summary><div class="a-toolbar"><button data-action="export-mode" data-kind="verilog" aria-pressed="'+(target==='verilog')+'">Verilog<\/button><button data-action="export-mode" data-kind="org" aria-pressed="'+(target==='org')+'">gen_top org<\/button><\/div><pre class="a-code" tabindex="0">'+esc(code)+'<\/pre><button data-action="copy-output">複製預覽<\/button><\/details>'+
      '<details class="a-reference-details"><summary>個別下載 Define／org<\/summary><p>單獨的 org 還需要子模組來源與外部執行環境；需要帶齊檔案時，請選上方Linux 工作包。<\/p><div class="a-actions"><button data-action="download-output" data-kind="defines" '+(D.validate(project.defineConfig).some(i=>i.severity==='error')?'disabled':'')+'>下載 Define 檔<\/button><button data-action="download-output" data-kind="org" '+(issues('org').some(i=>i.severity==='error')?'disabled':'')+'>下載 org<\/button>'+((project.advanced||project.prelude)?'<button data-action="download-raw">下載含進階原文的 org 候選檔…<\/button>':'')+'<\/div><\/details>';
  }
  function pick(mode,targetModule=''){if(hRoot){toast('請先回到根層匯入檔案。');return;}fileMode=mode;fileInput.dataset.moduleTarget=targetModule;fileInput.value='';fileInput.multiple=mode==='rtl';fileInput.accept=mode==='defines'||mode==='define-include'?'.vh,.v,.svh,.sv,.txt':mode==='rtl'?'.v,.sv,.vp,.txt':mode==='org'?'.org,.v,.txt':'.json,.png,.svg,.pdf,.vbs';fileInput.click();}
  function prepareOwnRTL(){
    if(endPractice(true)&&!window.WIURtlTopImport.available(project))startBlank();
  }
  function importDialog(mode,targetModule=''){
 // The import lesson shares this dialog. Wait for its material choice before
 // leaving. File selection, dropping and manual paste all use the same preview.
 const importing=mode==='rtl'&&!targetModule;
 const guided=importing&&lesson169?.importStep();
 if(importing&&!guided)prepareOwnRTL();
 if(!targetModule)view('assembly');
 const intakeKey=()=>project.workbook.projectId+'::'+mode+'::'+targetModule;
 let draftKey=intakeKey();
 let state=intakeDrafts.get(draftKey);
 if(!state){
   state={materials:[],text:'',name:'',role:mode==='org'?'org':'rtl',counts:{},remaps:{},sourceChoices:{}};
   intakeDrafts.set(draftKey,state);
 }
 const materials=state.materials,target=targetModule&&project.modules.find(m=>m.name===targetModule),config=D.normalize(project.defineConfig);
 const roles=[['rtl',targetModule?'子模組 RTL':'RTL (Top / 子模組)'],['org','Top org'],['defines','Defines 清單'],['include','include 原檔']];
 const roleOptions=which=>roles.map(([v,label])=>'<option value="'+v+'" '+(which===v?'selected':'')+'>'+label+'</option>').join('');
 let loading=false;
 openDialog(targetModule?'更新 RTL · '+targetModule:'匯入 RTL 與設計材料',
   '<div class="r149-head"><strong id="r149-queue" role="status"></strong><span>專案已有 '+(project.rtlSources||[]).length+' 份 RTL · '+config.includes.length+' 份 include · '+config.rows.filter(r=>r.enabled).length+' 個啟用的 define</span></div>'+
   '<div class="r149-drop r149-row" id="r149-drop"><button type="button" id="r149-pick">＋ 選擇檔案</button><input id="r118-intake-files" type="file" multiple hidden accept=".v,.sv,.vp,.org,.vh,.svh,.txt" aria-label="加入檔案"><span class="r149-sub">或將多份 .v / .sv / .org / .vh 拖到這裡</span></div>'+
   (targetModule||mode==='org'?'':'<p class="a-hint">加入 Top 和子模組 RTL，預覽時可還原既有接線或只畫圖（唯讀）。</p>')+
   '<div id="r118-intake-materials"></div>'+
   '<details id="r149-paths"><summary>進階設定 · 檔案用途、路徑、Defines 與 include</summary><p class="a-hint">.vh / .svh 預設為 include. 全域巨集請選「Defines 清單」. 含 include guard 的檔案請保留為 include. 匯入 org 會取代原有 Top 組裝.</p><div id="r149-files"></div></details>'+
   '<details '+(state.text||mode==='org'?'open':'')+' id="r149-paste"><summary>貼上原文</summary><div class="a-grid2"><label>用途<select id="r118-paste-role">'+roleOptions(state.role)+'</select></label><label>來源檔名 / 相對路徑<input id="r118-paste-name" value="'+esc(state.name||target?.sourceFilename||target?.filename||'')+'" placeholder="RTL 可留白, include 須符合引用路徑"></label></div><textarea id="a-import-text" spellcheck="false" aria-label="原始碼" placeholder="'+(state.role==='rtl'?'module child (...); ... endmodule':'// realtek inst child')+'"></textarea><button type="button" id="r118-add-pasted">加入清單, 再貼一份</button></details>'+
   '<p class="a-hint">下一步可選擇只匯入模組定義, 或放入 Top 並開始接線. 確認前不會改動專案.</p>','預覽匯入',()=>{
     if(loading)throw Error('檔案仍在讀取, 請稍候.');
     const rows=materials.map(f=>({...f})),pasted=readPaste();if(pasted)rows.push(pasted);
     state.text=area.value;state.name=$('#r118-paste-name',dialog).value;state.role=$('#r118-paste-role',dialog).value;
     if(guided&&rows.length){
       const sampleOnly=rows.length===1&&(pasted?state.practiceText:materials[0]===state.practiceFile);
       if(!sampleOnly){
         prepareOwnRTL();
         intakeDrafts.delete(draftKey);draftKey=intakeKey();intakeDrafts.set(draftKey,state);
       }
     }
     reviewSourceConflicts(rows,state,()=>{const plan=window.WIURtlTopImport.previewIntake(project,rows,{targetModule});reviewIntake(plan,targetModule,()=>importDialog(mode,targetModule),state,draftKey);},()=>importDialog(mode,targetModule));
   });
 const area=$('#a-import-text',dialog),picker=$('#r118-intake-files',dialog),drop=$('#r149-drop',dialog),discard=document.createElement('button');
 const apply=$('[data-dialog="apply"]',dialog),pick=$('#r149-pick',dialog),queue=$('#r149-queue',dialog);
 area.value=state.text;
 function summary(){
   const count=materials.length+(area.value.trim()?1:0);
   queue.textContent=loading?'讀取檔案中…':'本次待匯入 '+count+' 份'+(area.value.trim()?' (含貼上原文)':'');
   apply.textContent='預覽匯入'+(count?' '+count+' 份':'');
   apply.disabled=loading||!count;pick.disabled=loading;discard.disabled=loading;discard.hidden=!count;
 }
 function refreshMaterials(){
   summary();
   const host=$('#r118-intake-materials',dialog),files=$('#r149-files',dialog);
   host.innerHTML=materials.length?'<div class="r149-list">'+materials.map((f,i)=>'<div class="r149-file"><code data-file-name="'+i+'">'+esc(f.name)+'</code><span data-file-role="'+i+'">'+esc(roles.find(x=>x[0]===f.role)?.[1]||f.role)+'</span><span class="r149-sub" data-file-bytes>'+new TextEncoder().encode(f.text).length+' B</span><button type="button" data-intake-remove="'+i+'" aria-label="移除 '+esc(f.name)+'">移除</button></div>').join('')+'</div>':'';
   files.innerHTML=materials.length?'<div class="a-tablebox"><table class="a-table"><thead><tr><th>用途</th><th>相對路徑</th></tr></thead><tbody>'+materials.map((f,i)=>'<tr><td><select data-intake-role="'+i+'" aria-label="'+esc(f.name)+' 用途">'+roleOptions(f.role)+'</select></td><td><input style="width:100%;box-sizing:border-box" data-intake-name="'+i+'" value="'+esc(f.name)+'" aria-label="材料 '+(i+1)+' 相對路徑"></td></tr>').join('')+'</tbody></table></div>':'';
   files.querySelectorAll('[data-intake-role]').forEach(el=>el.onchange=()=>{const idx=Number(el.dataset.intakeRole);materials[idx].role=el.value;host.querySelector('[data-file-role="'+idx+'"]').textContent=el.selectedOptions[0].textContent;});
   files.querySelectorAll('[data-intake-name]').forEach(el=>el.oninput=()=>{const idx=Number(el.dataset.intakeName);materials[idx].name=el.value;host.querySelector('[data-file-name="'+idx+'"]').textContent=el.value;});
   host.querySelectorAll('[data-intake-remove]').forEach(el=>el.onclick=()=>{materials.splice(Number(el.dataset.intakeRemove),1);refreshMaterials();});
 }
 function readPaste(){
   const text=area.value;if(!text.trim())return null;
   const role=$('#r118-paste-role',dialog).value,explicit=$('#r118-paste-name',dialog).value.trim(),moduleName=/\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)/.exec(P.stripComments(text))?.[1];
   if(role==='include'&&!explicit)throw Error('include 原檔請填寫 RTL 引用的相對路徑.');
   return {role,text,name:explicit||(role==='rtl'?(moduleName||'pasted')+'.v':role==='org'?'pasted.v.org':'intake_defines.vh')};
 }
 $('#r118-add-pasted',dialog).addEventListener('click',()=>safe(()=>{const f=readPaste();if(!f)throw Error('請先貼上原文.');if(state.practiceText)state.practiceFile=f;state.practiceText=false;materials.push(f);area.value='';$('#r118-paste-name',dialog).value='';state.text='';state.name='';refreshMaterials();area.focus();}));
 async function stage(picked){
   if(loading||!picked.length)return;
   loading=true;summary();
   try{
     const staged=[];
     for(const file of picked){
       if(file.size>12*1024*1024)throw Error(file.name+' 超過 12 MB.');
       const text=await file.text();
       staged.push({name:file.webkitRelativePath||file.name,text,role:window.WIUImportReview.classify(file.name,text)});
     }
     if(!picker.isConnected)return;
     materials.push(...staged);refreshMaterials();
   }catch(error){if(picker.isConnected)safe(()=>{throw error;});}
   finally{loading=false;picker.value='';summary();}
 }
 pick.onclick=()=>picker.click();
 picker.onchange=()=>stage([...picker.files]);
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-hover');};
 drop.ondragleave=()=>drop.classList.remove('is-hover');
 drop.ondrop=e=>{e.preventDefault();e.stopPropagation();drop.classList.remove('is-hover');stage([...e.dataTransfer.files]);};
 for(const [id,key]of [['a-import-text','text'],['r118-paste-name','name'],['r118-paste-role','role']])$('#'+id,dialog).addEventListener('input',e=>{if(key==='text')state.practiceText=e.detail?.practiceRTL===true;state[key]=e.target.value;summary();});
 discard.textContent='清空本次材料';discard.type='button';discard.onclick=()=>{intakeDrafts.delete(draftKey);importDialog(mode,targetModule);};$('.a-dialog-foot',dialog).prepend(discard);
 refreshMaterials();pick.focus({preventScroll:true});
}
  function importRtl(source,targetModule=''){
    if(!targetModule)prepareOwnRTL();
    const target=targetModule&&project.modules.find(m=>m.name===targetModule),result=typeof source==='string'?P.parseRtl(source,{config:project.defineConfig,filename:target?(target.sourceFilename||target.filename):undefined}):source;
    if(result.issues.some(i=>i.severity==='error')){openDialog('RTL 尚有無法解析的材料',issueList(result.issues)+'<p>補上 Defines／include 或修正來源後，再從「匯入設計材料」重試。未修改目前專案。</p>');return;}
    const merged=window.WIUImportReview.mergeRtl(project,result,targetModule);
    reviewIntake({project:merged.project,modules:result.modules,issues:result.issues,materials:(result.sources||[]).map(f=>({name:f.name,role:'rtl',bytes:new TextEncoder().encode(f.text).length})),sourceChanges:merged.changes,defineChanges:[],impact:window.WIUImportReview.compareInterfaces(project,merged.project)},targetModule);
  }
  function reviewIntake(plan,targetModule='',back=null,state=null,draftKey=''){
    const before=JSON.stringify(project),I=window.WIUImportReview,changed=plan.impact.changed,labels={kept:'已保留',changed:'需要核對',missing:'失去端點',added:'新增接腳'};
    const pinText=p=>p?p.direction+' · '+(p.error?'未解析：'+p.error:(p.width==null?'未解析':p.width+' bits'))+' · '+(p.expr==null?'未設定':p.expr===''?'刻意不接':p.expr):'不存在';
     const impactSelections=new Map(),impactLimit=36;
 const byId=new Map(plan.project.connections.map(c=>[c.id,c])),instById=new Map(plan.project.instances.map(i=>[i.id,i])),modsByName=new Map(plan.project.modules.map(m=>[m.name,m]));
 const occupied=new Set(plan.project.connections.map(c=>c.instance+'::'+c.port));
 const impact=changed.map(row=>{
   const connection=row.before?.connectionId&&byId.get(row.before.connectionId),inst=instById.get(row.instance),m=inst&&modsByName.get(inst.module);
   const canRemap=row.state==='missing'&&connection&&m&&connection.instance===row.instance&&connection.port===row.port;
   if(canRemap&&state?.remaps[connection.id]&&m.ports.some(p=>p.name===state.remaps[connection.id])&&!occupied.has(inst.id+'::'+state.remaps[connection.id]))impactSelections.set(connection.id,state.remaps[connection.id]);
   return {row,m,inst,connection,canRemap,label:row.instanceName+'.'+row.port};
 });
 const impactTable='<div class="r149-impact">'+(changed.length>impactLimit?
    '<div class="r149-row r149-pager"><input type="search" id="r149-impact-search" aria-label="搜尋匯入差異" placeholder="搜尋方塊、接腳或線名"><select id="r149-impact-state" aria-label="依差異類型篩選"><option value="">全部差異</option>'+['missing','changed','added'].map(key=>'<option value="'+key+'">'+labels[key]+' ('+changed.filter(r=>r.state===key).length+')</option>').join('')+'</select><span id="r149-impact-range" class="r149-sub" role="status"></span><button type="button" id="r149-impact-prev">上一頁</button><button type="button" id="r149-impact-next">下一頁</button></div>':'')+'<div class="a-tablebox" id="r149-impact-body"></div></div>';
 function renderImpact(list,offset=0){
   const host=$('#r149-impact-body',dialog);if(!host)return;
   const items=list.slice(offset,offset+impactLimit);
   if(changed.length>impactLimit){
     $('#r149-impact-range',dialog).textContent=list.length?(offset+1)+'–'+(offset+items.length)+' / '+list.length:'0 項';
     const prev=$('#r149-impact-prev',dialog),next=$('#r149-impact-next',dialog);
     prev.disabled=offset===0;next.disabled=offset+impactLimit>=list.length;
     prev.onclick=()=>renderImpact(list,offset-impactLimit);next.onclick=()=>renderImpact(list,offset+impactLimit);
   }
   host.innerHTML=items.length?'<table class="a-table"><thead><tr><th style="width:30%">影響對象</th><th>目前</th><th>匯入後</th><th>處理</th></tr></thead><tbody>'+items.map(({row,m,inst,connection,canRemap,label})=>{
     const field=canRemap?'<select data-import-remap="'+esc(connection.id)+'" aria-label="重新對應 '+esc(label)+'"><option value="">保留舊接線, 稍後修正</option>'+m.ports.filter(p=>!occupied.has(inst.id+'::'+p.name)).map(p=>'<option value="'+esc(p.name)+'" '+(p.name===impactSelections.get(connection.id)?'selected':'')+'>改接 '+esc(p.name)+' · '+esc(p.direction+' '+(p.range||'1 bit'))+'</option>').join('')+'</select>':labels[row.state];
     return '<tr><td><code>'+esc(label)+'</code></td><td>'+esc(pinText(row.before))+'</td><td>'+esc(pinText(row.after))+'</td><td>'+field+'</td></tr>';
   }).join('')+'</tbody></table>':'<p>沒有符合的匯入差異.</p>';
   host.scrollTop=0;
   for(const el of host.querySelectorAll('[data-import-remap]'))el.onchange=()=>{
     const id=el.dataset.importRemap;if(el.value)impactSelections.set(id,el.value);else impactSelections.delete(id);
     if(state)state.remaps[id]=el.value;
   };
 }
 const existingModules=new Set(project.modules.map(m=>m.name)),used=new Map(),incoming=new Map(plan.modules.map(m=>[m.name,m.ports.length]));
 for(const i of project.instances)used.set(i.module,(used.get(i.module)||0)+1);
 if(state){
   const key=JSON.stringify([project.modules.map(m=>m.name),[...used.entries()]]);
   if(state.countKey&&state.countKey!==key)state.counts={};
   state.countKey=key;
 }
 const canAdd=!plan.org&&plan.modules.length>0;
 const topImport=window.WIURtlTopImport;
 const candidates=canAdd&&!targetModule&&topImport&&!plan.partialOnly?topImport.analyze(plan):[];
 const pictures=topImport&&!targetModule&&!plan.org?topImport.diagramCandidates(plan):[];
 const allowTop=candidates.length&&topImport.available(project);
 const roots=candidates.filter(t=>t.root);
 let initialPreview=!allowTop&&pictures.length&&(!canAdd||pictures[0].hasChildren)&&pictures[0].name;
 if(allowTop&&roots.length===1&&pictures.some(t=>t.name===roots[0].name)){
   try{topImport.restore(plan,roots[0].name);}catch{initialPreview=roots[0].name;}
 }
 let restored=null,picture=null;
 const topModeUI=candidates.length||pictures.length?'<div class="r149-row"><label>匯入方式<select id="r166-import-mode">'+
   (canAdd?'<option value="">匯入子模組，手動組裝</option>':'')+
   candidates.map(t=>'<option value="'+esc(t.name)+'" '+(!allowTop?'disabled':!initialPreview&&roots.length===1&&t.root?'selected':'')+'>還原既有 Top 接線 · '+esc(t.name)+'</option>').join('')+
   pictures.map(t=>'<option value="preview:'+esc(t.name)+'" '+(initialPreview===t.name?'selected':'')+'>只畫圖（唯讀） · '+esc(t.name)+'</option>').join('')+
   '</select></label><span class="r149-sub" id="r167-mode-hint"></span></div>':'';
 const omitted=plan.partialOnly?'<div class="r149-note" data-invalid="true">'+
   (canAdd?'可單獨匯入 '+plan.modules.length+' 個正常模組，略過 '+esc(plan.skippedModules.join(', '))+'. 原始檔另存於工程封存資料.':'檔案含無法安全還原的宣告，僅供檢視. 正式工程不會變更.')+
   '<details><summary>查看解析原因</summary><p>'+esc(plan.partialError)+'</p></details></div>':'';
 const defaultCount=name=>targetModule||existingModules.has(name)?0:1;
 const newCount=plan.modules.filter(m=>defaultCount(m.name)).length;
 const modeUI=canAdd?'<div class="r149-row" role="group" aria-label="選擇匯入用途">'+(newCount?'<button type="button" id="r149-top-one">新模組各放 1 顆</button>':'')+'<button type="button" id="r149-definition-only">'+(newCount?'只匯入模組定義':'更新定義, 沿用方塊')+'</button><span class="r149-sub">也可以逐列調整新增顆數, 0 表示只存定義.</span></div>':'';
 const countsUI=canAdd?'<div class="r149-grid r149-label"><span>模組 / 展開接腳</span><span>接腳</span><span>已放入</span><span>本次新增</span></div>'+plan.modules.map(m=>'<div class="r149-grid"><details><summary><code>'+esc(m.name)+'</code> '+(existingModules.has(m.name)?'<small> 更新</small>':'')+'</summary><div class="a-tablebox"><table class="a-table"><tbody>'+m.ports.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.direction)+'</td><td>'+esc(p.range||'1 bit')+'</td></tr>').join('')+'</tbody></table></div></details><span>'+m.ports.length+'</span><span>'+(used.get(m.name)||0)+'</span><input type="number" min="0" max="64" step="1" required value="'+esc(state&&Object.hasOwn(state.counts,m.name)?state.counts[m.name]:defaultCount(m.name))+'" data-import-count="'+esc(m.name)+'" aria-label="'+esc(m.name)+' 新增顆數"></div>').join(''):'';
 const impactSummary='<strong>既有接線</strong>　'+plan.impact.kept+' 個接腳保持原狀 · '+changed.length+' 個差異 · '+plan.impact.affectedInstances.length+' 顆方塊受影響';
 const orgPins=plan.org?plan.project.instances.reduce((sum,i)=>sum+(plan.project.modules.find(m=>m.name===i.module)?.ports.length||0),0):0;
 openDialog(plan.org?'核對 org 與 Top 組裝':'預覽匯入',
   '<div class="r149-head"><strong>'+plan.materials.length+' 份材料 · '+plan.modules.length+' 個讀入模組</strong><span>目前 Top 有 '+project.instances.length+' 顆方塊</span></div>'+
   topModeUI+omitted+'<div id="r166-add-modes">'+modeUI+'</div><div class="r149-note" id="r149-plan" role="status">'+(plan.org?'<strong>這份 org 將取代目前 Top 組裝.</strong> 依 org 放入 '+plan.project.instances.length+' 顆方塊 · '+orgPins+' 個已知接腳.':'只更新設計材料, 保留 Top 方塊.')+'</div>'+
   (plan.orgNeedsName?'<label>Top 名稱<input id="r118-intake-top-name" value="'+esc(project.top==='top'?'':project.top)+'" placeholder="例如 example_top"></label>':'')+
   '<div id="r166-add-counts">'+countsUI+'</div>'+
   (plan.defineChanges?.length?'<h3>Defines 變更</h3><ul>'+plan.defineChanges.map(c=>'<li><code>'+esc(c.name)+'</code>　'+esc(c.before)+' → '+esc(c.after)+'</li>').join('')+'</ul>':'')+
   (changed.length?'<p>'+impactSummary+'</p>'+impactTable:project.instances.length?'<p>'+impactSummary+'</p>':'')+
   '<details '+(plan.sourceChanges?.length?'open':'')+'><summary>材料與來源變更 ('+plan.materials.length+')</summary><ul>'+plan.materials.map(f=>'<li><code>'+esc(f.name)+'</code> · '+esc(({rtl:'RTL',org:'org',defines:'Defines',include:'include'})[f.role])+' · '+f.bytes+' B</li>').join('')+'</ul>'+arrImportChanges(plan.sourceChanges)+'</details>'+
   (plan.issues?.length?issueList(plan.issues.filter(i=>i.code!=='TOP_NAME_MISSING')):'')+'<p class="a-hint" id="r167-undo-hint">整筆匯入可以一次復原 (Ctrl+Z).'+(plan.org?'':' 既有方塊不會重複加入, 除非手動指定新增顆數.')+'</p>',
   plan.org?'套用 org · '+plan.project.instances.length+' 顆方塊':'套用材料',()=>{
     if(JSON.stringify(project)!==before)throw Error('專案已變更, 請重新預覽匯入.');
     if(topSelect?.value.startsWith('preview:')){
       if(!picture||'preview:'+picture.top!==topSelect.value)throw Error('請重新核對唯讀圖面.');
       return openReadOnlyDiagram(picture);
     }
     if(topSelect?.value&&(!restored||restored.top!==topSelect.value))throw Error('請先核對 Top 接線預覽。');
     let next=A.clone(restored||plan.project);
     if(plan.orgNeedsName){const name=$('#r118-intake-top-name',dialog).value.trim();if(!C.validName(name))throw Error('請輸入有效的 Top 名稱.');next.top=name;next.importUnresolved=(next.importUnresolved||[]).filter(i=>i.code!=='TOP_NAME_MISSING');}
     if(impactSelections.size)next=I.remapBindings(next,Object.fromEntries(impactSelections));
     if(!restored&&fields.some(el=>!el.validity.valid))throw Error('每個模組的新增顆數請填 0 至 64 的整數.');
     const counts=Object.fromEntries(fields.map(el=>[el.dataset.importCount,Number(el.value)]));
     const added=!restored&&Object.values(counts).some(Boolean)?I.addInstances(next,counts):{project:next,added:[]};next=added.project;
     const errors=C.validate(next).filter(i=>i.severity==='error'),pending=errors.filter(i=>i.code==='UNCONFIGURED_PIN').length;
     if(state)for(const [file,choice]of Object.entries(state.sourceChoices))if(choice==='incoming')delete next.workbook.guiEditedSources?.[file];
     const showGraph=!!(added.added.length||plan.org||restored);
     const usePair=added.added.length>0&&next.instances.length===2&&!next.connections.length&&!plan.org;
     const moduleName=!showGraph&&(targetModule||plan.modules[0]?.name);
     const module=moduleName&&next.modules.find(m=>m.name===moduleName);
     const openInterface=tab!=='groupGraph'&&module&&!(module.parameters||[]).some(p=>p.local);
     commit(()=>{
       project=next;resetFilters();focusedPin='';connectionView='table';graphTableOrigin=null;
       issueQueueOpen=false;issueQueue.hidden=true;
       if(!project.entryRoute)project.entryRoute='bottom-up';
       if(showGraph){
         graphNeedsPrepare=true;graphReadablePending=graphViewportAuto=true;
         graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();graphPinSelection.clear();
         netNavigation=null;graphObject=null;graphPinHint='';graphStart='';graphQuickConnect=graphConnectMode=false;
         activeModule='top';scopeOwner=project.workbook.projectId;
         pairUI.restore(usePair?{left:project.instances[0].id,right:project.instances[1].id}:{});
         if(plan.org||restored)groupUI.restore([],null);
       }
       const systemFirst=showGraph&&project.instances.length>=3;
       tab=(restored||tab==='groupGraph')?'groupGraph':usePair?'pairGraph':systemFirst?'groupGraph':showGraph||(!openInterface&&project.instances.length)?'graph':'modules';view('assembly');
     },'',{scope:'project',newDocument:true,label:'匯入設計材料',deferRender:!!openInterface});
     dialog.close();if(draftKey)intakeDrafts.delete(draftKey);
     if(openInterface)openSheet(module.id);
     const result=restored?'已還原 '+project.top+' · '+project.instances.length+' 個方塊 · '+project.connections.length+' 筆接線':plan.org?'依 org 組裝 '+project.instances.length+' 顆方塊':added.added.length?'已放入 '+added.added.length+' 顆方塊':'已更新 '+plan.materials.length+' 份材料, 未新增方塊';
     const message=result+(pending?' · '+pending+' 個待接':'')+(errors.length>pending?' · '+(errors.length-pending)+' 個錯誤, 可由接線檢查定位':'');
     const hint=showGraph&&$('.wb-connect-bar .r87-canvas-tip, .pw-status > span[role="status"]',shell);
     if(hint){
       toastEl.hidden=true;
       if(usePair||!pending){
         const note=document.createElement('strong');
         note.textContent=message+'　';hint.prepend(note);
         setTimeout(()=>note.remove(),6500);
       }
     }else toast(message);
   });
 const apply=$('[data-dialog="apply"]',dialog),fields=$$('[data-import-count]',dialog),one=$('#r149-top-one',dialog),zero=$('#r149-definition-only',dialog);
 const topSelect=$('#r166-import-mode',dialog);
 if(topSelect)topSelect.onchange=update;
 function update(){
   if(!canAdd&&!pictures.length)return;
   restored=null;picture=null;
   const topName=topSelect?.value,preview=topName?.startsWith('preview:');
   if(topSelect)$('#r167-mode-hint',dialog).textContent=preview?'開啟獨立唯讀工程, 可復原、調整排版及另存. 無法匯出 RTL.':allowTop?'還原具名、位置式接腳與 assign，保留完整原文。':plan.partialOnly?'僅匯入可讀取的模組定義.':candidates.length?'請先另存並建立空白專案，再完整還原既有 Top。':'可先只畫圖，或加入子模組後接線。';
   $('#r167-undo-hint',dialog).hidden=!!preview;
   $('#r149-plan',dialog).removeAttribute('data-invalid');
   $('#r166-add-modes',dialog).hidden=$('#r166-add-counts',dialog).hidden=!!topName;
   if(preview){
     try{
       picture=topImport.diagram(plan,topName.slice(8));
       $('#r149-plan',dialog).textContent='部分還原 · '+picture.top+' · '+picture.instances.length+' 顆方塊 · '+picture.connections.length+' 筆接腳連接 · '+picture.readOnlyDiagram.issues.length+' 處需核對';
       apply.disabled=false;apply.textContent='開啟唯讀圖面';
     }catch(e){
       $('#r149-plan',dialog).setAttribute('data-invalid','true');$('#r149-plan',dialog).textContent=e.message;
       apply.disabled=true;apply.textContent='無法繪製';
     }
     return;
   }
   if(topName){
     try{
       restored=topImport.restore(plan,topName);
       $('#r149-plan',dialog).textContent=topName+' · '+restored.instances.length+' 顆方塊 · '+restored.connections.length+' 筆接腳接線 · '+restored.assigns.length+' 筆 assign';
       apply.disabled=false;apply.textContent='還原 Top 並開啟架構圖';
     }catch(e){
       $('#r149-plan',dialog).setAttribute('data-invalid','true');
       $('#r149-plan',dialog).textContent=e.message+'。未套用任何接線。可切換為「只畫圖（唯讀）」查看已解析的部分。';
       apply.disabled=true;apply.textContent='無法還原 Top';
     }
     return;
   }
   let quantity=0,pins=0,isDefault=true,valid=true;
   for(const el of fields){
     const name=el.dataset.importCount,n=Number(el.value);
     if(state)state.counts[name]=el.value;
     quantity+=n;pins+=n*incoming.get(name);
     if(n!==defaultCount(name))isDefault=false;
     if(!el.validity.valid)valid=false;
   }
   one?.setAttribute('aria-pressed',String(valid&&isDefault));zero.setAttribute('aria-pressed',String(valid&&!quantity));
   $('#r149-plan',dialog).textContent=!valid?'新增顆數請填 0 至 64 的整數.':quantity?'新增 '+quantity+' 顆方塊 · '+pins+' 個接腳. 匯入後 Top 共 '+(plan.project.instances.length+quantity)+' 顆方塊.':'只保存模組定義. Top 維持 '+plan.project.instances.length+' 顆方塊.';
   apply.disabled=!valid;apply.textContent=!valid?'請修正顆數':quantity?(plan.project.instances.length+quantity>=3?'放入 Top 並看架構圖 · ':'放入 Top 並開始接線 · ')+quantity+' 顆':newCount?'只匯入模組定義':'更新模組定義';
 }
 if(one)one.onclick=()=>{for(const el of fields)el.value=defaultCount(el.dataset.importCount);update();};
 if(zero)zero.onclick=()=>{for(const el of fields)el.value='0';update();};
 fields.forEach(el=>el.addEventListener('input',update));update();
 if(changed.length){
   renderImpact(impact);
   if(changed.length>impactLimit){
     const search=$('#r149-impact-search',dialog),kind=$('#r149-impact-state',dialog);
     search.oninput=kind.onchange=()=>{
       const term=search.value.trim().toLowerCase();
       renderImpact(impact.filter(({row,label})=>(!kind.value||kind.value===row.state)&&(!term||[label,row.before?.expr,row.after?.expr].some(v=>v&&v.toLowerCase().includes(term)))));
     };
   }
 }
 if(back){const b=document.createElement('button');b.type='button';b.textContent='← 返回修改';b.addEventListener('click',back);$('.a-dialog-foot',dialog).prepend(b);}
function arrImportChanges(changes){return changes?.length?'<ul>'+changes.map(c=>'<li>'+esc(c.message||c.filename||String(c))+'</li>').join('')+'</ul>':'';}
  }
  function previewOrg(source,filename){
    const plan=window.WIUImportReview.intake(project,[{name:filename||'pasted.v.org',text:source,role:'org'}]);reviewIntake(plan);
  }
  function instanceForm(id,moduleName){
    const existing=project.instances.find(i=>i.id===id),m=project.modules.find(m=>m.name===(existing?.module||moduleName));if(!m)throw Error('缺少子模組 RTL，請先匯入。');let name=m.name+'_inst',n=1;while(!existing&&project.instances.some(i=>i.name===name))name=m.name+'_inst'+n++;
    openDialog(existing?'此方塊覆寫 · '+existing.name:'加入方塊 · '+m.name,'<label>方塊名稱<input id="a-inst-name" value="'+esc(existing?.name||name)+'" spellcheck="false"></label><p class="a-hint">'+esc(m.name)+' · 空白＝模組預設；數值／表達式＝此方塊獨立覆寫；填入 Top 參數名稱＝明確引用 Top。只影響這一顆。</p>'+(m.parameters||[]).filter(p=>!p.local).map(p=>'<label>'+esc(p.name)+' <small>（模組預設 '+esc(p.value)+'）</small><input data-param-name="'+esc(p.name)+'" value="'+esc(existing?.parameters?.[p.name]??'')+'" placeholder="使用模組預設；或輸入數值／Top 參數"></label>').join('')+((m.parameters||[]).some(p=>!p.local)?'':'<p class="a-note">此模組沒有可覆寫參數。可修改方塊名稱，或更新來源 RTL。</p>')+'<div id="r83-param-preview" class="r83-param-preview"></div><div id="r118-port-width-preview"></div>',existing?'套用此方塊':'加入',()=>{
      const name=$('#a-inst-name',dialog).value.trim();if(!C.validName(name))throw Error('方塊名稱不是有效識別字。');if(project.instances.some(i=>i.name===name&&i.id!==id))throw Error('方塊名稱已存在。');const parameters=collectParams();const candidate={...(existing||{id:uid(),module:m.name}),name,parameters};
      commit(()=>{if(existing){existing.name=name;existing.parameters=parameters;}else project.instances.push(candidate);project.orgEdited=true;tab=tab==='graph'?'graph':'connections';},'已套用 '+name+'；接腳位寬與接線已重新檢查。',{label:'修改 '+name+' 參數'});dialog.close();
    });
    function collectParams(){return Object.fromEntries($$('[data-param-name]',dialog).filter(input=>input.value.trim()).map(input=>[input.dataset.paramName,input.value.trim()]));}
    const preview=()=>{
      const parameters=collectParams(),trial=A.clone(project),i={...(existing||{id:'r118-preview',name,module:m.name}),parameters};trial.instances=trial.instances.filter(x=>x.id!==i.id).concat(i);const rows=C.instanceParameterRows(trial,i);
      $('#r83-param-preview',dialog).hidden=!rows.length;$('#r83-param-preview',dialog).innerHTML=rows.map(r=>'<div class="'+(r.error?'r73-error':'')+'"><code>'+esc(r.name)+'</code> <b>'+esc(r.error?'未解析':r.value)+'</b> <span>'+esc(r.sourceLabel)+' · '+esc(r.expression)+(r.error?' · '+esc(r.error):'')+'</span></div>').join('');
      const impact=window.WIUImportReview.parameterImpact(project,i,parameters),width=p=>p?(p.error?'未解析':p.width+' bits'):'不存在';
      $('#r118-port-width-preview',dialog).innerHTML='<details><summary>接腳位寬與接線影響</summary><div class="a-tablebox"><table class="a-table"><thead><tr><th>接腳</th><th>宣告</th><th>目前</th><th>套用後</th></tr></thead><tbody>'+impact.rows.map(r=>'<tr'+(r.state==='changed'?' class="r118-width-changed"':'')+'><td>'+esc(r.port)+'</td><td><code>'+esc(r.after?.range||'scalar')+'</code></td><td>'+esc(width(r.before))+'</td><td>'+esc(width(r.after))+(r.after?.error?'<small>'+esc(r.after.error)+'</small>':'')+'</td></tr>').join('')+'</tbody></table></div>'+(impact.errors.length?'<p class="a-note a-warn">套用後此方塊有 '+impact.errors.length+' 項接線／參數需核對：</p>'+issueList(impact.errors):'<p class="a-hint">此方塊目前沒有偵測到接線寬度或參數錯誤。</p>')+'</details>';
    };$$('[data-param-name]',dialog).forEach(input=>input.addEventListener('input',preview));preview();
  }
  function selectedRows(keys=selected){return A.pinRows(project).filter(r=>keys.has(r.key));}
  function changePlan(title,changes,newNets=[]){if(!changes.length){toast('没有符合條件的接腳。');return;}const before=JSON.stringify(project),trial=connection.apply(project,changes.map(({instance,port,expr,portId})=>({instance,port,expr,portId})),{nets:newNets}).project;const review=C.validate(trial).filter(i=>i.severity==='error');openDialog(title,'<p>將更新 '+changes.length+' 個接腳'+(newNets.length?'，新增 '+newNets.length+' 個宣告':'')+'。'+(changes.some(c=>project.connections.some(x=>x.instance===c.instance&&x.port===c.port))?'其中包含已有設定的接腳，套用會取代原設定。':'')+'<\/p><div class="a-tablebox"><table class="a-table"><thead><tr><th>接腳<\/th><th>新設定<\/th><\/tr><\/thead><tbody>'+changes.map(c=>'<tr><td>'+esc(project.instances.find(i=>i.id===c.instance)?.name+'.'+c.port)+'<\/td><td class="a-mono">'+esc(c.expr===null?'未設定':c.expr===''?'刻意不接 NC':c.expr)+'<\/td><\/tr>').join('')+'<\/tbody><\/table><\/div>'+(newNets.length?'<p>新增宣告：'+newNets.map(n=>'<code>'+esc(n.direction+' '+n.range+' '+n.name)+'<\/code>').join('、')+'<\/p>':'')+(L.isLearning(project)&&tab==='lesson'?'<div class="a-note">這一步完成後，還有 '+A.pinRows(trial).filter(r=>r.expr==null).length+' 個接腳待設定。下一步會繼續帶你完成。<\/div>':review.length?'<div class="a-note a-warn">套用後仍有 '+review.length+' 項需修正。可先保存未完成接線，正式匯出前須修正。<\/div>':''),'套用這些變更',()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新預覽。');selected.clear();applyPins(trial,title);dialog.close();});}
  function newNetForm(kind='wire',keys,preset={}){const rows=keys?selectedRows(keys):[],first=rows[0],guided=tab==='lesson'&&L.isLearning(project)&&!!preset.name;let range='';try{if(first)range=effectiveRange(first);}catch{}openDialog(rows.length?'接到線／建立命名接線':'新增 '+(kind==='wire'?'內部線':'Top port'),(rows.length?'<p>連接：'+rows.map(r=>'<code>'+esc(r.instanceName+'.'+r.port.name)+'<\/code>').join(' ↔ ')+'<\/p>':'')+(guided?'<p class="a-note">這個練習使用固定線名與位寬，方便對照右側圖。完成後可切換「自由編輯」修改自己的設計。<\/p>':'')+'<div class="a-grid2"><label>接線名稱<input id="a-net-name" '+(guided?'readonly':'')+' value="'+esc(preset.name??first?.port.name??'')+'" list="a-dialog-nets" placeholder="例如 txd_lane" spellcheck="false"><\/label><label>方向<select id="a-net-direction" '+(guided?'disabled':'')+'>'+['wire','input','output','inout'].map(d=>'<option value="'+d+'" '+(d===kind?'selected':'')+'>'+({wire:'wire · 只在 Top 內部',input:'input · 從 Top 外部輸入',output:'output · 送到 Top 外部',inout:'inout · 雙向介面'}[d])+'<\/option>').join('')+'<\/select><\/label><\/div><label>範圍<input id="a-net-range" '+(guided?'readonly':'')+' value="'+esc(preset.range??range)+'" placeholder="純量留空；[127:0] 或 [`DATA_W-1:0]"><\/label><label>備註<input id="a-net-comment"><\/label><datalist id="a-dialog-nets">'+project.nets.map(n=>'<option value="'+esc(n.name)+'">'+esc(n.range)+'<\/option>').join('')+'<\/datalist><div class="a-note">'+(rows.length?'已選 '+rows.length+' 個接腳。若使用既有線，沿用它的宣告；若需要切片，建立後可在連線欄輸入線[63:0]。':'中間線用 wire；只有 input／output／inout 會出現在 Top 介面。')+'<\/div>',rows.length?'預覽接線':'建立宣告',()=>{const name=$('#a-net-name',dialog).value.trim(),r=$('#a-net-range',dialog).value.trim(),d=$('#a-net-direction',dialog).value,comment=$('#a-net-comment',dialog).value;if(guided&&(name!==preset.name||r!==preset.range||d!==kind))throw Error('練習請使用圖上的 '+preset.name+' 與預設方向／位寬；自訂接線請切換自由編輯。');if(!C.validName(name))throw Error('請輸入有效的線名稱。');const exists=project.nets.find(n=>n.name===name);if(exists&&!rows.length)throw Error('這個名稱已存在。');if(exists&&(exists.direction!==d||String(exists.range||'').replace(/\s/g,'')!==r.replace(/\s/g,'')))throw Error('既有 '+name+' 的宣告為 '+exists.direction+' '+(exists.range||'1 bit')+'。請選擇相符方向／範圍，或換一個名稱；不會默默忽略你的設定。');if(!exists)C.parseRange(C.expandDefines(r,project),topContext());const ns=exists?[]:[{id:uid(),name,range:r,direction:d,signed:false,comment,group:''}];if(rows.length)changePlan('預覽命名接線',rows.map(x=>({instance:x.instance,port:x.port.name,expr:name})),ns);else{commit(()=>{project.nets.push(...ns);project.orgEdited=true;});dialog.close();if(tab==='groupGraph')toast('已新增 '+name+(r?' '+r:'')+'. 到表格指定接腳');}});}
  function expose(){const rows=selectedRows();const changes=[],ns=[],names=new Set(project.nets.map(n=>n.name));for(const r of rows){let name=r.port.name;if(names.has(name))name=r.instanceName+'_'+r.port.name;let base=name,n=1;while(names.has(name))name=base+'_'+n++;names.add(name);ns.push({id:uid(),name,range:effectiveRange(r),direction:r.port.direction,signed:!!r.port.signed,comment:r.port.comment||'',group:r.instanceName});changes.push({instance:r.instance,port:r.port.name,expr:name});}changePlan('預覽提升為 Top ports',changes,ns);}
  function slicePlan(){const rows=selectedRows();if(!rows.length)return;let order=rows.map(r=>r.key);
    openDialog('批次分配 bus 切片','<div class="r119-grid3"><label>Bus 名稱<input id="a-slice-name" value="data_bus"></label><label>起始 bit<input id="a-slice-start" type="number" min="0" value="0"></label><label>分配方向<select id="r119-slice-direction"><option value="up">由低位往高位</option><option value="down">由高位往低位</option></select></label></div><p>可調整接腳順序。依有效位寬連續分配，下一步核對每筆切片與宣告範圍。</p><div id="r119-slice-order"></div>','預覽切片',()=>{const plan=R119.slices(project,order,{name:$('#a-slice-name',dialog).value.trim(),start:Number($('#a-slice-start',dialog).value),direction:$('#r119-slice-direction',dialog).value});changePlan('核對切片順序與範圍',plan.changes,plan.nets);});
    function draw(){const host=$('#r119-slice-order',dialog);host.innerHTML=order.map((key,n)=>{const row=rows.find(r=>r.key===key);return '<div class="r119-preview-order"><code>'+esc(row.instanceName+'.'+row.port.name)+'</code><span>'+esc(pinRange(row))+'</span><button type="button" data-r119-up="'+n+'" '+(!n?'disabled':'')+' aria-label="上移 '+esc(row.port.name)+'">↑</button><button type="button" data-r119-down="'+n+'" '+(n===order.length-1?'disabled':'')+' aria-label="下移 '+esc(row.port.name)+'">↓</button></div>';}).join('');host.querySelectorAll('button').forEach(b=>b.onclick=()=>{const n=Number(b.dataset.r119Up??b.dataset.r119Down),to=n+(b.dataset.r119Up!==undefined?-1:1);[order[n],order[to]]=[order[to],order[n]];draw();});}draw();
  }
  function saveProject(){if(!finishEdit())return false;if(hPending)return false;if(branchEditor&&!branchEditor.finish())return false;if(dialog.open){const message='尚未送出專案下載：請先套用或關閉目前視窗，再按 Ctrl+S。';const error=$('#a-dialog-error',dialog);if(error){error.textContent=message;error.hidden=false;}else toast(message);return false;}
    const field=$('.r132-review-table input[data-connection]:focus',shell);
    const caret=field&&{key:field.dataset.connection,start:field.selectionStart,end:field.selectionEnd};
    document.activeElement?.blur();saveState();if(pendingField&&!pendingField.element.isConnected){tab=pendingField.tab;view(pendingField.currentView);render();}if(pendingField?.element?.id==='r124-name'){toast('名稱尚未套用；請修正紅色欄位，或 Esc 取消，再儲存專案。');pendingField.element.focus({preventScroll:true});return false;}if(pendingField?.element?.dataset.wireName){toast('線名尚未套用；請修正後按 Enter，或 Esc 取消，再儲存專案。');pendingField.element.focus({preventScroll:true});return false;}if(pendingField){toast('尚未儲存：請先修正紅色欄位，或按 Esc 取消。');pendingField.element?.focus({preventScroll:true});return false;}if(window.WIUBridge?.prepareSave?.()===false||hPending)return false;const data=workbookSnapshot(),name=(sessionKind==='practice'?'practice-':'')+(hRoot?window.WIUArchitectureActions.filename(hRoot):filename())+'.wiu.json';download(name,asciiJson(data),'application/json');saved=JSON.stringify(whole());downloadState.project=saved;Object.assign(saveRecord(),{downloadAt:new Date().toISOString(),downloadName:name});render();
    if(caret){
      const next=$('input[data-connection="'+CSS.escape(caret.key)+'"]',shell);
      next?.focus({preventScroll:true});
      next?.setSelectionRange(caret.start,caret.end);
    }
    notifySaveState();toast('專案下載已送出：'+name+'。請在裝置下載列表確認；本機草稿與下載檔分開保存。');return true;}
  shell.addEventListener('change',e=>{
    if(!e.target.matches('[data-table169]'))return;
    const to=e.target.value;
    if(!finishEdit()){e.target.value=connectionView;return;}
    if(connectionView==='cards'&&to!=='cards'&&!graphTableOrigin?.pinKey)instanceFilter='';
    if(['table','cards','multi'].includes(to)){
      if(tab!=='connections'){go('connections',to);return;}
      if(to==='multi')actions['ports-view']();
      else actions['ux-connection-view']({dataset:{kind:to}});
    }else if(['nets','assigns','ports'].includes(to))go(to);
  });
  function topViewTabs(active){
    const multi=active!=='pairGraph'&&hasRepeatedModules();
    const selected=active==='table'?(connectionView==='cards'?'cards':multi&&connectionView==='multi'?'multi':active):active;
    return UI.tabs(selected,!!connectionScope,multi);
  }

  function reconcileHistorySelection(){const valid=new Set(A.pinRows(project).map(r=>r.key));selected=new Set([...selected].filter(k=>valid.has(k)));if(!valid.has(focusedPin))focusedPin='';}
  function showHistoryEffect(entry,a){
    const b=project;
    const changed=b.instances.filter(i=>JSON.stringify(i)!==JSON.stringify(a.instances.find(x=>x.id===i.id))),bindings=b.connections.filter(c=>JSON.stringify(c)!==JSON.stringify(a.connections.find(x=>x.id===c.id)));
    lastHistoryEffect={label:entry.label,instances:changed.map(i=>i.id),keys:bindings.map(c=>c.instance+'::'+c.port)};
    for(const el of $$('[data-row-key],[data-graph-drag],[data-action="ux-pin"]',shell)){const id=el.dataset.rowKey||el.dataset.id||el.dataset.graphDrag;if(lastHistoryEffect.instances.includes(id)||lastHistoryEffect.keys.includes(id)){el.classList.add('r119-history-feedback');setTimeout(()=>el.classList.remove('r119-history-feedback'),2500);}}
    if(changed.length===1&&tab==='graph'){selectGraphInstance(changed[0].id);const b=$$('[data-graph-drag]',shell).find(e=>e.dataset.graphDrag===changed[0].id);b?.classList.add('r119-history-feedback');setTimeout(()=>b?.classList.remove('r119-history-feedback'),2500);}
  }
  function reviewSourceConflicts(rows,state,proceed,back){
    const conflicts=rows.filter(f=>f.role==='rtl'&&project.workbook.guiEditedSources?.[f.name]&&project.rtlSources.find(s=>s.name===f.name)?.text!==f.text);
    if(!conflicts.length){proceed();return;}
    const saved={...state.sourceChoices};
    openDialog('核對 GUI 修改與新 RTL','<p>下列檔案在 GUI 修改過介面。請逐檔選擇保留目前完整 RTL，或採用新匯入的完整 RTL。選擇作用於整份來源，包括同檔其他 modules；不會自動合併實作內容。</p>'+conflicts.map((f,n)=>{const base=project.workbook.guiEditedSources[f.name];return '<section class="a-card"><b>'+esc(f.name)+'</b><p>'+esc(f.text===base.baseText?'匯入來源仍是 GUI 修改前的版本。':'GUI 與匯入來源都已變更。')+'</p><label>保留版本<select data-r119-source-choice="'+n+'"><option value="">請選擇</option><option value="current">保留目前 GUI 修改後的完整 RTL</option><option value="incoming">採用新匯入的完整 RTL</option></select></label><details><summary>比較完整來源</summary><div class="r118-layout-compare"><label>目前 RTL<textarea readonly>'+esc(project.rtlSources.find(s=>s.name===f.name)?.text)+'</textarea></label><label>匯入 RTL<textarea readonly>'+esc(f.text)+'</textarea></label></div></details></section>';}).join(''),'繼續核對介面',()=>{for(const [n,f]of conflicts.entries()){const choice=$('[data-r119-source-choice="'+n+'"]',dialog).value;if(!choice)throw Error('請選擇 '+f.name+' 的保留版本。');state.sourceChoices[f.name]=choice;if(choice==='current')f.text=project.rtlSources.find(s=>s.name===f.name).text;}proceed();});
    conflicts.forEach((f,n)=>{const el=$('[data-r119-source-choice="'+n+'"]',dialog);el.value=saved[f.name]||'';el.onchange=()=>state.sourceChoices[f.name]=el.value;});if(back){const b=document.createElement('button');b.textContent='← 返回修改材料';b.onclick=back;$('.a-dialog-foot',dialog).prepend(b);}
  }
  function sourceFiles(){return [...(project.rtlSources||[]).map(f=>({path:f.name,text:f.text,role:'RTL',description:'專案保存的完整 RTL 來源'})),...D.normalize(project.defineConfig).includes.map(f=>({path:f.name,text:f.text,role:'include',description:'RTL 引用檔原文'})),{path:D.fileName(project),text:K.header(D.normalize(project.defineConfig)),role:'Defines',description:'目前啟用的 Defines'}];}
  function renderSources(){const files=sourceFiles();return E.heading('來源','來源檔案','完整 RTL、include 與目前 Defines。')+'<div class="a-toolbar"><button data-action="import-rtl">＋ 匯入／補齊材料</button><button data-tab="defines">編輯 Defines</button><button data-action="config-profiles">切換具名組態</button></div><div class="a-tablebox"><table class="a-table r119-source-list"><thead><tr><th>路徑</th><th>用途</th><th>使用者／依賴</th><th>大小</th><th></th></tr></thead><tbody>'+files.map((f,n)=>{const users=project.modules.filter(m=>(m.sourceFilename||m.filename)===f.path||(m.includeDependencies||[]).some(x=>(typeof x==='string'?x:x.name||x.path)===f.path));return '<tr><td><code>'+esc(f.path)+'</code>'+(project.workbook.guiEditedSources?.[f.path]?'<small>GUI 已修改介面</small>':'')+'</td><td>'+f.role+'</td><td>'+esc(users.map(m=>m.name).join(', ')||'組態／輔助來源')+'</td><td>'+new TextEncoder().encode(f.text).length+' B</td><td><button data-action="source-preview" data-id="'+n+'">查看／複製</button></td></tr>';}).join('')+'</tbody></table></div>'+issueList(issues().filter(i=>/INCLUDE|PREPROCESS|DEFINE/.test(i.code)));}
  function sourcePreview(index){const files=sourceFiles();flowUI.showFiles(files,Number(index)||0);}
  const wireText=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  function applyPins(next,label,message,inline=false){
    if(next===project)return;
    commit(()=>{project=next;},message,{label,scope:'top',command:connection,deferRender:inline});
    if(inline)refreshMeta();
  }
  const pinEditors=window.WIUEditSession.pinTable({session:editSession,shell,project:()=>project,openDialog,dialog,esc,
    save:saveProject,apply:applyPins,remember:rememberEdit,binding:HF.bindingKind,rows:A.pinRows,translate:wireText});
  function pasteConnections(text=''){
    const row=A.pinRows(project).find(r=>r.port.direction==='input')||A.pinRows(project)[0],net=project.nets.find(n=>n.direction==='input')||project.nets[0];
    const example=row?row.instanceName+'.'+row.port.name+'\t'+(net?.name||"1'b0"):'example_inst.enable\t1\'b1';
    openDialog(wireText('貼上接線表','Paste connections'),'<p>'+wireText('每行兩欄, 用 Tab 或空白分隔 <b>方塊.接腳</b> 和 <b>連線運算式</b>. 輸入 NC 表示刻意不接, UNSET 清除設定.','Use two columns separated by a tab or space, <b>block.pin</b> and <b>expression</b>. NC leaves a pin open. UNSET removes its binding.')+'</p><button id="r126-copy-example">'+wireText('複製 Tab 範例','Copy tab-separated example')+'</button><small>'+wireText('請依實際訊號與位寬調整範例.','Adapt the names and widths to your design.')+'</small><label>'+wireText('接線表','Connections')+'<textarea id="r119-paste-connections" rows="10" spellcheck="false" placeholder="'+esc(example)+'">'+esc(text)+'</textarea></label>',wireText('預覽批次接線','Preview connections'),()=>reviewPastedConnections($('#r119-paste-connections',dialog).value));
    $('#r126-copy-example',dialog).onclick=()=>safe(async()=>{try{await navigator.clipboard.writeText(example);toast(wireText('已複製兩欄 Tab 範例.','Example copied.'));}catch{throw Error(wireText('無法複製, 請依上方兩欄格式貼入資料.','Clipboard unavailable. Paste the two columns manually.'));}});
  }
  function reviewPastedConnections(text,directions=new Map()){
    const t=wireText;
    const before=JSON.stringify(project),plan=R119.pastedConnections(project,text,{create:true,directions});
    if(!plan.rows.length)throw Error(t('沒有可套用的接線, 請貼上方塊.接腳 與線名.','No connections found. Paste block.pin and wire names.'));
    const added=plan.nets.filter(n=>n.direction!=='wire').length,changed=plan.rows.filter(r=>r.replaces).length;
    const labels={wire:t('內部 wire','Internal wire'),input:'Top input',output:'Top output',inout:'Top inout'};
    const drafts=plan.rows.map((r,i)=>({...r,i})),bad=drafts.filter(r=>r.errors.length);
    const proposed=new Map(plan.proposals.map(p=>[p.net.name,p.net.direction]));
    const paged=plan.rows.length+plan.proposals.length>80,size=32;
    const pages={rows:drafts,issues:bad,nets:plan.proposals,top:plan.proposals.filter(p=>p.net.direction!=='wire')};
    let mode=plan.proposals.some(p=>p.error||p.previous)?'nets':bad.length?'issues':pages.top.length?'top':'rows',offset=0,dirty=false;
    const declarations=items=>items.length?
      '<div class="a-tablebox"><table class="a-table"><thead><tr><th>'+t('線名','Net')+'</th><th>'+t('位元範圍','Range')+'</th><th>'+t('端點數','Endpoints')+'</th><th>'+t('宣告','Declaration')+'</th></tr></thead><tbody>'+
      items.map(({net:n,count,similar,previous,external,error})=>'<tr><td><code>'+esc(n.name)+'</code>'+(previous?'<br><b>'+t('原本為 ','Previously ')+esc(labels[previous])+'</b>':'')+
        (external?'<br><small>'+t('目前無驅動端, 若由外部提供請選 Top input.','No driver found. Choose Top input for an external source.')+'</small>':'')+
        (similar?'<br>'+t('是否要用既有的 ','Did you mean ')+'<b>'+esc(similar)+'</b>?':'')+'</td><td>'+esc((n.signed?'signed ':'')+(n.range||'1 bit'))+'</td><td>'+count+'</td><td><select data-new-net="'+esc(n.name)+'" aria-label="'+esc(n.name)+t(' 宣告',' declaration')+'" aria-invalid="'+!!error+'">'+Object.entries(labels).map(([v,label])=>'<option value="'+v+'" '+(proposed.get(n.name)===v?'selected':'')+'>'+label+'</option>').join('')+'</select></td></tr>').join('')+'</tbody></table></div>':'';
    const bindings=items=>
      '<div class="a-tablebox"><table class="a-table"><thead><tr><th>'+t('行','Row')+'</th><th>方塊.接腳</th><th>'+t('連線','Expression')+'</th><th>'+t('來源 → 目的／錯誤','Source → destination / errors')+'</th></tr></thead><tbody>'+
      items.map(r=>'<tr><td>'+r.line+'</td><td><input data-paste-pin="'+r.i+'" aria-label="'+t('第 '+r.line+' 行接腳','Pin on row '+r.line)+'" value="'+esc(r.name)+'" aria-invalid="'+!!r.errors.length+'"></td><td><input data-paste-expr="'+r.i+'" aria-label="'+t('第 '+r.line+' 行連線','Expression on row '+r.line)+'" value="'+esc(r.raw)+'" aria-invalid="'+!!r.errors.length+'">'+(r.replaces?'<small>'+t('原設定 ','Previously ')+esc(r.previous||'NC')+'</small>':'')+'</td><td>'+esc(r.errors.length?r.errors.join(' / '):r.source+' → '+r.destination)+'</td></tr>').join('')+'</tbody></table></div>';
    const status=plan.errors.map(e=>'<p class="a-note a-warn">'+esc(e)+'</p>').join('')+
      (plan.updates.length?'<p class="a-note"><b>'+t('將修改 '+plan.updates.length+' 個既有宣告, 請核對方向.','Changing '+plan.updates.length+' existing declarations. Check each direction.')+'</b></p>':'')+
      (plan.nets.length?'<p><b>'+t('新增 '+(plan.nets.length-added)+' 條內部線、'+added+' 個 Top 接腳.','New internal wires '+(plan.nets.length-added)+', Top ports '+added+'.')+'</b> '+t('請核對線名與方向. 只有一端時會建議接到 Top.','Check each name and direction. Single-ended nets default to Top ports.')+'</p>':'')+
      '<p>'+t(plan.rows.length+' 列接線. ',plan.rows.length+' connections. ')+(changed?'<b>'+t('將取代 '+changed+' 筆舊設定. ','Replacing '+changed+' bindings. ')+'</b>':'')+t('可直接修改表格再檢查.','Edit cells here and recheck.')+'</p>';
    const preview=status+(paged?
      '<div class="r149-row"><select aria-label="'+t('預覽範圍','Preview scope')+'" id="r166-plan-view">'+
      Object.entries({rows:t('接線','Connections'),issues:t('待修正','Corrections'),nets:t('宣告','Declarations'),top:t('Top 接腳','Top ports')}).filter(([k])=>pages[k].length).map(([k,v])=>'<option value="'+k+'" '+(k===mode?'selected':'')+'>'+v+' ('+pages[k].length+')</option>').join('')+
      '</select><button type="button" id="r166-plan-prev">'+t('上一頁','Previous')+'</button><span id="r166-plan-count" role="status"></span><button type="button" id="r166-plan-next">'+t('下一頁','Next')+'</button></div><div id="r166-plan-rows"></div>':
      declarations(plan.proposals)+bindings(drafts));
    const recheck=t('重新檢查','Recheck');
    const confirm=t('套用 '+plan.changes.length+' 列接線','Apply '+plan.changes.length+' connections')+(plan.nets.length?t(' · 新增 '+plan.nets.length+' 個宣告',' · '+plan.nets.length+' new declarations'):'')+(plan.updates.length?t(' · 修改 '+plan.updates.length+' 個宣告',' · '+plan.updates.length+' changed'):'');
    openDialog(t('核對並修正接線列','Review connections'),preview,plan.errors.length?recheck:confirm,()=>{
      if(JSON.stringify(project)!==before)throw Error(t('專案已變更, 請重新預覽.','Project changed. Preview the paste again.'));
      // Editing the pin list can change a proposed Top output into an internal
      // wire. Carry over only explicit direction overrides, never old defaults.
      const chosen=new Map(plan.proposals.filter(p=>proposed.get(p.net.name)!==p.inferred).map(p=>[p.net.name,proposed.get(p.net.name)]));
      const revised=drafts.map(r=>r.name+'\t'+r.raw).join('\n');
      if(dirty||plan.errors.length){reviewPastedConnections(revised,chosen);return;}
      dialog.close();
      applyPins(plan.project,t('批次接線 '+plan.changes.length+' 列','Paste '+plan.changes.length+' connections'),t('已整批套用接線, 可一次復原.','Connections applied. Undo restores the entire batch.'));
    });
    const content=$('.a-dialog-content',dialog);
    content.oninput=event=>{
      const el=event.target,{pastePin,pasteExpr,newNet}=el.dataset;
      if(newNet)proposed.set(newNet,el.value);
      else if(pastePin!=null)drafts[pastePin].name=el.value;
      else if(pasteExpr!=null)drafts[pasteExpr].raw=el.value;
      else return;
      dirty=true;$('[data-dialog="apply"]',dialog).textContent=recheck;
    };
    if(paged){
      const view=$('#r166-plan-view',dialog),prev=$('#r166-plan-prev',dialog),next=$('#r166-plan-next',dialog);
      function show(){
        const all=pages[mode],part=all.slice(offset,offset+size);
        $('#r166-plan-count',dialog).textContent=(offset+1)+'–'+(offset+part.length)+' / '+all.length;
        prev.disabled=offset===0;next.disabled=offset+size>=all.length;
        $('#r166-plan-rows',dialog).innerHTML=['rows','issues'].includes(mode)?bindings(part):declarations(part);
        content.scrollTop=0;
      }
      view.onchange=()=>{mode=view.value;offset=0;show();};
      next.onclick=()=>{offset+=size;show();};
      prev.onclick=()=>{offset-=size;show();};
      show();
    }
  }


  function candidateForm(key){
    const candidates=R119.netCandidates(project,key),row=A.pinRows(project).find(r=>r.key===key);if(!row)return;
    openDialog('選擇 '+row.instanceName+'.'+row.port.name+' 的線','<p>'+esc(row.port.direction+' · '+pinRange(row))+'。完整線會核對位寬與驅動；需要切片時可使用下方運算式入口。</p><input id="r119-net-search" placeholder="搜尋線…" aria-label="搜尋相容線"><div class="a-tablebox"><table class="a-table"><thead><tr><th>線</th><th>方向／位寬</th><th>既有驅動</th><th>相容性</th></tr></thead><tbody>'+candidates.map((n,i)=>'<tr data-r119-net-row="'+esc(n.name.toLowerCase())+'"><td><button type="button" data-r119-net-index="'+i+'" '+(n.errors.length?'disabled':'')+'>'+esc(n.name)+'</button></td><td>'+esc(n.direction+' '+n.range)+'</td><td>'+esc(n.drivers.join(', ')||'尚無來源')+'</td><td>'+esc(n.errors.join('；')||'可連接，套用前核對')+'</td></tr>').join('')+'</tbody></table></div><button data-action="connection-expression" data-id="'+esc(key)+'">輸入切片／拼接／運算式</button>');
    $('#r119-net-search',dialog).oninput=e=>{for(const tr of $$('[data-r119-net-row]',dialog))tr.hidden=!tr.dataset.r119NetRow.includes(e.target.value.toLowerCase());};
    for(const b of $$('[data-r119-net-index]',dialog))b.onclick=()=>changePlan('核對線接線',[{instance:row.instance,port:row.port.name,expr:candidates[Number(b.dataset.r119NetIndex)].name}]);
  }
  function groupMatchForm(){
    let keys=[...selected];if(graphGroupFocus.size)keys=window.WIUWorkflowR118.groupPinKeys(project,window.WIUTopScene.create(project),[...graphGroupFocus]);
    if(!keys.length){toast('先選取一個分組，或在表格勾選來源接腳，再按分組配對。');return;}
    const rows=selectedRows(new Set(keys));openDialog('分組接腳配對','<p>來源 '+rows.length+' 個接腳；以名稱、相反方向及有效位寬配對。已接線成員會保留並列為略過。</p><label>目標方塊<select id="r119-group-target">'+project.instances.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+'</option>').join('')+'</select></label><label>忽略名稱前綴（選用，兩端同規則）<input id="r119-group-prefix" placeholder="例如 tx_"></label>','預覽配對',()=>{
      const plan=R119.groupPairs(project,keys,$('#r119-group-target',dialog).value,$('#r119-group-prefix',dialog).value),reserved=new Set(project.nets.map(n=>n.name)),nets=[],changes=[];
      for(const pair of plan.pairs){const a=pair.source,b=pair.target;let name=a.port,n=1;while(reserved.has(name))name=a.port+'_'+n++;reserved.add(name);nets.push({id:uid(),name,range:a.width>1?'['+(a.width-1)+':0]':'',direction:'wire',signed:false,group:'',comment:''});changes.push({instance:a.instance,port:a.port,expr:name},{instance:b.instance,port:b.port,expr:name});}
      if(!changes.length){openDialog('沒有可套用的分組配對','<ul>'+plan.skipped.map(x=>'<li>'+esc(x.name+'：'+x.reason)+'</li>').join('')+'</ul>');return;}
      changePlan('核對分組配對 · '+plan.pairs.length+' 組',changes,nets);if(plan.skipped.length){const note=document.createElement('div');note.className='a-note';note.innerHTML='<b>保留未配對成員</b><ul>'+plan.skipped.map(x=>'<li>'+esc(x.name+'：'+x.reason)+'</li>').join('')+'</ul>';$('.a-dialog-content',dialog).prepend(note);}
    });
  }
  function configProfiles(){
    const cfg=window.WIUBundle.normalize(project.bundleConfig),profiles=project.workbook.defineProfiles||cfg.profiles||[],returnView={view:currentView,module:activeModule,tab},before=JSON.stringify(project);
    const returnToWork=()=>{dialog.close();if(returnView.view==='diagram')openSheet(returnView.module);else go(returnView.tab);};
    openDialog('具名 Defines 組態','<p>保存或切換 ASIC／FPGA／專案組態。切換先核對接腳與位寬，完成後返回原本工作位置。</p><label>保存名稱<input id="r119-profile-name" placeholder="例如 ASIC、FPGA"></label><button id="r119-profile-save">保存目前組態</button><h3>已保存</h3><div id="r119-profile-list">'+profiles.map((p,i)=>'<button data-r119-profile="'+i+'">'+esc(p.name)+' · '+(p.defineConfig?.rows||[]).filter(r=>r.enabled!==false).length+' Defines</button>').join('')+(profiles.length?'':'<p>尚無具名組態。先設定 Defines，再保存。</p>')+'</div>');
    $('#r119-profile-save',dialog).onclick=()=>safe(()=>{const name=$('#r119-profile-name',dialog).value.trim();if(!name)throw Error('請輸入組態名稱。');if(profiles.some(p=>p.name===name))throw Error('名稱已存在，請使用另一個名稱。');commit(()=>{project=R119.saveProfile(project,name);},'已保存組態 '+name,{scope:'project',label:'保存組態 '+name});configProfiles();});
    for(const b of $$('[data-r119-profile]',dialog))b.onclick=()=>safe(()=>{const profile=profiles[Number(b.dataset.r119Profile)],plan=D.plan(project,profile.defineConfig,P),impact=window.WIUImportReview.compareInterfaces(project,plan.project);openDialog('切換組態 · '+profile.name,'<p>'+plan.defineChanges.length+' 個 Defines 變化 · '+impact.changed.length+' 個接腳／位寬變化。</p><ul>'+plan.defineChanges.map(x=>'<li>'+esc(x.name+'：'+x.before+' → '+x.after)+'</li>').join('')+'</ul>'+interfaceImpactTable(impact.changed)+issueList(impact.errors),'套用並返回原位置',()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新預覽。');commit(()=>{project=plan.project;},'組態已切換為 '+profile.name,{scope:'project',label:'切換組態 '+profile.name});returnToWork();});});
  }
  function interfaceImpactTable(rows){return '<div class="a-tablebox"><table class="a-table"><thead><tr><th>接腳</th><th>目前</th><th>變更後</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.instanceName+'.'+r.port)+'</td><td>'+esc(r.before?(r.before.direction+' '+r.before.range):'不存在')+'</td><td>'+esc(r.after?(r.after.direction+' '+r.after.range):'不存在')+'</td></tr>').join('')+'</tbody></table></div>';}
  function changeInstanceLayout(id,patch){
    const scene=window.WIUTopScene.create(project);graphNeedsPrepare=false;
    commit(()=>window.WIUInstanceLayout.set(project,id,patch,scene.placed),'已更新此方塊圖面；RTL 接線不變，可一次復原。',{label:'調整方塊版型',scope:'top'});
  }
  function toggleLayoutLock(){const id=graphObject?.kind==='instance'?graphObject.id:'';if(!id){toast('先選取要鎖定的 Block。');return;}commit(()=>{const locks=new Set(project.workbook.layoutLocks||[]);locks.has(id)?locks.delete(id):locks.add(id);project.workbook.layoutLocks=[...locks];},'已更新自動排列鎖定。',{label:'切換 Block 排列鎖定',scope:'top'});}
  function scopedLayoutForm(){
    const G=window.WIUTopScene,Ly=window.WIUGraphLayout,before=JSON.stringify(project),scene=G.create(project),locks=new Set(project.workbook.layoutLocks||[]),chosen=graphObject?.kind==='instance'?graphObject.id:'';
    openDialog('整理指定 Block','<p>只移動勾選的 Block；鎖定與未勾選的位置、Top ports 順序保持。手動線路保留，僅隨移動的端點延伸，套用後可查看圖面檢查。</p><div class="a-actions"><button id="r119-layout-all">選取全部未鎖定</button></div>'+scene.placed.map(b=>'<label><input type="checkbox" data-r119-layout="'+esc(b.instance.id)+'" '+(locks.has(b.instance.id)?'disabled':!chosen||chosen===b.instance.id?'checked':'')+'> '+esc(b.instance.name)+(locks.has(b.instance.id)?' · 已鎖定':'')+'</label>').join(''),'預覽局部排列',()=>{
      const ids=new Set($$('[data-r119-layout]:checked',dialog).map(el=>el.dataset.r119Layout));if(!ids.size)throw Error('請選取至少一個未鎖定 Block。');const next=A.clone(project);next.workbook.graphAutoR99=G.capture(project);const moving=scene.placed.filter(b=>ids.has(b.instance.id)),fixed=scene.placed.filter(b=>!ids.has(b.instance.id)),placed=fixed.slice();let x=Math.min(...moving.map(b=>b.x)),y=Math.min(...moving.map(b=>b.y));
      for(const b of moving){while(placed.some(o=>x<o.x+o.width+90&&x+b.width+90>o.x&&y<o.y+o.height+90&&y+b.height+90>o.y)){y=Math.max(...placed.filter(o=>x<o.x+o.width+90&&x+b.width+90>o.x&&y<o.y+o.height+90&&y+b.height+90>o.y).map(o=>o.y+o.height+100));}Ly.move(next,b.instance.id,x,y);placed.push({...b,x,y});y+=b.height+110;}
      const after=G.create(next,{fast:true}),moved=after.placed.filter(b=>{const old=scene.placed.find(x=>x.instance.id===b.instance.id);return old.x!==b.x||old.y!==b.y;});
      if(fixed.some(b=>{const n=after.placed.find(x=>x.instance.id===b.instance.id);return n.x!==b.x||n.y!==b.y;}))throw Error('局部排列會影響其他 Block，未套用。');
      const img=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(G.svg(G.layoutThumbnail(s)));openDialog('核對局部排列','<p>將移動 '+moved.length+' 顆 Block，未選取／鎖定的 '+fixed.length+' 顆保持位置。</p><div class="r118-layout-compare"><figure><figcaption>目前</figcaption><img src="'+img(scene)+'"></figure><figure><figcaption>預覽</figcaption><img src="'+img(after)+'"></figure></div>','套用局部排列',()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新預覽。');commit(()=>{project=next;},'已套用局部排列。',{scope:'top',label:'整理指定 Block'});dialog.close();});
    });$('#r119-layout-all',dialog).onclick=()=>$$('[data-r119-layout]:not(:disabled)',dialog).forEach(el=>el.checked=true);
  }
  let recentDownload=null;
  function showRecentDownload(){if(!recentDownload){toast('目前尚無已產生的下載。');return;}const f=recentDownload;openDialog('最近一次匯出','<p><b>'+esc(f.name)+'</b> · '+f.bytes+' bytes</p><p>已送出下載，請在裝置下載列表確認。重試會使用同一次產生的內容。</p><div class="a-actions"><button id="r119-download-again">再次下載同一檔案</button>'+(f.text!=null?'<button id="r119-download-preview">查看／複製完整內容</button>':'')+'</div>');$('#r119-download-again',dialog).onclick=()=>download(f.name,f.data,f.type);if(f.text!=null)$('#r119-download-preview',dialog).onclick=()=>flowUI.showFiles([{path:f.name,text:f.text,description:f.name.endsWith('.vbs')?'文字備援為 UTF-8；原 VBS 下載保留 UTF-16LE 編碼。':'最近一次匯出的完整內容'}]);}

  function placeFromRail(name){
    const plan=window.WIUFlow.planInstances(project,name,{count:1});
    if(plan.issues.length)throw Error(plan.issues.map(i=>i.message).join(', '));
    commit(()=>{project=plan.project;graphNeedsPrepare=true;},null,{scope:'top',label:'新增 '+name,deferRender:true});
    groupUI.reveal(plan.added[0].id,null,'copy');render();stash();
    toast('已新增 '+plan.added[0].name+'. Enter 改名, A 連線');
  }
  const pane169=window.WIUInspector169?.create({
    project:()=>project,readOnly:()=>!!(hRoot||project.hierarchy||project.readOnlyDiagram),
    shell,openSheet,toast,commit:(next,label)=>{
      if(hRoot||project.hierarchy||project.readOnlyDiagram)throw Error('此圖的接腳只能檢視');
      commit(()=>{project=next;graphNeedsPrepare=true;},label,{label,scope:'top'});
    }
  });
  function diagramInspector(n,e,p){
    const pane=pane169?.html(n,e,p)||'';
    if(project.readOnlyDiagram||project.hierarchy||hRoot)return pane;
    if(p?.top){
      const reason=W.editCapabilities(project,'top').renameReason;
      return '<label class="rtl169">RTL Top<input data-rtl169="title" autocomplete="off" spellcheck="false" value="'+esc(project.top)+'" '+(reason?'readonly':'')+'><small role="alert"></small></label>'+pane;
    }
    const i=n&&project.instances.find(t=>t.id===n.instanceId);
    const s=e&&project.workbook.sketchLinks?.find(t=>t.id===e.sketch);
    const wire=e?.nets?.size===1?project.nets.find(t=>t.name===[...e.nets][0]):null;
    const row=i||s||wire,kind=i?'block':s?'sketch':'net';
    const rtl=row?'<label class="rtl169">'+(i?'RTL 方塊名稱':s?'預定 RTL 線名':'RTL 線名')+'<input autocomplete="off" spellcheck="false" data-rtl169="'+kind+'" data-obj169="'+esc(row.id)+'" value="'+esc(row.name)+'"><small role="alert"></small></label>':'';
    return rtl+pane;
  }
  function applyRTL(field){
    const value=field.value.trim();if(field.defaultValue===value)return;
    try{
      if(field.dataset.rtl169==='title'){
        const next=UX.rename(project,'top',value);
        (next.workbook.displayNames||={}).title=drawingTitle();
        next.workbook.manualTopName=true;
        commit(()=>{project=next;graphNeedsPrepare=true;},null,{label:wireText('修改 RTL Top','Rename RTL Top'),scope:'project'});
      }else changeArchitecture('rtl',field.dataset.rtl169,field.dataset.obj169,value);
    }
    catch(error){field.nextElementSibling.textContent=error.message;field.setAttribute('aria-invalid','true');field.focus();}
  }
  shell.addEventListener('keydown',e=>{
    if(!e.target.matches('[data-rtl169]')||e.isComposing)return;
    if(e.key==='Enter'||e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==='Enter')applyRTL(e.target);else{e.target.value=e.target.defaultValue;e.target.blur();}
    }
  },true);
  shell.addEventListener('change',e=>{if(e.target.matches('[data-rtl169]'))applyRTL(e.target);},true);
  const drawnTitle=(p,i)=>p.workbook.displayNames?.blocks?.[i.id]||(i.name===i.module+'_inst'?i.module:i.name);
  function changeArchitecture(kind,...args){
    if(project.readOnlyDiagram||hRoot||project.hierarchy)throw Error('此圖只可調整排版.');
    const initialLabel=kind==='label'&&args.length===3?args.pop():null;
    if(kind==='remove')args[0]={...args[0],layer:groupUI.currentLayer?.()};
    const fn=window.WIUArchitectureActions[kind==='rename'?'label':kind],result=fn(project,...args);
    const next=result.project,id=result.id;
    const block=next.instances.find(i=>i.id===id),link=next.workbook.sketchLinks?.find(x=>x.id===id);
    const title=block?drawnTitle(next,block):'',removed=kind==='remove'?project.instances.filter(i=>new Set(args[0].blocks||[]).has(i.id)):[];
    const what=removed.length===1?drawnTitle(project,removed[0]):removed.length+' 個方塊';
    const count=result.lineCount||0;
    const label=document.documentElement.lang==='en'?({
      title:'Drawing renamed',add:'Added '+title,copy:'Duplicated as '+title,label:'Renamed to '+title,rename:'Renamed to '+title,
      remove:'Deleted '+[removed.length===1?what:removed.length?removed.length+' blocks':'',count?count+' wire'+(count===1?'':'s'):''].filter(Boolean).join(' and '),
      quick:'Connected '+String(args[0]||'').split(/\s+/)[1],sketch:(args[3]?'Updated':'Drew')+' sketch wire'+((link?.label??link?.name)?' '+(link.label??link.name):''),
      connect:'Pins connected',top:'Added external pin '+args[0],renameNet:'Wire renamed',renameEdge:'Grouping renamed',rtl:'RTL name updated',useRTLWidth:'Using RTL width',wireEdit:'Wire updated',wireReverse:'Wire reversed',wireBoth:'Arrowheads updated',addFrame:'Frame added',removeFrame:'Frame removed'
    }[kind]):{title:'修改圖名',add:'新增 '+title,copy:'複製為 '+title,label:'改名為 '+title,rename:'改名為 '+title,
      remove:'刪除 '+(removed.length?what+(count?' 和 '+count+' 條線':''):count?count+' 條線':'對外接腳'),
      quick:'接好 '+String(args[0]||'').split(/\s+/)[1],
      sketch:(args[3]?'修改':'畫好')+'草圖線'+((link?.label??link?.name)?' '+(link.label??link.name):''),connect:'轉成正式接線',
      top:'新增對外接腳 '+args[0],renameNet:'修改圖上名稱',renameEdge:'修改分組名稱',rtl:'更新 RTL 名稱',useRTLWidth:'改用 RTL 位寬',wireEdit:'修改線名或位寬',wireReverse:'反轉方向',wireBoth:'切換雙向箭頭',addFrame:'加上外框',removeFrame:'移除外框'}[kind];
    const presentationOnly=result.command===drawingActions.updateSketch||['rename','label','renameNet','renameEdge','addFrame','removeFrame','useRTLWidth','wireEdit','wireBoth'].includes(kind)&&
      ['top','instances','modules','connections','nets','assigns'].every(k=>JSON.stringify(next[k])===JSON.stringify(project[k]));
    const placement=kind==='add'&&args[1]?{id,at:args[1]}:null;
    const drawingCamera=(kind==='remove'||placement)&&tab==='groupGraph'?groupUI.getCamera():undefined;
    commit(()=>{project=next;if(!presentationOnly)graphNeedsPrepare=true;},null,{label,scope:kind==='title'?'project':'top',anchor:kind==='copy'?args[0]:null,placement,initialLabel,deferRender:true,presentationOnly,drawingCamera,command:result.command??fn});
    if(dialog.open)dialog.close();
    activeModule='top';railQuery='';railUsage='all';
    if(tab!=='groupGraph'){tab='groupGraph';view('assembly');}
    if(!['rtl','title','useRTLWidth','wireEdit','wireReverse','wireBoth','addFrame','removeFrame'].includes(kind))groupUI.reveal(kind==='sketch'?null:id,kind==='sketch'?id:null,kind);
    if(placement?.view)groupUI.setViewport(placement.view);
    render();stash();
    if(document.documentElement.lang==='en')toast(label+(kind==='remove'?'':'. '+({add:'Type a name and press Enter.',copy:'Pins are shared. Double-click to rename.',sketch:'Click the wire to add pins, or choose the next source.',connect:'Use Review to check wiring.',quick:'Ready for another quick link.'}[kind]||'Press A to connect.')));
    else toast('已'+label+(kind==='remove'?'':'. '+({add:'直接輸入名稱, Enter 確認',copy:'共用原方塊的接腳. 雙擊改名',sketch:'點線可轉成正式接線, 或再點來源',connect:'可用接線檢查確認',quick:'可繼續快速接線'}[kind]||'按 A 連線')));
    return result;
  }

  function quickLink(){
    if(hRoot||project.hierarchy||project.readOnlyDiagram)return toast('這張圖不支援快速接線.');
    openDialog(wireText('快速接線','Quick link'),'<div class="quick-link"><label for="wiu-link-expr">'+wireText('來源方塊　線名　目的方塊　位寬','Source　Wire　Destination　Width')+'</label><input id="wiu-link-expr" spellcheck="false" autocomplete="off" value="cpu req ram 1"><output aria-live="polite"></output><p>'+wireText('用空格分隔, 例如 cpu irq intc 1. 會沿用已有的方塊, 補上缺少的方塊和接腳.','Separate entries with spaces, e.g. cpu irq intc 1. Existing blocks are reused and missing blocks and pins are added.')+'</p></div>',wireText('建立並接線','Create and connect'),()=>changeArchitecture('quick',input.value.trim()));
    const input=$('#wiu-link-expr',dialog),out=$('.quick-link output',dialog);
    const update=()=>{
      try{
        const {a,b,name,width}=drawingActions.parseQuick(input.value);
        out.textContent=a+' → '+b+' · '+name+' · '+width+'b';
        out.removeAttribute('data-warn');
      }catch{
        out.setAttribute('data-warn','');
        out.textContent=wireText('請輸入三個名稱和位寬','Enter three names and a valid width.');
      }
    };
    input.addEventListener('input',update);
    input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();$('[data-dialog="apply"]',dialog).click();}});
    input.select();update();
  }
  const lesson169=window.WIULearn169?.create({
    getProject:()=>project,begin:p=>beginPractice(p,'groupGraph'),
    leave:endPractice,dialog,openDialog,action:k=>actions[k](),toast
  });
  const actions={
    'read-block':()=>toast('部分還原僅能儲存專案或圖片. 請補齊 RTL 並完整還原後再匯出程式碼.'),
    'quick-link':quickLink,
    'h-root':()=>hMove([],'groupGraph'),
    'start-blank':dismissWelcome,
    'example-drawing':startExample,'use-example':useExample,
    'settings':()=>projectSettings(),
    'more-formats':moreFormats,
    'rail-toggle':toggleModules,
    'search-view':()=>window.WIUProjectHost.findInModule('find'),
    'tool-select':()=>{dismissWelcome();groupUI.tool('s');},
    'tool-connect':()=>{dismissWelcome();groupUI.tool('a');},
    'reset-layout':()=>groupUI.arrange(),
    'arch-add':()=>changeArchitecture('add'),
    'arch-top':()=>groupUI.addTop(),
    'view-output':b=>{
      if(!finishEdit())return;
      const format=b.dataset.output; b.closest('details')?.removeAttribute('open');
      if(!['copy','png','svg','slide','visio','visioAll','visioImage','visioImageAll','vbs'].includes(format))return;
      if($('.r141-architecture',shell))return groupUI.output(format);
      if(tab!=='system')return format==='visioAll'?drawingVSDX(null,format):groupUI.exportArchitecture(format);
      if(tab==='system'){
        const el=$('svg.sys-art',shell);
        if(format.startsWith('visio')&&el)return drawingVSDX(new XMLSerializer().serializeToString(el),format);
        if(format==='vbs'&&el)return drawingVBS(new XMLSerializer().serializeToString(el));
        const button=$('[data-sys="'+format+'"]',shell);
        if(button)return button.click();
      }
      toast('目前沒有可匯出的圖面');
    },
    'ai-panel':()=>{
      if(hRoot||currentView==='diagram')throw Error('請先回 Top, 再從「專案」開啟 AI 接線助手.');
      saveState();
      if(pendingField||hPending)throw Error('請先完成目前的編輯.');
      window.WIUAgentPanel.open({dialog,openDialog,read:()=>project,apply:(next,layoutOnly)=>{
        if(hRoot||currentView==='diagram'||hPending)throw Error('檢視已變更, 請重新預覽.');
        const label=layoutOnly?'AI 架構圖排版':'AI 接線修改';
        commit(()=>{project=next;},'已套用 '+label+' · Ctrl+Z 可復原',{scope:'project',label,presentationOnly:layoutOnly});
      }});
    },
    'tree-example':()=>{beginPractice(window.WIUHierarchyDemo.create(),'graph');graphConnectMode=false;render();},
    'h-in':b=>hEnter(b.dataset.id),
    'h-path':b=>hMove(JSON.parse(b.dataset.path),'graph'),
    'h-up':()=>hMove(hPath.slice(0,-1)),
    'h-to':b=>hMove(hPath.slice(0,Number(b.dataset.depth))),
    'h-uses':()=>openDialog(project.top+' · 所有使用路徑',HU.pathList(H.uses(hRoot,H.resolve(hRoot,hPath).m.id))),
    'trace-path':()=>showTrace(navigationNet()),'atlas-vbs':showAtlas,
    'h-report':hReview,'h-location':hLocation,
    'h-level':b=>{
      const org=b.dataset.kind==='org';
      download(project.top+(org?'.v.org':'.v'),org?C.exportOrg(project):C.exportVerilog(project));
    },
    'h-add':()=>openDialog('放入方塊 · '+esc(project.top),'<div class="h-options">'+
      project.modules.map(m=>'<button data-action="instance-add" data-id="'+esc(m.name)+'">＋ '+esc(m.name)+' · '+m.ports.length+' 個接腳</button>').join('')+
      '<button data-action="wb-add">＋ 新增子模組定義</button></div>'),

    'net-nav-list':b=>chooseEndpoint(b.dataset.kind),
    'net-nav-go':b=>navigateEndpoint(b.dataset.kind,b.dataset.id),
    'net-nav-step':b=>stepLoad(Number(b.dataset.delta)),
    'net-nav-back':returnNetView,
    'net-nav-assign':()=>{dialog.close();go('assigns');},
    'ports-view':()=>{
      if(!hasRepeatedModules())return;
      if(currentView==='diagram'||tab!=='connections')return openGraphTable({},'multi');
      if(connectionView!=='multi'){connectionView='multi';render();}
    },
    'paste-connections':()=>pasteConnections(), 'group-match':groupMatchForm,'source-preview':b=>sourcePreview(b.dataset.id),'clear-hidden-selection':()=>{const visible=new Set(filteredKeys());selected=new Set([...selected].filter(k=>visible.has(k)));updateConnectionSelection();},
    'check-scope':b=>{checkScope=b.dataset.id;go('check');},'layout-scope':scopedLayoutForm,'layout-lock':toggleLayoutLock,'config-profiles':configProfiles,'recent-download':showRecentDownload,
    'net-candidates':b=>candidateForm(b.dataset.id),
    'r121-rtl-preview':()=>document.getElementById('r69-diagram-rtl')?.click(),
    'r121-rename':()=>focusHeaderName(activeModule),
    'canvas-vbs':()=>{const target=outputTarget();if(target.kind==='graph')return downloadVisioWithGates();if(currentView==='diagram'&&window.WIUBridge?.prepareSave?.()===false)return;const content=window.WIUBridge.exportSheetVbs(W.makeDiagram(project,target.id),workbookSnapshot()),bytes=new Uint8Array(2+content.length*2),v=new DataView(bytes.buffer);v.setUint16(0,0xfeff,true);for(let i=0;i<content.length;i++)v.setUint16(2+i*2,content.charCodeAt(i),true);download(target.name+'-interface-'+VERSION+'.vbs',bytes,'application/octet-stream');toast('已送出 '+target.name+' 介面 VBS 下載；請在瀏覽器確認檔案。');},
    'canvas-format':b=>{const target=outputTarget();if(target.kind!=='diagram')return;if(currentView!=='diagram'||activeModule!==target.id)openSheet(target.id);if(window.WIUBridge?.prepareSave()===false)return;const id={png:'pngBtn',pdf:'pdfBtn',svg:'svgBtn'}[b.dataset.format];if(id)document.getElementById(id)?.click();},
    'history-open':()=>window.WIUProjectHost?.openHistory?.(),
    'project-name':()=>focusHeaderName('top'),
    'stage-design':()=>lastDesignView==='diagram'&&(lastDesignModule==='top'||project.modules.some(m=>m.id===lastDesignModule))?openSheet(lastDesignModule):go(lastDesignTab),
    'diagram-visio':()=>{if(window.WIUBridge?.prepareSave()===false)return;document.getElementById('vbsBtn').click();},
     'graph-view':b=>{graphArtwork=b.dataset.mode==='artwork';render();},
    'graph-crossing-review':()=>showGraphCrossingReview(),
    'graph-jump':b=>jumpGraphIssue(Number(b.dataset.graphX),Number(b.dataset.graphY)),
    'graph-table':b=>{sketchTable?.only(false);return openGraphTable(b?.dataset);},
    'instance-shape':b=>changeInstanceLayout(b.dataset.id,{shape:b.dataset.shape}),
    'instance-bottom':b=>{const scene=window.WIUTopScene.create(project),others=scene.placed.filter(x=>x.instance.id!==b.dataset.id);graphNeedsPrepare=false;commit(()=>{project.workbook.graphPositions||={};project.workbook.graphPositions[b.dataset.id]={x:Math.min(800,...others.map(x=>x.x)),y:Math.max(130,...others.map(x=>x.y+x.height))+180};delete project.workbook.graphAutoR99;},'已放到底部；可復原。',{scope:'top',label:'長條放到底部'});},
    'instance-compact':b=>changeInstanceLayout(b.dataset.id,{compact:!window.WIUInstanceLayout.settings(project,b.dataset.id).compact,expanded:[]}),
    'graph-background-toggle':()=>{if(graphJob?.status==='running')pauseGraph();else graphJob=null;render();},
    'graph-drawing-cancel':()=>{drawingRunner.cancel();dialog.close();},
    'bar-group-toggle':b=>{const layout=window.WIUInstanceLayout.settings(project,b.dataset.id),scene=window.WIUTopScene.create(project),block=scene.placed.find(x=>x.instance.id===b.dataset.id),set=new Set(layout.compact?layout.expanded||[]:block.barGroups.map(g=>g.key));set.has(b.dataset.group)?set.delete(b.dataset.group):set.add(b.dataset.group);changeInstanceLayout(b.dataset.id,{compact:true,expanded:[...set]});},
    'bar-pin-side':b=>{const e=window.WIUGraphWiring.endpoints(project).find(e=>e.key===b.dataset.id);if(!e?.port)return;const cfg=window.WIUInstanceLayout.settings(project,e.instance);changeInstanceLayout(e.instance,{pinSides:{...cfg.pinSides,[e.port.id]:b.dataset.side}});},
    'graph-select-instance':b=>selectGraphInstance(b.dataset.id),
    'graph-lock-current':toggleLayoutLock,
    'graph-locate-instance':b=>currentView==='assembly'&&tab==='groupGraph'&&rail.contains(b)?groupUI.locateInstance(b.dataset.id):locateGraphInstance(b.dataset.id),
    'graph-group-ports':showGroupPorts,
    'graph-group-batch':()=>{const keys=window.WIUWorkflowR118.groupPinKeys(project,window.WIUTopScene.create(project),[...graphGroupFocus]);if(!keys.length){toast('此分組沒有可批次設定的方塊接腳。');return;}openGraphTable({});selected=new Set(keys);render();toast('已帶入 '+keys.length+' 個組內接腳；請選接線、常數或刻意不接。');},
    'pin-quick-constant':b=>{const row=A.pinRows(project).find(r=>r.key===b.dataset.id);if(!row||row.port.direction==='output')return;const width=C.parseRange(effectiveRange(row),{}).width,value=b.dataset.value==='1'?'1':'0',expr=width+"'d"+value;changePlan('確認接到固定值',[{instance:row.instance,port:row.port.name,expr}]);},
    'interface-impact':()=>{const x=lastInterfaceImpact;if(!x)return;openDialog('共用介面修改影響',interfaceImpactBody(x)+'<button data-action="review">檢查受影響接線</button>');},
    'graph-start-at-pin':b=>{const key=b.dataset.id;if(!window.WIUGraphWiring.endpoints(project).some(e=>e.key===key))return;clearGraphNetFocus();graphQuickConnect=!graphConnectMode;graphConnectMode=true;graphStart=key;refreshGraphConnection();},
    'graph-instance-params':()=>{const id=$('#r95-instance-select',shell)?.value||project.instances[0]?.id;if(id)instanceForm(id);},
    'graph-arrange':()=>previewGraphLayout('arrange'),
    'graph-groups':()=>{graphGroupPanel=!graphGroupPanel;render();},
    'graph-route':()=>commit(()=>{project.workbook.topStyle={...window.WIUDiagramStyle.settings(project),route:window.WIUDiagramStyle.settings(project).route==='curve'?'orthogonal':'curve'};}),
    'graph-repair-jumps':()=>repairGraphJumps(),'graph-repair-fine':()=>previewGraphLayout('fine'),
    'graph-optimize':optimizeGraphRoutes,
    'graph-wire-edit':()=>commit(()=>{const st=window.WIUDiagramStyle.settings(project);project.workbook.topStyle={...st,editWireRoutes:!st.editWireRoutes};}),
    'graph-labels':()=>commit(()=>{const st=window.WIUDiagramStyle.settings(project);project.workbook.topStyle={...st,showWireNames:!st.showWireNames};}),
    'graph-monochrome':()=>commit(()=>{project.workbook.topStyle={...window.WIUDiagramStyle.settings(project),monochrome:!window.WIUDiagramStyle.settings(project).monochrome};}),
    'graph-colors-reset':()=>commit(()=>{project.workbook.topStyle={...window.WIUDiagramStyle.settings(project),colors:{}};}),
    'graph-fullscreen':async button=>{
      if(button.dataset.fullscreenExit!==undefined){
        if(document.fullscreenElement)await document.exitFullscreen();
        if(graphFocus)railOpen=focusRail;
        graphFocus=false;document.body.classList.remove('r82-fullscreen');render();return;
      }
      return presentDrawing();
    },
    'graph-focus':()=>{graphFocus=!graphFocus;if(graphFocus){focusRail=railOpen;railOpen=false;}else railOpen=focusRail;render();},
    'canvas-guide':()=>openDialog('從畫布完成設計',document.getElementById('r81-guide')?.innerHTML||'<p>點兩端接線；再點起點或 Esc 取消。滾輪縮放，Space＋拖曳平移，F 符合畫面。<\/p>'),
    'graph-visio-routed':()=>downloadVisioWithGates('native-routed'),
    'graph-visio-routed-legacy':()=>downloadVisioWithGates('native-routed-legacy'),
    'graph-visio-native':()=>downloadVisioWithGates('native'),
    'graph-visio':()=>downloadVisioWithGates('fixed'),
    'graph-zoom':b=>setGraphZoom(b.dataset.zoom),'graph-add':()=>hRoot?actions['h-add']():openDialog('放入方塊','<p>選擇一個模組。加入後會留在接線圖。<\/p>'+project.modules.map(m=>'<button data-action="flow-instances" data-id="'+esc(m.name)+'">＋ '+esc(m.name)+' · '+m.ports.length+' pins<\/button>').join('')+'<hr><button data-action="wb-add">建立子模組<\/button><button data-action="import-rtl">匯入 RTL<\/button>'),
    'diagram-settings':moduleParameters,
    'module-info':()=>{const m=W.moduleOf(project,activeModule),top=activeModule==='top',count=project.instances.filter(i=>i.module===m.name).length,source=m.sourceFilename||m.filename||'',index=sourceFiles().findIndex(f=>f.path===source);
      openDialog(m.name+' · 模組設定','<p>'+(top?'Top 對外介面':m.interfaceOnly?'模組定義 · 介面骨架':'模組定義 · 已匯入 RTL')+'</p><div class="r120-module-settings"><section><h3>模組預設</h3><button data-action="r121-rename" '+(W.editCapabilities(project,activeModule).renameReason?'title="'+esc(W.editCapabilities(project,activeModule).renameReason)+'"':'')+'>修改模組名稱</button><p>編輯這份定義，會影響所有使用它的方塊。</p><button data-action="diagram-settings">'+(top?'Top 參數與位寬':'模組預設參數')+'</button></section>'+(!top?'<section><h3>RTL 來源</h3><p>'+esc(source||'尚未匯入正式 RTL')+'</p>'+(index>=0?'<button data-action="source-preview" data-id="'+index+'">查看來源</button>':'')+'<button data-action="module-update-rtl" data-id="'+esc(m.name)+'">'+(m.interfaceOnly?'匯入正式 RTL':'更新 RTL')+'</button></section><section><h3>Top 方塊 · '+count+' 顆</h3><p>每顆方塊的名稱與參數覆寫，請選取 Top 圖上的 Block 後編輯。</p><button data-action="quick-instance" data-id="'+esc(m.name)+'">＋ 加入 Top 方塊</button><button data-action="module-usage" data-id="'+esc(m.id)+'">查看使用情況</button></section>':'')+'</div>');},
    'r122-review':()=>openDialog('公開版說明',window.WIUReleaseReview.html),
    'help-menu':()=>lesson169.help(),
    'guide-next':b=>{commit(()=>{project=window.WIUFocusGuide.advance(project,b.dataset.id);tab='lesson';});focusStep();},
    'guide-back':()=>{commit(()=>{project=window.WIUFocusGuide.back(project);tab='lesson';});focusStep();},
    'guide-download':guideDownload,
    'tool-directory':()=>{openDialog('找功能',E.tools({sheet:currentView==='diagram',multi:tab!=='pairGraph'&&hasRepeatedModules(),nested:!!hRoot}));$('#fg-tool-search',dialog)?.focus();},
    'diagram-open':()=>showSheetTool('sheet-diagram'),
    'top-sheet':()=>openSheet('top'),
    'sheet-align':()=>showSheetTool('sheet-align'),'sheet-table':()=>showSheetTool('sheet-table'),
    'sheet-split':()=>showSheetTool('sheet-split'),'sheet-groups':()=>showSheetTool('sheet-groups'),
    'sheet-rtl':()=>showSheetTool('sheet-rtl'),
    'rtl-preview-toggle':()=>{rtlOpen=!rtlOpen;render();const handle=$('.fg-rtl-handle',shell);handle?.focus({preventScroll:true});},
    'rtl-preview-copy':async()=>{const text=C.renderVerilog(project);try{await navigator.clipboard.writeText(text);toast('已複製目前 RTL 預覽。');}catch{const node=$('.fg-rtl-code',shell);if(node&&document.createRange){const range=document.createRange();range.selectNodeContents(node);const selected=window.getSelection();selected.removeAllRanges();selected.addRange(range);toast('已選取 RTL，請按 Ctrl+C 複製。');}else toast('請選取 RTL 預覽內容並複製。');}},
    'review-first-error':()=>{issueQueueIndex=0;locateQueuedIssue();},'issue-queue':()=>toggleIssueQueue(),'history-menu':openHistory,'history-undo':()=>{dialog.close();undo();},'history-redo':()=>{dialog.close();redo();},
    'orphan-remove':b=>confirmAction('移除失效的接腳接線','<p>只移除這一筆已不存在的接腳接線，線保留。若之後切回原組態，需要重新設定該接腳。<\/p>','移除接線',()=>commit(()=>{project.connections=project.connections.filter(c=>c.id!==b.dataset.id);project.orgEdited=true;})),
    'learning-start':()=>startLearning(false),'learning-legacy-start':()=>startLearning(true),'learning-next':learningNext,'learning-stop':endPractice,
    'ux-home':()=>go('home'),'ux-help':()=>go('help'),'ux-resume':()=>go(L.isLearning(project)?'lesson':priorWorkTab),
    'ux-new':startBlank,'blank-draft':startBlank,'recent-drafts':recentDrawings,
    'ux-free-edit':()=>{resetFilters();connectionView='table';go('graph');},
    'ux-lesson-task':b=>{lessonTask=b.dataset.id;commit(()=>{project.learningGuide={version:59,step:b.dataset.id};tab='lesson';});},
    'ux-connection-view':b=>{
      connectionView=b.dataset.kind==='table'?'table':'cards';
      if(connectionView==='cards'){
        const chosen=A.pinRows(project).find(r=>selected.has(r.key)&&(!instanceFilter||r.instance===instanceFilter)&&(!connectionScope||[connectionScope.left,connectionScope.right].includes(r.instance)));
        if(chosen){focusedPin=chosen.key;instanceFilter=chosen.instance;}
      }else if(!graphTableOrigin?.pinKey){instanceFilter='';}
      render();
    },
    'ux-pin':b=>{focusedPin=b.dataset.id;render();if(window.matchMedia?.('(max-width: 960px)').matches){const panel=$('.ux-pin-inspector',shell);panel?.scrollIntoView?.({block:'start',behavior:'smooth'});panel?.setAttribute('tabindex','-1');panel?.focus({preventScroll:true});}},
    'ux-unset':b=>{const r=A.pinRows(project).find(r=>r.key===b.dataset.id);if(r)changePlan('取消接腳設定',[{instance:r.instance,port:r.port.name,expr:null}]);},
    'ux-delivery':b=>{exportTab='verilog';go(b.dataset.kind==='company'?'bundle':'export');},
    'pin-connect':b=>connectionChooser(b.dataset.id),
    'connection-expression':b=>actions['connection-choice']({dataset:{id:b.dataset.id,kind:'advanced'}}),
    'connection-choice':b=>{const key=b.dataset.id,row=A.pinRows(project).find(r=>r.key===key),keys=new Set([key]);if(!row)return;if(b.dataset.kind==='expression'){candidateForm(key);return;}if(b.dataset.kind==='advanced')openDialog('接線式 · '+esc(row.instanceName+'.'+row.port.name),'<label>線或接線式<input id="r77-expression" list="r77-net-list" spellcheck="false" value="'+esc(row.expr||'')+'" placeholder="例如 payload[31:0] 或 {hi, lo}"><\/label><datalist id="r77-net-list">'+project.nets.map(n=>'<option value="'+esc(n.name)+'">'+esc(n.direction+' '+n.range)+'<\/option>').join('')+'<\/datalist><p>可直接輸入切片／拼接，不需使用連線表。套用前檢查方向、位寬與多重驅動。<\/p>','套用接線',()=>{const expr=$('#r77-expression',dialog).value.trim();if(!expr)throw Error('請輸入接線式；留空請用「刻意不接 NC」');const trial=connection.apply(project,[{key:row.key,portId:row.port.id,expr}]).project;const prior=new Set(C.validate(project).filter(i=>i.severity==='error').map(i=>JSON.stringify(i))),added=C.validate(trial).filter(i=>i.severity==='error'&&!prior.has(JSON.stringify(i)));if(added.length)throw Error(added.map(i=>i.message).join('；'));if(row.expr&&row.expr!==expr)changePlan('確認取代接線',[{instance:row.instance,port:row.port.name,expr}]);else{applyPins(trial,'套用接線');dialog.close();}});else if(b.dataset.kind==='peer')pairForm(key);else if(b.dataset.kind==='external')newNetForm(row.port.direction,keys);else if(b.dataset.kind==='internal')newNetForm('wire',keys);else if(b.dataset.kind==='constant')constantForm(keys);else changePlan('預覽刻意不接 NC',[{instance:row.instance,port:row.port.name,expr:''}]);},
    workflow:b=>{if(b.dataset.stage==='0'){if(!project.modules.length){tab='start';render();}else{tab='connections';resetFilters();render();$('.a-sidebar',shell)?.scrollTo?.(0,0);}}else{tab=b.dataset.stage==='1'?'connections':'export';render();}},
    'clear-filters':()=>{if(graphTableOrigin)delete graphTableOrigin.pinKey;connectionScope=null;filter='';instanceFilter='';onlyUnbound=false;render();},
    'clear-connection-scope':()=>{connectionScope=null;render();},
    'clear-pin-scope':()=>{if(graphTableOrigin)delete graphTableOrigin.pinKey;filter='';render();},
    'clear-selection':()=>{selected.clear();pinAnchor=null;updateConnectionSelection();},
    'next-pending':()=>{const rows=A.pinRows(project),current=rows.findIndex(r=>r.key===focusedPin),candidates=rows.slice(current+1).concat(rows.slice(0,current+1)),row=candidates.find(r=>r.expr==null);if(!row){toast('沒有未設定的接腳。可以前往「檢查設計」。');return;}resetFilters();focusedPin=row.key;instanceFilter=row.instance;tab='connections';render();if(connectionView==='table')connectionChooser(row.key);else $('.ux-pin-inspector',shell)?.scrollIntoView?.({block:'nearest'});},
    undo,redo,readme,manual:readme,save:saveProject,load:()=>pick('project'),review:()=>go('check'),
    new:()=>confirmAction('建立新組裝','<p>清空目前組裝。尚未下載的修改可先按關閉並儲存；清空後也能復原。<\/p>','建立新專案',()=>commit(()=>{project=C.newProject();resetFilters();tab='groupGraph';activeModule='top';})),
    restore:()=>{const d=draft;if(!d)return;const p=W.normalize(d.project);if(L.isLearning(p)||p.flow?.tutorial){beginPractice(p,L.isLearning(p)?'lesson':'connections');}else{commit(()=>{project=p;draft=null;});restoreWorkspace(d.workspace||{tab:'graph'});}},
    'discard-draft':()=>{draft=null;render();},'import-rtl':()=>importDialog('rtl'),'import-org':()=>importDialog('org'),
    'graph-find':()=>window.WIUProjectHost.findInModule('find'),'graph-copy':()=>graphCommand('copy'),'graph-paste':()=>graphCommand('paste'),'graph-duplicate':()=>graphCommand('duplicate'),'graph-delete':()=>graphCommand('delete'),
    'instance-add':b=>instanceForm(null,b.dataset.id),'instance-edit':b=>instanceForm(b.dataset.id),
    'module-update-rtl':b=>importDialog('rtl',b.dataset.id),
    'module-usage':b=>{const m=W.moduleOf(project,b.dataset.id),used=project.instances.filter(i=>i.module===m.name);
      openDialog(m.name+' · Top 直接使用 '+used.length+' 顆',used.length?'<p>選擇要在 Top 接線圖定位的方塊。</p>'+used.map(i=>'<button class="a-card a-mono" data-action="graph-locate-instance" data-id="'+esc(i.id)+'">'+esc(i.name)+'</button>').join(''):'<p>Top 沒有直接放入這份模組定義。</p>');},
    'module-delete':b=>{const m=project.modules.find(x=>x.name===b.dataset.id);if(!m)return;
      window.WIUBridge?.finish();
      const before=JSON.stringify(project);let removal;try{removal=W.retireModule(project,m.id,{cascade:true});}catch(e){openDialog('無法移除 '+m.name,'<p>'+esc(e.message)+'</p>'+((project.instances.some(i=>i.module===m.name))?'<button data-action="module-usage" data-id="'+esc(m.id)+'">查看 Top 使用位置</button>':'<button data-action="import-rtl">更新 RTL 來源</button>'));return;}
      const effects=removal.changes.map(c=>'<li><code>'+esc(c.filename)+'</code> · '+(c.kept?'保留來源中的其他內容'+(c.siblings.length?'（'+esc(c.siblings.join('、'))+'）':''):'移出專案來源與編譯清單')+'</li>').join('');
      const removed=removal.removedInstances,bindings=removed.reduce((n,r)=>n+r.connections.length+r.disconnected.length,0);
      const impact='<p>將刪除 <strong>'+esc(m.name)+'</strong> 模組定義與介面圖'+(removed.length?'，以及 Top 中使用它的 '+removed.length+' 顆方塊和 '+bindings+' 筆相關接腳接線':'；目前 Top 沒有使用它')+'。</p>'+
        (removed.length?'<ul>'+removed.map(r=>'<li><code>'+esc(r.instance.name)+'</code></li>').join('')+'</ul>':'')+
        '<p>這是一筆操作：Undo 一次還原模組、方塊、接線與圖面位置；Redo 再次刪除。</p>';
      confirmAction('刪除模組 '+m.name+'？',impact+(effects?'<details><summary>RTL 來源變更</summary><ul>'+effects+'</ul></details>':''),removed.length?'刪除模組與 Top 接線':'刪除此模組',()=>{
        if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新確認刪除操作。');
        activeModule='top';lastDesignModule='top';lastDesignView='assembly';lastDesignTab='graph';tab='graph';view('assembly');
        finishGraphConnection();graphObject=null;graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();resetFilters();
        commit(()=>{project=removal.project;},'已刪除 '+m.name+(removed.length?' 及 '+removed.length+' 顆方塊與相關接線':'')+'；Ctrl+Z 復原。',{scope:'project',label:'刪除模組 '+m.name});
      });},
    'instance-filter':b=>{if(connectionView==='multi')connectionView='table';instanceFilter=b.dataset.id;tab='connections';render();},
    'instance-delete':b=>{
      const id=b.dataset.id,i=project.instances.find(item=>item.id===id);if(!i)return;
      const before=JSON.stringify(project),impact=A.removeInstance(A.clone(project),id);
      const other=project.instances.filter(item=>item.module===i.module&&item.id!==id).length;
      const peers=impact.disconnected.map(c=>(project.instances.find(item=>item.id===c.instance)?.name||c.instance)+'.'+c.port);
      const details='<p>將移除此方塊與 '+impact.connections.length+' 筆接腳接線。</p>'+
        (peers.length?'<p>另有 '+peers.length+' 筆接收端接線將因失去來源而清除，接腳回到待設定。</p><ul>'+peers.map(name=>'<li><code>'+esc(name)+'</code></li>').join('')+'</ul>':'')+
        (impact.nets.length?'<p>清除 '+impact.nets.length+' 條已無引用的自動產生內部線。</p>':'')+
        (impact.assigns.length?'<p>清除 '+impact.assigns.length+' 筆由接線圖產生的對外接線 assign。</p>':'')+
        '<p><code>'+esc(i.module)+'</code> 另外有 '+other+' 顆方塊。可按 Ctrl+Z 復原此次移除。</p>';
      confirmAction('從 Top 移除 '+i.name+'？',details,'從 Top 移除此顆',()=>{
        if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新確認移除操作。');
        commit(()=>removeGraphInstance(id),'已移除 '+i.name+' 與相關接線，可按 Ctrl+Z 復原。',{command:hRoot||project.hierarchy?null:drawingActions.remove});
      });
    },
    'module-view':b=>{const m=project.modules.find(m=>m.name===b.dataset.id);openDialog('Module / '+m.name,'<div class="a-tablebox"><table class="a-table"><thead><tr><th>PORT<\/th><th>方向<\/th><th>範圍<\/th><\/tr><\/thead><tbody>'+m.ports.map(p=>'<tr><td>'+esc(p.name)+'<\/td><td>'+esc(p.direction)+'<\/td><td>'+esc(p.range||'1 bit')+'<\/td><\/tr>').join('')+'<\/tbody><\/table><\/div>'+issueList(m.issues||[])+'<pre>'+esc(window.WIUBundle.moduleFile(project,m)?.text||'沒有已保存的 RTL 來源檔。')+'<\/pre>');},
    'net-add':b=>newNetForm(b.dataset.kind),'batch-net':()=>newNetForm('wire',selected),'pin-net':b=>newNetForm('wire',new Set([b.dataset.id])),
    'net-delete':b=>{const plan=A.planRemoveNets(project,[b.dataset.id]),before=JSON.stringify(project);if(plan.blockers.length)throw Error(plan.blockers.join('\n'));confirmAction('刪除宣告與相關設定？',removalBody(plan),'刪除並清理相關設定',()=>{if(JSON.stringify(project)!==before)throw Error('專案已變更，請重新預覽。');commit(()=>{if(project.hierarchy||hRoot)A.removeNets(project,plan.ids);else project=drawingActions.remove(project,{nets:plan.ids}).project;},undefined,{command:hRoot||project.hierarchy?null:drawingActions.remove,scope:'top',label:'刪除 '+plan.nets.length+' 個接腳及相關設定'});});},
    'repair-driver':b=>repairDriver(b.dataset),
    'net-inspect':b=>{const n=project.nets.find(n=>n.id===b.dataset.id),rows=A.pinRows(project).filter(r=>r.expr&&new RegExp('(^|[^A-Za-z0-9_$])'+n.name.replace(/[$]/g,'\\$&')+'([^A-Za-z0-9_$]|$)').test(r.expr));openDialog(n.name+' · 連線端點','<p><code>'+esc(n.direction+' '+n.range+' '+n.name)+'<\/code><\/p>'+issues().filter(i=>i.code==='MULTIPLE_DRIVERS'&&i.ref?.id===n.id).map(i=>window.WIUCheckDisplay.driverButtons(i,esc)).join('')+rows.map(r=>'<div class="a-card"><b>'+esc(r.instanceName+'.'+r.port.name)+'<\/b> '+badge(r.port.direction)+' → <code>'+esc(r.expr)+'<\/code><\/div>').join('')+'<p>Assign：'+esc(project.assigns.filter(a=>(a.target+' '+a.expr).includes(n.name)).map(a=>a.target+' = '+a.expr).join('; ')||'無')+'<\/p>');},
    'batch-expose':expose,'batch-slices':slicePlan,'batch-open':()=>changePlan('預覽刻意不接 NC',selectedRows().map(r=>({instance:r.instance,port:r.port.name,expr:''}))),
    'pin-open':b=>changePlan('預覽刻意不接 NC',selectedRows(new Set([b.dataset.id])).map(r=>({instance:r.instance,port:r.port.name,expr:''}))),
    'batch-unset':()=>changePlan('預覽取消設定',selectedRows().map(r=>({instance:r.instance,port:r.port.name,expr:null}))),
    'batch-tie':()=>constantForm(),
    suggest:()=>flowUI.actions['flow-auto'](),
    'assign-add':()=>commit(()=>{project.assigns.push({id:uid(),target:'',expr:''});project.orgEdited=true;}),
    'assign-delete':b=>commit(()=>{project.assigns=project.assigns.filter(a=>a.id!==b.dataset.id);project.orgEdited=true;}),
    'diagram-import':()=>openSheet('top'),'diagram-export':()=>openSheet('top'),
    'export-mode':b=>{if(b.dataset.kind==='defines'){go('defines');return;}exportTab=b.dataset.kind==='org'?'org':'verilog';render();const preview=$('.a-code-preview',shell);if(preview)preview.open=true;},
    'download-output':b=>{const target=b?.dataset.kind||exportTab;if(target==='defines'){defineUI.actions['defines-download']();downloadState.defines=JSON.stringify(project);render();return;}const t=target==='verilog'?K.verilog(project):K.org(project);download(filename()+(target==='verilog'?'.v':'.v.org'),t);downloadState[target]=JSON.stringify(project);render();toast('已送出下載。請一併保存 .wiu.json，方便下次繼續編輯。');},
    'first-error':()=>{const issue=issues(exportTab).find(i=>i.severity==='error');if(issue?.ref)actions['issue-locate']({dataset:{ref:JSON.stringify(issue.ref)}});},
    'download-raw':()=>confirmAction('匯出含進階原文的 org','<p>此檔案可能包含 WIU 未解析的 empty、C code、條件或其他語法，無法保證與直接 Verilog 相同。請在Linux 環境檢查 gen_top 日誌與產出的 RTL。<\/p>','下載未驗證候選檔',()=>download(filename()+'.candidate.v.org',K.org(project,{allowRaw:true}))),
    'copy-output':async()=>{const t=exportPreview(exportTab);try{await navigator.clipboard.writeText(t);toast('已複製預覽。');}catch{const range=document.createRange();range.selectNodeContents($('.a-code',shell));const s=window.getSelection();s.removeAllRanges();s.addRange(range);toast('已選取預覽，請按 Ctrl+C 複製。');}},
    'original-org':()=>download(filename()+'.original.v.org',project.originalOrg),
    'issue-locate':b=>{connectionScope=null;if(graphTableOrigin)delete graphTableOrigin.pinKey;if(b.dataset.issueKey)issueQueueKey=b.dataset.issueKey;issueQueueOpen=true;const ref=JSON.parse(b.dataset.ref);let selector='';if(ref.type==='defines'){tab='defines';}else if(ref.type==='net'){const n=project.nets.find(n=>n.id===ref.id);tab=n?.direction==='wire'?'nets':'ports';selector='[data-net="'+CSS.escape(ref.id)+'"]'+(ref.field?'[data-field="'+CSS.escape(ref.field)+'"]':'');}else if(ref.type==='connection'){connectionView='table';const c=project.connections.find(c=>c.id===ref.id);tab='connections';filter='';onlyUnbound=false;instanceFilter=c?.instance||'';goToConnection=c?c.instance+'::'+c.port:'';selector=c?'[data-connection="'+CSS.escape(c.instance+'::'+c.port)+'"]':'';}else if(ref.type==='instance'){connectionView='table';tab='connections';filter='';onlyUnbound=false;instanceFilter=ref.id;const row=A.pinRows(project).find(r=>r.instance===ref.id&&(ref.port?r.port.name===ref.port:r.expr==null));if(row)goToConnection=row.key;if(row)selector='[data-connection="'+CSS.escape(row.key)+'"]';}else if(ref.type==='assign'){tab='assigns';selector='[data-assign="'+CSS.escape(ref.id)+'"]';}else if(ref.type==='top'){actions['project-name']();return;}else if(ref.type==='module'){const m=project.modules.find(m=>m.name===ref.id||m.id===ref.id);if(m){actions['module-view']({dataset:{id:m.name}});refreshIssueQueue();return;}}else{tab='advanced';selector=ref.type==='prelude'?'#a-prelude':'#a-advanced';}dialog.close();view('assembly');render();toggleIssueQueue(false);if(ref.type==='connection'||ref.type==='instance'&&selector)return;const el=selector?$(selector,selector==='#a-top-name'?switchbar:shell):$('.a-panel',shell);if(el){el.classList.add('r68-located');el.setAttribute('aria-invalid','true');el.scrollIntoView({block:'center'});el.focus();}}
  };
  defineUI=window.WIUDefinePanel({showFiles:(...args)=>flowUI.showFiles(...args),getProject:()=>project,setProject:p=>{project=p;selected.clear();tab='defines';},commit,openDialog,download,esc,toast,dialog,pick,show:()=>{dialog.close();view('assembly');tab='defines';render();}});
  flowUI=window.WIUWorkflowPanel?.({getActiveChild:()=>activeModule,getSiteIssues:()=>issues(),isPractice:()=>sessionKind==="practice",locateInstance:locateGraphInstance,startPractice:beginPractice,getProject:()=>project,setProject:(p,next)=>{project=p;selected.clear();resetFilters();tab=tab==='graph'&&next==='connections'?'graph':next||'connections';view('assembly');},commit,openDialog,download,esc,toast,dialog,pick,show:next=>{if(next==='bundle')return go(next);dialog.close();view('assembly');tab=next;render();}});
  Object.assign(actions,defineUI.actions,flowUI?.actions||{});
  actions['quick-instance']=b=>tab==='groupGraph'&&currentView==='assembly'&&!project.hierarchy&&!hRoot?placeFromRail(b.dataset.id):flowUI.actions['quick-instance'](b);
  Object.assign(actions,{
    'wb-practice-demo':()=>practiceStep(true),'wb-practice-check':()=>practiceStep(false),'wb-coach-toggle':()=>{practiceCoachExpanded=!practiceCoachExpanded;renderPracticeCoach();},
    'pair-view':b=>{
      if(currentView==='assembly'&&tab==='pairGraph'&&!b?.dataset?.id)return;
      if(!b?.dataset?.id&&followSelectedNet('pair'))return;
      if(!b?.dataset?.id&&tab==='groupGraph'&&followMember(groupUI.member(),'pair'))return;
      if(!b?.dataset?.id&&tab==='connections'&&connectionScope?.keys?.length===2){
        const [u,v]=connectionScope.keys.map(k=>netReview().byKey.get(k));
        if(u&&v&&followMember({from:u,to:v,net:connectionScope.net},'pair'))return;
      }
      if(!b?.dataset?.id&&tab==='groupGraph'&&groupUI.selectedInstance()){pairUI.focusInstance(groupUI.selectedInstance());activeModule='top';go('pairGraph');return;}
      const id=b?.dataset?.id||(tab==='graph'&&graphObject?.kind==='instance'&&graphObject.projectId===project.workbook.projectId?graphObject.id:null);
      activeModule='top';if(id)pairUI.focusInstance(id);else if(connectionScope){const pair=pairUI.scope();if(pair.left!==connectionScope.left||pair.right!==connectionScope.right)pairUI.focusInstance(connectionScope.left,connectionScope.right);}
      go('pairGraph');
    },
    'guide-rtl':practicePreview,'guide-own':practiceImport,
    'first-wire':()=>beginPractice(window.WIUFirstWire.project(),'pairGraph'),
    'workspace-present':()=>presentDrawing(),
    'workspace-focus':()=>setViewFocus(true),
    'graph-tool':b=>graphCommand(b.dataset.command),
    'graph-replace':()=>openGraphFind('replace'),
    'review-queue':()=>whole().hierarchy?hReview():toggleIssueQueue(),
    'system-view':()=>{activeModule='top';go('system');},
    'system-example':()=>{beginPractice(window.WIUSystemDemo.create(),'system');graphConnectMode=false;},
    'rtl-example':()=>{const sample=window.WIUSystemDemo.nested();beginPractice(sample,'system');systems.restore({page:'rtl'});graphConnectMode=false;render();},
    'group-view':()=>{activeModule='top';go('groupGraph');},
    'group-select-all':()=>groupUI.selectAll(true),
    'group-select-none':()=>groupUI.selectAll(false),
    'group-svg':()=>groupUI.exportPicture('svg'),
    'group-png':()=>groupUI.exportPicture('png'),
    'wb-graph':()=>{window.WIUBridge?.finish();activeModule='top';go('graph');},
    'wb-open':b=>openSheet(b.dataset.id), 'wb-add':newSheet,
    'wb-start-design':()=>{activeModule='top';go('groupGraph');},
    'pin-reason':b=>{
      const row=netReview().byKey.get(b.dataset.id),problem=row&&pinProblem(row);
      if(!problem)return;
      issueQueueKey=HF.issueKey(problem);toggleIssueQueue(true);
      const active=issueQueue.querySelector('[aria-current=true]');
      if(active){const parent=active.closest('details');if(parent)parent.open=true;active.scrollIntoView({block:'nearest'});}
    },'nic-example':nicExample,'wb-practice-intro':practiceIntro,'wb-practice-exit':endPractice,
    'wb-practice-save':()=>{if(hPending||!finishEdit())return;const p=W.asUser(whole());download(window.WIUArchitectureActions.filename(p)+'.wiu.json',asciiJson(W.envelope(p,{...workspace(),tab:p.hierarchy?tab:tab==='system'?'system':'graph',view:'assembly'},'user')),'application/json');toast('已另存為可自由編輯的專案；原本工作保持不變。');},
    'wb-recovered':b=>recoveredSheet(b.dataset.id),
    'discard-recovered':b=>{const entry=project.workbook.recovered.find(x=>x.id===b.dataset.id);if(!entry)return;
      confirmAction('捨棄舊版保留圖面？','<p>只移除「'+esc(entry.label)+'」這份尚未加入模組的保留圖面，可復原。</p>','捨棄圖面',()=>commit(()=>{project.workbook.recovered=project.workbook.recovered.filter(x=>x.id!==entry.id);},'已捨棄保留圖面，可復原。'));},
    'wb-child-rtl':downloadChildSource,
    'graph-port-step':b=>graphPortStep(b.dataset.id,b.dataset.step),'graph-disconnect':b=>{const row=A.pinRows(project).find(r=>r.key===b.dataset.id);if(row){finishGraphConnection();applyPins(connection.apply(project,[{key:row.key,expr:null}]).project,'取消接線','已取消接線；Ctrl+Z 復原');}},'wb-pin':(b,e)=>graphPin(b.dataset.id,e,b.hasAttribute('data-graph-wire-pad')),'wb-pin-cancel':()=>{finishGraphConnection();refreshGraphConnection();},'graph-connect-mode':()=>{graphConnectMode=!graphConnectMode;graphQuickConnect=false;graphStart='';clearGraphNetFocus();refreshGraphConnection();},
    'wb-tour':showTour,'wb-tour-prev':()=>{tourStep=Math.max(0,tourStep-1);showTour();},
    'wb-tour-next':()=>{if(tourStep===tourStops.length-1)closeTour();else{tourStep++;showTour();}},'wb-tour-close':closeTour,
    'flow-module-interface':newSheet,
    'flow-tutorial-stop':endPractice,
    'example-info':exampleInfo,
    demo:startExample,
    'module-view':b=>openSheet(project.modules.find(m=>m.name===b.dataset.id).id)
  });
  for(const element of [rail,diagramBar,coach,practiceCoach,exampleStrip])element.addEventListener('click',e=>safe(()=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tab){go(b.dataset.tab);return;}if(b.dataset.action&&actions[b.dataset.action])return actions[b.dataset.action](b);}));
  window.WIUProjectHost={snapshot:workbookSnapshot,read:raw=>W.read(raw),load:previewWorkbook,loadLegacy:readLegacyDiagram,
    save:saveProject,historyState,saveState,openHistory,toggleIssueQueue,issueCount:()=>orderedIssues().length,
    findInModule:mode=>{
      if(!finishEdit())return false;
      if(mode==='find'&&!dialog.open&&!window.WIUManualOpen&&currentView==='assembly'&&tab==='connections'&&$('.pt-search',shell)){
        const input=$('.pt-search',shell);input.focus();input.select();return true;
      }
      if(dialog.open||window.WIUManualOpen){toast('請先關閉目前視窗，再尋找／取代模組訊號。');return false;}if(currentView==='diagram')return window.WIUFindReplace?.open(mode);
      if(tab==='graph')return openGraphFind(mode);
      if(tab==='pairGraph')return pairUI.find();
      if(tab==='groupGraph'&&mode==='find')return groupUI.find();
      if(tab==='groupGraph'){const filter=$('.r141-filter',shell);if(filter)filter.open=true;}
      const input=$(tab==='connections'?'#a-filter':tab==='groupGraph'?'[data-arch-search]':'input[type="search"]',shell);
      if(input){input.focus();input.select();return true;}
      toast('此檢視沒有可搜尋的資料');return false;},
    presentDrawing,
    isDiagramActive:()=>currentView==='diagram'&&!diagramGuard,
    portNotice:toast,openModuleByName:name=>{const m=project.modules.find(m=>m.name===name);openSheet(name===project.top?'top':m?.id||'top');},parameterSettings:moduleParameters,
    portWidthContext:()=>({parameters:W.moduleOf(project,activeModule).parameters||[],top:activeModule==='top'}),
    portWidthClipboard:items=>window.WIUPortWidths.clipboardParameters(items,W.moduleOf(project,activeModule).parameters||[],project),
    portPastePlan:(items,snapshot)=>window.WIUPortWidths.pasteParameterPlan(items,snapshot,W.moduleOf(project,activeModule).parameters||[],project,W.moduleOf(project,activeModule).ports.map(p=>p.name).concat(activeModule==='top'?project.nets.map(n=>n.name):[])),
    reviewPortPaste:(plan,origin,apply)=>{
      const scope=activeModule,projectId=project.workbook.projectId;
      const body='<p>來源 '+esc(origin?.moduleName||origin?.module||'剪貼簿')+' → '+esc(W.moduleOf(project,activeModule).name)+'。同名 parameter 屬於不同模組，請選擇本次貼上的含義。<\/p><table><thead><tr><th>參數<\/th><th>來源宣告<\/th><th>目的宣告<\/th><th>獨立複製後<\/th><\/tr><\/thead><tbody>'+plan.rows.map(r=>'<tr><td>'+esc(r.name)+'<\/td><td class="'+(r.source===undefined?'r73-error':'')+'">'+esc(r.source??'未宣告／未知')+'<\/td><td class="'+(r.destination===undefined||r.destination!==r.source?'r73-error':'')+'">'+esc(r.destination??'未宣告')+'<\/td><td>'+esc(plan.mapping[r.name]||'無來源宣告')+'<\/td><\/tr>').join('')+'<\/tbody><\/table><label>貼上方式<select id="r73-param-paste"><option value="">請選擇…<\/option><option value="source" '+(plan.sourceErrors.length?'disabled':'')+'>獨立複製來源參數；同名自動編號<\/option><option value="destination" '+(plan.destinationErrors.length?'disabled':'')+'>明確改用目的模組參數（位寬可能改變）<\/option><\/select><\/label><p class="r73-error">'+esc(plan.sourceErrors.length?'無法複製來源：'+plan.sourceErrors.join('；'):'')+'<\/p><p class="r73-error">'+esc(plan.destinationErrors.length?'無法沿用目的：'+plan.destinationErrors.join('；'):'')+'<\/p><p>獨立複製會一起改寫位寬與參數依賴；來源模組不變。取消不會新增接腳。<\/p>';
      openDialog('跨模組貼上 · 確認參數',body,'貼上',()=>{const mode=$('#r73-param-paste',dialog).value;if(!mode)throw Error('請選擇參數來源。');if(activeModule!==scope||project.workbook.projectId!==projectId)throw Error('模組已切換，請重新貼上。');dialog.close();apply(mode);});
      const button=$('[data-dialog="apply"]',dialog);button.disabled=true;button.title='請先選擇參數來源';$('#r73-param-paste',dialog).addEventListener('change',e=>{button.disabled=!e.target.value;button.title=e.target.value?'':'請先選擇參數來源';});
    },
    portWidthPlan:(value,values)=>window.WIUPortWidths.planWidth(value,W.moduleOf(project,activeModule).parameters||[],project,values,[...W.moduleOf(project,activeModule).ports.map(p=>p.name),...(activeModule==='top'?project.nets.filter(n=>n.direction==='wire').map(n=>n.name):[])]),
    widthInfo:range=>window.WIUPortWidths.width(range,W.moduleOf(project,activeModule).parameters||[],project),
    portEditContext:()=>{const m=W.moduleOf(project,activeModule),edit=W.portEditStatus(project,m);return {project:project.workbook.projectId,module:activeModule,reserved:[...edit.reserved,...[...(m.parameters||[]).map(x=>x.name),...(activeModule==='top'?[...project.nets.filter(n=>n.direction==='wire').map(n=>n.name),...project.instances.map(i=>i.name)]:[])]],reason:edit.reason,note:edit.note||''};},
    pastePortText:()=>openDialog('貼上接腳名稱','<p>本次新增到'+(window.WIUPortEditing.targetSide()==='right'?'右側，純名稱預設 output':'左側，純名稱預設 input')+' / 1 bit。<\/p><p>每行一個名稱，也可貼上 Tab 分隔的「名稱、位寬、方向、分組、備註」。同名會自動加上 _2、_3；套用後可一次復原。<\/p><label>接腳清單<textarea id="r70-port-list" rows="8" spellcheck="false" placeholder="req\nack\nvalid"><\/textarea><\/label>','新增接腳',()=>{if(!$('#r70-port-list',dialog).value.trim())throw Error('請貼上至少一個接腳名稱。');if(window.WIUPortEditing.pasteText($('#r70-port-list',dialog).value))dialog.close();}),
    sheetIdentity:()=>({project:project.workbook.projectId,module:activeModule}),
    draftModuleName:id=>id==='top'?project.top:project.modules.find(m=>m.id===id)?.name,
    moduleNameError:value=>UX.nameError(project,activeModule,value),
    renameModule(value){
      if(currentView!=='diagram')throw Error('圖面已切換, 請回到原模組再改名。');
      commitModuleName(activeModule,value);
      // Release the committed title before repaint. The shared draft keeper
      // would otherwise refocus its replacement and enlarge the canvas again.
      if(document.activeElement?.matches('[data-inline-module]'))document.activeElement.blur();
      window.WIUBridge?.returnEditView?.();
      finishNameRender();
    },
    requestConditionEdit(){const reason=W.editCapabilities(project,activeModule).conditionReason,m=W.moduleOf(project,activeModule);openDialog('條件編輯尚未套用','<p>'+esc(reason)+'</p>'+(activeModule!=='top'?'<button data-action="module-update-rtl" data-id="'+esc(m.name)+'">更新 RTL</button>':'<button data-action="import-rtl">匯入 RTL</button>')+'<button data-tab="defines">查看 Defines 組態</button>');return false;},
    reportRejected:message=>toast(message),
    alignSignals(side,mode){
      if(currentView!=='diagram'||diagramGuard||bulkPending)return;
      window.WIUBridge.finish();
      if((window.WIUBridge.signalAlignment()[side]||'top')===mode)return;
      const id=activeModule,where=side==='left'?'左側':'右側';
      const label=W.moduleOf(project,id).name+' '+where+'訊號'+({top:'靠上',center:'置中',bottom:'靠下'})[mode];
      safe(()=>{
        commit(()=>W.setSignalAlignment(project,id,side,mode),'',{scope:id,label,presentationOnly:true});
        refreshSheet();
      });
    },
    diagramChanged,undo,redo,canUndo:()=>historyCan(past),canRedo:()=>historyCan(future),
    markSaved:()=>{saved=JSON.stringify(whole());renderWorkbook();},
    newModule:newSheet,importRtl:()=>importDialog('rtl'),open:()=>pick('project'),
    config:()=>project.defineConfig,
    carrierName:raw=>{const r=W.read(raw);return (r.origin==='practice'?'practice-':'')+W.moduleOf(r.project,r.workspace.activeModule||'top').name;}
  };

  /* R85_MANUAL_WIRE_BENDS: visual-only route state follows project JSON and Visio scene. */
  let wireDrag=null;
  shell.addEventListener('pointerdown',e=>{const hit=e.target.closest('[data-wire-route]');if(!hit||e.button!==0)return;
    const canvas=hit.closest('.wb-canvas'),zoom=Number(canvas?.style.zoom)||1;
    wireDrag={key:hit.dataset.wireRoute,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,x:parseFloat(hit.style.left)+8,y:parseFloat(hit.style.top)+8,zoom,moved:false};
    e.preventDefault();hit.focus();shell.setPointerCapture(e.pointerId);
  });
  shell.addEventListener('pointermove',e=>{const d=wireDrag;if(!d||d.pointer!==e.pointerId)return;
    const x=d.x+(e.clientX-d.startX)/d.zoom,y=d.y+(e.clientY-d.startY)/d.zoom;
    if(!d.moved&&Math.hypot(x-d.x,y-d.y)<3)return;d.moved=true;
    const hit=[...shell.querySelectorAll('[data-wire-route]')].find(n=>n.dataset.wireRoute===d.key);
    if(hit){hit.style.left=(x-8)+'px';hit.style.top=(y-8)+'px';hit.classList.add('r85-bend-dragging');}
  });
  function finishWireDrag(cancel=false){const d=wireDrag;if(!d)return;wireDrag=null;
    try{shell.releasePointerCapture(d.pointer);}catch{}
    if(d.moved&&!cancel){const pt={x:Math.round((d.x)/4)*4,y:Math.round((d.y)/4)*4};
      // Use final pointer move position in canvas coordinates.
      const hit=[...shell.querySelectorAll('[data-wire-route]')].find(n=>n.dataset.wireRoute===d.key);
      if(hit){pt.x=Math.round((parseFloat(hit.style.left)+8)/4)*4;pt.y=Math.round((parseFloat(hit.style.top)+8)/4)*4;}
      commit(()=>{project.workbook.wireRoutes||={};project.workbook.wireRoutes[d.key]=pt;});
      const actual=window.WIUTopScene.create(project).edges.find(e=>e.routeKey===d.key);
      if(actual&&!actual.manual)toast('此轉折點撞到 block，已保留設定並暫時使用自動路由；將控制點拉至空曠位置再調整。');
    }else if(d.moved||cancel)render();
  }
  shell.addEventListener('pointerup',()=>finishWireDrag());
  shell.addEventListener('pointercancel',()=>finishWireDrag(true));
  shell.addEventListener('lostpointercapture',()=>finishWireDrag(true));
  shell.addEventListener('keydown',e=>{const h=e.target.closest('[data-wire-route]');if(!h||!e.key.startsWith('Arrow'))return;
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;
    e.preventDefault();e.stopImmediatePropagation();const step=e.shiftKey?32:8,key=h.dataset.wireRoute,
      base=project.workbook?.wireRoutes?.[key]||{x:parseFloat(h.style.left)+8,y:parseFloat(h.style.top)+8};
    commit(()=>{project.workbook.wireRoutes||={};project.workbook.wireRoutes[key]={x:base.x+delta[0]*step,y:base.y+delta[1]*step};});
    [...shell.querySelectorAll('[data-wire-route]')].find(n=>n.dataset.wireRoute===key)?.focus({preventScroll:true});
  },true);
    // View navigation never commits a design edit or enters project undo history.
  let graphSpace=false,graphPanDrag=null,graphSuppressClick=false;
  const graphEditable=t=>{const el=t?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');return !!(el&&!el.readOnly&&!el.disabled);};
  const graphActive=()=>currentView==='assembly'&&tab==='graph'&&!dialog.open&&!window.WIUManualOpen;
  for(const eventName of ['copy','cut'])document.addEventListener(eventName,e=>{
    if(!graphActive()||graphEditable(e.target)||!e.clipboardData)return;
    if(eventName==='cut'&&graphObject?.kind!=='instance')return;
    safe(()=>{
      const payload=graphSignalPayload();if(!payload)return;
      e.clipboardData.setData('text/plain',payload.text);e.preventDefault();e.stopImmediatePropagation();
      toast('已複製 '+payload.count+' 個訊號。');
      if(eventName==='cut')actions['instance-delete']({dataset:{id:graphObject.id}});
    });
  });
  document.addEventListener('paste',e=>{
    if(e.target.matches?.('.r132-review-table input[data-connection]')&&e.clipboardData&&!dialog.open){
      const cells=e.clipboardData.getData('text/plain');
      if(/^\s*(?:[\w$]+\.[\w$]+|pin|接腳)\t/.test(cells)){
        e.preventDefault();
        if(!finishEdit())return;
        safe(()=>reviewPastedConnections(cells));return;
      }
    }
    if(!graphActive()||graphEditable(e.target)||!e.clipboardData)return;
    const text=e.clipboardData.getData('text/plain');
    safe(()=>{
      if(!window.SignalClipboard.decode(text))return;
      e.preventDefault();e.stopImmediatePropagation();pasteGraphText(text);
    });
  });
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    if(!graphActive()||graphEditable(e.target)||e.target.closest?.('#r111-find'))return;
    const mod=e.ctrlKey||e.metaKey,key=String(e.key).toLowerCase();
    const cmd=mod?({c:'copy',x:'cut',v:'paste',d:'duplicate'})[key]:e.key==='Delete'?'delete':e.key==='F2'?'edit':null;
    if(mod&&['c','x','v'].includes(key))return;
    if(cmd&&(graphObject?.kind==='instance'||cmd==='paste'||cmd==='delete'&&graphNetFocus.size===1)){e.preventDefault();e.stopImmediatePropagation();safe(()=>graphCommand(cmd));return;}
    if(e.key.startsWith('Arrow')&&e.target.closest?.('[data-graph-drag]'))return;
    if(e.code==='Space'&&e.target.closest?.('button,summary'))return;
    if(e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();graphSpace=true;$('.wb-canvas-scroll',shell)?.classList.add('pan-ready');return;}
    if(e.key==='Escape'&&graphPanDrag){e.preventDefault();e.stopImmediatePropagation();finishGraphPan(true);return;}
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    // WaveASecond-style panning is available throughout the Top workspace,
    // not only when the otherwise tiny blank SVG viewport owns focus.
    // W/Up: view upward; S/Down: downward; A/Left: left; D/Right: right.
    const code=e.key?.toLowerCase(),motion={arrowup:[0,1],w:[0,1],arrowdown:[0,-1],s:[0,-1],arrowleft:[1,0],a:[1,0],arrowright:[-1,0],d:[-1,0]}[code];
    if(motion){e.preventDefault();e.stopImmediatePropagation();const step=e.shiftKey?160:60;graphViewportAuto=false;graphPan.x+=motion[0]*step;graphPan.y+=motion[1]*step;applyGraphZoom();return;}
    if(['+','=','-','0','f','F'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();setGraphZoom(e.key==='f'||e.key==='F'?'fit':e.key==='0'?'1':e.key==='-'?'out':'in');}
  },true);
  window.addEventListener('keyup',e=>{if(e.code==='Space'){graphSpace=false;$('.wb-canvas-scroll',shell)?.classList.remove('pan-ready');}},true);
  window.addEventListener('blur',()=>{graphSpace=false;$('.wb-canvas-scroll',shell)?.classList.remove('pan-ready');finishGraphPan(true);});
  shell.addEventListener('wheel',e=>{
    if(!graphActive()||!e.target.closest('.wb-canvas-scroll')||graphEditable(e.target))return;
    e.preventDefault();const z=Number($('.wb-canvas',shell)?.style.zoom)||1;
    setGraphZoom(z*Math.exp(-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?600:1)*.00125),{x:e.clientX,y:e.clientY});
  },{passive:false});
  shell.addEventListener('pointerdown',e=>{
    const sc=e.target.closest('.wb-canvas-scroll');if(!graphActive()||!sc||graphEditable(e.target))return;
    const blank=!e.target.closest('.wb-block,.wb-top-rail,button,[data-top-drop-side],[data-wire-hit],[data-graph-group],[data-graph-group-select],[data-wire-name],[data-net-label]');
    if(e.button!==1&&!(e.button===0&&(graphSpace||blank)))return;
    e.preventDefault();e.stopImmediatePropagation();graphSuppressClick=false;
    graphPanDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,pan:{...graphPan},moved:false};
    sc.focus({preventScroll:true});sc.classList.add('is-panning');shell.setPointerCapture(e.pointerId);
  },true);
  shell.addEventListener('pointermove',e=>{
    const d=graphPanDrag;if(!d||e.pointerId!==d.pointer)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;graphViewportAuto=false;e.preventDefault();e.stopImmediatePropagation();graphPan={x:d.pan.x+dx,y:d.pan.y+dy};applyGraphZoom();
  },true);
  function finishGraphPan(cancel=false){const d=graphPanDrag;if(!d)return;graphPanDrag=null;graphSuppressClick=d.moved;if(cancel){graphPan=d.pan;applyGraphZoom();}$('.wb-canvas-scroll',shell)?.classList.remove('is-panning');try{shell.releasePointerCapture(d.pointer);}catch{}}
  shell.addEventListener('pointerup',e=>{if(!graphPanDrag)return;e.preventDefault();e.stopImmediatePropagation();finishGraphPan();},true);
  shell.addEventListener('pointercancel',()=>finishGraphPan(true),true);
  shell.addEventListener('lostpointercapture',()=>finishGraphPan(true),true);
  shell.addEventListener('click',e=>{if(graphSuppressClick||graphSpace){graphSuppressClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
  shell.addEventListener('auxclick',e=>{if(e.button===1&&e.target.closest('.wb-canvas-scroll'))e.preventDefault();});

  window.addEventListener('resize',()=>{if(graphActive())applyGraphZoom();});

  let topPortDrag=null;
  const clearTopDrop=()=>{for(const el of $$('.is-drop-target,.is-drop-before,.is-drop-after',shell))el.classList.remove('is-drop-target','is-drop-before','is-drop-after');};
  shell.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-top-drag]');if(!h||e.button!==0)return;e.preventDefault();h.focus();shell.classList.add('r104-top-port-drag');topPortDrag={id:h.dataset.topDrag,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false,target:null};shell.setPointerCapture(e.pointerId);});
  shell.addEventListener('pointermove',e=>{const d=topPortDrag;if(!d||d.pointer!==e.pointerId)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;d.moved=true;const target=document.elementFromPoint(e.clientX,e.clientY),zone=target?.closest('[data-top-drop-side]');clearTopDrop();d.target=null;if(!zone)return;zone.classList.add('is-drop-target');const row=target.closest('[data-top-index]'),side=zone.dataset.topDropSide,sides=window.WIUGraphLayout.topPorts(project);let index=sides[side].length;if(row){const after=e.clientY>=row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;index=Number(row.dataset.topIndex)+(after?1:0);row.classList.add(after?'is-drop-after':'is-drop-before');}const original=sides[side].findIndex(p=>p?.id===d.id);if(original>=0&&original<index)index--;d.target={side,index};});
  function finishTopDrag(cancel=false){shell.classList.remove('r104-top-port-drag');const d=topPortDrag;if(!d)return;topPortDrag=null;try{shell.releasePointerCapture(d.pointer);}catch{}clearTopDrop();if(!cancel&&d.moved&&d.target)graphPortMove(d.id,d.target.side,d.target.index);}
  shell.addEventListener('pointerup',()=>finishTopDrag());shell.addEventListener('pointercancel',()=>finishTopDrag(true));shell.addEventListener('lostpointercapture',()=>finishTopDrag(true));
  shell.addEventListener('keydown',e=>{const h=e.target.closest('[data-top-drag]');if(!h||!e.altKey||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();const id=h.dataset.topDrag;if(['ArrowUp','ArrowDown'].includes(e.key))graphPortStep(id,e.key==='ArrowUp'?'up':'down');else{const side=e.key==='ArrowLeft'?'left':'right';graphPortMove(id,side,window.WIUGraphLayout.topPorts(project)[side].length);}$$('[data-top-drag]',shell).find(el=>el.dataset.topDrag===id)?.focus({preventScroll:true});},true);
  let graphDrag=null;
  shell.addEventListener('selectstart',e=>{if(e.target.closest?.('.wb-canvas')&&!e.target.closest?.('input:not([readonly]),textarea,[contenteditable]'))e.preventDefault();});
  shell.addEventListener('dragstart',e=>{if(e.target.closest?.('.wb-canvas'))e.preventDefault();});
  shell.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('[data-graph-drag]');if(!handle||e.button!==0)return;
    if(graphActive()&&!project.readOnlyDiagram){
      const field=e.target.closest('[data-instance-caption]')?'instance':'label';
      editSession.claim(editSession.target('block',handle.dataset.graphDrag,field),editGraphTitle);
    }
    const block=handle.closest('.wb-block');graphDrag={id:handle.dataset.graphDrag,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,x:parseFloat(block.style.left),y:parseFloat(block.style.top),zoom:Number($('.wb-canvas',shell)?.style?.zoom)||1,preview:null,moved:false};
    handle.focus();e.preventDefault();handle.setPointerCapture(e.pointerId);
  });
  shell.addEventListener('pointermove',e=>{
    const d=graphDrag;if(!d||d.pointer!==e.pointerId)return;
    const x=d.x+(e.clientX-d.startX)/d.zoom,y=d.y+(e.clientY-d.startY)/d.zoom;if(!d.moved&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<4)return;
    if(!d.moved){
      d.moved=true;d.preview=JSON.parse(JSON.stringify(project));
    // Cache only wires attached to this instance. Rubber-band these visually
    // without running graph-scene routing while the pointer moves.
    const scene=window.WIUTopScene.create(project),svg=$('.wb-canvas svg',shell);
    const attached=scene.edges.filter(w=>w.source.startsWith(d.id+'::')||w.target.startsWith(d.id+'::'));
    d.previewWires=attached.map(w=>({edge:w,from:{...scene.points[w.source]},to:{...scene.points[w.target]},points:[w.points[0].slice(0,2),...w.points.map(v=>v.slice(2))],node:[...(svg?.querySelectorAll('[data-wire-source]')||[])].find(n=>n.dataset.wireSource===w.source&&n.dataset.wireTarget===w.target&&n.dataset.wireNet===w.net)}));
    d.pinHits=[...shell.querySelectorAll('.wb-canvas [data-action="wb-pin"]')].filter(n=>n.dataset.id?.startsWith(d.id+'::'));
    }
    window.WIUGraphLayout.move(d.preview,d.id,x,y);
    // Deliberately avoid global routing and full DOM replacement while moving.
    // At pointerup the original paths are rubber-banded to the new pin positions.
    const visible=$('.wb-block[data-instance="'+CSS.escape(d.id)+'"]',shell);
    if(visible){visible.style.left=x+'px';visible.style.top=y+'px';}
    const svg=$('.wb-canvas svg',shell);
    if(svg){for(const node of svg.querySelectorAll('[data-owner-instance="'+CSS.escape(d.id)+'"]'))node.setAttribute('transform','translate('+(x-d.x)+' '+(y-d.y)+')');}
    const dx=x-d.x,dy=y-d.y;
    for(const pin of d.pinHits||[])pin.style.transform='translate('+dx+'px,'+dy+'px)';
    for(const w of d.previewWires||[]){
      if(!w.node)continue;
      const a=w.edge.source.startsWith(d.id+'::')?{...w.from,x:w.from.x+dx,y:w.from.y+dy}:w.from;
      const b=w.edge.target.startsWith(d.id+'::')?{...w.to,x:w.to.x+dx,y:w.to.y+dy}:w.to;
      const rubber=window.WIUTopScene.frozenPath({points:w.points},a,b);
      if(rubber){const coordinates=rubber.map(pt=>pt.x+','+pt.y).join(' ');
        for(const path of w.node.querySelectorAll('polyline'))path.setAttribute('points',coordinates);
      }
    }
  });
  function finishGraphDrag(cancel=false){const d=graphDrag;if(!d)return;graphDrag=null;try{shell.querySelector('[data-graph-drag="'+CSS.escape(d.id)+'"]')?.releasePointerCapture(d.pointer);}catch{}if(d.moved){graphSuppressClick=true;setTimeout(()=>{graphSuppressClick=false;},0);if(cancel)render();else{const p=d.preview.workbook.graphPositions[d.id],sc=$('.wb-canvas-scroll',shell),sx=sc?.scrollLeft||0,sy=sc?.scrollTop||0;commit(()=>window.WIUTopScene.moveBlock(project,d.id,p.x,p.y));const next=$('.wb-canvas-scroll',shell);if(next){next.scrollLeft=sx;next.scrollTop=sy;}}}}
  shell.addEventListener('pointerup',()=>finishGraphDrag());
  shell.addEventListener('pointercancel',()=>finishGraphDrag(true));
  shell.addEventListener('lostpointercapture',()=>finishGraphDrag(true));
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    if(e.key==='Escape'&&topPortDrag){e.preventDefault();e.stopImmediatePropagation();finishTopDrag(true);return;}if(e.key==='Escape'&&graphDrag){e.preventDefault();e.stopImmediatePropagation();finishGraphDrag(true);return;}
    const h=e.target.closest?.('[data-graph-drag]');
    if(h&&e.key==='Enter'&&!e.repeat&&graphActive()&&!e.isComposing&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&
       !e.target.matches('input,textarea,select,[contenteditable=true]')){
      e.preventDefault();e.stopPropagation();safe(()=>editGraphTitle(editSession.target('block',h.dataset.graphDrag,'label')));return;
    }
    if(!h||!e.key.startsWith('Arrow'))return;
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;
    e.preventDefault();e.stopImmediatePropagation();const id=h.dataset.graphDrag,b=h.closest('.wb-block'),step=e.shiftKey?20:4;
    const x=parseFloat(b.style.left)+delta[0]*step,y=parseFloat(b.style.top)+delta[1]*step;
    const scroll=$('.wb-canvas-scroll',shell),sx=scroll?.scrollLeft,sy=scroll?.scrollTop;
    commit(()=>window.WIUTopScene.moveBlock(project,id,x,y));
    const next=$('.wb-canvas-scroll',shell);if(next){next.scrollLeft=sx;next.scrollTop=sy;}
    [...shell.querySelectorAll('[data-graph-drag]')].find(n=>n.dataset.graphDrag===id)?.focus({preventScroll:true});
  },true);

  shell.addEventListener('click',e=>safe(()=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.tab){go(b.dataset.tab);return;}if(actions[b.dataset.action])actions[b.dataset.action](b,e);}));
  switchbar.addEventListener('click',e=>safe(()=>{const b=e.target.closest('button');if(!b)return;const menu=b.closest('details.r69-menu');if(menu){menu.open=false;for(const d of menu.querySelectorAll('details[open]'))d.open=false;}if(b.hasAttribute('data-switch-view'))return selectWorkspaceView(b.dataset.action);if(b.dataset.action==='language')return;if(b.dataset.tab)go(b.dataset.tab);else if(b.dataset.view)view(b.dataset.view);else if(b.dataset.action&&actions[b.dataset.action])return actions[b.dataset.action](b);else if(b.dataset.nav==='home')go('home');else if(b.dataset.nav==='help')go('help');else if(b.dataset.nav==='manual')actions.manual();else readme();}));
  function showSheetTool(action){
    if(currentView!=='diagram')openSheet('top');
    const mode={'sheet-diagram':'diagram','sheet-table':'table','sheet-split':'split'}[action];
    if(mode){window.WIUSignalTable.setMode(mode);return;}
    if(action==='sheet-align'&&window.WIUSignalTable.mode()==='table')window.WIUSignalTable.setMode('diagram');
    const button=$({'sheet-align':'#signal-align-toggle','sheet-groups':'#toggleGroups','sheet-rtl':'#r69-diagram-rtl'}[action]);
    if(button&&button.getAttribute('aria-expanded')!=='true'&&button.getAttribute('aria-pressed')!=='true')button.click();
  }
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k'||e.isComposing||e.repeat)return;
    if(dialog.open||window.WIUManualOpen||window.WIUPresentation?.isOpen()||e.target.closest?.('textarea,input,select,[contenteditable=true],dialog'))return;
    if(switchbar.hidden)return;
    e.preventDefault();e.stopImmediatePropagation();actions['tool-directory']();
  },true);
  dialog.addEventListener('keydown',e=>{
    const field=$('#fg-tool-search',dialog);
    if(!field||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Escape'){e.preventDefault();dialog.close();return;}
    const rows=$$('.fg-tool-row:not([hidden])',dialog),index=rows.indexOf(e.target);
    if(e.target!==field&&index<0)return;
    if(e.repeat&&e.key==='Enter'){e.preventDefault();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const next=index+(e.key==='ArrowDown'?1:-1);
      (next<0?field:rows[Math.min(rows.length-1,next)]||field).focus();
    }else if(e.key==='Enter'&&e.target===field){
      e.preventDefault();
      if(!field.value.trim()||!rows.length||e.repeat)return;
      // Only jump directly to a single, non-mutating destination.
      const first=rows[0],action=first.dataset.toolAction;
      if(rows.length===1&&(first.dataset.toolTab||E.quickOpen(action)))first.click();
      else first.focus();
    }
  });
  function runTool(b){
    const action=b.dataset.toolAction,scope=b.dataset.toolScope;
    if(scope==='instance'||scope==='module'){
      const list=scope==='instance'?project.instances:project.modules;
      const buttons=list.map(o=>E.commandButton(action,{id:scope==='instance'?o.id:o.name,label:o.name})).join('');
      openDialog(E.commandLabel(action),'<p>'+(!list.length?'目前沒有可選的項目。':scope==='instance'?'請選擇要操作的方塊。':'請選擇模組定義。')+'</p><div class="fg-tool-list">'+buttons+'</div>');return;
    }
    if($('#fg-tool-search',dialog)){
      // Wait for focus restoration and the previous close event. A new drawing
      // preview also listens for close to cancel the running worker.
      dialog.addEventListener('close',()=>safe(()=>launchTool(b,action,scope)),{once:true});
      dialog.close();return;
    }
    dialog.close();
    return launchTool(b,action,scope);
  }
  function launchTool(b,action,scope){
    if(scope==='bundle'&&(currentView!=='assembly'||tab!=='bundle'))go('bundle');
    if(['graph','layout','review','pin','group'].includes(scope)&&(currentView!=='assembly'||tab!=='graph'))go('graph');
    if(scope==='pin'){
      const key=graphObject?.kind==='pin'&&graphObject.projectId===project.workbook.projectId&&graphObject.id;
      if(key&&(action==='graph-start-at-pin'||!key.startsWith('top::')))return actions[action]({dataset:{id:key}});
      toast(action==='graph-start-at-pin'?'請點選起點接腳，再按「從此接線」或「從此改接」。':'請點選方塊上的接腳，再按「設定接線」。');
      return;
    }
    if(scope==='group'&&!graphGroupFocus.size){$('[data-graph-group-picker]',shell)?.focus();toast('選擇要追蹤的分組，再按「組內接腳」。');return;}
    if(scope==='layout'){
      if(action==='graph-optimize'){actions[action]();return;}
      const menu=$('#r107-graph-layout',shell);
      if(menu){menu.open=true;requestAnimationFrame(()=>{if(menu.open)(menu.querySelector('[data-action="'+action+'"]')||menu.querySelector('summary'))?.focus();});}
      return;
    }
    if(scope==='review'){showGraphCrossingReview();return;}
    if(action.startsWith('picture-'))return actions['view-output']({dataset:{output:action.slice(8)},closest:()=>null});
    if(['group-view','system-view','wb-graph','graph-table'].includes(action))return selectWorkspaceView(action);
    if(['quick-link','reset-layout','arch-add','arch-top','tool-select','tool-connect'].includes(action)){
      if(currentView!=='assembly'||tab!=='groupGraph')selectWorkspaceView('group-view');
      const tool=rail.querySelector('[data-action="'+action+'"]');
      if(tool?.disabled)return;
    }
    if(actions[action])return actions[action](b);
  }
  dialog.addEventListener('click',e=>safe(()=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.pref)return projectSettings(b.dataset.pref);
    if(b.closest('.project-settings,.format-list')){
      const args=b.dataset;
      dialog.close();
      if(args.tab)return go(args.tab);
      if(actions[args.action])return actions[args.action](b);
      return;
    }
    if(b.dataset.toolTab){dialog.close();go(b.dataset.toolTab);return;}if(b.dataset.toolAction){if(b.dataset.toolScope==='layout')e.stopImmediatePropagation();return runTool(b);}if(b.dataset.dialog==='close')dialog.close();if(b.dataset.dialog==='apply'){
      if(dialogBusy)return;if(editSession.confirmation===dialog)return modalAction?.();
      const action=modalAction,generation=dialogGeneration;dialogBusy=true;b.disabled=true;
      const status=document.createElement('p');status.setAttribute('role','status');status.textContent='處理中，請稍候…';$('.a-dialog-foot',dialog).prepend(status);
      return new Promise(resolve=>setTimeout(resolve,24)).then(()=>{if(generation===dialogGeneration&&dialog.open)return action?.();}).finally(()=>{if(generation===dialogGeneration){dialogBusy=false;b.disabled=false;status.remove();}});
    }if(b.dataset.dialogFile)pick(b.dataset.dialogFile,b.dataset.moduleTarget||'');if(b.dataset.action&&actions[b.dataset.action])return actions[b.dataset.action](b);}));
  dialog.addEventListener('input',e=>{if(e.target.id!=='fg-tool-search')return;
    const query=e.target.value.normalize('NFKC').trim().toLowerCase(),terms=E.toolTerms(query),list=$('.fg-tool-list',dialog);
    let found=0;
    for(const item of $$('[data-tool-search]',dialog)){
      item.hidden=!terms.every(group=>group.some(t=>item.dataset.toolSearch.includes(t)));
      if(!item.hidden)found++;
    }
    const rank=item=>{const title=$('strong',item).textContent.toLowerCase();return !query?2:title===query?0:title.includes(query)?1:2;};
    const ordered=[...list.children].sort((a,b)=>rank(a)-rank(b)||Number(a.dataset.toolOrder)-Number(b.dataset.toolOrder));
    list.replaceChildren(...ordered);list.scrollTop=0;
    $('#fg-tool-empty',dialog).hidden=found>0;});
  function setPendingField(el){if(el.value===el.defaultValue){clearPendingField(el);const note=el.closest('td')?.querySelector('[data-r118-edit-status]');if(note)note.textContent='與目前設定相同';return;}const label=el.dataset.wireName?'線名 '+el.dataset.wireName:el.id==='r124-name'?'模組名稱':'Top 名稱';const domKey=window.WIUInteractionR128.key(el),key=project.workbook.projectId+'::'+domKey;pendingField={element:el,label,key,domKey,projectId:project.workbook.projectId,tab,currentView};fieldDrafts.set(key,pendingField);el.dataset.r118Editing='true';el.setAttribute('aria-description','編輯中；Enter 或 Tab 套用，Esc 取消。');const note=el.closest('td')?.querySelector('[data-r118-edit-status]');if(note)note.textContent='編輯中 · Enter／Tab 套用 · Esc 取消';notifySaveState();}
  function clearPendingField(el){delete el.dataset.r118Editing;for(const [key,d] of fieldDrafts)if(d.element===el)fieldDrafts.delete(key);if(pendingField?.element===el)pendingField=null;notifySaveState();}
  function handleInput(e){if(e.target.dataset.wireName||e.target.dataset.net||e.target.dataset.assign||e.target.id==='a-top-name'){if(e.target.dataset.wireName)e.target.removeAttribute('aria-invalid');setPendingField(e.target);if(e.target.id==='a-top-name')inlineTop();return;}if(e.target.id==='ux-help-search'){helpQuery=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(tab!=='help')return;const pos=e.target.selectionStart;render();const input=$('#ux-help-search',shell);input?.focus();input?.setSelectionRange?.(pos,pos);},180);return;}if(e.target.id!=='a-filter')return;if(graphTableOrigin)delete graphTableOrigin.pinKey;filter=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(tab!=='connections')return;const focused=document.activeElement?.id==='a-filter',start=e.target.selectionStart,end=e.target.selectionEnd;if(!e.target.isConnected)return;filterTable();if(focused){const input=$('#a-filter',shell);input.focus();input.setSelectionRange?.(start,end);}},85);}
  for(const el of [shell,switchbar])el.addEventListener('input',handleInput);
  window.addEventListener('fullscreenchange',()=>{if(window.WIUPresentation?.isOpen())return;document.body.classList.toggle('r82-fullscreen',!!document.fullscreenElement);const button=$('[data-action="graph-fullscreen"]',shell);if(button)button.textContent='⛶ 全螢幕看圖 F5';const exit=$('[data-fullscreen-exit]',shell);if(exit)exit.hidden=!(document.fullscreenElement||graphFocus);applyGraphZoom();});
  function applyWireField(el){
    if(el.value===el.defaultValue){el.removeAttribute('aria-invalid');clearPendingField(el);el.readOnly=true;delete el.dataset.wireEditing;return true;}
    try{const match=/^([A-Za-z_$][\w$]*)\s*(\[[^\]\r\n]+:[^\]\r\n]+\])?$/.exec(el.value.trim());if(!match)throw Error('請輸入 wire_name 或 wire_name[MSB:LSB]。');const trial=A.clone(project),net=trial.nets.find(n=>n.name===el.dataset.wireName);if(!net)throw Error('找不到目前編輯的線。');const value=window.WIUInteractionR128.wireValue(el.value,net.range);C.parseRange(C.expandDefines(value.range,trial),topContext());A.renameNet(trial,net.id,value.name);net.range=value.range;trial.orgEdited=true;clearPendingField(el);el.defaultValue=value.name+value.range;el.value=el.defaultValue;window.WIUTextEditing?.reset(el);el.readOnly=true;delete el.dataset.wireEditing;commit(()=>{project=trial;},'已更新 wire；相連端點同步改名。');el.defaultValue=el.value;el.removeAttribute('aria-invalid');el.readOnly=true;delete el.dataset.wireEditing;return true;}catch(error){el.readOnly=false;el.dataset.wireEditing='true';el.setAttribute('aria-invalid','true');setPendingField(el);toast(error.message+' 輸入已保留；請修正後按 Enter，或 Esc 取消。');return false;}
  }
  function cancelWireField(el){el.value=el.defaultValue;el.removeAttribute('aria-invalid');clearPendingField(el);window.WIUTextEditing?.reset(el);el.readOnly=true;delete el.dataset.wireEditing;el.blur();}
  shell.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229||!e.target.matches('[data-wire-name]')||e.target.readOnly)return;if(e.key==='Escape'){e.preventDefault();cancelWireField(e.target);e.stopImmediatePropagation();}if(e.key==='Enter'||e.key==='Tab'){if(e.key==='Enter')e.preventDefault();if(applyWireField(e.target))e.target.blur();else e.preventDefault();e.stopImmediatePropagation();}},true);
  function handleChange(e){safe(()=>{const el=e.target;
    if(el.dataset.layoutWidth){const width=Number(el.value);if(!Number.isFinite(width)||width<580||width>20000)throw Error('寬度需介於 580 與 20000。');changeInstanceLayout(el.dataset.layoutWidth,{width});return;}
    if(el.id==='r95-instance-select'){selectGraphInstance(el.value);return;}
    if(el.dataset.topStyle){commit(()=>{project.workbook.topStyle={...window.WIUDiagramStyle.settings(project),[el.dataset.topStyle]:el.value};});return;}
    if(el.dataset.groupColor){commit(()=>{const st=window.WIUDiagramStyle.settings(project);st.colors={...st.colors,[el.dataset.groupColor]:el.value};project.workbook.topStyle=st;});return;}
    if(el.dataset.wireName){applyWireField(el);return;}

    quietEdit=!!(el.dataset.net||el.dataset.assign||el.dataset.format||['a-top-name','a-advanced','a-prelude'].includes(el.id));try{
    if(el.id==='a-top-name'){const value=el.value.trim();clearPendingField(el);if(project.top!==value)commit(()=>{project.top=value;project.orgEdited=true;},null,{label:'Top 改名：'+project.top+' → '+value});el.defaultValue=value;if(currentView==='diagram')refreshSheet();}
    else if(el.id==='a-filter'){filter=el.value;}
    else if(el.id==='a-instance-filter'){if(graphTableOrigin?.pinKey){delete graphTableOrigin.pinKey;filter='';}instanceFilter=el.value;if($('#a-filter',shell))$('#a-filter',shell).value=filter;filterTable();}
    else if(el.id==='a-unbound'){onlyUnbound=el.checked;filterTable();}
    else if(el.id==='a-select-all'){const keys=filteredKeys();keys.forEach(k=>el.checked?selected.add(k):selected.delete(k));updateConnectionSelection();}
    else if(el.dataset.pinSelect){el.checked?selected.add(el.dataset.pinSelect):selected.delete(el.dataset.pinSelect);if(el.checked)focusedPin=el.dataset.pinSelect;updateConnectionSelection();}
    else if(el.dataset.bindingMode){const r=A.pinRows(project).find(r=>r.key===el.dataset.bindingMode);if(!r)return;const mode=el.value;el.value=HF.bindingKind(r.expr);if(mode==='net'){$('[data-connection="'+CSS.escape(r.key)+'"]',shell)?.focus();toast('輸入線或運算式；Enter／Tab 套用，Esc 取消。');return;}if(mode==='constant'){constantForm(new Set([r.key]),HF.bindingKind(r.expr)==='constant'?r.expr:"1'b0",r.expr?null:pinEditors.constant(r));return;}const expr=mode==='open'?'':null;if(expr===r.expr)return;rememberEdit(r.key);if(mode==='open'&&r.expr){changePlan(r.port.direction==='input'?'確認刻意浮接輸入':'確認刻意不接 NC',[{instance:r.instance,port:r.port.name,expr}]);return;}applyPins(connection.apply(project,[{key:r.key,portId:r.port.id,expr}]).project,(mode==='open'?'刻意不接 ':'取消設定 ')+r.instanceName+'.'+r.port.name,mode==='open'?'已設為刻意不接；可復原。':'已取消設定；此接腳仍待處理。',true);const field=$('input[data-connection="'+CSS.escape(r.key)+'"]',shell);if(field)field.value=field.defaultValue='';el.value=mode;}
    else if(el.dataset.net){if(el.type!=='checkbox'&&el.value===el.defaultValue){clearPendingField(el);return;}const n=project.nets.find(n=>n.id===el.dataset.net);try{commit(()=>{if(el.dataset.field==='name')A.renameNet(project,n.id,el.value.trim());else n[el.dataset.field]=el.type==='checkbox'?el.checked:el.value.trim();project.orgEdited=true;});el.defaultValue=el.value;el.removeAttribute('aria-invalid');clearPendingField(el);window.WIUTextEditing?.reset(el);}catch(err){el.setAttribute('aria-invalid','true');setPendingField(el);throw err;}}
    else if(el.dataset.assign){if(el.value===el.defaultValue){clearPendingField(el);return;}commit(()=>{project.assigns.find(a=>a.id===el.dataset.assign)[el.dataset.field]=el.value.trim();project.orgEdited=true;});el.defaultValue=el.value;clearPendingField(el);window.WIUTextEditing?.reset(el);}
    else if(el.dataset.format)commit(()=>{project.formats=el.checked?[...new Set(project.formats.concat(el.dataset.format))]:project.formats.filter(f=>f!==el.dataset.format);project.orgEdited=true;});
    else if(el.id==='a-advanced'||el.id==='a-prelude')commit(()=>{project[el.id==='a-advanced'?'advanced':'prelude']=el.value;project.orgEdited=true;});
    }finally{quietEdit=false;}
  });}
  shell.addEventListener('change',e=>{if(!e.target.matches('[data-graph-group-picker]'))return;
    e.stopImmediatePropagation();if(e.target.value)selectGraphGroup(e.target.value,false);else clearGraphNetFocus();
  },true);
  for(const el of [shell,switchbar])el.addEventListener('change',handleChange);shell.addEventListener('focusout',e=>{if(e.target.dataset.wireName&&e.target.dataset.wireEditing==='true'&&e.target.getAttribute('aria-invalid')!=='true')applyWireField(e.target);});
  fileInput.addEventListener('change',async()=>{try{const files=[...fileInput.files];if(!files.length)return;if(files.some(f=>f.size>12*1024*1024))throw Error('單一檔案請小於 12 MB。');if(fileMode==='rtl'){const result={modules:[],issues:[],sources:[]};for(const f of files){const parsed=P.parseRtl(await f.text(),{config:project.defineConfig,filename:f.name});result.sources.push(...parsed.sources);parsed.modules.forEach(m=>m.filename=f.name);result.modules.push(...parsed.modules);result.issues.push(...parsed.issues);}importRtl(result,fileInput.dataset.moduleTarget||'');return;}const file=files[0];if(fileMode==='defines'){defineUI.imported(await file.text(),file.name);return;}if(fileMode==='define-include'){defineUI.includeEdit(null,await file.text(),file.name);return;}if(fileMode==='org'){previewOrg(await file.text(),file.name);return;}if(/\.(v|sv)$/i.test(file.name)){const result=P.parseRtl(await file.text(),{config:project.defineConfig,filename:file.name});result.modules.forEach(m=>m.filename=file.name);importRtl(result);return;}if(!/\.json$/i.test(file.name)&&!/^\s*\{/.test(await file.slice(0,512).text())){dialog.close();await window.__WSS_TEST__.loadProjectFile(file);return;}const data=JSON.parse(await file.text());if(data.format==='WrapItfUp-assembly'||data.schemaVersion!==undefined)previewWorkbook(data);else readLegacyDiagram(data);}catch(e){toast('載入失敗：'+e.message);}});
  // Capture before legacy shortcuts; only consume keys handled here, so native text editing survives.
  window.addEventListener('keydown',e=>{if(e.target.closest?.('.wiu-deck'))return;if(e.defaultPrevented||e.isComposing||e.keyCode===229||window.WIUManualOpen||e.target.closest?.('.sketch170 input,[data-session-input],#r111-find,.wire-inline-editor,.wiu-create-module,#fg-tool-search,.fg-tool-row,#wiu-link-expr'))return;if(tourStep>=0&&e.key==='Escape'){closeTour();return;}if(currentView!=='assembly'&&!dialog.open)return;const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),editing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);if(e.target.closest?.('.pt-sheet')&&!(mod&&['s','o','z','y'].includes(k)))return;if((e.altKey&&e.target.closest?.('[data-top-drag]'))||(e.key.startsWith('Arrow')&&e.target.closest?.('[data-wire-route]')))return;if(!mod&&e.target.closest?.('.r141-architecture,.r145-pair,.wiu-system'))return;e.stopImmediatePropagation();if(dialog.open)return;if(rowKeyAction(e)){e.preventDefault();return}if(e.key==='Escape'&&graphStart){finishGraphConnection();refreshGraphConnection();return;}
    if(e.target.dataset.wireName&&e.key==='Escape'){e.preventDefault();cancelWireField(e.target);return;}if(e.key==='Enter'&&editing&&e.target.tagName!=='TEXTAREA'){e.preventDefault();if(e.target.dataset.wireName&&!applyWireField(e.target))return;e.target.blur();return;}if(mod&&k==='s'){e.preventDefault();saveProject();}else if(mod&&k==='o'){e.preventDefault();if(finishEdit())pick('project');}else if(mod&&!editing&&(k==='z'||k==='y')){e.preventDefault();k==='y'||e.shiftKey?redo():undo();}},true);
  window.addEventListener('beforeunload',e=>{if(saveTimer)writeDraft();if(dirty()||practiceReturn&&JSON.stringify(practiceReturn.project)!==practiceReturn.saved){e.preventDefault();e.returnValue='';}});
  window.WIUWorkspaceUI={selectionContext:()=>{const o=graphObject;if(!o)return null;const i=o.kind==='instance'&&project.instances.find(i=>i.id===o.id),m=i&&project.modules.find(m=>m.name===i.module);return {...o,name:i?.name||o.id,moduleId:m?.id,moduleName:m?.name,count:graphNetFocus.size};},dispatch:(button,event)=>safe(()=>button.dataset.tab?go(button.dataset.tab):actions[button.dataset.action]?.(button,event)),context:()=>UI.tabs(tab==='connections'?'table':tab,!!connectionScope),moduleContext:()=>diagramBar.hidden?'':diagramBar.innerHTML,zoom:setGraphZoom};
  window.__WIU_ASSEMBLY__={getProject:()=>A.clone(project),loadProject:p=>{graphNeedsPrepare=true;graphNetFocus.clear();graphDirectNetFocus.clear();graphGroupFocus.clear();graphObject=null;graphTableOrigin=null;graphPinHint='';graphStart='';graphConnectMode=false;graphQuickConnect=false;return commit(()=>{project=W.normalize(p);resetFilters();focusedPin='';lessonTask='';tab=L.isLearning(project)?'lesson':'connections';});},render,view,issues,getSession:()=>({kind:sessionKind,activeModule,workspace:workspace()}),openSheet,snapshot:workbookSnapshot,learningTasks:()=>L?.tasks(project)||[]};
  window.addEventListener('wiu-language',()=>{if(currentView==='assembly')render();else renderWorkbook();});
  window.WIUBridge?.install();window.WIUInitialDrawing=resumeOnOpen();
})();
