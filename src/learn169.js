/* Short exercises use the real architecture editor, importer and clipboard.
   No exercise progress is serialized into the user's workbook. */
(function(root){
  'use strict';
  const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
  const X=dep('WIUArchitectureActions','architecture-actions'),C=dep('WIUCore','assembly-core');
  const W=dep('WIUWorkbook','workbook'),D=dep('WIUGroupDiagram','group-diagram'),N=dep('WIUNetReview','net-review-r132');
  const lessons=['draw','import','copy'];
  const rtl=[
    'module sender(output wire [7:0] data); endmodule',
    'module receiver(input wire [7:0] data); endmodule',
    'module demo_top;',
    '  wire [7:0] payload;',
    '  sender tx(.data(payload));',
    '  receiver rx(.data(payload));',
    'endmodule'
  ].join('\n');
  function seed(kind){
    const p=W.normalize(C.newProject());
    if(kind==='copy')return X.quick(p,'cpu data ram 32').project;
    return p;
  }
  function progress(kind,p,copied){
    if(kind==='copy')return copied?'done':'copy';
    if(kind==='import'){
      if(p.readOnlyDiagram)return 'done';
      const imported=p.modules.some(m=>!m.placeholder)&&p.rtlSources.some(f=>f.text.trim());
      return imported?'done':'import';
    }
    if(p.instances.length<2)return p.instances.length===0?'first':'second';
    const ids=new Set(p.instances.map(i=>i.id));
    const pair=(a,b)=>a!==b&&ids.has(a)&&ids.has(b);
    if(p.workbook.sketchLinks?.some(l=>pair(l.from,l.to)))return 'done';
    // Include completed connections and quick wiring, but not two unconnected
    // blocks sharing only a clock from the top-level port.
    if(p.connections.length&&D.model(p,N.index(p)).edges.some(e=>e.members.some(m=>pair(m.from.instance,m.to.instance))))return 'done';
    return 'connect';
  }
  function create({getProject,begin,leave,dialog,openDialog,toast}){
    const t=(zh,en)=>document.documentElement.lang==='en'?en:zh;
    const names=()=>[t('畫兩個方塊並連線','Draw and connect two blocks'),t('匯入 RTL','Import RTL'),t('複製圖片到簡報','Copy a diagram to slides')];
    let current='',didCopy=false,mode='',restore='';
    function start(kind){
      const prior=current,priorCopy=didCopy;
      if(!prior)mode=document.querySelector('[data-tool168][aria-pressed=true]')?.dataset.tool168||'';
      current=kind;didCopy=false;
      try{begin(seed(kind));update();}
      catch(err){current=prior;didCopy=priorCopy;toast(err.message);}
    }
    function help(){
      const tools=[
        ['wb-practice-intro',t('兩個方塊的完整範本','Two-block practice template')],
        ['readme',t('使用說明','User guide')],
        ['r122-review',t('公開版說明','Public version')],
        ['canvas-guide',t('畫布操作','Canvas controls')],
        ['tool-directory',t('功能目錄','Tool directory')]
      ];
      const namesNow=names(),usage=root.WIUUsageNotice||dep('WIUUsageNotice','usage-notice170');
      const terms='<section class="usage-terms170"><h3>'+t('使用聲明','Terms of use')+'</h3>'+
        '<p>'+t(usage.fullZH,usage.fullEN)+'</p><code>'+usage.fingerprint+'</code></section>';
      openDialog(t('說明與練習','Help and practice'),
        '<section class="help169"><p>'+t('練習會另開畫布。退出後回到原圖，保留復原紀錄。','Practice uses a separate canvas. Exit to return to your drawing and undo history.')+'</p>'+
        lessons.map((k,i)=>'<button type="button" data-lesson169="'+k+'"><span>'+(i+1)+'</span><strong>'+namesNow[i]+'</strong><span aria-hidden="true">→</span></button>').join('')+
        '<details><summary>'+t('更多說明','More help')+'</summary><div>'+tools.map(([k,label])=>'<button type="button" data-tool-action="'+k+'">'+label+'</button>').join('')+'</div>'+terms+'</details></section>');
      for(const b of dialog.querySelectorAll('[data-lesson169]'))b.onclick=()=>start(b.dataset.lesson169);
      dialog.querySelector('[data-lesson169]')?.focus();
    }
    function message(step){
      if(step==='done'){
        if(current==='draw')return t('已連接兩個方塊。接著試試匯入 RTL。','Your blocks are connected. Next, import RTL.');
        if(current==='import')return t('已匯入 RTL。接著試試複製圖片。','RTL imported. Next, copy an image.');
        return t('圖片已複製。切換到簡報，按 Ctrl+V 或 ⌘V 貼上。','Image copied. Press Ctrl+V or ⌘V in your slides.');
      }
      if(current==='draw'&&document.querySelector('.work168 .inline168 input')){
        if(document.querySelector('.work168 .pending168'))return t('輸入線名與位寬，例如 data 32b，按 Enter。','Type a label and width, such as data 32b, then press Enter.');
        if(step==='second')return t('輸入第一個方塊的名稱，例如 cpu，按 Enter。','Type a name such as cpu for the first block and press Enter.');
        if(step==='connect')return t('輸入第二個方塊的名稱，例如 ram，按 Enter。','Type a name such as ram for the second block and press Enter.');
      }
      return {
        first:t('點左側「＋方塊」，輸入 cpu，按 Enter。','Click + Block, type cpu and press Enter.'),
        second:t('再點一次「＋方塊」，輸入 ram，按 Enter。','Click + Block again, type ram and press Enter.'),
        connect:t('按 A，依序點兩個方塊。輸入 data 32b，按 Enter。','Press A, click each block, type data 32b and press Enter.'),
        import:t('點左側「匯入 RTL」，填入練習 RTL 或選擇自己的檔案。','Click Import RTL and use the practice RTL or select your own file.'),
        copy:t('點「複製圖片」，也可從右上角「匯出」選取。','Click Copy image in the toolbar or Export menu.')
      }[step];
    }
    function stop(){
      if(!current)return;
      current='';didCopy=false;
      restore=mode;
      document.querySelector('.lesson169')?.remove();
    }
    const stepNow=()=>progress(current,getProject(),didCopy);
    function update(){
      if(!current){
        if(restore){
          const b=document.querySelector('[data-tool168="'+restore+'"]');
          restore='';
          if(b&&b.getAttribute('aria-pressed')!=='true')b.click();
        }
        return;
      }
      const host=document.querySelector('.work168');
      if(!host)return;
      const step=stepNow(),index=lessons.indexOf(current),done=step==='done',last=index===lessons.length-1;
      const blank=host.querySelector('.start168');
      if(current==='import'&&blank){
        blank.innerHTML='<strong>'+t('點左側「匯入 RTL」','Click Import RTL')+'</strong>'+
          '<span>'+t('選「填入練習 RTL」，再按「預覽匯入」。','Choose Use practice RTL, then Preview import.')+'</span>'+
          '<span>'+t('還原 demo_top，看看 tx 與 rx 如何接線。','Restore demo_top to see the connection between tx and rx.')+'</span>';
      }
      let bar=host.querySelector('.lesson169');
      if(!bar){
        bar=document.createElement('aside');bar.className='lesson169';
        host.querySelector('.r141-workspace')?.before(bar);
      }
      const next=last?t('完成並返回','Finish'):t('下一步','Next');
      const hasExit=[...document.querySelectorAll('[data-action="wb-practice-exit"]')].some(b=>b.getClientRects().length);
      bar.dataset.step=step;
      bar.innerHTML='<strong>'+t('練習 ','Practice ')+(index+1)+' / 3</strong><span role="status">'+message(step)+'</span>'+
        '<button type="button" data-next169 '+(done?'':'disabled')+'>'+next+'</button>'+
        (!hasExit?'<button type="button" data-end169>'+t('退出練習','Exit practice')+'</button>':'');
      bar.querySelector('[data-next169]').onclick=()=>{
        if(!current||stepNow()!=='done')return;
        if(last)leave();else start(lessons[index+1]);
      };
      const exit=bar.querySelector('[data-end169]');
      if(exit)exit.onclick=leave;
    }
    function entryChanged(e){
      if(current!=='draw'||!e.target.matches('.inline168 input'))return;
      queueMicrotask(()=>{
        const bar=document.querySelector('.lesson169');
        if(current==='draw'&&bar)bar.querySelector('[role="status"]').textContent=message(bar.dataset.step);
      });
    }
    document.addEventListener('focusin',entryChanged);
    document.addEventListener('focusout',entryChanged);
    // Offer the example inside the standard intake dialog only. It populates
    // the same editable text field as manual paste, never applies a project.
    function guideIntake(){
      if(current!=='import'||!dialog.open||dialog.querySelector('.intake169'))return;
      const area=dialog.querySelector('#a-import-text'),drop=dialog.querySelector('#r149-drop');
      const mode=dialog.querySelector('#r166-import-mode');
      if(area&&drop){
        const b=document.createElement('button');
        b.type='button';b.className='intake169';
        b.textContent=t('填入練習 RTL','Use practice RTL');
        drop.prepend(b);
        const state=()=>{b.disabled=!!area.value.trim();};
        state();
        area.addEventListener('input',state);
        b.onclick=()=>{
          if(area.value.trim())return;
          const details=dialog.querySelector('#r149-paste');
          if(details)details.open=true;
          area.value=rtl;
          area.dispatchEvent(new CustomEvent('input',{bubbles:true,detail:{practiceRTL:true}}));
          dialog.querySelector('[data-dialog="apply"]')?.focus();
        };
      }else if(mode){
        const msg=document.createElement('p');msg.className='intake169';
        msg.textContent=t('保留「還原既有 Top 接線」，再按右下角按鈕套用。','Keep Restore existing Top wiring and apply the import below.');
        if([...mode.options].some(o=>o.value==='demo_top'))mode.closest('.r149-row')?.before(msg);
      }
    }
    new MutationObserver(guideIntake).observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
    function copied(){
      if(current!=='copy')return;
      didCopy=true;update();
    }
    return {help,stop,copied,update,active:()=>!!current,importStep:()=>current==='import'};
  }
  const api={create,progress,seed,rtl};
  root.WIULearn169=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);

