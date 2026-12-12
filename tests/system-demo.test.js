'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../src/system-demo');
const W = require('../src/workbook');
const C = require('../src/assembly-core');
const pair = require('../src/pair-wiring');

test('Atlas preserves every interface, architecture path and editable binding across save/load', () => {
  const p = demo.create();
  assert.equal(p.top,'atlas_soc');
  assert.deepEqual([p.modules.length,p.instances.length,p.connections.length,p.nets.length],[8,128,5920,2824]);
  assert.ok(p.modules.every(m => m.interfaceOnly));
  const a = p.workbook.architecture;
  const roots = new Set();
  for (const {id} of p.instances) {
    const path = a.paths[id].split('/');
    assert.equal(path.length,3);
    roots.add(path[0]);
    assert.ok(a.roles[id]);
  }
  assert.equal(roots.size,5);
  assert.deepEqual(C.validate(p),[]);
  const {project:q,warnings} = W.read(JSON.parse(JSON.stringify(W.envelope(p))));
  assert.deepEqual(warnings,[]);
  assert.deepEqual(q.workbook.architecture,a);
  assert.deepEqual(q.connections,p.connections);
  assert.equal(C.exportVerilog(q),C.exportVerilog(p));
  assert.equal(C.exportOrg(q),C.exportOrg(p));
});

test('Atlas exposes forward and reverse paths, a packed control word and distinct FIFO clocks', () => {
  const p = demo.create(), model = pair.create(p);
  const endpoints = (left,right,name) => {
    const {from,to} = model.between(left,right).links.find(l => l.net === name);
    return [from.instance,from.port.name,to.instance,to.port.name];
  };
  assert.equal(model.between('core0','hub0').links.length,39);
  assert.deepEqual(endpoints('core0','hub0','core0_awvalid'),['core0','m_axi_awvalid','hub0','s_core_awvalid']);
  assert.deepEqual(endpoints('core0','hub0','core0_awready'),['hub0','s_core_awready','core0','m_axi_awready']);
  assert.deepEqual(endpoints('bridge7','timer7','timer7_pready'),['timer7','s_apb_pready','bridge7','m_apb_pready']);
  assert.deepEqual(endpoints('dma15','fifo15','queue15_ready'),['fifo15','in_ready','dma15','out_ready']);
  assert.deepEqual(endpoints('fifo15','sink15','sample15_valid'),['fifo15','out_valid','sink15','in_valid']);
  const expr = (id,name) => p.connections.find(c => c.instance === id && c.port === name).expr;
  assert.equal(expr('core0','config_word'),'{run_enable,trace_enable,burst_limit[7:0],lane_budget[5:0]}');
  assert.equal(expr('fifo15','wr_clk'),'clk_main');
  assert.equal(expr('fifo15','rd_clk'),'clk_stream');
  assert.equal(p.workbook.architecture.domains.fifo15,undefined);
});
