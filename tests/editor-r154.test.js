'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./fixtures/dense-top.cjs'),G=require('../src/graph-edit-r111');
const N=require('../src/net-review-r132'),A=require('../src/assembly-actions'),P=require('../src/pair-wiring');
const topology=require('../src/system-topology'),UI=require('../src/workspace-ui');

test('exact graph identifiers precede substrings, without altering replacement scope',()=>{
 const p=fixture(2,2),q='link_0_p0';
 p.nets.unshift({...p.nets[0],id:'long',name:q+'_suffix'},{...p.nets[0],id:'upper',name:q.toUpperCase()});
 const before=JSON.stringify(p);
 const first=G.plan(p,{query:q,findOnly:true});
 assert.deepEqual(first.matches.map(x=>x.value),[q,q.toUpperCase(),q+'_suffix']);
 assert.equal(first.changes.length,0);
 assert.equal(first.project,undefined);
 const opts={query:q,replacement:'bus_line',caseSensitive:true};
 const all=G.plan(p,opts);
 assert.deepEqual(all.errors,[]);
 assert.deepEqual(all.changes.map(c=>c.after).sort(),['bus_line','bus_line_suffix']);
 const one=G.plan(p,{...opts,onlyKey:first.matches[0].key});
 assert.deepEqual(one.changes.map(c=>c.after),['bus_line']);
 assert.equal(JSON.stringify(p),before);
});

test('edited row can stay in this search, never across an instance or pin boundary',()=>{
 const p=fixture(2,2),rows=A.pinRows(p),review=N.index(p);
 const key='u0::in_p0',edited=new Set([key]);
 const project=opt=>N.tableProjection(review,rows,{query:'nothing_here',edited,...opt});
 const kept=project({});
 assert.deepEqual(kept.visible.map(r=>r.key),[key]);
 assert.ok(kept.retained.has(key));
 assert.equal(project({edited:null}).visible.length,0);
 assert.equal(project({instance:'u1'}).visible.length,0);
 assert.equal(project({pin:'u0::out_p0'}).visible.length,0);
 assert.equal(project({scope:{left:'u0',right:'u1',keys:['u0::out_p0','u1::in_p0']}}).visible.length,0);
 assert.equal(project({query:'',unbound:true}).retained.size,1);
 assert.equal(project({query:'in_p0'}).retained.size,0);
});

test('only a unique endpoint pair can be opened from a system boundary',()=>{
 const first={a:'one',b:'two'},reverse={a:'two',b:'one'};
 assert.equal(topology.singlePair([first,reverse]),first);
 assert.equal(topology.singlePair([]),null);
 assert.equal(topology.singlePair([{a:'one',b:'one'}]),null);
 assert.equal(topology.singlePair([first,{a:'one',b:'three'}]),null);
 assert.equal(topology.singlePair([{a:'@top',b:'two'}]).a,'@top');
});

test('pair review can narrow one side only if every local link remains visible',()=>{
 const p=fixture(3,2);
 for(const pin of p.modules[0].ports)pin.group=pin.direction==='output'?'Send':'Receive';
 const pair=P.create(p,N.index(p)).between('u0','u1');
 const groups=['left','right'].map(s=>P.commonGroup(pair,s));
 assert.deepEqual(groups,['Send','Receive']);
 const filters={},opts={left:'u0',right:'u1'};
 for(const [i,side] of ['left','right'].entries()){
   opts[side+'Filter']={group:groups[i]};
   filters[side]=P.rows(pair[side],opts[side+'Filter']).items;
 }
 const scene=P.diagram(p,pair,opts,filters);
 assert.equal(scene.groupReview,true);
 assert.equal(scene.edges.length,pair.links.length);
 pair.left.find(e=>e.pin==='out_p1').group='Other';
 assert.equal(P.commonGroup(pair,'left'),'');
});

test('architecture, groups, pins and table have one active destination including system drilldown',()=>{
 const targets={graph:'wb-graph',system:'system-view',groupGraph:'group-view',table:'graph-table',multi:'graph-table'};
 for(const v of ['graph','system','groupGraph','table','multi']){
   const table=['table','multi'].includes(v);
   const html=UI.designNav('chip','top','assembly',{tab:table?'connections':v,connectionView:v});
   assert.equal(html.match(/aria-current="page"/g).length,1);
   assert.equal(html.match(/<button/g).length,4);
   const active=html.match(/<button\b[^>]*aria-current="page"[^>]*>/)[0];
   assert.equal(active.match(/data-action="([^"]+)"/)[1],targets[v]);
 }
});
