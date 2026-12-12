// Structural preview only. The workbook's Top instances are authoritative.
// Never create electrical connections or interpret generate expressions here.
(function(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WIUSystemHierarchy = api;
})(globalThis, function(root) {
  'use strict';
  const array = x => Array.isArray(x) ? x : [];
  const MAX_DEPTH = 24, MAX_NODES = 4096, MAX_CHARS = 12 * 1024 * 1024, MAX_TOKENS = 500000;
  const simple = s => Boolean(s) && /^[a-zA-Z_][\w$]*$/.test(s);
  const reserved = new Set((
    'module macromodule endmodule input output inout ref wire reg wand wor uwire tri tri0 tri1 trireg triand trior ' +
    'supply0 supply1 logic bit byte int integer longint shortint signed unsigned real realtime shortreal time ' +
    'genvar localparam parameter defparam specparam typedef enum union struct var const static automatic string ' +
    'and or not nand nor xor xnor buf bufif0 bufif1 notif0 notif1 nmos pmos cmos rnmos rpmos rcmos tran rtran ' +
    'tranif0 tranif1 rtranif0 rtranif1 pullup pulldown assign deassign force release alias event return void ' +
    'always always_comb always_latch always_ff initial final wait disable if else for foreach while repeat forever ' +
    'do unique unique0 priority break continue fork join begin end case casex casez endcase generate endgenerate ' +
    'import export bind extern let default property assert assume cover restrict expect sequence interface virtual ' +
    'timeunit timeprecision function endfunction task endtask class endclass specify endspecify clocking endclocking'
  ).split(' '));

  // Comments, strings and escaped identifiers must never contribute syntax.
  // Active modules from the importer are already preprocessed. Reject unresolved
  // raw directives rather than attaching children from both sides of an ifdef.
  function lex(source, budget) {
    const words = [], token = /\s+|\/\/[^\n\r]*|\/\*|"|\\\S+|`?[a-zA-Z_$][\w$]*|./gy;
    let match;
    while ((match = token.exec(source))) {
      const s = match[0];
      if (/^\s|^\/\//.test(s)) continue;
      if (s === '/*') {
        const end = source.indexOf('*/', token.lastIndex);
        if (end < 0) throw Error('註解不完整');
        token.lastIndex = end + 2;
        continue;
      }
      if (s === '"') {
        let end = token.lastIndex;
        while (end < source.length && source[end] !== '"') end += source[end] === '\\' ? 2 : 1;
        if (end >= source.length) throw Error('字串不完整');
        token.lastIndex = end + 1;
      }
      if (s[0] === '`') {
        if (!/^`(timescale|default_nettype|celldefine|endcelldefine|resetall)$/.test(s))
          throw Error('尚有條件編譯或巨集，請先套用有效組態');
        while (token.lastIndex < source.length && !/[\n\r]/.test(source[token.lastIndex])) token.lastIndex++;
        continue;
      }
      if (--budget.tokens < 0) throw Error('超過 RTL 掃描上限');
      words.push(s);
    }
    return words;
  }

  const blocks = new Map(Object.entries({
    '(':')', '[':']', '{':'}', begin:'end', case:'endcase', casex:'endcase', casez:'endcase',
    generate:'endgenerate', function:'endfunction', task:'endtask', class:'endclass', specify:'endspecify',
    property:'endproperty', sequence:'endsequence', clocking:'endclocking', covergroup:'endgroup',
    fork:'join', table:'endtable'
  }));
  const closers = new Set(blocks.values());
  const brackets = new Set(['(', '[', '{']);
  function readBody(w, start, end) {
    const refs = [], notes = new Set(), seen = new Set();
    // Compute balanced ranges in one pass. Procedural/generate bodies are
    // skipped whole, including statements on either side of internal semicolons.
    const next = new Map(), stack = [];
    for (let k = start; k < end; k++) {
      const word = w[k];
      if (blocks.has(word)) {
        if ((word === 'property' || word === 'sequence') && w[k+1] === '(') continue;
        stack.push(k);
      } else if (closers.has(word) || word === 'join_any' || word === 'join_none') {
        const open = stack.pop();
        if (open === undefined || blocks.get(w[open]) !== (word.startsWith('join') ? 'join' : word))
          throw Error('區塊或括號不完整');
        next.set(open, k + 1);
      }
    }
    if (stack.length) throw Error('區塊或括號不完整');

    let i = start;
    while (i < end) {
      // Skip module attributes e.g. (* keep = "true" *).
      if (w[i] === '(' && w[i+1] === '*' && w[next.get(i)-2] === '*') {
        i = next.get(i);
        continue;
      }
      if (['generate','if','else','for','case','casex','casez'].includes(w[i]))
        notes.add('略過 generate 或條件式實例');
      if (['bind','interface'].includes(w[i]) || w[i][0] === '\\') notes.add('略過特殊宣告或跳脫名稱');
      const type = w[i];
      if (simple(type) && !reserved.has(type)) {
        let j = i + 1;
        if (w[j] === '#' && w[j+1] === '(') j = next.get(j+1);
        const pending = [];
        let complete = false;
        while (j < end && simple(w[j]) && !reserved.has(w[j])) {
          const name = w[j++];
          if (w[j] === '[') { notes.add('略過實例陣列'); break; }
          if (w[j] !== '(') break;
          pending.push({name, module:type});
          j = next.get(j);
          if (w[j] !== ',') { complete = j < end && w[j] === ';'; break; }
          j++;
        }
        if (complete) {
          for (const ref of pending) {
            if (seen.has(ref.name)) throw Error('重複實例名稱');
            seen.add(ref.name);
            refs.push(ref);
          }
          i = j + 1;
          continue;
        }
        if (pending.length) notes.add('略過不完整的實例宣告');
        if (w[j]?.[0] === '\\') notes.add('略過跳脫名稱');
      }
      // Non-instance statements must not be searched for embedded calls.
      while (i < end) {
        const word = w[i];
        if (word === ';') { i++; break; }
        if (next.has(i)) {
          i = next.get(i);
          if (brackets.has(word)) continue;
          if (w[i] === ':' && simple(w[i+1])) i += 2;
          break;
        }
        else i++;
      }
    }
    return {refs, status:[...notes].join('、')};
  }

  function definitions(project, warn) {
    const active = new Map(), raw = new Map(), files = new Map(), budget = {chars:MAX_CHARS,tokens:MAX_TOKENS};
    const modules = array(project.modules);
    let key;
    if (modules.some(m => m.preprocessKey !== undefined)) {
      const defines = root.WIUDefines || (typeof require === 'function' && require('./assembly-defines'));
      try { key = defines.fingerprint(project.defineConfig); } catch { /* stale source below */ }
    }
    const put = (map, name, value) => {
      map.set(name, map.has(name) ? {refs:[],status:'同名模組來源不明確'} : value);
    };
    function load(source, destination, label) {
      if (typeof source !== 'string' || !source.trim()) return;
      if (budget.tokens <= 0 || (budget.chars -= source.length) < 0) {
        warn('已達 RTL 掃描上限，略過其餘來源');
        return;
      }
      let w;
      try { w = lex(source, budget); }
      catch (e) { warn(label + ' · ' + e.message); return; }
      for (let i = 0; i < w.length; i++) {
        if (w[i] !== 'module' && w[i] !== 'macromodule') continue;
        if (w[i+1] === 'automatic' || w[i+1] === 'static') i++;
        const name = w[++i];
        if (!simple(name)) { warn(label + ' · 模組名稱無法辨識'); return; }
        const end = w.indexOf('endmodule', i+1);
        if (end < 0) { put(destination, name, {refs:[],status:'缺少 endmodule'}); return; }
        let start = i + 1;
        while (start < end && w[start] !== ';') start++;
        try {
          if (start === end || w.slice(start+1,end).some(t => t === 'module' || t === 'macromodule'))
            throw Error('模組宣告不完整');
          put(destination, name, readBody(w, start + 1, end));
        } catch (e) { put(destination, name, {refs:[],status:e.message}); }
        i = end;
      }
    }
    // Parse active module slices once per definition, not once per instance.
    // Raw file fallback also supports workbooks with no imported module metadata.
    const activeFiles = new Set();
    for (const m of modules) {
      const filename = m.sourceFilename || m.filename;
      let status;
      if (m.placeholder || m.interfaceOnly) status = '僅有介面';
      else if (m.preprocessKey !== undefined && m.preprocessKey !== key) status = '請重新套用 Define 組態';
      else if (array(m.issues).some(x => x.severity === 'error' || x.blocking)) status = '模組尚有解析問題';
      if (status) put(active,m.name,{refs:[],status});
      else if (typeof m.source === 'string' && m.source.trim()) {
        load(m.source, active, m.name);
        if (!active.has(m.name)) put(active,m.name,{refs:[],status:'找不到有效的模組宣告'});
        if (filename && m.preprocessKey !== undefined) activeFiles.add(filename);
      } else if (m.originalSource) files.set(filename || m.name + '.v', m.originalSource);
    }
    for (const f of array(project.rtlSources)) {
      if (activeFiles.has(f.name)) continue;
      if (f.name) files.delete(f.name);
      load(f.text,raw,f.name || 'RTL');
    }
    for (const [label,source] of files) if (!activeFiles.has(label)) load(source,raw,label);
    return name => active.get(name) || raw.get(name) || {refs:[],status:'未提供模組實作'};
  }

  function scan(project = {}) {
    const notes = new Set();
    const warn = notice => {
      if (notes.size < 48) notes.add(notice);
      else notes.add('其餘提醒已省略');
    };
    const lookup = definitions(project, warn);
    let remaining = MAX_NODES, interfaceCount = 0;
    const path = new Set();
    function visit(type) {
      const {refs,status} = lookup(type);
      const result = {children:[],status};
      if (path.has(type)) result.status = '循環參照，停止展開';
      else if (refs.length && path.size >= MAX_DEPTH) result.status = '已達階層深度上限';
      else {
        path.add(type);
        for (const ref of refs) {
          if (!remaining) { result.status = '已達實例數量上限，僅顯示部分階層'; break; }
          remaining--;
          result.children.push({...ref,...visit(ref.module)});
        }
        path.delete(type);
      }
      if (!path.size && result.status === '僅有介面') interfaceCount++;
      else if (result.status) warn(type + ' · ' + result.status);
      return result;
    }
    const children = Object.fromEntries(array(project.instances).map(i => [i.id,visit(i.module).children]));
    if (interfaceCount) warn(interfaceCount + ' 個 Top 實例僅有介面，未展開內部 RTL');
    return {children,warnings:[...notes]};
  }

  // Suggestions are diagram-only. Repeated stages with matching numeric
  // suffixes share one lane. Unrelated singletons remain at the Top level.
  function suggest(project = {}) {
    const repeats = new Map(), prefixes = new Map(), indices = new Map();
    const count = (map,k) => map.set(k,(map.get(k) || 0) + 1);
    const rows = array(project.instances).map(i => {
      const name = String(i.name || '').replace(/^u_/i,'');
      const index = /(?:_inst_?|_)(\d+)$/i.exec(name)?.[1];
      const prefix = /^([a-z][a-z0-9]*)_/i.exec(name)?.[1];
      count(repeats,i.module);
      if (prefix) count(prefixes,prefix);
      if (index !== undefined) {
        if (!indices.has(index)) indices.set(index,new Set());
        indices.get(index).add(i.module);
      }
      return {i,index,prefix};
    });
    const lanes = new Set([...indices].filter(([,types]) => types.size > 1).map(([key]) => key));
    return Object.fromEntries(rows.map(({i,index,prefix}) => {
      let path = '';
      if (lanes.size > 1 && lanes.has(index) && repeats.get(i.module) > 1) path = 'Lane ' + index;
      else if (repeats.get(i.module) > 1) path = i.module;
      else if (prefix && prefixes.get(prefix) > 1 && prefixes.get(prefix) < rows.length) path = prefix;
      return [i.id,path];
    }));
  }
  return {scan,suggest};
});
