// A read-only, bit-accurate view of one direct Verilog port binding.
(function(root, factory) {
  'use strict';
  const api = factory(root.WIUCore || (typeof require === 'function' && require('./assembly-core.js')));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WIUSystemBits = api;
})(globalThis, function(C) {
  'use strict';
  const escape = value => String(value).replace(/[&<>"']/g,
    c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const range = (a,b) => a === b ? '['+a+']' : '['+a+':'+b+']';
  const unique = (list, predicate) => {
    const found = (list || []).filter(predicate);
    return found.length === 1 ? found[0] : null;
  };
  const maxParts = 128;
  function invalid(error) {
    return {error, width:null, branches:[], html:
      '<div style="font-size:12px;line-height:1.6;padding:8px;color:#734315;background:#fff7e9;overflow-wrap:anywhere">位元對照暫停 · '+escape(error)+'</div>'};
  }

  // Resolve counts via the same signed integer evaluator used by WIUCore. Never
  // expand an unbounded replication into equally many DOM elements.
  function flatten(node, nets, ctx) {
    const info = C.expressionInfo(node, nets, ctx);
    if (node.kind === 'concat' || node.kind === 'repeat') {
      const one = [];
      for (const part of node.parts) {
        const rows = flatten(part, nets, ctx);
        if (!rows || one.length + rows.length > maxParts) return null;
        one.push(...rows);
      }
      const copies = info.width / one.reduce((total,b) => total + b.width, 0);
      if (!Number.isSafeInteger(copies) || copies < 1 || copies * one.length > maxParts) return null;
      return Array.from({length:copies}, () => one).flat();
    }
    if (node.kind === 'literal') return [{name:node.text, netName:null, netRange:'', width:info.width}];
    if (!['ref','select'].includes(node.kind)) return null;
    if (!info.refs.length) return [{name:node.name, netName:null, netRange:'', width:info.width}];
    const net = nets.get(node.name), decl = C.parseRange(net.range, ctx);
    const {low,high} = info.refs[0];
    const netRange = !decl.raw && node.kind === 'ref' ? '' :
      (decl.msb < decl.lsb ? range(low,high) : range(high,low));
    return [{name:node.name, netName:node.name, netRange, width:info.width}];
  }

  function render(port, decl, branches, selected) {
    const palette = ['#116e68','#274461','#65508d','#85561b'];
    const label = escape(port.name) + range(decl.msb,decl.lsb);
    const heading = port.direction === 'output' ? '輸出拆分' : port.direction === 'input' ? '輸入對照' : '雙向對照';
    let x = 0, bar = '', rows = '';
    branches.forEach((b,i) => {
      const w = b.width * 300 / decl.width;
      const chosen = !!b.netName && b.netName === selected;
      const tint = palette[i % palette.length];
      const name = escape(b.name + b.netRange);
      const title = b.portRange + ' ↔ ' + name;
      const number = i+1;
      bar += '<g><title>'+title+'</title><rect x="'+x+'" y="1" width="'+w+'" height="20" fill="'+tint+'"/>';
      if (chosen) bar += '<rect x="'+x+'" y="23" width="'+w+'" height="3" fill="#142f46"/>';
      if (w > 8 + 7 * String(number).length) bar += '<text x="'+(x+w/2)+'" y="15" style="font:600 11px system-ui;fill:white;text-anchor:middle">'+number+'</text>';
      bar += '</g>';
      x += w;
      const tag = b.netName ? 'button' : 'div';
      const attrs = b.netName ? ' type="button" data-bitnet="'+escape(b.netName)+'" data-port-range="'+escape(b.portRange)+'" aria-label="追蹤 '+title+'"' : '';
      rows += '<'+tag+attrs+' title="'+title+'" style="display:grid;grid-template-columns:21px minmax(43px,auto) minmax(0,1fr) auto;gap:6px;align-items:center;'+
        'text-align:left;white-space:normal;width:100%;height:auto;box-sizing:border-box;padding:5px 3px;margin:0;border:0;'+
        'border-radius:3px;background:'+(chosen?'#e1f3f1':'#fff')+';color:#274461;cursor:'+(b.netName?'pointer':'default')+';font:12px/1.45 Consolas,monospace">'+
        '<span style="background:'+tint+';color:white;font:600 10px/18px system-ui;text-align:center;border-radius:3px">'+number+'</span>'+
        '<span style="overflow-wrap:anywhere;max-width:70px">'+b.portRange+'</span>'+
        '<span style="overflow-wrap:anywhere;min-width:0;'+(b.netName?'text-decoration:underline;text-underline-offset:2px;':'')+'">'+name+'</span>'+
        '<span style="font-size:11px">'+b.width+'b</span></'+tag+'>';
    });
    return '<section class="wiu-bit-map" style="min-width:0;color:#274461;padding:8px 0;overflow-wrap:anywhere;font-size:12px">'+
      '<div style="display:flex;justify-content:space-between;gap:8px"><strong>'+heading+'</strong><span>'+decl.width+' bit</span></div>'+
      '<div style="font:600 12px/1.6 Consolas,monospace">'+label+'</div>'+
      '<svg viewBox="0 0 300 27" role="img" aria-label="由高位到低位，依位寬比例顯示" style="display:block;width:100%;height:auto;margin:4px 0">'+bar+'</svg>'+
      '<div style="max-height:244px;overflow:auto">'+rows+'</div></section>';
  }

  function inspect(project, instanceId, portName, selectedNetName) {
    try {
      if (!project) return null;
      const matches = c => c.instance === instanceId && c.port === portName;
      const binding = unique(project.connections, matches);
      if (!binding || !/[\[{`]/.test(binding.expr || '')) return null;
      const p = C.projectView(project);
      const inst = unique(p.instances, i => i.id === instanceId);
      const mod = inst && unique(p.modules, m => m.name === inst.module);
      const port = mod && unique(mod.ports, r => r.name === portName);
      if (!port) return null;
      const expr = unique(p.connections, matches).expr;
      const ast = C.parseExpression(expr);
      if (!['select','concat','repeat'].includes(ast.kind)) return null;
      const params = Array.isArray(p.parameters) ? p.parameters :
        Object.entries(p.parameters || {}).map(([name,value]) => ({name,value}));
      const ctx = C.resolveParameters({parameters:params}, {}).context;
      const inner = C.resolveParameters(mod, inst.parameters || {}, ctx).context;
      const decl = C.parseRange(port.range, inner);
      const nets = new Map((p.nets || []).map(n => [n.name,n]));
      const info = C.expressionInfo(ast,nets,ctx);
      const names = new Set(info.refs.map(r => r.name));
      if ((p.nets || []).filter(n => names.has(n.name)).length !== names.size)
        return invalid('同一線名有多筆宣告');
      if (port.direction !== 'input' && !info.lvalue) return invalid('輸出或雙向接腳需要可驅動的訊號');
      if (decl.width !== info.width) return invalid('接腳 '+decl.width+' bit，連線 '+info.width+' bit，請核對寬度');
      const parts = flatten(ast,nets,ctx);
      if (!parts) return invalid('僅支援直接拼接、切片或重複，最多 '+maxParts+' 段');
      // The first term maps to the declared left index, even for [0:N-1].
      let offset = 0;
      const step = decl.msb < decl.lsb ? 1 : -1;
      const branches = parts.map(part => {
        const msb = decl.msb + step * offset;
        offset += part.width;
        const lsb = decl.msb + step * (offset-1);
        return {...part, msb, lsb, portRange:range(msb,lsb)};
      });
      return {width:decl.width, branches, error:'', html:render(port,decl,branches,selectedNetName)};
    } catch {
      return invalid('請確認參數、線名與切片範圍');
    }
  }
  return {inspect};
});
