const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),root=__dirname,V=process.argv[2]||'163',dir=path.resolve(root,'../../preview/gui-check',V),file=process.argv[3]||'../../preview/WrapItfUp-r'+V+'-offline.html',url=require('url').pathToFileURL(path.resolve(root,file)).href;
if(!/^\d+$/.test(V)) throw new Error("Expected a numeric revision");
fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const errs=[];
const el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),wait=(n=120)=>p.waitForTimeout(n),click=async s=>{await el(s).click();await wait()},go=async a=>{await act(a).click();await wait()},shot=async n=>{await wait();await p.screenshot({path:path.join(dir,n+'.png')})},init=async(width=1366,height=768)=>{p=await b.newPage({offline:true,viewport:{width,height},locale:'zh-TW'});p.setDefaultTimeout(4000);p.on('pageerror',e=>{errs.push(e.message);console.log('error',e.message.slice(0,120))});p.on('dialog',d=>d.accept());await p.goto(url);await wait()};const load=async(file=path.resolve(root,'../../examples/ExampleTop.wiu.json'))=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act("load").click()]);await ch.setFiles(file);await click('dialog [data-dialog="apply"]');await p.locator('dialog[open]').waitFor({state:'hidden'});await wait()};
const data=[],sizes=[[1280,720],[1024,768],[390,844],[1366,768],[1440,900],[1920,1080]],key=async v=>{await p.keyboard.press(v);await wait()};
const measure=async(mode)=>p.evaluate(mode=>{
const all=(s,root=document)=>[...root.querySelectorAll(s)].filter(q=>q.getClientRects().length&&q.getBoundingClientRect().width>0&&!q.closest('details:not([open])>div')),q=s=>all(s)[0],rect=x=>x?.getBoundingClientRect(),size=x=>x?[x.clientWidth,x.clientHeight]:null;
const canvas=q('.wb-canvas-scroll'),stage=q('.sy-stage'),box=q('.r146-table-box'),side=q('.sy-side'),svg=q('.sy-paper svg'),table=q('table.r132-review-table'),headerHeight=rect(q('.r132-review-table thead'))?.height;
const full=(s,parent,h=0)=>parent?all(s).filter(el=>rect(el).top>=rect(parent).top+h-1&&rect(el).bottom<=rect(parent).top+parent.clientHeight+1).length:null;
const bars={},clip=[],miss=[],overlap=[];
for(const sel of ['.wiu-main','.wiu-graph-tools','.r141-toolbar','.r146-table-tools','.module-tools','.sy-head','.sy-tools']){
 let a=q(sel);if(!a)continue;
 let items=all('button,summary,input,select',a).filter(e=>!e.closest('details>div')&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden');
 let ys=[];for(let [i,el] of items.entries()){let r=rect(el),y=r.y+r.height/2,id=el.dataset.action||el.id||el.innerText.trim().slice(0,9);
 if(!ys.some(k=>Math.abs(k-y)<9))ys.push(y);
 if(r.left<-.5||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5)miss.push(id);
 if(el.matches('button,summary')&&el.scrollWidth>el.clientWidth+2)clip.push(id);
 if(items.slice(i+1).some(b=>{let t=rect(b);return Math.min(t.right,r.right)-Math.max(r.left,t.left)>2&&Math.min(t.bottom,r.bottom)-Math.max(t.top,r.top)>2}))overlap.push(id)}
 bars[sel]=[ys.length,Math.max(0,a.scrollWidth-a.clientWidth),a.offsetHeight];
}
return {mode,bars,clip,miss,overlap,canvas:size(canvas),area:size(q('.a-shell')),rail:size(q('.wb-rail')),stage:size(stage),side:size(side),svg:svg?.getAttribute('viewBox'),axes:full('[data-sys=detail]',side),box:size(box),rows:full('tr[data-row-key]',box,headerHeight),scrollX:box?box.scrollWidth-box.clientWidth:null,count:q('.r146-row-count')?.innerText,modules:full('.wb-module-entry',q('.wb-rail')),system:!!q('.wiu-design-nav [data-action=system-view]'),buttons:all('.wiu-main button,.wiu-design-nav button').length,body:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
},mode);
const persist=()=>fs.writeFileSync(path.join(dir,'metrics.json'),JSON.stringify({data,errs},null,2));
const view=async a=>{const t=el('.wiu-design-nav [data-action="'+a+'"],.wiu-segment [data-action="'+a+'"]');await t.click();await wait()};
try{for(let [w,h] of sizes){
let r={w,h};data.push(r);
try{await init(w,h);await shot('start-'+w);await load();await shot('wiring-'+w);r.graph=await measure('graph');
await view('group-view');await shot('overview-'+w);r.group=await measure('group');await p.close();
await init(w,h);await go('system-example');await wait(280);await shot('soc-'+w);r.soc=await measure('soc');
if(w===1024){await go('rail-toggle');await wait(210);r.focus=await measure('focus');await shot('wide-'+w);await go('rail-toggle')}
try{
await click('[data-sys=detail]');await p.locator('[data-sys=signal]').filter({hasText:'core0_awaddr'}).first().click();await wait(180);await shot('trace-'+w);
r.endpoint=await p.locator('.sy-net').evaluate(e=>({lines:e.innerText.split('\n').slice(0,9),onScreen:[...e.querySelectorAll(':scope>code')].every(k=>{let r=k.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>0})}));
}catch(e){r.traceError=e.message.slice(0,110)}
let t=Date.now();await view('graph-table');await p.locator('.r132-review-table tr[data-row-key]').first().waitFor();r.tableTime=Date.now()-t;await shot('rows-'+w);r.table=await measure('table');
await click('tr[data-row-key] [data-pin-select]');await p.locator('tr[data-row-key] [data-pin-select]').nth(1).click();await wait();r.selected=await measure('selection');await shot('batch-'+w);
console.log(w,r.graph.canvas,r.soc.svg,r.table.rows,r.traceError||r.endpoint?.onScreen);
}catch(e){console.error(w,e.message.slice(0,200));r.error=e.message.slice(0,150);await shot('failed-'+w)}finally{await p.close();persist()}
}
} finally {await b.close()}})().catch(e=>{console.error(e.stack.slice(0,1200));process.exitCode=1})
