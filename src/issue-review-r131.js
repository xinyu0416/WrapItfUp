/* Read-only presentation of the same validation objects used by export. */
(function(root){'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rows(project,issues){
 const byId=items=>new Map((items||[]).map(x=>[x.id,x]));
 const instances=byId(project.instances),nets=byId(project.nets),modules=byId(project.modules),connections=byId(project.connections);
 const portBindings=new Map(),ports=new Map();
 for(const c of project.connections||[])portBindings.set(c.instance+'::'+c.port,c);
 for(const m of project.modules||[]){
   modules.set(m.name,m);
   for(const port of m.ports||[])ports.set(m.name+'::'+port.name,port);
 }
 return issues.map(issue=>{
   const r=issue.ref||{},c=r.type==='connection'?connections.get(r.id):null;
   const id=c?.instance||r.id,pin=c?.port||r.port,instance=instances.get(id),net=nets.get(id),mod=modules.get(id);
   const key=pin&&instance?id+'::'+pin:'',binding=c||portBindings.get(key),group=ports.get(instance?.module+'::'+pin)?.group;
   return {issue,key,group:typeof group==='string'?group:'',owner:instance?.name||mod?.name||(net?'Top / net':r.type||'專案'),
     signal:pin||net?.name||r.parameter||'—',binding:pin?(binding?binding.expr===''?'刻意不接 NC':binding.expr:'未設定'):'—',
     reason:issue.code==='UNCONFIGURED_PIN'&&root.document?.documentElement?.lang!=='en'?'尚未選擇接線、固定值或刻意不接 NC':root.WIUCheckDisplay?.message(issue)||issue.message};
 });
}
function render(project,issues,{help={},issueKey=()=>''}={}){if(!issues.length)return '<p class="a-note">✓ 此步驟沒有發現問題。</p>';return '<div class="r131-issues"><table aria-label="接線問題明細"><thead><tr><th>狀態</th><th>Instance／物件</th><th>訊號／接腳</th><th>目前設定</th><th>問題原因</th><th>操作</th></tr></thead><tbody>'+rows(project,issues).map(r=>'<tr data-issue-row><td>'+(r.issue.code==='UNCONFIGURED_PIN'?'待接':r.issue.severity==='error'?'錯誤':'提醒')+'</td><td><code>'+esc(r.owner)+'</code></td><td><code>'+esc(r.signal)+'</code></td><td>'+esc(r.binding)+'</td><td>'+esc(r.reason)+(help[r.issue.code]&&root.document?.documentElement?.lang!=='en'?'<details><summary>處理說明</summary><p>'+esc(help[r.issue.code])+'</p></details>':'')+'</td><td>'+(root.WIUCheckDisplay?.driverButtons(r.issue,esc)|| (r.issue.ref?'<button data-action="issue-locate" data-issue-key="'+esc(issueKey(r.issue))+'" data-ref="'+esc(JSON.stringify(r.issue.ref))+'">前往修正</button>':''))+'</td></tr>').join('')+'</tbody></table></div>';}
const api={rows,render};root.WIUIssueReview=api;if(typeof module==='object')module.exports=api;
})(globalThis);
