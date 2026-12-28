'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const W=require('../src/workbook'),N=require('../src/net-review-r132');
require('../src/group-diagram');
const panel=require('../src/group-diagram-ui');
function inspect(example){
 const project=W.read(JSON.parse(fs.readFileSync(path.resolve(__dirname,'../examples/review166',example+'.wiu.json'),'utf8'))).project;
 const warnings=[],downloads=[],events={},host={querySelector:()=>null,addEventListener(k,v){events[k]=v}};
 const ui=panel.create(host,{getProject:()=>project,getIndex:()=>N.index(project),filename:()=>project.top,
    blocked:items=>warnings.push(items),download:(...args)=>downloads.push(args)});
 // Re-test the saved r166 All layout after opening the new default Main view.
 const first=ui.render();
 assert.match(first,/data-layer="path" aria-pressed="true"/);
 events.click({preventDefault(){},target:{closest:()=>({dataset:{archAction:'layer',layer:'all'}})}});
 const html=ui.render();
 return {ui,html,project,warnings,downloads};
}
test('overlap and missing routes stop all five current-picture actions without touching electrical data',async()=>{
 const {ui,project,warnings,downloads}=inspect('Overlap'),before=JSON.stringify(project);
 for(const kind of ['png','svg','slide','copy','visio'])await ui.output(kind);
 assert.equal(warnings.length,5);
 for(const issues of warnings){
    // The overlapping endpoints now block the frame connections as well.
    const missing=issues.filter(x=>x.startsWith('尚未繪製'));
    assert.equal(missing.length,4);
    assert.deepEqual(missing.filter(x=>x.includes('Top /')).sort(),
      ['尚未繪製 · Pins · Top / u_cell_p0','尚未繪製 · Pins · Top / u_cell_p2']);
    assert.equal(issues.filter(x=>x.startsWith('尚未繪製')&&x.includes('Stream')).length,2);
    assert.equal(issues.filter(x=>x.startsWith('方塊重疊')).length,2);
    assert.ok(issues.join(' ').includes('u_cell_p1'));
 }
 assert.equal(downloads.length,0);
 assert.equal(before,JSON.stringify(project));
});
test('paired contacts are present in the exported SVG and keep their endpoints',async()=>{
 const {ui,html,project,warnings,downloads}=inspect('Cluster14');
 assert.equal(project.connections.length,360);
 assert.match(html,/62\/62/);
 await ui.output('svg');
 assert.deepEqual(warnings,[]);
 assert.equal(downloads.length,1);
 const svg=downloads[0][1];
 assert.equal(svg.match(/L01 [←→] Error 3/g).length,2);
 assert.match(svg,/L01 ← Error 3/);
 assert.match(svg,/L01 → Error 3/);
 for(const label of ['u_npu3','u_sync3','Error 3'])assert.ok(svg.includes(label));
});
