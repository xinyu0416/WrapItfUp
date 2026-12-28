const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),root=__dirname,V=process.argv[2]||'163',dir=path.resolve(root,'../../preview/gui-check',V),file=process.argv[3]||'../../preview/WrapItfUp-r'+V+'-offline.html',url=require('url').pathToFileURL(path.resolve(root,file)).href;
if(!/^\d+$/.test(V)) throw new Error("Expected a numeric revision");
fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const errs=[];
const el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),wait=(n=120)=>p.waitForTimeout(n),click=async s=>{await el(s).click();await wait()},go=async a=>{await act(a).click();await wait()},shot=async n=>{await wait();await p.screenshot({path:path.join(dir,n+'.png')})},init=async(width=1366,height=768)=>{p=await b.newPage({offline:true,viewport:{width,height},locale:'zh-TW'});p.setDefaultTimeout(4000);p.on('pageerror',e=>{errs.push(e.message);console.log('error',e.message.slice(0,120))});p.on('dialog',d=>d.accept());await p.goto(url);await wait()};const load=async(file=path.resolve(root,'../../examples/ExampleTop.wiu.json'))=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act("load").click()]);await ch.setFiles(file);await click('dialog [data-dialog="apply"]');await p.locator('dialog[open]').waitFor({state:'hidden'});await wait()};
const out={errs},save=()=>fs.writeFileSync(path.join(dir,'tasks.json'),JSON.stringify(out,null,2));
try{
await init(1280,720);await load();
await p.evaluate(()=>{window.cmds=[];document.addEventListener('click',e=>{const el=e.target.closest('button,summary,input');if(el)cmds.push(el.dataset.action||el.dataset.tab||el.innerText||el.type)},true)});
const task=async(name,fn)=>{await p.evaluate(()=>cmds.length=0);await fn();out[name]=await p.evaluate(()=>cmds.slice());save()};
await task('system',async()=>{if(!await el('.wiu-design-nav [data-action=system-view]').isVisible())await go('group-view');await go('system-view');await el('.sy-stage').waitFor()});
await task('table',async()=>{await go('graph-table');await el('#a-filter').waitFor()});
await task('multi',async()=>{await click('tr[data-row-key] [data-pin-select]');await p.locator('tr[data-row-key] [data-pin-select]').nth(1).click();await wait();await act('batch-net').waitFor()});
await go('clear-selection');await go('wb-graph');
await task('collapse',async()=>{await go('rail-toggle');await go('rail-toggle')});
await task('files',async()=>{const [download]=await Promise.all([p.waitForEvent('download'),go('save')]);await download.path()});
await task('export',async()=>{await click('.wiu-export');const [download]=await Promise.all([p.waitForEvent('download'),go('delivery-normal-download')]);await download.saveAs(path.join(dir,'compare.v'))});
await p.close();await init(1024,768);await go('system-example');await wait(380);await go('graph-table');await wait(200);
out.text=await p.evaluate(()=>{let t=document.querySelector('.r132-review-table'),v=[...t.querySelectorAll('tbody tr[data-row-key]')].filter(e=>{let r=e.getBoundingClientRect();return r.bottom<=t.parentElement.getBoundingClientRect().bottom}).slice(0,10);return {n:v.length,netClip:v.filter(r=>{const e=r.querySelector('input[data-connection]');return e.scrollWidth>e.clientWidth+1}).length,dirWrap:v.filter(r=>{const e=r.cells[2].querySelector('span');return e.getBoundingClientRect().height>31}).length,cellOverlap:v.filter(r=>{const e=r.querySelector('input[data-connection]'),a=e.getBoundingClientRect(),b=r.cells[5].getBoundingClientRect();return a.left<b.left||a.right>b.right}).length}});
await el('input[data-connection]').focus();await wait();out.edit=await p.evaluate(()=>{let el=document.activeElement,r=el.getBoundingClientRect(),b=el.closest('td').getBoundingClientRect();return {overhang:Math.max(0,Math.round(b.left-r.left)),width:el.offsetWidth}});await shot('cell-1024');save();
await p.close();await init(390,844);await load();await p.evaluate(()=>{window.cmds=[];document.addEventListener('click',e=>{const el=e.target.closest('button,summary');if(el)cmds.push(el.dataset.action||el.innerText)},true)});
await task('mobileRoute',async()=>{if(!await act('graph-optimize').isVisible())await click('.wiu-graph-tools details.r69-menu:last-of-type summary');await go('graph-optimize');await p.locator('dialog[open]').waitFor({timeout:10000})});
console.log(out);save();

} finally {await b.close()}})().catch(e=>{console.error(e.stack.slice(0,1200));process.exitCode=1})
