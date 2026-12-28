'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const W = require('../src/workbook');
const C = require('../src/assembly-core');
const actions = require('../src/assembly-actions');
const pair = require('../src/pair-wiring');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');

function example() {
  // Read the same fixture as the homepage so that the test cannot drift to a smaller copy.
  const match = source('src/assembly-ui.js').match(/atob\('(H4sI[A-Za-z0-9+/=]+)'\)/);
  assert.ok(match, 'Missing compressed large project');
  const bytes = zlib.gunzipSync(Buffer.from(match[1], 'base64'));
  return W.read(JSON.parse(bytes.toString('utf8'))).project;
}

test('the built-in 14-lane design retains all bindings and the reverse ready path', () => {
  const p = example();
  assert.equal(p.top, 'nic_14lane');
  assert.deepEqual([p.modules.length, p.instances.length, p.connections.length, p.nets.length],
    [8, 86, 3619, 1704]);
  assert.deepEqual(C.validate(p), []);
  const id = name => p.instances.find(i => i.name === name).id;
  const parse = id('rx_parse_inst_13'), classify = id('rx_classify_inst_13');
  const model = pair.create(p);
  for (const ends of [[parse, classify], [classify, parse]]) {
    const {links} = model.between(...ends);
    assert.equal(new Set(links.map(l => l.net)).size, 17);
    const pathFor = suffix => {
      const {from, to} = links.find(l => l.net === 'lane13_s2_' + suffix);
      return [from.instance, from.port.name, to.instance, to.port.name];
    };
    assert.deepEqual(pathFor('ready'), [classify, 'in_ready', parse, 'out_ready']);
    assert.deepEqual(pathFor('valid'), [parse, 'out_valid', classify, 'in_valid']);
    assert.deepEqual(pathFor('poison'), [parse, 'out_poison', classify, 'in_poison']);
  }
});

test('renaming a reverse net changes exactly two connections and survives project reload and RTL export', () => {
  const p = example(), originalRTL = C.exportVerilog(p);
  const oldName = 'lane13_s2_ready', newName = 'lane13_parser_credit';
  const before = structuredClone(p.connections);
  const id = p.nets.find(n => n.name === oldName).id;
  actions.renameNet(p, id, newName);
  const restored = W.read(W.envelope(p)).project;
  const changed = before.filter(c => c.expr === oldName);
  assert.equal(changed.length, 2);
  assert.deepEqual(restored.connections, before.map(c => c.expr === oldName ? {...c, expr:newName} : c));
  assert.deepEqual(C.validate(restored), []);
  assert.equal(C.exportVerilog(restored), originalRTL.replaceAll(oldName, newName));
});

test('source, package and offline build agree on the current public version', async () => {
  const release = require('../src/release');
  const pkg = require('../package.json'), lock = require('../package-lock.json');
  assert.equal(pkg.version.replace(/^0\./,'').replace(/\.0$/,''),String(release.number));
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  const {bundle} = await import('../tools/build.mjs');
  const html = await bundle();
  assert.ok(html.includes('<title>WrapItfUp ' + release.label + '</title>'));
  assert.ok(html.includes('data-action="nic-example"'));
  assert.ok(source('README.md').includes('WrapItfUp-r' + release.number + '-offline.html'));
});
