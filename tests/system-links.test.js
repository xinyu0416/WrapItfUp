'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/assembly-core');
const system = require('../src/system-links');
const demo = require('../src/system-demo');

function pair(defs) {
  const p = C.newProject();
  for (const id of ['tx','rx']) {
    const module = {name:id, ports:[]};
    p.modules.push(module);
    p.instances.push({id, name:'u_'+id, module:id});
    for (const [name,range='',reverse=false] of defs) {
      if (id === 'tx') p.nets.push({name,id:'n_'+name,range,direction:'wire'});
      module.ports.push({name,range,direction:(id === 'tx') !== reverse ? 'output' : 'input'});
      p.connections.push({instance:id,port:name,expr:name});
    }
  }
  return p;
}

test('system index covers every demo net and preserves distinct channels, direction, domains and fanout', () => {
  const project = demo.create();
  const original = JSON.stringify(project);
  const {links,stats,unlinked} = system.build(project);
  assert.equal(JSON.stringify(project),original);
  assert.deepEqual(unlinked,[]);
  assert.equal(stats.linkedNets,project.nets.length);
  assert.equal(new Set(links.map(l=>l.id)).size, links.length);
  assert.equal(links.filter(l=>l.protocol === 'AXI').length,64);
  assert.equal(links.filter(l=>l.protocol === 'APB').length,16);
  assert.equal(links.filter(l=>l.protocol === 'Ready/Valid').length,32);
  assert.deepEqual(links.flatMap(l=>l.issues),[]);
  const buses = links.find(l=>l.name === 'core0' && l.protocol === 'AXI');
  assert.deepEqual([buses.a,buses.b],['core0','hub0']);
  assert.equal(buses.signals.length,39);
  assert.deepEqual([...new Set(buses.signals.map(s=>s.channel))],['AW','W','B','AR','R']);
  const response = buses.signals.find(s=>s.name === 'core0_rdata');
  assert.deepEqual([response.from,response.to,response.width,response.src,response.dst],['hub0','core0',64,'s_core_rdata','m_axi_rdata']);
  const clock = links.filter(l=>l.layer==='clock').flatMap(l=>l.signals);
  assert.ok(clock.every(s=>s.from==='@top'));
  assert.deepEqual(clock.filter(s=>s.to==='fifo0').map(s=>s.name).sort(),['clk_main','clk_stream']);
  const config = links.flatMap(l=>l.signals).filter(s=>s.to==='core0' && s.dst==='config_word');
  assert.deepEqual(Object.fromEntries(config.map(s=>[s.name,s.dstRange])),
    {run_enable:'[15]',trace_enable:'[14]',burst_limit:'[13:6]',lane_budget:'[5:0]'});
});

test('separate same-pair interfaces, merge reverse ready, and keep stable keys across ordering changes', () => {
  const p = pair([['core0_awvalid'],['core0_awready','',true],['core1_awvalid'],['core1_awready','',true],
    ['lane1_valid'],['lane1_ready','',true],['lane1_payload','[15:0]'],['lane1_sop'],['lane1_irq']]);
  const links = system.build(p).links;
  assert.equal(links.length,4);
  const link = links.find(l=>l.protocol==='Ready/Valid');
  assert.equal(link.signals.length,4);
  assert.equal(link.signals.find(s=>s.name==='lane1_ready').from,'rx');
  assert.equal(links.find(l=>l.layer==='irq').signals[0].name,'lane1_irq');
  p.nets.reverse();
  p.modules.reverse();
  p.connections.reverse();
  p.instances.reverse();
  assert.deepEqual(links.map(l=>l.id).sort(), system.build(p).links.map(l=>l.id).sort());
});

test('width, missing companion, and co-driven handshake hints do not rewrite connections', () => {
  const p = pair([['M_AXI_AW_VALID'],['M_AXI_AW_ADDR','[31:0]'],['x_valid'],['x_ready']]);
  p.modules[1].ports[1].range = '[23:0]';
  const {links} = system.build(p);
  const hints = links.find(l=>l.protocol==='AXI').issues.join(' ');
  assert.match(hints,/READY/);
  assert.match(hints,/24 bit.*32 bit/);
  assert.match(links.find(l=>l.protocol==='Ready/Valid').issues.join(),/同一端/);
  assert.equal(p.modules[1].ports[1].range,'[23:0]');
});

test('intersect packed pieces by offset, including ascending indices and a repeated input', () => {
  const p = pair([['payload','[0:15]']]);
  p.parameters = {BITS:'8'};
  p.modules[0].ports[0].range = '[7:0]';
  p.connections[0].expr = 'payload[0:BITS-1]';
  p.modules[1].ports[0].range = '[11:0]';
  p.connections[1].expr = "{2'b01,{2{payload[5:7]}},payload[8:11]}";
  const rows = system.build(p).links[0].signals;
  assert.deepEqual(rows.map(s=>[s.range,s.srcRange,s.dstRange,s.width]),[
    ['[5:7]','[2:0]','[6:4]',3],['[5:7]','[2:0]','[9:7]',3]
  ]);
  p.connections[1].expr = '{100000{payload[3]}}';
  assert.equal(system.build(p).links.length,0);
  assert.ok(system.build(p).unlinked.some(u=>u.reason.includes('128')));
});

test('only follow equal-width aliases and never attribute computed data to an arbitrary driver', () => {
  const p = pair([['packet','[31:0]']]);
  p.nets.push({id:'a',name:'alias1',range:'[0:31]',direction:'wire'},{id:'b',name:'alias2',range:'[63:32]',direction:'wire'});
  p.assigns = [{target:'alias1',expr:'packet'},{target:'alias2',expr:'alias1'}];
  p.connections[1].expr = 'alias2[39:32]';
  p.modules[1].ports[0].range = '[7:0]';
  const result = system.build(p);
  assert.deepEqual(result.unlinked,[]);
  const s = result.links[0].signals[0];
  assert.deepEqual([s.name,s.sourceNet,s.range,s.srcRange,s.dstRange],['alias2','packet','[39:32]','[7:0]','[7:0]']);
  for (const expr of ['~packet','packet[15:0]','alias2']) {
    p.assigns[0].expr = expr;
    const bad = system.build(p);
    assert.equal(bad.links.length,0);
    assert.ok(bad.unlinked.length);
  }
});

test('unconfigured, deliberate NC, constants and duplicate bindings are distinct', () => {
  const p = pair([['x'],['y'],['z'],['w']]);
  p.connections.pop();
  p.connections[4].expr = '';
  p.connections[5].expr = "1'b0";
  p.connections.push({...p.connections[6]});
  const result = system.build(p);
  assert.equal(result.links.length,0);
  assert.equal(result.stats.constants,1);
  assert.equal(result.stats.open,1);
  assert.ok(result.unlinked.some(u=>u.name==='u_rx.w' && u.reason.includes('未設定')));
  assert.ok(result.unlinked.some(u=>u.name==='u_rx.z' && u.reason.includes('重複')));
});
