/* Synthetic topology for architecture and wiring exercises. The child IPs
 * are editable interface definitions, without behavioral RTL. */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WIUSystemDemo = api;
})(globalThis, function (root) {
  'use strict';

  // Per signal: suffix, bit width, optional reverse direction (responder to initiator).
  const address = channel => [
    ['id',4], ['addr',32], ['len',8], ['size',3], ['burst',2], ['lock',1],
    ['cache',4], ['prot',3], ['qos',4], ['region',4], ['valid',1], ['ready',1,true]
  ].map(([suffix,width,reverse]) => [channel + suffix,width,reverse]);
  const axi = [
    ...address('aw'), ['wdata',64], ['wstrb',8], ['wlast',1], ['wvalid',1], ['wready',1,true],
    ['bid',4,true], ['bresp',2,true], ['bvalid',1,true], ['bready',1],
    ...address('ar'), ['rid',4,true], ['rdata',64,true], ['rresp',2,true],
    ['rlast',1,true], ['rvalid',1,true], ['rready',1]
  ];
  const apb = [
    ['paddr',32], ['pprot',3], ['psel',1], ['penable',1], ['pwrite',1],
    ['pwdata',32], ['pstrb',4], ['pready',1,true], ['prdata',32,true], ['pslverr',1,true]
  ];
  const stream = [['data',64], ['last',1], ['valid',1], ['ready',1,true]];
  const range = bits => bits === 1 ? '' : '[' + (bits - 1) + ':0]';
  const wave = (bits,group) => group === 'Clock' ? 'clock' : bits === 1 ? 'signal' : 'data';

  function create() {
    const C = root.WIUCore || require('./assembly-core');
    const W = root.WIUWorkbook || require('./workbook');
    const p = C.newProject();
    p.top = 'atlas_soc';
    const a = {paths:{}, roles:{}, domains:{}, notes:{}};
    const modules = new Map();
    const net = (name,bits,group,direction = 'wire') => {
      p.nets.push({id:'n_' + name, name, range:range(bits), direction, group, waveType:wave(bits,group)});
    };
    for (const domain of ['main','stream']) {
      net('clk_' + domain,1,'Clock','input');
      net('rst_' + domain + '_n',1,'Reset','input');
    }
    for (const [name,bits] of [['run_enable',1],['trace_enable',1],['burst_limit',8],['lane_budget',6]])
      net(name,bits,'Config','input');

    // One definition per IP. All lanes instantiate the same port list.
    for (let lane = 0; lane < 16; lane++) {
      const cluster = 'Cluster ' + Math.floor(lane / 4);
      function block(type,subsystem,section,role,domain = 'main') {
        let mod = modules.get(type);
        if (!mod) {
          mod = {id:'m_' + type, name:type, parameters:[], ports:[], source:'', issues:[], interfaceOnly:true};
          modules.set(type,mod);
          p.modules.push(mod);
        }
        const id = type + lane;
        p.instances.push({id, name:type + '_inst_' + lane, module:type, parameters:{}});
        a.paths[id] = [subsystem,cluster,section].join('/');
        a.roles[id] = role;
        const bind = (name,direction,bits,group,expr) => {
          if (lane === 0) mod.ports.push({
            id:type + '_' + name, name, direction, range:range(bits), group, waveType:wave(bits,group)
          });
          p.connections.push({id:'c_' + id + '_' + name, instance:id, port:name, expr});
        };
        if (domain) a.domains[id] = 'clk_' + domain;
        else a.notes[id] = '雙時脈 FIFO 介面範例。寫入端使用 clk_main，讀出端使用 clk_stream。未實作內部同步電路。';
        for (const d of domain ? [domain] : ['main','stream']) {
          const prefix = domain ? '' : d === 'main' ? 'wr_' : 'rd_';
          bind(prefix + 'clk','input',1,'Clock','clk_' + d);
          bind(prefix + 'rst_n','input',1,'Reset','rst_' + d + '_n');
        }
        return bind;
      }
      function link(signals,prefix,source,sourcePort,target,targetPort) {
        const bundle = prefix + lane;
        for (const [suffix,bits,reverse] of signals) {
          const name = bundle + '_' + suffix;
          net(name,bits,bundle);
          source(sourcePort + '_' + suffix,reverse ? 'input' : 'output',bits,sourcePort,name);
          target(targetPort + '_' + suffix,reverse ? 'output' : 'input',bits,targetPort,name);
        }
      }
      const core = block('core','Compute','Cores','cpu');
      const hub = block('hub','Fabric','Routers','bus');
      const sram = block('sram','Memory','Banks','memory');
      const bridge = block('bridge','Peripherals','Bridges','bus');
      const timer = block('timer','Peripherals','Timers','peripheral');
      const dma = block('dma','Streaming','Readers','logic');
      const fifo = block('fifo','Streaming','Queues','fifo',null);
      const sink = block('sink','Streaming','Monitors','logic','stream');

      link(axi,'core',core,'m_axi',hub,'s_core');
      link(axi,'dma',dma,'m_axi',hub,'s_dma');
      link(axi,'memory',hub,'m_memory',sram,'s_axi');
      link(axi,'control',hub,'m_control',bridge,'s_axi');
      link(apb,'timer',bridge,'m_apb',timer,'s_apb');
      link(stream,'queue',dma,'out',fifo,'in');
      link(stream,'sample',fifo,'out',sink,'in');
      const irq = 'timer' + lane + '_irq', result = 'checksum' + lane;
      net(irq,1,'Interrupt');
      timer('irq','output',1,'Interrupt',irq);
      core('irq','input',1,'Interrupt',irq);
      core('config_word','input',16,'Config','{run_enable,trace_enable,burst_limit[7:0],lane_budget[5:0]}');
      net(result,32,'Result','output');
      sink('checksum','output',32,'Result',result);
    }
    const project = W.normalize(p);
    project.workbook.example = 'atlas_soc';
    project.workbook.architecture = a;
    return project;
  }

  // A second, deliberately small, behavioral example exercises *real* nested
  // RTL. The three definitions are kept separate for source navigation.
  function nested(){
    const C=root.WIUCore || require('./assembly-core'),P=root.WIUParser || require('./assembly-parser');
    const W=root.WIUWorkbook || require('./workbook');
    const p=C.newProject();p.top='fold_demo';p.rtlSources=[];
    const files={
      fold_tile:`module fold_tile(input [15:0] din, output [3:0] dout);
  wire [3:0] lo, hi;
  fold_byte u_low (.din(din[7:0]), .dout(lo));
  fold_byte u_high (.din(din[15:8]), .dout(hi));
  assign dout = lo ^ hi;
endmodule
`,
      fold_byte:`module fold_byte(input [7:0] din, output [3:0] dout);
  xor_nibble u_mix (.a(din[7:4]), .b(din[3:0]), .y(dout));
endmodule
`,
      xor_nibble:`module xor_nibble(input [3:0] a, input [3:0] b, output [3:0] y);
  assign y = a ^ b;
endmodule
`
    };
    for(const [name,text] of Object.entries(files)){
      const filename=name+'.v',parsed=P.parseRtl(text,{filename});
      if(parsed.modules.length!==1||parsed.issues.some(t=>t.severity==='error'))throw Error('解析失敗 '+filename);
      const mod=parsed.modules[0];mod.id='m_'+name;mod.filename=mod.sourceFilename=filename;
      for(const port of mod.ports)port.id=name+'_'+port.name;
      p.modules.push(mod);p.rtlSources.push({name:filename,text});
    }
    for(const [name,range,direction] of [['word_in','[15:0]','input'],['folded','[3:0]','output']]){
      p.nets.push({id:'net_'+name,name,range,direction});
      p.connections.push({id:'c_'+name,instance:'tile',port:direction==='input'?'din':'dout',expr:name});
    }
    p.instances.push({id:'tile',name:'fold_tile_inst',module:'fold_tile',parameters:{}});
    const q=W.normalize(p);q.workbook.example='fold_demo';
    q.workbook.architecture={notes:{tile:'16-bit 輸入拆成兩個 8-bit 區段，各自將上下 4-bit XOR，再合併。點「模組」可查看其 RTL。'}};
    return q;
  }


  return {create,nested};
});
