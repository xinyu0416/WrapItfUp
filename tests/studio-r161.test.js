'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const UI = require('../src/workspace-ui');
const review = require('../src/net-review-r132');
test('system and nested drawings mark the exact view, with architecture and table still reachable',()=>{
 for(const [nav,target] of [
  [UI.designNav('chip','top','assembly',{tab:'system'}),'system-view'],
  [UI.designNav('child','m','assembly',{tab:'graph',nested:true}),'wb-graph']
 ]){
   assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
   const active=nav.match(/<button\b[^>]*aria-current="page"[^>]*>/)[0];
   assert.equal(active.match(/data-action="([^"]+)"/)[1],target);
   assert.match(nav,/data-action="group-view"/);
   assert.match(nav,/data-action="graph-table"/);
 }
});
test('virtual projection defers peers only when no peer-dependent filter is active',()=>{
 const rows=Array.from({length:128},(_,k)=>({key:'k'+k,instance:'u'+(k%2),expr:k===30?null:'w'+k,pin:'p'+k}));
 let calls=0;
 const index={ends:rows,byKey:new Map(rows.map(r=>[r.key,r])),peers:key=>{calls++;return [{pin:key==='k71'?'search_this_peer':'out'}]}};
 const project=options=>review.tableProjection(index,rows,options);
 const lazy=project({lazyPeers:true});
 assert.equal(calls,0);
 assert.deepEqual(lazy.visible,project({}).visible);
 for(const opts of [{query:'search_this_peer'},{unbound:true},{instance:'u1'},{scope:{left:'u0',right:'u1',keys:['k0','k1']}},{query:'none',edited:new Set(['k7'])}]){
   const normal=project(opts),fast=project({...opts,lazyPeers:true});
   assert.deepEqual(normal.visible,fast.visible);
   assert.deepEqual(normal.retained,fast.retained);
   for(const row of fast.visible)assert.deepEqual(fast.peers.get(row.key)??index.peers(row.key),normal.peers.get(row.key));
 }
 assert.deepEqual(project({lazyPeers:true,query:'search_this_peer'}).visible.map(r=>r.key),['k71']);
});
