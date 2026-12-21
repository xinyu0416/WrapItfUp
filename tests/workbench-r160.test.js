'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const UI=require('../src/workspace-ui'),E=require('../src/assembly-experience');
require('../src/interaction-r124');
require('../src/workbook-view');
require('../src/system-map');
require('../src/system-workspace');
const V=globalThis.WIUWorkbookView,example=()=>require('../src/workbook').normalize(require('./fixtures/dense-top.cjs')(2,2));
const actions=s=>Array.from(s.matchAll(/data-action="([^"]+)"/g),m=>m[1]);
const selected=s=>actions([...s.matchAll(/<button[^>]*aria-current="page"[^>]*>/g)].map(m=>m[0]).join(' '));
test('view order and active destination survive collapsing the rail',()=>{
 const p=example();
 for(const [tab,view,action] of [['graph','graph','wb-graph'],['groupGraph','groupGraph','group-view'],['connections','table','graph-table'],['connections','multi','ports-view']]){
  const side=V.rail(p,'top','assembly',{tab,connectionView:view,multi:true}).split('</nav>')[0];
  const tabs=UI.tabs(view,false,true).split('</div>')[0];
  assert.deepEqual(actions(side),['group-view','wb-graph','graph-table','ports-view','wb-open']);
  assert.deepEqual(actions(tabs),actions(side));
  for(const s of [tabs,side])assert.deepEqual(selected(s),[action]);
 }
});
test('sheets select one definition, and filtering modules retains navigation and the top sheet',()=>{
 const p=example();
 const sheet=V.rail(p,p.modules[0].id,'diagram',{tab:'connections'});
 assert.deepEqual(selected(sheet),['wb-open']);
 assert.ok(sheet.includes('data-id="'+p.modules[0].id+'" aria-current="page"'));
 const empty=V.rail(p,'top','diagram',{tab:'graph',query:'z_nonexistent'});
 assert.ok(empty.includes('沒有符合的模組'));
 assert.ok(empty.includes('data-id="top" aria-current="page"'));
 assert.ok(actions(empty).includes('graph-table'));
 assert.ok(!actions(empty).includes('ports-view'));
});
test('scoped table and pair view retain a way back without multi-port controls',()=>{
 assert.match(UI.tabs('table',true),/data-action="clear-filters"[^>]*>.*顯示全部/);
 assert.ok(actions(UI.tabs('pairGraph')).includes('wb-graph'));
 assert.ok(!actions(UI.tabs('pairGraph')).includes('ports-view'));
 assert.ok(actions(UI.tabs('graph')).includes('pair-view'));
});
test('the command finder starts with relevant tools and accepts engineering terms',()=>{
 const items=o=>[...E.tools(o).matchAll(/data-tool-(action|tab)="([^"]+)"[^>]+data-tool-search="([^"]+)"/g)].map(m=>({id:m[2],search:m[3]}));
 const matches=(o,q)=>items(o).filter(a=>E.toolTerms(q).every(g=>g.some(t=>a.search.includes(t)))).map(a=>a.id);
 const sheet={sheet:true};
 assert.equal(items(sheet)[0].id,'sheet-align');
 assert.equal(items({})[0].id,'wb-graph');
 assert.deepEqual(matches(sheet,'置中'),['sheet-align']);
 assert.deepEqual(matches(sheet,'RTL 預覽'),['sheet-rtl']);
 assert.deepEqual(matches({},'自動走線'),['graph-optimize']);
 assert.deepEqual(matches({},'圖面設定'),['graph-layout']);
 assert.deepEqual(matches({},'ＭＣＰ'),['ai-panel']);
 assert.deepEqual(matches({},'連線表'),['graph-table']);
 assert.deepEqual(matches({},'多埠並排'),[]);
 assert.deepEqual(matches({multi:true},'多埠並排'),['ports-view']);
});
test('auto routing is a direct preview action and the lesson is visible on a blank start',()=>{
 const toolbar=UI.graphToolbar({add:'',connect:'',groupOptions:'',layout:'<details id="layout"></details>',instanceSelect:'',routingStatus:''});
 assert.equal(actions(toolbar).filter(a=>a==='graph-optimize').length,1);
 assert.ok(toolbar.indexOf('graph-optimize')<toolbar.indexOf('id="layout"'));
 assert.match(toolbar,/先預覽自動走線/);
 const home=V.home({modules:[],nets:[],instances:[]});
 assert.deepEqual(actions(home).slice(0,4),['wb-start-design','import-rtl','load','first-wire']);
 assert.equal(actions(UI.header({working:false,version:'r160'})).filter(a=>a==='tool-directory').length,1);
});

test('nested views use local ports, exclude project commands and restrict Enter shortcuts',()=>{
 const nav=UI.designNav('stage_2','top','assembly',{nested:true,tab:'graph'});
 assert.ok(nav.includes('邊界接腳')&&!nav.includes('Top 對外接腳'));
 assert.deepEqual(selected(nav),['wb-graph']);
 const tools=E.tools({nested:true});
 assert.match(tools,/data-tool-action="h-up"/);
 assert.match(tools,/data-tool-tab="ports"/);
 assert.doesNotMatch(tools,/data-tool-action="(top-sheet|import-rtl|ux-new|ai-panel|save|module-delete)"/);
 assert.ok(E.quickOpen('graph-optimize')&&E.quickOpen('sheet-align'));
 for(const action of ['delivery-rtl','instance-delete','wb-add','save','load','ux-new','unknown'])assert.equal(E.quickOpen(action),false);
});
