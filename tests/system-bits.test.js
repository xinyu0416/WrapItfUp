'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/assembly-core.js');
const {inspect} = require('../src/system-bits.js');

function make(expr, range, direction='input') {
  const p = C.newProject();
  p.modules = [{name:'unit',ports:[{name:'packed_word',direction,range}]}];
  p.instances = [{id:'u0',name:'u0',module:'unit'}];
  p.nets = [{name:'enable'},{name:'limit',range:'[7:0]'},{name:'addr',range:'[0:15]'}];
  p.connections = [{instance:'u0',port:'packed_word',expr}];
  return p;
}
const get = p => inspect(p, 'u0', 'packed_word');
const ranges = r => r.branches.map(b => [b.portRange, b.name + b.netRange, b.width]);

test('packed diagram uses the port declaration and the actual order of slices and constants', () => {
  const p = make("{enable,limit[6:3],2'b01,addr[11]}", '[15:8]');
  const before = structuredClone(p);
  const r = inspect(p, 'u0', 'packed_word', 'addr');
  assert.deepEqual(p, before);
  assert.equal(r.width, 8);
  assert.deepEqual(ranges(r), [
    ['[15]','enable',1], ['[14:11]','limit[6:3]',4], ['[10:9]',"2'b01",2], ['[8]','addr[11]',1]
  ]);
  assert.equal((r.html.match(/data-bitnet=/g) || []).length,3);
  assert.ok(r.html.includes('data-bitnet="addr"'));
  assert.ok(r.html.includes('#e1f3f1'));
});

test('hierarchical parameter override, top-level define and ascending ranges resolve independently', () => {
  const p = make('addr[SHIFT:SHIFT+W-1]', '[0:W-1]', 'output');
  p.defineConfig.rows = [{name:'SW',value:'3'}];
  p.parameters = {SHIFT:'`SW', W:'5'};
  p.modules[0].parameters = [{name:'W',value:'2'}];
  p.instances[0].parameters = {W:'W'};
  assert.deepEqual(ranges(get(p)), [['[0:4]','addr[3:7]',5]]);
  p.connections[0].expr = '{addr[0:2],limit[7:6]}';
  assert.deepEqual(ranges(get(p)), [['[0:2]','addr[0:2]',3],['[3:4]','limit[7:6]',2]]);
});

test('nested repetition preserves each branch and caps huge expansions', () => {
  const p = make('{N{{2{enable}},limit[2:1]}}', '[8:1]');
  p.parameters = [{name:'N',value:'2'}];
  assert.deepEqual(ranges(get(p)), [
    ['[8]','enable',1], ['[7]','enable',1], ['[6:5]','limit[2:1]',2],
    ['[4]','enable',1], ['[3]','enable',1], ['[2:1]','limit[2:1]',2]
  ]);
  const r = get(make('{1048576{enable}}','[1048575:0]'));
  assert.match(r.error,/128/);
  assert.deepEqual(r.branches,[]);
});

test('ambiguous or invalid connections never render speculative bit assignments', () => {
  for (const p of [
    make('limit[7:1]', '[7:0]'), make('limit[0:7]','[7:0]'), make('addr[0:16]','[16:0]'),
    make('limit[M:0]','[7:0]'), make('{bad,enable}','[1:0]'), make('{limit,enable}', '[W-1:0]'),
    make('{2{enable}}','[1:0]','output'),make('{enable,1}', '[32:0]'),make('{limit ^ limit}', '[7:0]')
  ]) {
    const r = get(p);
    assert.ok(r.error);
    assert.deepEqual(r.branches, []);
    assert.doesNotMatch(r.html,/data-bitnet/);
  }
  for (const expr of ['',null,'limit','1\'b1']) assert.equal(get(make(expr,'[7:0]')), null);
  const dup = make('limit[2:0]','[2:0]');
  dup.nets.push({name:'limit',range:'[3:0]'});
  assert.ok(get(dup).error);
});

test('project-provided labels are escaped, including malformed port names', () => {
  const p = make('{limit}', '[7:0]');
  const pin = '"><img src=x onerror=alert(1)>';
  p.modules[0].ports[0].name = pin;
  p.connections[0].port = pin;
  const r = inspect(p,'u0',pin);
  assert.doesNotMatch(r.html, /<img/);
  assert.match(r.html, /&lt;img/);
});
