'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const zlib = require('node:zlib');
const H = require('../src/system-hierarchy');
const D = require('../src/assembly-defines');
const P = require('../src/assembly-parser');
const W = require('../src/workbook');
const mock = source => ({
  instances:[{id:'u',name:'unit',module:'outer'}],
  rtlSources:[{name:'units.sv',text:source}]
});
const names = nodes => nodes.map(n=>n.name);

test('static hierarchy reads nested instances, parameter overrides and repeated child types without mutation', () => {
  const p = mock(`
    module automatic outer #(parameter W=16) (input a);
      (* keep = "true" *) inner #(.BITS($clog2(W+1))) u_a(.x({2{a}})), u_b(a);
      leaf #(W) u_c();
    endmodule : outer
    module inner #(parameter BITS=1)(input x);
      leaf x1(.din(x));
    endmodule
    module leaf #(parameter N=8)(input din); endmodule
  `);
  p.instances.push({id:'u2',module:'outer'});
  const saved = structuredClone(p);
  const {children,warnings} = H.scan(p);
  assert.deepEqual(warnings,[]);
  assert.deepEqual(names(children.u),['u_a','u_b','u_c']);
  assert.deepEqual(children.u[0],{name:'u_a',module:'inner',status:'',children:[
    {name:'x1',module:'leaf',status:'',children:[]}
  ]});
  assert.deepEqual(children.u2,children.u);
  assert.notEqual(children.u2,children.u);
  assert.deepEqual(p,saved);
});

test('comments, strings, procedures and primitives do not yield invented children', () => {
  const p = mock(String.raw`
    module outer;
      // ghost u_a();
      /* ghost u_b(); */
      localparam string S = " \" ; ghost u_c(); // endmodule";
      function automatic integer f(input int a); f = a; endfunction
      task t; $display("ghost u_d();"); endtask
      always @(posedge clk) begin
        if (a) value <= f(a);
        else begin value <= '0; end
      end
      and # (5) u_and(y,a,b);
      assign y = f(3);
      leaf real_unit();
    endmodule
    module leaf(); endmodule
  `);
  const {children,warnings} = H.scan(p);
  assert.deepEqual(warnings,[]);
  assert.deepEqual(names(children.u),['real_unit']);
});

test('unsupported dynamic constructs are skipped, unambiguous siblings remain visible', () => {
  const p = mock(`
    module outer;
      generate for(genvar i=0;i<4;i++) begin:g leaf uncertain(); leaf uncertain2(); end endgenerate
      if (EN) begin : g1 leaf a(); end else begin : g2 leaf b(); end
      if (EN) leaf ia(); else leaf ib();
      for (genvar j=0;j<8;j++) leaf looped();
      case(N) 1: leaf one(); 2: leaf two(); endcase
      leaf arr[3:0]();
      leaf certain();
    endmodule
    module leaf; endmodule
  `);
  const {children,warnings} = H.scan(p);
  assert.deepEqual(names(children.u),['certain']);
  assert.match(warnings.join(' '),/generate/);
  assert.match(warnings.join(' '),/陣列/);
});

test('source previews respect the active Define configuration and never combine raw branches', () => {
  const p = mock('module outer;\n`ifdef DEBUG\nleaf debug_unit();\n`else\nleaf release_unit();\n`endif\nendmodule\nmodule leaf; endmodule');
  assert.deepEqual(H.scan(p).children.u,[]);
  assert.match(H.scan(p).warnings.join(' '),/條件編譯/);
  p.defineConfig = D.defaults();
  p.modules = P.parseRtl(p.rtlSources[0].text,{filename:'units.sv',config:p.defineConfig}).modules;
  assert.deepEqual(names(H.scan(p).children.u),['release_unit']);
  p.defineConfig.rows.push({enabled:true,name:'DEBUG',value:'1'});
  assert.deepEqual(H.scan(p).children.u,[]);
  assert.match(H.scan(p).warnings.join(' '),/Define/);
  p.modules = P.parseRtl(p.rtlSources[0].text,{filename:'units.sv',config:p.defineConfig}).modules;
  assert.deepEqual(names(H.scan(p).children.u),['debug_unit']);
});

test('missing, placeholder, duplicate and cyclic definitions are explicit leaves', () => {
  const p = mock('module outer; missing a(); shell b(); alias_cell c(); inner d(); endmodule ' +
    'module inner; outer back(); endmodule module alias_cell; endmodule module alias_cell; endmodule');
  p.modules = [{name:'shell',interfaceOnly:true}];
  const {children:{u},warnings} = H.scan(p);
  assert.match(u[0].status,/未提供/);
  assert.match(u[1].status,/僅有介面/);
  assert.match(u[2].status,/同名/);
  assert.match(u[3].children[0].status,/循環/);
  assert.equal(warnings.length,4);
  assert.deepEqual(H.scan(mock('module outer; missing a(; endmodule')).children.u,[]);
  assert.match(H.scan(mock('module outer; /*')).warnings.join(' '),/註解/);
});

test('bounded expansion avoids exponential fanout and very deep recursion', () => {
  const build = repeats => mock(Array.from({length:40},(_,i) =>
    'module ' + (i ? 'unit'+i : 'outer') + '; unit'+(i+1)+' '+repeats+'; endmodule'
  ).join('\n'));
  const deep = H.scan(build('l()'));
  assert.match(deep.warnings.join(' '),/深度/);
  const wide = H.scan(build('l(), r()'));
  assert.match(wide.warnings.join(' '),/數量/);
  const count = nodes => nodes.reduce((n,x) => n+1+count(x.children),0);
  assert.equal(count(wide.children.u),4096);
});

test('interface-only Top instances yield one preview note without inferred child RTL', () => {
  const p = mock('module outer; leaf hidden(); endmodule');
  p.modules = [{name:'outer',interfaceOnly:true}];
  p.instances.push({id:'v',name:'unit_b',module:'outer'});
  const {children,warnings} = H.scan(p);
  assert.deepEqual(children,{u:[],v:[]});
  assert.equal(warnings.length,1);
  assert.match(warnings[0],/^2 .*僅有介面/);
  const bad = H.scan(mock('module outer; leaf invalid(), ; leaf single(); endmodule'));
  assert.deepEqual(names(bad.children.u),['single']);
  assert.match(bad.warnings.join(' '),/不完整/);
});

test('suggestions align repeated stages by lane without inventing RTL hierarchy', () => {
  const ui = fs.readFileSync(require.resolve('../src/assembly-ui.js'),'utf8');
  const b64 = ui.match(/atob\('(H4sI[A-Za-z0-9+/=]+)'\)/)[1];
  const p = W.read(JSON.parse(zlib.gunzipSync(Buffer.from(b64,'base64')))).project;
  const before = JSON.stringify(p);
  const paths = H.suggest(p), {children,warnings} = H.scan(p);
  assert.equal(new Set(Object.values(paths).filter(Boolean)).size,14);
  assert.equal(Object.values(paths).filter(v=>v==='Lane 13').length,6);
  assert.deepEqual(warnings,[]);
  assert.ok(Object.values(children).every(nodes=>nodes.length === 0));
  assert.equal(JSON.stringify(p),before);
  const q = {instances:[
    {id:'__proto__',name:'uart_a',module:'uart'},
    {id:'b',name:'uart_b',module:'uart'},
    {id:'c',name:'u_dma_wr',module:'writer'},
    {id:'d',name:'u_dma_rd',module:'reader'}
  ]};
  assert.deepEqual(H.suggest(q),{['__proto__']:'uart',b:'uart',c:'dma',d:'dma'});
});
