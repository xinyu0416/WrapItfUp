'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Demo=require('../src/hierarchy-demo'), R=require('../src/net-review-r132');
const M=require('../src/pair-wiring'), UI=require('../src/pair-wiring-ui');

// Exercise the same delegated actions as the two-owner view, without a browser dependency.
function fixture(extra){
 const project=Demo.create(),before=JSON.stringify(project),index=R.index(project),handlers={};
 const host={addEventListener:(k,f)=>handlers[k]=f,querySelectorAll:()=>[],querySelector:()=>null};
 const ui=UI.create(host,{getProject:()=>project,getIndex:()=>index});
 ui.restore({left:M.TOP,right:'p0',compare:true,...extra});
 const page=()=>{const html=ui.render();assert.equal(JSON.stringify(project),before);return html;};
 function click(key,dataset){
  const target={dataset,closest:s=>s==='.r145-pair'||s==='[data-pair-'+key+']'?target:null};
  handlers.click({target});return page();
 }
 return {ui,click,page,action:pairAction=>click('action',{pairAction})};
}

test('switching between all pins and local pins retains both searches and counts only matching extra pins',()=>{
 const {ui,page,action}=fixture({linkedOnly:true,leftFilter:{query:'normal_',group:'Select',page:7},rightFilter:{query:'normal'}});
 assert.match(page(),/顯示其他接腳 \(3\)/);
 for (const mode of [false,true]){
  const html=action('linked'),s=ui.snapshot();
  assert.equal(s.linkedOnly,mode);
  assert.deepEqual(s.leftFilter,{query:'normal_',group:'Select',page:0});
  assert.deepEqual(s.rightFilter,{query:'normal',page:0});
  assert.equal((html.match(/class="pw-item\b/g)||[]).length,mode?2:5);
 }
 action('reset');assert.deepEqual(ui.snapshot().leftFilter,{});
});

test('unbound-only is shared across owner changes and turns off for linked pins',()=>{
 const {ui,page,click,action}=fixture({leftFilter:{unbound:true},rightFilter:{unbound:true}});
 page();
 for(const [side,pairChoice] of [['left','p2'],['right',M.TOP]]){
  const html=click('choice',{side,pairChoice}),s=ui.snapshot();
  assert.match(html,/data-pair-unbound checked/);
  assert.equal(s.leftFilter.unbound,true);assert.equal(s.rightFilter.unbound,true);
 }
 action('linked');const s=ui.snapshot();
 assert.ok(s.linkedOnly&&!s.leftFilter.unbound&&!s.rightFilter.unbound);
});

test('restoring a mismatched legacy checkbox cannot leave one side secretly filtered',()=>{
 const {page,ui}=fixture({leftFilter:{},rightFilter:{unbound:true,query:'normal'}});
 page();const s=ui.snapshot();
 assert.ok(!s.leftFilter.unbound&&!s.rightFilter.unbound);
 assert.equal(s.rightFilter.query,'normal');
});
