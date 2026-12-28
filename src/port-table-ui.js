/* Alternate view of the existing connection sheet. Only viewport state lives here. */
(function(root){
  'use strict';
  const P=root.WIUPortTable;
  let state;
  const origin=()=>({r:0,c:0});
  function snapshot(){
    if(!state)return null;
    const {name,group,query,x,y}=state;
    return {name,group,query,x,y};
  }
  function restore(saved,id){
    state=saved?{id,name:saved.name,group:saved.group,query:String(saved.query||''),
      x:Number(saved.x)||0,y:Number(saved.y)||0,a:origin(),b:origin()}:null;
  }
  function mount(host,{project,commit,openDialog,dialog,toast,esc,preferred}){
    const mods=P.modules(project);
    if(state?.id!==project.workbook.projectId){
      const name=mods.find(m=>m.instances.some(i=>i.id===preferred))?.name;
      state={id:project.workbook.projectId,name,group:null,query:'',a:origin(),b:origin(),x:0,y:0};
    }
    const s=state;
    if(!mods.some(m=>m.name===s.name)){s.name=mods[0].name;s.group=null;s.query='';clear();}
    let mod,rows,list,groups,grid,actions,status,editor,drag=false,highlight=[];
    const get=q=>host.querySelector(q);
    const area=()=>({left:Math.min(s.a.c,s.b.c),right:Math.max(s.a.c,s.b.c),
      top:Math.min(s.a.r,s.b.r),bottom:Math.max(s.a.r,s.b.r)});
    // A row/column heading can represent a one-cell range after filtering.
    // Its first cell is a copy/fill origin, not an implicit edit target.
    const single=()=>!s.header&&s.a.r===s.b.r&&s.a.c===s.b.c;
    function init(){
      mod=mods.find(m=>m.name===s.name)||mods[0];s.name=mod.name;
      list=P.rows(project,mod);
      groups=[...new Set(list.map(r=>r.group))];
      if(!groups.includes(s.group))s.group=null;
      host.innerHTML=`<div class="pt-bar">
        <select id="pt-module" class="pt-module" aria-label="並排模組">${mods.map(m=>`<option value="${esc(m.name)}" ${s.name===m.name?'selected':''}>${esc(m.name)} × ${m.instances.length}</option>`).join('')}</select>
        <select id="pt-group" class="pt-group" aria-label="接腳分組"><option value="-1">全部分組</option>${groups.map((g,i)=>`<option value="${i}" ${s.group===g?'selected':''}>${esc(g||'未分組')}</option>`).join('')}</select>
        <input type="search" id="pt-search" class="pt-search" placeholder="搜尋接腳或線名" aria-label="搜尋並排接腳或線名" value="${esc(s.query)}">
        <span class="pt-total"></span></div>
        <div class="pt-line"><span class="pt-status" role="status"></span><span class="pt-actions"></span></div>
        <div class="pt-grid" tabindex="0" role="region" aria-label="多埠並排接線"></div>
        <div class="pt-tip">點標題選列或欄 · 拖曳或 Shift 選範圍 · Ctrl+C / V 複製貼上 · 雙擊接線格或按 F2 編輯 · Enter 往右 · Tab 往下</div>`;
      grid=get('.pt-grid');actions=get('.pt-actions');status=get('.pt-status');
      get('.pt-module').onchange=e=>{s.name=e.target.value;s.group=null;s.query='';clear();init();};
      get('.pt-group').hidden=!groups.some(Boolean);
      get('.pt-group').onchange=e=>{s.group=groups[+e.target.value]??null;clear();draw();};
      get('.pt-search').oninput=e=>{s.query=e.target.value;clear();draw();};
      get('.pt-search').onkeydown=e=>{if(e.key==='Enter'&&rows.length){e.preventDefault();grid.focus();}};
      actions.onclick=e=>{
        const btn=e.target.closest('button');if(!btn)return;
        if(btn.dataset.pt==='copy'){copySelection();return;}
        try{preview(P.fill(rows,area(),btn.hasAttribute('data-token')?Number(btn.dataset.token):null));}
        catch(err){toast(err.message);}
      };
      grid.onscroll=()=>{if(grid.isConnected){s.x=grid.scrollLeft;s.y=grid.scrollTop;}};
      grid.onkeydown=keys;
      grid.finishPortEdit=()=>!editor||finish();
      grid.oncopy=e=>{if(!editor&&rows.length){e.preventDefault();e.clipboardData.setData('text/plain',P.copy(rows,area()));}};
      grid.onpaste=e=>{
        if(editor||!rows.length)return;
        e.preventDefault();
        try{preview(P.paste(rows,area(),e.clipboardData.getData('text/plain')));}
        catch(err){toast(err.message);}
      };
      grid.onmousedown=e=>{
        if(e.button!==0||e.target===editor||!rows.length)return;
        const td=e.target.closest('td,th');
        if(!td){
          if(e.target===grid&&e.offsetX<grid.clientWidth&&e.offsetY<grid.clientHeight){s.header=true;mark();}
          return;
        }
        e.preventDefault();
        if(editor&&!finish())return;
        if(!grid.isConnected)return;
        grid.focus({preventScroll:true});
        const {r,c}=td.dataset;
        drag=r!=null&&c!=null;
        if(drag)select({r:+r,c:+c},e.shiftKey);
        else{
          s.header=true;
          s.a={r:r==null?0:+r,c:c==null?0:+c};
          s.b={r:r==null?rows.length-1:+r,c:c==null?mod.instances.length-1:+c};
          mark();
        }
      };
      grid.onmouseover=e=>{
        if(!e.buttons)drag=false;
        const td=e.target.closest('td[data-r]');
        if(drag&&td&&e.buttons===1)select({r:+td.dataset.r,c:+td.dataset.c},true);
      };
      grid.onmouseup=()=>{drag=false;};
      grid.ondblclick=e=>{
        const td=e.target.closest('td[data-r]');
        if(td&&!editor&&single()&&td===cell(s.a))edit();
      };
      draw();
      if(s.focus){grid.focus({preventScroll:true});reveal();s.focus=false;}
    }
    function clear(){s.a=origin();s.b=origin();s.x=s.y=0;s.header=false;}
    function draw(){
      const q=s.query.trim().toLowerCase();
      rows=list.filter(r=>(s.group===null||s.group===r.group)&&(!q||r.name.toLowerCase().includes(q)||
        r.cells.some(p=>P.value(p).toLowerCase().includes(q))));
      get('.pt-total').textContent=rows.length+' 個接腳 × '+mod.instances.length+' 個方塊';
      if(!rows.length){
        grid.innerHTML='<p>沒有符合的接腳。請調整分組或搜尋條件。</p>';
        actions.innerHTML='';status.textContent='';return;
      }
      if([s.a,s.b].some(p=>!rows[p.r]?.cells[p.c]))clear();
      let html='<table><thead><tr><th title="選取畫面上全部接腳和方塊">接腳 <small style="float:right">全選</small></th>';
      mod.instances.forEach((i,c)=>{html+=`<th data-c="${c}" title="選取 ${esc(i.name)}">${esc(i.name)}</th>`;});
      html+='</tr></thead><tbody>';
      rows.forEach(({cells,name,group},r)=>{
        const first=cells[0],bit=cells.every(p=>p.width===first.width)?(first.width==null?'?':first.width===1?'':first.width+'b'):'各欄不同';
        const dir={input:'IN',output:'OUT',inout:'I/O'}[first.direction]||first.direction;
        html+=`<tr><th data-r="${r}" title="選取 ${esc(name)} 整列"><b>${esc(name)}</b><small>${esc([dir,bit,group].filter(Boolean).join(' · '))}</small></th>`;
        cells.forEach((p,c)=>{
          html+=`<td data-r="${r}" data-c="${c}" class="${p.expr?'':'pt-empty'}" title="${esc(P.at(p)+' · '+(p.error||p.width+'b')+' · '+P.value(p))}"><span>${esc(P.value(p))}</span></td>`;
        });
        html+='</tr>';
      });
      grid.innerHTML=html+'</tbody></table>';
      grid.scrollLeft=s.x;grid.scrollTop=s.y;mark();
    }
    function select(to,extend=false){
      if(!rows[to.r]?.cells[to.c])return;
      s.b=to;if(!extend){s.a=to;s.header=false;}mark();
    }
    const cell=({r,c})=>grid.querySelector('tbody').rows[r].cells[c+1];
    function mark(){
      highlight.forEach(n=>n.classList.remove('pt-range','pt-anchor'));highlight=[];
      const a=area(),body=grid.querySelector('tbody');
      for(let r=a.top;r<=a.bottom;r++)for(let c=a.left;c<=a.right;c++){
        const td=body.rows[r].cells[c+1];td.classList.add('pt-range');highlight.push(td);
      }
      if(single())cell(s.a).classList.add('pt-anchor');
      const pin=rows[a.top].cells[a.left],count=highlight.length;
      status.textContent=count===1?P.at(pin)+'  ·  '+(pin.error||pin.width+'b')+'  →  '+P.value(pin):
        '選取 '+count+' 格 · '+P.at(pin)+' 至 '+P.at(rows[a.bottom].cells[a.right]);
      status.title=status.textContent;
      let buttons=count>1?'<button data-pt="copy">複製</button>':'';
      if(a.right>a.left&&pin.expr!=null){
        buttons+='<button data-pt="fill" title="逐列沿用最左欄的接線">向右填滿</button>';
        const nums=P.numbers(pin.expr);
        if(nums.length===1)buttons+='<button data-pt="series" data-token="0">編號 +1</button>';
        else if(nums.length>1){
          buttons+='<small>遞增哪一段</small>';
          nums.forEach((n,i)=>{
            const part=pin.expr.slice(0,n.index).match(/[a-zA-Z]+$/)?.[0]||'';
            buttons+=`<button data-pt="series" data-token="${i}" title="${esc(pin.expr)} 第 ${i+1} 段">${esc(part)}<b>${n[0]}</b> +1</button>`;
          });
        }
      }
      actions.innerHTML=buttons;
    }
    function reveal(){
      if(!rows.length)return;
      const td=cell(s.b).getBoundingClientRect(),corner=grid.querySelector('th').getBoundingClientRect(),box=grid.getBoundingClientRect();
      grid.scrollLeft+=Math.min(0,td.left-corner.right)||Math.max(0,td.right-box.left-grid.clientWidth+2);
      grid.scrollTop+=Math.min(0,td.top-corner.bottom)||Math.max(0,td.bottom-box.top-grid.clientHeight+2);
      s.x=grid.scrollLeft;s.y=grid.scrollTop;
    }
    async function copySelection(){
      grid.focus({preventScroll:true});
      try{await navigator.clipboard.writeText(P.copy(rows,area()));toast('已複製 '+highlight.length+' 格。');}
      catch{if(!document.execCommand('copy'))toast('請用 Ctrl+C 複製。');}
    }
    function edit(initial){
      select(s.a);reveal();
      const td=cell(s.a),p=rows[s.a.r].cells[s.a.c];
      editor=document.createElement('input');editor.id='pt-inline-value';editor.spellcheck=false;editor.setAttribute('aria-label',P.at(p));
      editor.value=initial??(p.expr==null?'':P.value(p));
      td.append(editor);editor.focus();if(initial==null)editor.select();
      editor.onblur=()=>{if(editor&&!finish()&&editor)cancel();};
      status.textContent='Enter 往右 · Tab 往下 · Esc 取消 · NC 不接 · UNSET 清除';
    }
    function cancel(){
      editor.onblur=null;editor.remove();editor=null;mark();
    }
    function finish(next){
      try{
        const pin=rows[s.a.r].cells[s.a.c],raw=editor.value.trim();
        const plan=raw?P.plan(project,[{pin,raw}]):{changes:[],errors:[]};
        if(plan.errors.length)throw Error(plan.errors[0]);
        cancel();
        if(next)select(next);
        if(plan.changes.length){
          s.focus=!!next;commit(plan.changes);
        }else if(next){grid.focus();reveal();}
        return true;
      }catch(e){toast(e.message);return false;}
    }
    function keys(e){
      if(!rows.length||e.isComposing||e.keyCode===229)return;
      if(e.ctrlKey||e.metaKey){
        if(!editor&&e.key.toLowerCase()==='a'){
          e.preventDefault();s.header=true;s.a=origin();select({r:rows.length-1,c:mod.instances.length-1},true);
        }
        return;
      }
      if(e.altKey)return;
      const k=e.key,d=e.shiftKey?-1:1;
      if(k==='Escape'){e.preventDefault();if(editor)cancel();else select(s.a);grid.focus();return;}
      if(k==='Tab'||k==='Enter'){
        if(!editor&&!single())return;
        const next={r:s.a.r+(k==='Tab'?d:0),c:s.a.c+(k==='Enter'?d:0)};
        if(k==='Tab'&&!rows[next.r]&&!editor)return;
        e.preventDefault();
        if(editor)finish(next);else{select(next);reveal();}
      }else if(!editor&&k.startsWith('Arrow')){
        e.preventDefault();
        const from=e.shiftKey?s.b:s.a;
        select({r:from.r+(k==='ArrowDown')-(k==='ArrowUp'),c:from.c+(k==='ArrowRight')-(k==='ArrowLeft')},e.shiftKey);
        reveal();
      }else if(!editor&&(k==='F2'||k.length===1)){
        e.preventDefault();
        if(single())edit(k==='F2'?undefined:k);
      }
    }
    function preview(entries){
      const {diff,errors,changes}=P.plan(project,entries);
      if(!diff.length){toast('沒有接線變更。');return;}
      const bad=errors.length>0;
      const count=new Set(diff.map(d=>d.name.split('.')[0])).size;
      const title='接線預覽 · '+diff.length+' 格';
      const notice=bad?`<p class="a-note a-warn">未套用。${esc(errors[0])}${errors.length>1?' 等 '+errors.length+' 項問題':''}</p>`:'';
      const body=notice+`<div class="pt-summary"><strong>${esc(mod.name)} · ${count} 個方塊</strong><input type="search" placeholder="篩選變更" aria-label="篩選接線變更"></div><div class="pt-diff"></div>`;
      openDialog(title,body,bad?'':'套用 '+diff.length+' 格',()=>{
        if(!host.isConnected||bad)throw Error('工程已變更。請重新預覽。');
        dialog.close();s.focus=true;commit(changes);
      });
      const box=dialog.querySelector('.pt-diff'),query=dialog.querySelector('.pt-summary input');
      let start=0;
      function update(){
        const q=query.value.trim().toLowerCase(),matches=diff.filter(d=>!q||[d.name,d.before,d.after,d.error].join(' ').toLowerCase().includes(q));
        const page=matches.slice(start,start+100);
        box.innerHTML=`<table><thead><tr><th>方塊.接腳</th><th>原接線</th><th>新接線</th></tr></thead><tbody>${page.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.before)}</td><td><strong>${esc(d.after)}</strong>${d.error?'<div class="a-warn">'+esc(d.error)+'</div>':''}</td></tr>`).join('')}</tbody></table>`+
          `<div class="pt-pages">${matches.length?start+1:0}–${start+page.length} / ${matches.length} · 篩選只影響顯示 ${matches.length>100?`<button data-dir="-1" ${start?'':'disabled'}>上一頁</button><button data-dir="1" ${start+100>=matches.length?'disabled':''}>下一頁</button>`:''}</div>`;
        box.scrollTop=0;
      }
      box.onclick=e=>{if(e.target.dataset.dir){start+=Number(e.target.dataset.dir)*100;update();}};
      query.oninput=()=>{start=0;update();};update();
    }
    init();
  }
  root.WIUPortTableUI={mount,snapshot,restore};
})(window);
