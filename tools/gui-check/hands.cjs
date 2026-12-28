const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const v=process.argv[2]||'163',url=require('url').pathToFileURL(path.resolve('preview/WrapItfUp-r'+v+'-offline.html')).href,dir=path.resolve('preview/walkthrough',v);fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});let p;const out={errors:[],views:{}};
const wait=async(ms=170)=>p.waitForTimeout(ms),el=s=>p.locator(s+':visible').first(),act=a=>el('[data-action="'+a+'"]'),go=async a=>{await act(a).click();await wait(300)},click=async s=>{await el(s).click();await wait()},shot=async n=>{await p.mouse.move(0,0);await wait();await p.screenshot({path:path.join(dir,n+'.png')});out.views[n]=await p.evaluate(()=>{let v={};for(const s of ['.wiu-graph-tools','.r141-toolbar','.r141-selection','.sy-head','.sy-tools','.sy-stage','.slides-dock','.r141-picture','.wiu-design-nav']){const x=document.querySelector(s);if(!x||!x.clientWidth)continue;v[s]=[x.clientWidth,x.clientHeight,x.scrollWidth-x.clientWidth,x.scrollHeight-x.clientHeight]};return v})},init=async()=>{p=await b.newPage({offline:true,viewport:{width:1280,height:720},locale:'zh-TW'});p.setDefaultTimeout(6000);p.on('pageerror',e=>out.errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await wait()};
const load=async()=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),act('load').click()]);await ch.setFiles(path.resolve('examples/ExampleTop.wiu.json'));await click('dialog [data-dialog="apply"]');await wait(350)};
const save=async(s,n)=>{const [d]=await Promise.all([p.waitForEvent('download'),click(s)]);await d.saveAs(path.join(dir,n));out[n]=d.suggestedFilename()};
try{
 await init();await go('system-example');await wait(400);
 const signature=()=>p.evaluate(()=>JSON.stringify(__WIU_ASSEMBLY__.getProject().connections)),before=await signature();
 const bounds=async s=>el(s).evaluate(x=>{let r=x.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)});
 const text=()=>el('.wiu-deck svg').innerText().catch(()=>el('.wiu-deck svg').textContent());
 const resize=async (width,height)=>{await p.setViewportSize({width,height});await wait(350)};
 await save('[data-sys=png]','system-original.png');
 await click('.slides-dock .slide-entry');
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async a=>{const blob=await a[0].getType('image/png');const bitmap=await createImageBitmap(blob);window._img=[bitmap.width,bitmap.height,blob.type];bitmap.close()}}}));
 await click('[data-deck=copy]');await p.waitForFunction(()=>!!window._img);out.copied=await p.evaluate(()=>window._img);assert.deepEqual(out.copied,[3200,1800,'image/png']);
 await click('[data-deck=only]');await shot('clean');out.clean=await bounds('.deck-only svg');assert.equal(await el('[data-deck=close]').count(),0);await p.keyboard.press('Escape');await wait();assert.equal(await el('[data-deck=close]').count(),1);
 await click('[data-deck=detail]');let first=await text();assert(!first.includes('undefined'));await p.keyboard.press('ArrowRight');await wait();assert.notEqual(first,await text());await p.keyboard.press('ArrowLeft');await wait();assert.equal(first,await text());
 await el('[data-deck=filter]').fill('no_such_item_447');await wait();assert(await el('[data-deck=png]').isDisabled());
 await el('[data-deck=filter]').fill('core0_awaddr');await wait();assert((await text()).includes('m_axi_awaddr[31:0]'));assert.equal(await el('[data-deck=index]').innerText(),'1 / 1');await shot('filtered');out.slideSearch=true;
 await click('[data-deck=detail]');await el('[data-deck=choice]').selectOption({label:'Memory'});await wait();assert((await text()).includes('Memory 與'));await click('[data-deck=close]');
 await p.locator('[data-sys=layer]:visible').filter({hasText:/Clock/}).first().click();await wait();await click('.slide-entry');assert((await text()).includes('Clock')&&!(await text()).includes('AXI'));await click('[data-deck=close]');
 await click('[data-sys=layer][data-key=all]');await go('group-view');await wait(450);
 const z=async()=>el('[data-arch-zoom]').innerText(),nodes=()=>p.locator('g[data-arch-node]').count();
 out.full=[await nodes(),await z()];const hub=await p.locator('[data-arch-pick] option').filter({hasText:/^hub_inst_0$/}).getAttribute('value');await el('[data-arch-pick]').selectOption(hub);await wait(380);await shot('focused');out.focus=[await nodes(),await z()];assert(out.focus[0]>1&&out.focus[0]<out.full[0]);assert(parseInt(out.focus[1])>parseInt(out.full[1]));
 await click('.slide-entry');assert((await text()).includes('hub_inst_0 的直接連線'));await click('[data-deck=close]');
 await click('[data-arch-action=back]');assert.equal(await nodes(),out.full[0]);await click('.r141-filter summary');out.filter=await bounds('.r141-filter-content');await shot('filters');assert(out.filter[0]>=0&&out.filter[2]<=1280);await click('.r141-filter summary');
 await resize(390,844);await shot('mobile-dense');out.narrowZoom=await z();await click('.slide-entry');out.mobile=await bounds('dialog.wiu-deck');await shot('mobile-slide');assert(out.mobile[0]>=0&&out.mobile[2]<=390);await click('[data-deck=close]');await resize(1366,768);out.returnZoom=await z();
 assert.equal(before,await signature());out.dataStable=true;
 await p.close();await init();await load();await go('group-view');await resize(390,844);out.phoneExample=await z();await shot('resize-arch');await save('[data-arch-action=svg]','example-mobile.svg');await resize(1280,720);await click('[data-arch-action=toggle-map]');await wait(280);await click('.slide-entry');await shot('group-ports');await click('[data-deck=detail]');let s=await text();assert(!s.includes('undefined'));out.portDetail=s.slice(0,430);await click('[data-deck=close]');assert.deepEqual(out.errors,[]);out.pass=true;
}finally{console.log(JSON.stringify({...out,views:undefined}));fs.writeFileSync(path.join(dir,'hands.json'),JSON.stringify(out,null,2));await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})

