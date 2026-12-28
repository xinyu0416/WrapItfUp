'use strict';
// node tests/browser/boundary-edit.cjs <offline.html> [soc_full.v]
const {chromium}=require('playwright'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const workbook=require('../../src/workbook');
const [site,rtl]=process.argv.slice(2);
const ports=['psel','penable','pwrite','paddr','pwdata','prdata','pready','pslverr'];
function sample(){
  function pins(prefix){return ports.map((n,i)=> (i<5?'input':'output')+' wire '+(i===3?'[15:0] ':i===4||i===5?'[31:0] ':'')+prefix+n).join(', ')}
  const text='module apb_xbar('+pins('s_')+', output wire [31:0] data); endmodule\nmodule receiver(input wire [31:0] data); endmodule\n'+
    'module test_chip('+pins('cpu_apb_')+'); wire [31:0] d; receiver u_receiver(.data(d)); apb_xbar u_apb_xbar(.data(d), '+ports.map(n=>'.s_'+n+'(cpu_apb_'+n+')').join(', ')+'); endmodule';
  return {name:'boundary.v',mimeType:'text/plain',buffer:Buffer.from(text)};
}
async function test(b){
  const p=await b.newPage({offline:true,viewport:{width:1440,height:900},locale:'zh-TW'}),errors=[];
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const at=s=>p.locator(s+':visible').first(),get=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const apply=async()=>{await at('dialog[open] [data-dialog=apply]').click();await settle()};
  const label='APB cpu_apb*';
  // Use the positions on the rendered SVG. Neither the DOM order nor the new
  // branch key format is part of this test's contract.
  const parts=p.locator('[data-group-picture] [data-arch-edge] [data-arch-part=label] text').filter({hasText:/cpu_apb|MY_BUS|SAVED_BUS/});
  async function branches(){
    const rows=await parts.evaluateAll(labels=>labels.map((el,i)=>{
      const g=el.closest('[data-arch-edge]'),line=g.querySelector('path[data-group-wire]');
      const ends=[line.getPointAtLength(0),line.getPointAtLength(line.getTotalLength())];
      const arrows=[...g.querySelectorAll('path[fill]:not([fill=none])')].map(t=>t.getPointAtLength(0));
      const style=ends.map(a=>arrows.some(b=>Math.hypot(b.x-a.x,b.y-a.y)<.1));
      return {i,x:el.getBoundingClientRect().x,name:el.textContent.replace(/\s+32b$/,'').trim(),style};
    }).sort((a,b)=>a.x-b.x));
    assert.equal(rows.length,2,JSON.stringify(rows));return rows;
  }
  async function edit(side,command){
    const row=(await branches())[side],el=parts.nth(row.i);
    if(command==='name'){
      await el.dblclick();
      const input=at('.inline168 input');assert.equal(await input.inputValue(),row.name);
      await input.fill('MY_BUS');await input.press('Enter');
    }else{
      await el.click({button:'right'});await at('[data-context170='+command+']').click();
    }
    await settle();
  }
  async function check(side,command){
    const original=await get(),before=await branches(),other=1-side;
    await edit(side,command);
    const result=await branches();
    const names=before.map(r=>r.name),styles=before.map(r=>r.style);
    if(command==='name')names[side]='MY_BUS';
    else if(command==='both')styles[side]=styles[side].every(Boolean)?normal[side]:[true,true];
    else styles[side]=styles[side].slice().reverse();
    console.log(side?'right':'left',command,JSON.stringify(result.map(r=>[r.name,r.style])));
    assert.deepEqual(result.map(r=>r.name),names,'A branch name leaked to the opposite branch or failed to update');
    assert.deepEqual(result.map(r=>r.style),styles,'Arrowheads do not match the edited branch');
    assert.deepEqual(result[other].style,before[other].style);
    await p.keyboard.press('Control+z');await settle();
    assert.deepEqual(await get(),original,'Undo did not restore the complete project');
    if(await at('.r141-details').count()){await p.keyboard.press('Escape');await settle()}
    console.log('PASS independent edit and full undo');
  }
  await p.goto(pathToFileURL(path.resolve(site)).href);
  await at('[data-action=import-rtl]').click();
  await p.locator('#r118-intake-files').setInputFiles(rtl?path.resolve(rtl):sample());
  await apply();await at('#r166-import-mode').waitFor();await apply();
  await parts.first().waitFor();await settle();
  const initial=await get(),rows=await branches(),normal=rows.map(r=>r.style);
  assert.deepEqual(rows.map(r=>r.name),[label,label]);
  assert.ok(normal.every(a=>a.filter(Boolean).length===1));
  for(const op of ['name','both','reverse'])for(const i of [0,1])await check(i,op);

  const old=structuredClone(initial),inst=old.instances.find(i=>i.name==='u_apb_xbar');
  const shared=JSON.stringify(['flow',JSON.stringify(['instance',inst.id]),JSON.stringify(['top']),'bus','APB cpu_apb']);
  old.workbook.displayNames={edges:{[shared]:'SAVED_BUS'}};
  old.workbook.wireStyles={[shared]:{bidirectional:true}};
  const saved=workbook.envelope(old,{tab:'groupGraph',groupLayer:'path'});
  if(!await at('[data-action=load]').count())await at('.wiu-project summary').click();
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),at('[data-action=load]').click()]);
  await chooser.setFiles({name:'legacy.wiu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
  await apply();await settle();
  assert.deepEqual(await get(),saved.project,'The act of opening a legacy project must not migrate it');
  const legacy=await branches();
  assert.deepEqual(legacy.map(r=>r.name),['SAVED_BUS','SAVED_BUS']);
  assert.deepEqual(legacy.map(r=>r.style),[[true,true],[true,true]]);
  for(const op of ['name','both'])for(const i of [0,1])await check(i,op);
  assert.deepEqual(errors,[]);
  console.log('PASS legacy load, branch edits, undo, no browser errors');
}
(async()=>{const b=await chromium.launch({channel:'chrome'});try{await test(b)}finally{await b.close()}})().catch(e=>{console.error(e.stack?.slice(0,1100));process.exitCode=1});
