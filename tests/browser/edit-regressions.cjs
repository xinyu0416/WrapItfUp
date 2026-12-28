'use strict';
// node tests/browser/edit-regressions.cjs [offline.html] [1,2,4,5,6]
// node tests/browser/edit-regressions.cjs offline.html gestures
// Independent, synthetic fixtures. #3 is a Node test against the MCP core.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../../preview/WrapItfUp-r'+require('../../src/release').number+'-offline.html'));
const requested=(process.argv[3]||'1,2,4,5,6,gestures').split(',');
const changes=(a,b,key='')=>same(a,b)?[]:!a||!b||typeof a!=='object'||typeof b!=='object'?
  [{key,before:a,after:b}]:[...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>changes(a[k],b[k],key+'/'+k));
const rtl=[
 'module src(input wire clk,output wire [127:0] q);endmodule',
 'module dst(input wire clk,input wire [127:0] d,output wire y);endmodule',
 'module pair(input wire clk,output wire done);wire [127:0] BUS;',
 'src cpu_inst(.clk(clk),.q(BUS));dst ddr_inst(.clk(clk),.d(BUS),.y(done));',
 'endmodule'
].join('\n');
async function run(b,id,action,fixture){
  const c=await b.newContext({offline:true,locale:'zh-TW',viewport:{width:1440,height:900},acceptDownloads:true});
  const p=await c.newPage(),r={id,action,fixture,pass:false,errors:[],downloads:[]};
  p.setDefaultTimeout(22000);
  p.on('pageerror',e=>r.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text())});
  p.on('dialog',d=>d.accept());
  p.on('download',d=>r.downloads.push(d.suggestedFilename()));
  const pause=(n=175)=>p.waitForTimeout(n),one=s=>p.locator(s+':visible').first();
  const click=async s=>{await one(s).click();await pause()},act=k=>click('[data-action='+k+']');
  const key=async k=>{await p.keyboard.press(k);await pause()};
  const data=()=>p.evaluate(()=>window.__WIU_ASSEMBLY__.getProject());
  const auto='[data-arch-action=reset-layout]',edit='.inline168 input';
  const panel='[data-wire171=width]',width='[data-arch-part=width]';
  const pins=async()=>{
    await p.locator('details').filter({has:p.locator('[data-action=wb-graph]')}).locator('summary:visible').first().click();
    await act('wb-graph');await one('[data-graph-drag]').waitFor();await pause(450);
  };
  try{
    await p.goto(pathToFileURL(file).href);
    await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
    if(id==='4'){
      for(const name of ['CPU','RAM']){
        await act('arch-add');await one(edit).fill(name);await key('Enter');
      }
      await key('Escape');await pause(350);
      const before=await data();
      const box=one('[data-arch-node]'),target=Object.keys(before.workbook.displayNames.blocks).find(k=>before.workbook.displayNames.blocks[k]==='CPU');
      await box.dblclick();await one(edit).fill('CPU Renamed');
      await click(auto);await pause(400);
      const after=await data();
      r.alias=after.workbook.displayNames.blocks[target];
      r.layoutChanges=changes(before.workbook.groupDiagram,after.workbook.groupDiagram).map(d=>d.key);
      assert.equal(r.alias,'CPU Renamed');
      assert.ok(r.layoutChanges.length>0,'The same click must also arrange the layout');
    }else{
      if(fixture){
        // Use the same connected RTL blocks for both historical file variants.
        await click('.wiu-project>summary');await click('.wiu-project .more-menu169>summary');
        await act('demo');await one('[data-graph-drag]').waitFor();await pause(700);
      }else if(id==='1'){
        for(const name of ['CPU','RAM']){
          await act('arch-add');await one(edit).fill(name);await key('Enter');
        }
        await key('a');
        for(const name of ['CPU','RAM'])await p.locator('[data-arch-node]').filter({hasText:name}).first().click();
        await one(edit).fill('BUS 128b');await key('Enter');await key('s');await key('Escape');
      }else{
        await act('import-rtl');
        await p.locator('#r118-intake-files').setInputFiles({name:'pair.v',mimeType:'text/plain',buffer:Buffer.from(rtl)});
        await pause(240);await click('[data-dialog=apply]');await click('[data-dialog=apply]');
        await one(width).waitFor();await pause(440);
      }
      if(id==='1'||id==='2'){
        await click(width);await one(panel).waitFor();await pause(400);
        const before=await data();assert.equal(await one(panel).inputValue(),'128');
        if(id==='1'){
          await one(panel).fill('abc');
          if(action==='Ctrl+S')await key('Control+s');
          if(action==='Save')await act('save');
          if(action==='Export')await p.locator('summary:visible').filter({hasText:/^匯出$/}).click();
          if(action==='Table')await act('graph-table');
          if(action==='Arrange')await click(auto);
          if(action==='Outside')await click('[data-arch-node]');
          await pause(450);
          r.value=await one(panel).count()?await one(panel).inputValue():null;
          r.focus=await one(panel).count()?await one(panel).evaluate(el=>el===document.activeElement):false;
          r.error=await p.locator('[role=alert]:visible').allTextContents();
          r.exportOpen=await p.locator('details[open]>summary:visible').filter({hasText:/^匯出$/}).count();
          r.onDiagram=await one(width).count()===1;
          r.changes=changes(before,await data()).map(d=>d.key);
          assert.deepEqual(r.downloads,[]);assert.equal(r.value,'abc');
          assert.ok(r.focus);assert.ok(r.onDiagram);assert.equal(r.exportOpen,0);
          assert.match(r.error.join(' '),/正整數|位寬|width/i);
          assert.deepEqual(r.changes,[]);
        }else{
          assert.ok(await one(panel).evaluate(el=>el.readOnly),'physical widths cannot be typed over');
          await one(panel).click();await key('Control+a');await p.keyboard.type('64');await key('Enter');
          assert.match(await one('.wire171').textContent(),/實際位寬由接腳決定/);
          assert.ok(await p.getByRole('button',{name:'前往接腳'}).first().isVisible());
          await one(width).dblclick();await pause(230);
          assert.equal(await one(edit).count(),0);
          assert.deepEqual(await data(),before);
          const after=await data();r.display=(await one(width).textContent()).trim();
          r.range=after.nets.find(n=>n.name==='BUS').range;
          r.changes=changes(before,after).map(d=>d.key);
          assert.equal(r.range,'[127:0]');assert.equal(r.display,'128b');
        }
      }else if(id==='5'){
        const target=p.locator('[data-arch-node]').filter({hasText:'ddr_inst'}).first();
        await target.dblclick();await one(edit).fill('DDR Controller');await key('Enter');await pause(320);await pins();
        const before=await data(),inst=before.instances.find(i=>i.name==='ddr_inst');
        assert.equal(before.workbook.displayNames.blocks[inst.id],'DDR Controller');
        const line=p.locator('.wb-canvas svg text[data-owner-instance="'+inst.id+'"]').filter({hasText:/^ddr_inst$/}).first();
        const rect=await line.boundingBox();assert.ok(rect&&rect.width>0);
        await p.mouse.dblclick(rect.x+rect.width/2,rect.y+rect.height/2);await pause(220);
        const input=one('#wiu-graph-title-editor');
        r.opened=await input.count()?await input.inputValue():null;
        if(r.opened!==null){await input.fill('WRONG TARGET');await key('Enter');await pause(240)}
        r.changes=changes(before,await data());
        assert.equal(r.opened,null,'Second line must not open the display name editor');
        assert.deepEqual(r.changes,[]);
      }else if(fixture){
        const save=async()=>{
          const [d]=await Promise.all([p.waitForEvent('download'),key('Control+s')]);
          return fs.readFileSync(await d.path());
        };
        // Build legacy geometry explicitly. A plain Save is not responsible for
        // materialising a routing snapshot, and must never create one on view.
        const source=await p.evaluate(withSnapshot=>{
          const project=structuredClone(window.__WIU_ASSEMBLY__.getProject());
          if(Object.hasOwn(project.workbook,'graphAutoR99'))throw Error('Expected a fresh diagram without cached routes');
          if(withSnapshot){
            const scene=window.WIUTopScene.create(project);
            project.workbook.graphAutoR99=window.WIUTopScene.snapshotScene(project,scene);
          }
          return JSON.stringify(window.WIUWorkbook.envelope(project,{},'practice'));
        },fixture==='legacy');
        const buffer=Buffer.from(source),before=JSON.parse(source).project;
        if(fixture==='legacy'){
          assert.ok(before.workbook.graphAutoR99?.autoSize,'Fixture must contain automatic geometry');
          assert.equal(before.workbook.graphAutoR99.autoSize.active,true);
          assert.ok(!before.workbook.graphAutoR99.autoSize.manual);
        }else assert.equal(Object.hasOwn(before.workbook,'graphAutoR99'),false);
        const load=async bytes=>{
          if(!await one('[data-action=load]').count())await click('.wiu-project summary');
          const [fc]=await Promise.all([p.waitForEvent('filechooser'),act('load')]);
          await fc.setFiles({name:'saved.wiu.json',mimeType:'application/json',buffer:bytes});await pause(220);
          await click('[data-dialog=apply]');await one('[data-arch-node]').waitFor();await pause(450);
          assert.deepEqual(await data(),JSON.parse(bytes).project,'Loading must preserve the complete file');
        };
        const geometry=async()=>{
          const g=await p.evaluate(()=>{
            const canvas=document.querySelector('.wb-canvas');
            const scene=window.WIUTopScene.peek(window.__WIU_ASSEMBLY__.getProject());
            // Check the full route list as well as what was painted on the canvas.
            const blocks=Object.fromEntries([...canvas.querySelectorAll('.wb-block[data-instance]')].map(el=>
              [el.dataset.instance,['left','top','width','height'].map(k=>parseFloat(el.style[k]))]));
            const routes=scene.edges.map(e=>[e.routeKey,e.source,e.target,e.net,e.points]);
            const painted=[...canvas.querySelectorAll('svg [data-wire-source]')].map(el=>[
              el.dataset.wireSource,el.dataset.wireTarget,el.dataset.wireNet,
              [...el.querySelectorAll('polyline')].map(line=>line.getAttribute('points'))]);
            return {blocks,routes,painted};
          });
          assert.equal(Object.keys(g.blocks).length,before.instances.length);
          assert.ok(g.routes.length>0&&g.painted.some(line=>line[3].length),'Expected visible routes');
          return g;
        };
        const reopen=async(bytes,original)=>{
          // Discard the in-memory route cache before opening the downloaded file.
          await p.reload();await p.locator('body:not([data-wiu-boot])').waitFor({state:'attached'});
          await load(bytes);await pins();
          const restored=await geometry();
          r.geometry={blocks:Object.keys(original.blocks).length,routes:original.routes.length,
            painted:original.painted.length,changes:changes(original,restored).map(d=>d.key)};
          assert.deepEqual(restored,original,'Reopening must preserve all block bounds and complete pin routes');
        };
        await load(buffer);
        const check=async(expected=before,bytes)=>{
          const ui=await data(),snapshot=await p.evaluate(()=>window.WIUProjectHost.snapshot().project);
          const saved=JSON.parse(bytes||await save()).project,afterSave=await data();
          return Object.fromEntries(Object.entries({ui,snapshot,saved,afterSave}).map(([key,actual])=>
            [key,same(expected,actual)?[]:changes(expected,actual).map(d=>d.key).concat('full project differs')]));
        };
        const clean={ui:[],snapshot:[],saved:[],afterSave:[]};
        if(id==='6'){
          r.initial=await check();
          if(action!=='Control'){
            await click(action==='Block'?'[data-arch-node]':width);await pause(400);
            await key('Delete');await pause(250);
            const deleted=await data();
            assert.ok(action==='Block'?deleted.instances.length<before.instances.length:deleted.connections.length<before.connections.length);
            await key('Control+z');await pause(350);
          }
          r.immediate=await check();
          await pins();const original=await geometry(),bytes=await save();
          r.viewingPins=await check(before,bytes);await act('group-view');await pause(300);
          r.afterViewingPins=await check();
          await reopen(bytes,original);r.reopened=await check();
          assert.deepEqual(r.initial,clean,'Complete project before editing');
          assert.deepEqual(r.immediate,clean,'Complete project immediately after Undo');
          assert.deepEqual(r.viewingPins,clean,'Complete project while viewing the pin routing');
          assert.deepEqual(r.afterViewingPins,clean,'Complete project after viewing the pin routing');
          assert.deepEqual(r.reopened,clean,'Complete project after reloading and saving again');
        }else{
          await pins();
          const original=await geometry(),handle=one('[data-graph-drag]');
          const block=await handle.getAttribute('data-graph-drag');
          const press=async(dx=0,dy=0)=>{
            await handle.scrollIntoViewIfNeeded();
            const box=await handle.boundingBox(),x=box.x+box.width/2,y=box.y+Math.min(9,box.height/2);
            await p.mouse.move(x,y);await p.mouse.down();
            if(dx||dy)await p.mouse.move(x+dx,y+dy,{steps:9});
            await p.mouse.up();await pause(400);
          };
          await press();r.noMove=await check();
          assert.deepEqual(await geometry(),original,'A click must not move or resize a block');
          let undoTarget=before;
          if(action==='drag')await press(21,45);
          else{
            await click('[data-action=instance-shape][data-shape=bar]');await pause(320);
            const field=one('[data-layout-width="'+block+'"]');
            if(!await field.count()){await handle.click();await pause()}
            r.requested=Number(await field.inputValue())+300;
            undoTarget=await data();
            await field.click();await field.fill(String(r.requested));await key('Tab');await pause(400);
          }
          const after=await data(),current=await geometry(),bytes=await save(),saved=JSON.parse(bytes).project;
          r.before=original.blocks[block];r.after=current.blocks[block];
          const pos=after.workbook.graphPositions[block];
          r.position=[pos.x,pos.y];r.manual=saved.workbook.graphAutoR99?.autoSize?.manual??null;
          assert.deepEqual(saved.connections,before.connections);assert.deepEqual(saved.nets,before.nets);
          await key('Control+z');await pause(350);r.undo=await check(undoTarget);
          await reopen(bytes,current);r.reopened=await check(saved);
          if(action==='drag'){
            assert.notDeepEqual(r.after.slice(0,2),r.before.slice(0,2));
            assert.deepEqual(r.after.slice(0,2),r.position,'A dragged block must remain at its drop point');
          }else assert.equal(r.after[2],r.requested);
          assert.equal(r.manual,true);assert.equal(saved.workbook.graphAutoR99.autoSize.active,false);
          assert.deepEqual(r.noMove,clean,'A click without movement must not edit geometry');
          assert.deepEqual(r.undo,clean,'Undo must restore the complete pre-gesture project');
          assert.deepEqual(r.reopened,clean,'A second save must preserve all route metadata');
        }
      }
    }
    assert.deepEqual(r.errors,[]);r.pass=true;
  }catch(e){r.failure=e.message.slice(0,280)}
  finally{await c.close()}
  return r;
}
(async()=>{
  assert.ok(fs.existsSync(file),file);
  const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  try{
    console.log(JSON.stringify({file:path.basename(file),browser:b.version(),sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
    const pinCases=['legacy','noSnapshot'].flatMap(f=>[
      ...['Block','Wire','Control'].map(a=>['6',a,f]),...['drag','width'].map(a=>['gestures',a,f])]);
    const tasks=[['1','Ctrl+S'],['1','Save'],['1','Export'],['1','Table'],['1','Arrange'],['1','Outside'],['2','Actual width'],['4','Rename and arrange'],['5','Second line'],...pinCases].filter(([id])=>requested.includes(id));
    assert.ok(tasks.length);
    while(tasks.length){
      const batch=tasks.splice(0,2);
      await Promise.all(batch.map(async args=>{
        const r=await run(b,...args);
        console.log(JSON.stringify(r));
        if(!r.pass)process.exitCode=1;
      }));
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
