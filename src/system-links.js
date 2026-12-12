/* Read-only connectivity for the system view. Net identity and bit intersections
 * come from bindings. Naming conventions affect grouping only, never wiring. */
(function(root, factory) {
  const api = factory(root.WIUCore || (typeof require === 'function' && require('./assembly-core.js')));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WIUSystemLinks = api;
})(globalThis, function(C) {
  'use strict';
  const TOP = '@top';
  const array = value => Array.isArray(value) ? value : [];
  const key = (...parts) => JSON.stringify(parts);
  const indexOf = (r, offset) => r.lsb + (r.msb < r.lsb ? -offset : offset);
  function label(r, at, width) {
    if (!r || at + width > r.width || !r.raw) return '';
    const first = indexOf(r, at + width - 1), last = indexOf(r, at);
    return first === last ? '[' + first + ']' : '[' + first + ':' + last + ']';
  }

  // Each piece uses a zero-based distance from the least significant bit. This
  // also works for e.g. [0:7], [15:8] and concatenations with leading padding.
  function expression(expr, nets, records, ctx, direction) {
    if (records.has(expr)) return [{net:records.get(expr), at:0, offset:0, width:records.get(expr).r.width}];
    const ast = C.parseExpression(expr);
    const info = C.expressionInfo(ast, nets, ctx);
    if (direction !== 'input' && !info.lvalue) throw Error('輸出或雙向接腳需要可驅動的訊號');
    const pieces = [];
    let offset = 0;
    function visit(node) {
      if (node.kind === 'concat' || node.kind === 'repeat') {
        const start = pieces.length, base = offset;
        for (let i = node.parts.length - 1; i >= 0; i--) visit(node.parts[i]);
        if (node.kind === 'repeat') {
          const width = offset - base;
          const copies = (node === ast ? info : C.expressionInfo(node,nets,ctx)).width / width;
          const one = pieces.slice(start);
          if (start + copies * one.length > 128) throw Error('重複拼接超過 128 段');
          for (let i=1; i<copies; i++) for (const term of one) {
            pieces.push({...term,offset});
            offset += term.width;
          }
        }
        return;
      }
      if (!['ref','literal','select'].includes(node.kind)) throw Error('非直接接線，請查看原始運算式');
      const part = node === ast ? info : C.expressionInfo(node, nets, ctx);
      const ref = part.refs[0], net = ref && records.get(ref.name);
      if (ref && !net) throw Error('位寬未解析');
      const at = net ? Math.min(Math.abs(ref.low - net.r.lsb), Math.abs(ref.high - net.r.lsb)) : 0;
      pieces.push({net, at, offset, width:part.width});
      offset += part.width;
    }
    visit(ast);
    return pieces;
  }

  const axi = /^(?:(.+)_)?(aw|ar|w|b|r)_?(valid|ready|id|addr|len|size|burst|lock|cache|prot|qos|region|user|data|strb|last|resp)(?:_[io])?$/i;
  const apb = /^(?:(.+)_)?(p(?:addr|sel\d*|enable|write|wdata|rdata|ready|slverr|prot|strb|auser|wuser|ruser|buser))(?:_[io])?$/i;
  const stream = /^(?:(.+)_)?(t?valid|vld|t?ready|rdy)(?:_[io])?$/i;
  const channelOrder = ['AW','W','B','AR','R'];
  function field(name) {
    const m = axi.exec(name);
    if (m) {
      const channel = m[2].toUpperCase(), pin = m[3].toUpperCase();
      const common = ['READY','VALID','ID','USER'].includes(pin);
      const payload = channel === 'B' ? pin === 'RESP' : channel === 'R' ? ['DATA','LAST','RESP'].includes(pin)
        : channel === 'W' ? ['DATA','LAST','STRB'].includes(pin) : !['DATA','LAST','STRB','RESP'].includes(pin);
      if (common || payload) return {protocol:'AXI', prefix:m[1] || '', channel, pin};
    }
    const p = apb.exec(name);
    if (p) return {protocol:'APB', prefix:p[1] || '', channel:'APB', pin:p[2].toUpperCase()};
    const s = stream.exec(name);
    if (s) return {protocol:'Ready/Valid', prefix:s[1] || '', channel:'Handshake', pin:/r/i.test(s[2])?'READY':'VALID'};
    return null;
  }
  function special(name) {
    if (/(^|_)(rst|srst|arst|reset|areset|preset)[bn]?\d*(_|$)/i.test(name)) return 'reset';
    if (/(^|_)(clk|clock|aclk|pclk)\d*(_|$)/i.test(name)) return 'clock';
    if (/(^|_)(irq|intr|interrupt)\d*(_|$)/i.test(name)) return 'irq';
    if (/(^|_)(debug|dbg|jtag|testio|scan|tms|tdi|tdo|tck)(_|$)/i.test(name)) return 'debug';
    return '';
  }
  function describe(s) {
    const netField = field(s.name);
    if (netField) return netField;
    // Two agreeing conventional port suffixes can identify an arbitrary wire.
    // Use the same endpoint's prefix for both directions of a handshake.
    const tail = field(s.src), head = field(s.dst);
    if (tail && head && tail.protocol === head.protocol && tail.channel === head.channel && tail.pin === head.pin)
      return s.from < s.to ? tail : head;
    return null;
  }

  function group(signals) {
    const candidates = new Map(), streams = new Set(), links = new Map();
    for (const s of signals) {
      s.tag = s.layer ? null : describe(s);
      if (!s.tag) continue;
      const {protocol, prefix, channel, pin} = s.tag;
      const id = key(protocol, prefix);
      if (!candidates.has(id)) candidates.set(id, new Set());
      candidates.get(id).add(channel + pin);
      if (protocol === 'Ready/Valid') streams.add(prefix);
    }
    const prefixes = [...streams].sort((a,b)=>b.length-a.length);
    for (const s of signals) {
      let {protocol, prefix, channel, pin} = s.tag || {};
      delete s.tag;
      const count = candidates.get(key(protocol, prefix))?.size || 0;
      // A standalone "rdata" or "wdata" need not be an AXI channel.
      if (protocol === 'AXI' && count < 2 && !/axi/i.test(prefix) && !['AW','AR'].includes(channel)) protocol = '';
      if (protocol === 'APB' && count < 2 && !/apb/i.test(prefix)) protocol = '';
      if (!protocol && !s.layer) {
        const streamPrefix = prefixes.find(p => p ? s.name.startsWith(p+'_')
          : /^(?:t?data|payload|last|keep|strb|sop|eop|user|id|dest|tlast|tkeep|tstrb|tuser|tid|tdest)$/i.test(s.name));
        if (streamPrefix !== undefined) {
          protocol = 'Ready/Valid'; prefix = streamPrefix; channel = 'Payload'; pin = '';
        }
      }
      if (protocol) {
        s.layer = protocol === 'Ready/Valid' ? 'data' : 'bus';
        s.channel = channel;
        s.pin = pin;
      } else {
        s.layer ||= s.width > 1 || /(^|_)(d?in|d?out|data|payload|bit)(_|$)/i.test(s.name) ? 'data' : 'control';
        s.channel = s.layer;
        protocol = 'Signal';
        prefix = '';
      }
      const name = prefix || (protocol === 'Signal' ? s.layer : protocol);
      const id = key(s.layer, protocol, name);
      if (!links.has(id)) {
        const [a,b] = [s.from,s.to].sort();
        links.set(id, {id:encodeURIComponent(key(a,b,s.layer,protocol,name)), a,b,name,protocol,layer:s.layer,signals:[],issues:[]});
      }
      links.get(id).signals.push(s);
    }
    for (const link of links.values()) {
      const issues = new Set(), handshakes = new Map();
      let direction = 0;
      for (const s of link.signals) {
        const reverse = link.protocol === 'AXI' ? (['B','R'].includes(s.channel) !== (s.pin === 'READY'))
          : link.protocol === 'APB' ? ['PRDATA','PREADY','PSLVERR','PRUSER','PBUSER'].includes(s.pin) : s.pin === 'READY';
        if (!s.duplex) direction += (s.from === link.a ? 1 : -1) * (reverse ? -1 : 1);
        for (const issue of s.warnings || []) issues.add(issue);
        if (!['VALID','READY'].includes(s.pin)) continue;
        if (!handshakes.has(s.channel)) handshakes.set(s.channel,{});
        const h = handshakes.get(s.channel);
        if (h[s.pin] || s.duplex) h.ambiguous = true;
        h[s.pin] = s;
        if (s.width !== 1) issues.add(s.name + ' · 握手訊號寬度 ' + s.width + ' bit，請確認');
      }
      for (const [channel, h] of handshakes) {
        if (h.ambiguous) continue;
        if (h.READY && h.VALID) {
          if (h.READY.from === h.VALID.from && link.a !== link.b) issues.add(channel + ' · VALID 和 READY 由同一端送出');
        } else if (link.protocol === 'AXI') {
          issues.add(channel + ' · 此連線未辨識到 ' + (h.VALID ? 'READY' : 'VALID') + '，請核對命名與接線');
        }
      }
      if (direction < 0) [link.a, link.b] = [link.b, link.a];
      link.issues = [...issues];
      if (link.protocol === 'AXI') link.signals.sort((a,b)=>channelOrder.indexOf(a.channel)-channelOrder.indexOf(b.channel));
    }
    return [...links.values()];
  }

  function build(project) {
    const p = C.projectView(project), unlinked = [], pairs = new Map(), records = new Map();
    const parameters = Array.isArray(p.parameters) ? p.parameters
      : Object.entries(p.parameters || {}).map(([name,value])=>({name,value}));
    const context = C.resolveParameters({parameters},{}).context;
    const nets = new Map(), duplicateNets = new Set(), duplicateBindings = new Set();
    for (const n of array(p.nets)) {
      if (nets.has(n.name)) duplicateNets.add(n.name);
      nets.set(n.name,n);
    }
    const modules = new Map(array(p.modules).map(m=>[m.name,m]));
    const bindings = new Map();
    for (const c of array(p.connections)) {
      const id = key(c.instance,c.port);
      if (bindings.has(id)) duplicateBindings.add(id);
      bindings.set(id,c);
    }
    let constants = 0, open = 0, signalCount = 0;
    const skip = (name, reason) => unlinked.push({name,reason});
    for (const n of nets.values()) {
      if (duplicateNets.has(n.name)) { skip(n.name,'重複線名'); continue; }
      let r;
      try { r = C.parseRange(n.range,context); } catch (err) { skip(n.name,err.message); continue; }
      const record = {n,r,drivers:[],loads:[],aliases:[],used:false};
      records.set(n.name,record);
      if (n.direction === 'wire' || !n.direction) continue;
      const top = {owner:TOP, port:n.name, r, at:0, offset:0, width:r.width, duplex:n.direction==='inout'};
      if (n.direction !== 'output') record.drivers.push(top);
      if (n.direction !== 'input') record.loads.push(top);
    }
    const parse = (expr,direction) => expression(String(expr).trim(),nets,records,context,direction);
    for (const inst of array(p.instances)) {
      const mod = modules.get(inst.module);
      if (!mod) { skip(inst.name,'找不到模組定義'); continue; }
      const inner = C.resolveParameters(mod,inst.parameters || {},context).context;
      for (const port of array(mod.ports)) {
        const name = inst.name+'.'+port.name, id = key(inst.id,port.name), c = bindings.get(id);
        bindings.delete(id);
        if (duplicateBindings.has(id)) { skip(name,'接腳重複設定'); continue; }
        if (!c || c.expr == null) { skip(name,'接腳未設定'); continue; }
        if (c.expr === '') { open++; continue; }
        let pieces;
        try { pieces = parse(c.expr,port.direction); } catch(err) { skip(name,err.message); continue; }
        if (!pieces.some(piece=>piece.net)) { constants++; continue; }
        const width = pieces.reduce((total,part)=>total+part.width,0);
        let r, warning;
        try {
          r = C.parseRange(port.range,inner);
          if (r.width !== width) warning = name+' · 接腳 '+r.width+' bit，接線 '+width+' bit';
        } catch { warning = name+' · 未解析接腳位寬'; }
        for (const {net, at, offset, width} of pieces) if (net) {
          const end = {owner:inst.id, port:port.name, r, at, offset, width, warning, duplex:port.direction==='inout'};
          if (port.direction !== 'input') net.drivers.push(end);
          if (port.direction !== 'output') net.loads.push(end);
        }
      }
    }
    for (const c of bindings.values()) skip(c.instance+'.'+c.port,'接腳或實例不存在');
    // Only follow one-to-one, equal-width aliases. Logic, partial or ambiguous
    // assigns are left to the wiring/RTL inspection instead of guessing a path.
    for (const a of array(p.assigns)) {
      const src = records.get(String(a.expr).trim()), dst = records.get(String(a.target).trim());
      if (!src || !dst || src.r.width !== dst.r.width) { skip(a.target,'僅追蹤等寬整線 assign'); continue; }
      dst.aliases.push(src);
    }
    function connect(rec, source, d, l) {
      if (d.owner === l.owner && d.port === l.port) return;
      const duplex = d.duplex && l.duplex;
      if (duplex && source === rec && key(d.owner,d.port)>key(l.owner,l.port)) return;
      const at = Math.max(d.at,l.at), width = Math.min(d.at+d.width,l.at+l.width)-at;
      if (width <= 0) return;
      const n = rec.n, s = {name:n.name, from:d.owner, to:l.owner, src:d.port, dst:l.port,
        width, range:label(rec.r,at,width), srcRange:label(d.r,d.offset+at-d.at,width),
        dstRange:label(l.r,l.offset+at-l.at,width), duplex, netId:n.id,
        layer:n.waveType === 'clock' ? 'clock' : special(n.name) || special(d.port) || special(l.port)};
      if (source !== rec) s.sourceNet = source.n.name;
      if (d.warning || l.warning) s.warnings = [d.warning,l.warning].filter(Boolean);
      const pair = key(...[d.owner,l.owner].sort());
      if (!pairs.has(pair)) pairs.set(pair,[]);
      pairs.get(pair).push(s);
      signalCount++;
      rec.used = source.used = true;
    }
    for (const rec of records.values()) {
      if (!rec.loads.length) continue;
      let source = rec;
      const visited = new Set();
      while (source.aliases.length) {
        if (source.aliases.length !== 1 || source.drivers.length || visited.has(source)) {
          skip(source.n.name,'assign 多重來源或循環'); break;
        }
        visited.add(source);
        source = source.aliases[0];
      }
      for (const d of source.drivers) for (const l of rec.loads) connect(rec,source,d,l);
      if (rec.used) for (const record of visited) record.used = true;
    }
    let linkedNets = 0;
    for (const rec of records.values()) {
      if (rec.used) linkedNets++;
      else skip(rec.n.name,'找不到可配對的驅動與接收端');
    }
    const links = [];
    for (const signals of pairs.values()) for (const link of group(signals)) links.push(link);
    return {links,unlinked,stats:{linkedNets, nets:nets.size, signals:signalCount, links:links.length, constants, open}};
  }
  return {build};
});
