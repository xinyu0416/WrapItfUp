const path=require('path'),fs=require('fs'),{chromium}=require('playwright');
const file=v=>require('url').pathToFileURL(path.resolve('preview/WrapItfUp-r'+v+'-offline.html')).href;
const sizes=[[1658,746],[1280,720],[1024,768],[390,844],[1366,768],[1440,900],[1920,1080]];
function survey(){
 const q=s=>[...document.querySelectorAll(s)],vis=n=>n.getClientRects().length>0&&n.offsetWidth>0&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('details:not([open])>div,details:not([open])>button');
 const name=n=>n.dataset.action||n.dataset.archAction||n.dataset.sys||n.dataset.tab||n.id||n.textContent.trim().slice(0,20);
 const tags=q('button[data-action],button[data-sys],button[data-arch-action],button[data-tab]').filter(n=>!n.closest('dialog,[hidden],#r111-find,.fg-tool-results,template')&&name(n));
 const uniq=xs=>[...new Set(xs)].sort();
 const action=uniq(tags.map(name)),shown=uniq(tags.filter(vis).map(name));
 const rgb=s=>s.match(/[\d.]+/g)?.map(Number)||[0,0,0,0],lum=c=>c.slice(0,3).map(t=>t/255).reduce((v,i,k)=>v+[.2126,.7152,.0722][k]*(i<.04045?i/12.92:((i+.055)/1.055)**2.4),0);
 const contrast=[],cut=[],off=[],blank=[],blocked=[];
 for(const n of q('button,summary,input[type=search],select,.a-badge,th,.r132-group,.r132-instance,.r132-endpoint strong,.r146-external')){
 if(n.matches('#presentExit,#presentFit')||!vis(n)||n.disabled||n.closest('svg,option,.wb-canvas-scroll,.sy-paper,dialog:not([open])'))continue;
 const r=n.getBoundingClientRect();if(r.bottom<0||r.top>=innerHeight)continue;
 const key=name(n)||n.getAttribute('aria-label')||n.className;
 let c=rgb(getComputedStyle(n).color),bg,t=n;for(;t;t=t.parentElement){bg=rgb(getComputedStyle(t).backgroundColor);if(bg[3]!==0)break}
 if(!t)bg=[255,255,255];let a=lum(c),b=lum(bg),cr=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 if(cr<4.5&&n.textContent.trim()&&!(n.matches('summary')&&n.parentElement.open))contrast.push(key+'@'+cr.toFixed(1));
 if(n.matches('button,summary,th')&&n.scrollWidth>n.clientWidth+2)cut.push(key);
 if(n.matches('button,summary')&&(!n.innerText.trim()&&!n.querySelector('svg,img')&&!n.getAttribute('aria-label')&&!n.title))blank.push(key);
 if(!n.closest('.sy-side,.wb-rail,.r146-table-box,.r146-context,.wiu-segment,.sy-body')){if(r.right>innerWidth+1||r.x<0)off.push(key);
 if(n.matches('button,select,summary')&&r.bottom<innerHeight&&r.y>1&&r.right<=innerWidth&&r.left>=0){let hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(hit&&!n.contains(hit)&&!hit.contains(n))blocked.push(key+'@'+hit.tagName+'.'+String(hit.className).slice(0,18))}
 }
 }
 let pts=q('.r132-endpoint').filter(vis),box=document.querySelector('.r146-table-box'),head=document.querySelector('.r132-review-table thead th');
 return {action,shown,low:uniq(contrast),cut:uniq(cut),blank:uniq(blank),off:uniq(off),blocked:uniq(blocked),v:pts.filter(e=>e.scrollHeight>e.clientHeight&&getComputedStyle(e).overflowY==='auto').length,h:pts.filter(e=>e.scrollWidth>e.clientWidth+1).length,rows:box&&head?q('tr[data-row-key]').filter(n=>n.getBoundingClientRect().top>=head.getBoundingClientRect().bottom-1&&n.getBoundingClientRect().bottom<=box.getBoundingClientRect().top+box.clientHeight+1).length:null}
}
(async()=>{let b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});try{
for(const ver of (process.argv.length>2?process.argv.slice(2):['163'])){if(!/^\d+$/.test(ver))throw Error('Numeric version required');
 let p,errors=[],results={},folder='preview/gui-check/'+ver;fs.mkdirSync(folder,{recursive:true});
 const start=async()=>{p=await b.newPage({offline:true,colorScheme:'dark',viewport:{width:1658,height:746}});p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));await p.goto(file(ver));await p.addStyleTag({content:'html{color-scheme:dark}'});await wait()};
 const wait=(ms=130)=>p.waitForTimeout(ms),el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),go=async a=>{await act(a).click();await wait(250)};
 const scan=async n=>{results[n]={};for(const [width,height] of sizes){await p.setViewportSize({width,height});await p.mouse.move(0,0);await wait(160);results[n][width]=await p.evaluate(survey);
 if(ver==='163'&&[1658,1024,390].includes(width))await p.screenshot({path:folder+'/'+n+width+'.png'})}
 fs.writeFileSync(folder+'/audit.json',JSON.stringify({results,errors},null,1));console.log(ver,n,'ok');
 await p.setViewportSize({width:1658,height:746});await wait(200)};
 await start();await scan('home');
 const [ch]=await Promise.all([p.waitForEvent('filechooser'),act('load').click()]);await ch.setFiles(path.resolve('examples/ExampleTop.wiu.json'));await el('dialog [data-dialog=apply]').click();await wait(380);await scan('wiring');
 await go('group-view');await scan('overview');await go('graph-table');await scan('table');await el('[data-pin-select]').click();await scan('select');await go('clear-selection');await go('wb-graph');if(!(await el('.wiu-design-nav [data-id=top]').count()))await go('rail-toggle');await el('.wiu-design-nav [data-id=top]').click();await wait(300);await scan('interface');await p.close();
 await start();await go('system-example');await wait(420);await scan('system');await go('graph-table');await wait(400);await scan('large');await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})


