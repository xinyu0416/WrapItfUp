// A complete, editable practice design with one intentionally absent binding.
// The UI starts it via beginPractice(), sharing the normal graph and history.
(function(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WIUFirstWire = api;
})(globalThis, function(root) {
  'use strict';

  const source = {
    tx: `module tx (
  input clk,
  input enable,
  output [31:0] data,
  output valid,
  input ready
);
  reg [31:0] word;
  always @(posedge clk)
    if (!enable) word <= 32'd0;
    else if (ready) word <= word + 32'd1;
  assign data = word;
  assign valid = enable;
endmodule
`,
    rx: `module rx (
  input clk,
  input [31:0] data,
  input valid,
  output ready,
  output done
);
  reg captured;
  always @(posedge clk)
    captured <= valid && (data == 32'd3);
  assign ready = 1'b1;
  assign done = captured;
endmodule
`
  };

  function traits(name) {
    if (name === 'clk') return {group:'Clock',waveType:'clock'};
    if (name === 'enable' || name === 'done') return {group:'Control',waveType:'signal'};
    return {group:'Stream',waveType:name==='data'?'data':'signal'};
  }

  function project() {
    const C = root.WIUCore || require('./assembly-core');
    const P = root.WIUParser || require('./assembly-parser');
    const W = root.WIUWorkbook || require('./workbook');
    const design = C.newProject();
    design.top = 'stream_top';
    design.rtlSources = [];
    for (const [name,text] of Object.entries(source)) {
      const filename = name+'.v';
      const parsed = P.parseRtl(text,{filename});
      if (parsed.issues.some(x=>x.severity==='error') || parsed.modules.length!==1)
        throw Error('無法解析練習來源 '+filename);
      const mod = parsed.modules[0];
      mod.id = 'mod_'+name;
      mod.filename = mod.sourceFilename = filename;
      for(const port of mod.ports) {
        port.id = name+'_'+port.name;
        Object.assign(port,traits(port.name));
      }
      design.modules.push(mod);
      design.rtlSources.push({name:filename,text});
      design.instances.push({id:name,name:name+'_inst',module:name,parameters:{}});
      for(const port of mod.ports) {
        if (name==='rx' && port.name==='data') continue;
        const expr=port.group==='Stream'?'stream_'+port.name:port.name;
        design.connections.push({id:'wire_'+port.id,instance:name,port:port.name,expr});
      }
    }
    for (const name of ['clk','enable','done','data','valid','ready']) {
      const label=traits(name);
      const direction=label.group==='Stream'?'wire':name==='done'?'output':'input';
      design.nets.push({id:'net_'+name,name:direction==='wire'?'stream_'+name:name,
        direction,range:name==='data'?'[31:0]':'',...label});
    }

    // Put the interfaces on facing edges, including the reverse ready path.
    // Keep direction and declaration order independent from the drawing side.
    const p=W.normalize(design);
    p.workbook.example='first-wire';
    for(const mod of p.modules){
      const diagram=W.makeDiagram(p,mod.id);
      const signals = [...diagram.signals.left,...diagram.signals.right];
      const byName = new Map(signals.map(s=>[s.name,s]));
      const labels = [...diagram.groups.left,...diagram.groups.right];
      const order = mod.name==='tx'
        ? {left:['clk','enable'],right:['data','valid','ready']}
        : {left:['data','valid','ready'],right:['clk','done']};
      for(const side of ['left','right']) {
        const groups=new Map();
        diagram.signals[side]=order[side].map(name=>{
          const signal=byName.get(name),group=labels.find(g=>g.id===signal.groupId);
          if(!groups.has(group.name))groups.set(group.name,group);
          signal.groupId=groups.get(group.name).id;
          return signal;
        });
        diagram.groups[side]=[...groups.values()];
      }
      p.workbook.diagrams[mod.id]=diagram;
    }
    p.workbook.graphPositions={tx:{x:490,y:145},rx:{x:1160,y:145}};
    p.workbook.topPortY={net_clk:140,net_enable:343,net_done:343};
    return p;
  }

  function hint(p) {
    if (p.workbook?.example!=='first-wire') return '';
    const names=[],links=[];
    for (const id of ['tx','rx']) {
      const inst=p.instances.find(i=>i.id===id);
      const mod=inst && p.modules.find(m=>m.name===inst.module);
      const pin=mod?.ports.find(port=>port.id===id+'_data');
      if (!pin) return '';
      names.push(inst.name+'.'+pin.name);
      links.push(p.connections.find(c=>c.instance===id && c.port===pin.name)?.expr);
    }
    return links[0] && links[0]===links[1]
      ? '資料線已接好。點線查看 Driver 與 Load，或按 Ctrl+Z 復原。'
      : '試接一條線　點 '+names[0]+' 的接腳，再點 '+names[1]+' 的接腳。';
  }

  function completed(p){
  if(p.workbook?.example!=='first-wire')return null;
  const ends=['tx','rx'].map(id=>{
    const inst=p.instances.find(x=>x.id===id),port=inst&&p.modules.find(x=>x.name===inst.module)?.ports.find(x=>x.id===id+'_data');
    if(!port)return null;
    const net=p.connections.find(c=>c.instance===id&&c.port===port.name)?.expr;
    return {name:inst.name+'.'+port.name,net};
  });
  if(!ends[0]?.net||ends[1]?.net!==ends[0].net||!p.nets.some(n=>n.name===ends[0].net))return null;
  return {names:ends.map(e=>e.name),net:ends[0].net};
}
  // Build the same plain Verilog an offline user could import. No customer IP.
  function socExample(){
    const blocks={cpu:'cpu_core',dma:'dma_engine',fabric:'axi_interconnect',ddr:'ddr_controller',bridge:'axi_to_apb',uart:'uart',timer:'timer'};
    const modules=[],wires=[],pins=[],ports={},bindings={};
    const range=w=>w===1?'':'['+(w-1)+':0] ';
    function pin(id,dir,name,signal,width){
      ports[id].push(dir+' wire '+range(width)+name);
      bindings[id].push('.'+name+'('+signal+')');
    }
    for(const id of Object.keys(blocks)){
      ports[id]=[];bindings[id]=[];
      for(const s of ['clk','rst_n'])pin(id,'input',s,s,1);
    }
    pins.push('input wire clk','input wire rst_n');
    // Signed widths encode the return channel of each interface.
    const axi={awaddr:32,awvalid:1,awready:-1,wdata:128,wstrb:16,wvalid:1,wready:-1,bresp:-2,bvalid:-1,bready:1,
      araddr:32,arvalid:1,arready:-1,rdata:-128,rresp:-2,rvalid:-1,rready:1};
    const apb={psel:1,penable:1,pwrite:1,paddr:32,pwdata:32,prdata:-32,pready:-1,pslverr:-1};
    function bus(from,to,prefix,signals){
      for(const [suffix,n] of Object.entries(signals)){
        const s=prefix+'_'+suffix,w=Math.abs(n);
        wires.push('wire '+range(w)+s+';');
        pin(from,n<0?'input':'output',s,s,w);pin(to,n<0?'output':'input',s,s,w);
      }
    }
    bus('cpu','fabric','cpu_axi',axi);bus('dma','fabric','dma_axi',axi);
    bus('fabric','ddr','mem_axi',axi);bus('fabric','bridge','periph_axi',axi);
    bus('bridge','uart','uart_apb',apb);bus('bridge','timer','timer_apb',apb);
    for(const [id,s,n] of [['dma','stream_data',64],['ddr','ddr_rdata',128],['ddr','ddr_wdata',-128],
      ['uart','uart_rx',1],['uart','uart_tx',-1],['timer','timer_irq',-1]]){
      const dir=n<0?'output':'input';
      pins.push(dir+' wire '+range(Math.abs(n))+s);pin(id,dir,s,s,Math.abs(n));
    }
    const instances=[];
    for(const [id,type] of Object.entries(blocks)){
      modules.push('module '+type+'(\n  '+ports[id].join(',\n  ')+'\n);\nendmodule');
      instances.push(type+' u_'+id+'(\n  '+bindings[id].join(',\n  ')+'\n);');
    }
    const text=['module example_soc(\n  '+pins.join(',\n  ')+'\n);',...wires,...instances,'endmodule'].join('\n');
    const base=root.WIUWorkbook.normalize(root.WIUCore.newProject());
    const files=Object.values(blocks).map((name,i)=>({name:name+'.v',text:modules[i],role:'rtl'}));
    const plan=root.WIURtlTopImport.previewIntake(base,[...files,{name:'example_soc.v',text,role:'rtl'}]);
    return root.WIURtlTopImport.restore(plan,'example_soc');
  }
  return {project,hint,completed,socExample};
});
