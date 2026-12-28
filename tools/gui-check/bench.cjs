const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),root=__dirname,V=process.argv[2]||'163',dir=path.resolve(root,'../../preview/gui-check',V),file=process.argv[3]||'../../preview/WrapItfUp-r'+V+'-offline.html',url=require('url').pathToFileURL(path.resolve(root,file)).href;
if(!/^\d+$/.test(V)) throw new Error("Expected a numeric revision");
fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const errs=[];
const el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),wait=(n=120)=>p.waitForTimeout(n),click=async s=>{await el(s).click();await wait()},go=async a=>{await act(a).click();await wait()},shot=async n=>{await wait();await p.screenshot({path:path.join(dir,n+'.png')})},init=async(width=1366,height=768)=>{p=await b.newPage({offline:true,viewport:{width,height},locale:'zh-TW'});p.setDefaultTimeout(4000);p.on('pageerror',e=>{errs.push(e.message);console.log('error',e.message.slice(0,120))});p.on('dialog',d=>d.accept());await p.goto(url);await wait()};const load=async(file=path.resolve(root,'../../examples/ExampleTop.wiu.json'))=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act("load").click()]);await ch.setFiles(file);await click('dialog [data-dialog="apply"]');await p.locator('dialog[open]').waitFor({state:'hidden'});await wait()};
const r={runs:[],errs},frame=()=>p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(performance.now())))));
try{
 await init(1280,720);p.setDefaultTimeout(25000);await go('system-example');await wait(500);
 await p.evaluate(()=>document.addEventListener('click',e=>{if(e.target.closest('[data-action=graph-table]'))window.tableClick=performance.now()},true));
 for(let i=0;i<6;i++){
 await el('.wiu-design-nav [data-action=graph-table]').click();await el('[data-row-key]').waitFor();
 const m={open:Math.round(await frame()-await p.evaluate(()=>window.tableClick))};
 await p.evaluate(()=>{document.querySelector('#a-filter').addEventListener('input',()=>window.f0=performance.now())});
 await el('#a-filter').fill('core0_awaddr');await p.waitForFunction(()=>!document.querySelector('.r146-row-count')?.innerText.includes('5920 /'));m.search=Math.round(await frame()-await p.evaluate(()=>window.f0));
 m.count=await el('.r146-row-count').innerText();await el('#a-filter').fill('');await p.waitForFunction(()=>document.querySelector('.r146-row-count')?.innerText.includes('5920 /'));await frame();
 m.jump=await p.evaluate(async()=>{const box=document.querySelector('.r146-table-box'),samples=[];for(const f of [.13,.49,.67,.85,1,.73,.37,.22,.05,0]){const t=performance.now();box.scrollTop=box.scrollHeight*f;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));samples.push(Math.round(performance.now()-t));}return samples});
 r.runs.push(m);console.log(m);fs.writeFileSync(path.join(dir,'bench.json'),JSON.stringify(r,null,1));await go('group-view');await wait(320)
 }

} finally {await b.close()}})().catch(e=>{console.error(e.stack.slice(0,1200));process.exitCode=1})
