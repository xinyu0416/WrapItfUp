/* A page tool can suggest a batch. Only the editor's own Apply action commits it. */
(function(root){
 'use strict';
 const A=root.WIUAgent;
 const template=`<section class="agent156">
   <div class="ai-summary"><b></b><span></span></div>
   <p>貼上 AI 給的 JSON, 先核對接線與影響範圍. 套用後可用 Ctrl+Z 一次復原.</p>
   <div class="ai-row"><label for="ai-batch">修改指令</label><button type="button" data-ai="sample">帶入改名範例</button></div>
   <textarea id="ai-batch" spellcheck="false" rows="4" placeholder='{"commands":[{"op":"renameNet","name":"old_name","to":"new_name"}]}'></textarea>
   <div class="ai-row"><button type="button" data-ai="preview">預覽修改</button><span data-ai="hint" role="status"></span></div>
   <div data-ai="result" aria-live="polite"></div>
   <details><summary>讓 AI 讀取這份工程</summary>
     <p data-ai="status"></p>
     <button type="button" data-ai="toggle">允許本次讀取</button>
     <p>支援 WebMCP 的用戶端可讀取本工程的架構圖、接腳與連線, 也可提出排版或接線修改. 請確認用戶端可接觸這些資料. 關閉視窗即停止授權.</p>
     <p>本機 MCP 可在專案包執行 SETUP-MCP-WINDOWS.cmd 後設定. 用 Ctrl+S 儲存, 將 .wiu.json 放到使用者目錄下的 WrapItfUp-MCP/imports. 用戶端的編輯副本和本頁分開.</p>
   </details>
 </section>`;
 const value=v=>v===null?'未接':v===''?'明確空接':String(v);
 const label=x=>x.op==='layoutBlock'?x.instance+' · 架構圖 '+JSON.stringify(x.after):
   x.op==='resetLayout'?'自動排列架構圖 · '+x.blocks+' 個自訂方塊':x.op==='connect'?x.instance+'.'+x.port+'　'+value(x.before)+' → '+value(x.after):
   x.op==='addNet'?'新增 '+x.direction+' '+x.name+x.range:x.before+' → '+x.after+'　('+x.changedBindings+' 個接腳)';
 function open({dialog,openDialog,read,apply}){
   const source=read(),snapshot=JSON.stringify(source);
   let pending=null,controller=null;
   function active(){
     if(!dialog.open||!box.isConnected||snapshot!==JSON.stringify(read()))throw Error('工程或視窗已變更, 請重新開啟.');
   }
   openDialog('AI 接線助手',template,'套用修改',()=>{
     active();
     if(!pending||pending.input!==input.value)throw Error('請重新預覽修改.');
     apply(pending.next,pending.layoutOnly);stop();dialog.close();
   });
   const el=q=>dialog.querySelector(q),find=k=>el('[data-ai="'+k+'"]');
   const box=el('.agent156'),input=el('#ai-batch'),accept=el('[data-dialog="apply"]');
   const output=find('result'),hint=find('hint'),sample=find('sample'),status=find('status'),toggle=find('toggle');
   el('.ai-summary b').textContent=source.top;
   el('.ai-summary span').textContent=source.instances.length+' 個實例 · '+source.nets.length+' 條訊號';
   function reset(){
     pending=null;accept.disabled=true;hint.textContent='';output.replaceChildren();output.className='';
   }
   function line(tag,text){const e=document.createElement(tag);e.textContent=text;output.append(e);}
   function preview(){
     reset();
     try{
       active();
       const args=JSON.parse(input.value);
       A.check(A.obj(A.edit,['commands']),args);
       const {next,preview:r}=A.simulate(source,args);
       hint.textContent=r.changes.length+' 項修改 · '+r.errors+' 個錯誤 ('+r.newErrors+' 新增) · '+r.warnings+' 個提醒';
       output.className=r.canApply?'ai-ready':'ai-blocked';
       line('b',(r.affectedCount>1?'共用定義 · 影響 '+r.affectedCount+' 條路徑':'修改位置')+'　'+r.affectedPaths.map(p=>['Top',...p].join(' / ')).join(', '));
       if(r.affectedCount>r.affectedPaths.length)line('small','顯示前 '+r.affectedPaths.length+' 條路徑');
       for(const x of r.changes)line('code',label(x));
       for(const x of r.firstNewErrors)line('div',x.message);
       if(r.layoutWarnings)line('div',r.layoutWarnings+' 處架構圖間距或路徑待確認');
       if(r.canApply){pending={next,layoutOnly:r.layoutOnly,input:input.value};accept.disabled=false;}
       return r;
     }catch(e){
       hint.textContent=e instanceof SyntaxError?'請貼上完整 JSON, 不含 Markdown 標記.':e.message;
       return null;
     }
   }
   reset();input.addEventListener('input',reset);
   const n=source.nets.find(n=>n.name==='normal_2')||source.nets[0];
   sample.disabled=!n;
   sample.onclick=()=>{
     if(!n)return;
     let to=n.name+'_review';
     while(source.nets.some(t=>t.name===to))to+='_1';
     input.value=JSON.stringify({commands:[{op:'renameNet',name:n.name,to}]});
     preview();
   };
   find('preview').onclick=preview;
   const ctx=document.modelContext||navigator.modelContext;
   function stop(){
     controller?.abort();controller=null;
     toggle.textContent='允許本次讀取';
     status.textContent='目前未授權. 只在這個視窗開啟期間提供工具.';
   }
   stop();
   if(!ctx?.registerTool){
     status.textContent='目前瀏覽器沒有提供 WebMCP. 仍可貼上指令或使用本機 MCP.';
     toggle.hidden=true;
   }
   dialog.addEventListener('close',stop,{once:true});
   toggle.onclick=async()=>{
     if(controller){stop();return;}
     controller=new AbortController();
     const {signal}=controller;
     const proposal=A.tool('wiu_propose','Stage a preview for human review in the editor. The user must click Apply. No automatic commit.',A.obj(A.edit,['commands']),false);
     try{
       for(const t of [...A.tools,proposal]){
         if(signal.aborted)return;
         await ctx.registerTool({name:t.name,description:t.description,inputSchema:t.inputSchema,
           execute:async (args={},options={})=>{
             if(options.signal?.aborted||signal.aborted)throw Error('Access ended');
             active();
             if(t!==proposal)return A.inspect(source,t.name,args);
             if(input.value.trim())throw Error('Editor already contains a proposal. Ask the user to clear it first.');
             A.check(t.inputSchema,args);
             input.value=JSON.stringify(args,null,2);
             const r=preview();
             if(!r)throw Error(hint.textContent);
             return {...r,applied:false,needsUserAction:true};
           }},{signal});
       }
       if(signal.aborted)return;
       status.textContent='已開放 6 個工具. AI 可以讀取、檢查和提案, 需由你套用.';
       toggle.textContent='停止讀取';
     }catch(e){
       if(signal.aborted)return;
       stop();status.textContent='無法啟用 WebMCP. '+e.message;
     }
   };
 }
 root.WIUAgentPanel={open};
})(globalThis);
