'use strict';
// node tests/browser/hierarchy-toolbar.cjs <offline.html> [local.wiu.json root child grandchild leaf sibling]
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const demo=require('../../src/hierarchy-demo'),W=require('../../src/workbook');
const [, ,site,fixture,...labels]=process.argv, screenshots=process.env.WIU_SCREENSHOTS;
if(fixture)assert.equal(labels.length,5,'Supply four block names and a sibling when using a custom fixture');
async function run(browser,width) {
  const ctx=await browser.newContext({viewport:{width,height:width===1440?900:720},offline:true,locale:'zh-TW'});
  const p=await ctx.newPage(), errors=[];
  p.setDefaultTimeout(30000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const at=s=>p.locator(s+':visible').first(), project=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const up=p.locator('[data-arch-action=ascend]:visible').last(),inside=at('.object-actions [data-arch-action=descend]');
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const shot=async label=>{
    if(!screenshots)return;
    await p.mouse.move(4,4);await settle();
    await p.screenshot({path:path.join(screenshots,(fixture?'local':'demo')+'-'+label+'-'+width+'.png')});
  };
  const block=name=>p.locator('[data-arch-node]:visible').filter({hasText:name}).first();
  let fixed;
  async function state(parent,child,reason) {
    await settle();
    assert.equal(await up.isVisible(),parent,reason+' parent path');
    assert.equal(await inside.isVisible(),child,reason+' child action');
    if(parent)assert.ok(await up.isEnabled());
    if(child)assert.ok(await inside.isEnabled());
    const row=await at('.wiu-main').evaluate(el=>{
      const buttons=['group-view','system-view','wb-graph','graph-table'].map(k=>el.querySelector('[data-action="'+k+'"]'));
      return {overflow:el.scrollWidth-el.clientWidth,xy:buttons.map(b=>{const r=b.getBoundingClientRect();return [r.x,Math.round(r.y+r.height/2-el.getBoundingClientRect().y-el.getBoundingClientRect().height/2)]})};
    });
    assert.equal(row.xy.length,4);assert.ok(row.overflow<=1,reason+JSON.stringify(row));
    fixed??=row.xy;assert.deepEqual(row.xy,fixed,reason+' moving view controls');
    console.log(width,reason,parent,child);
  }
  try {
    await p.goto(pathToFileURL(path.resolve(site)).href);await at('.wiu-main').waitFor();
    assert.ok(!await up.isVisible()&&!await inside.isVisible(),'No inactive navigation controls at root');
    await state(false,false,'blank');await shot('blank');fixed=undefined;
    const file=fixture||{name:'hierarchy.wiu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(W.envelope(demo.create())))};
    if(!await at('[data-action=load]').count())await at('.wiu-project summary').click();
    const [fc]=await Promise.all([p.waitForEvent('filechooser'),at('[data-action=load]').click()]);
    await fc.setFiles(file);await at('dialog[open] [data-dialog=apply]').click();
    const names=fixture?labels.slice(0,4):['p0','u_ctrl','u_slot','u_select'];
    await at('[data-arch-node]').waitFor();await shot('open');
    if(fixture&&await up.isVisible()){
      await state(true,false,'saved scope');
      await up.click();
    }
    await block(names[0]).waitFor();await state(false,false,'root');
    const initial=await project();
    for(const [i,name] of names.entries()){
      const el=block(name);
      await el.waitFor();await el.click();await state(i>0,i<names.length-1,name);
      await shot('level'+i);
      if(i<names.length-1)await inside.click();
    }
    assert.equal(await p.locator('dialog[open]').count(),0);
    for(let i=names.length-2;i>=0;i--){
      await up.click();await block(names[i]).waitFor();
      await state(i>0,true,'back '+names[i]);
    }
    const sibling=fixture?labels[4]:'p1';
    await block(sibling).click();await state(false,true,'sibling');
    await inside.click();await block(names[1]).waitFor();
    assert.equal(await at('.drawing-path strong[aria-current=page]').textContent(),sibling);
    await state(true,false,'independent sibling');
    await up.click();await block(sibling).waitFor();
    await state(false,true,'sibling restored');
    assert.deepEqual(await project(),initial,'Hierarchy navigation modified the project');
    assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{for(const w of [1440,1280])await run(b,w)}finally{await b.close()}})()
.catch(e=>{console.error(e.stack);process.exitCode=1});
