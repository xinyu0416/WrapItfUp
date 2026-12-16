'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const dir=path.resolve(__dirname,'..'),dest=path.join(dir,'.local-config');
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<12))throw Error('Install Node.js 22.12+ or 24 LTS');
const workspace=path.resolve(process.env.WIU_WORKSPACE||path.join(os.homedir(),'WrapItfUp-MCP'));
const store=require('../mcp/session').storage(workspace);
const entry={command:process.execPath,args:[path.join(dir,'mcp','server.js'),'--workspace',workspace]};
fs.mkdirSync(dest,{recursive:true,mode:0o700});
for(const [file,config] of [
 ['WrapItfUp-mcp-config.json',{mcpServers:{wrapitfup:entry}}],
 ['vscode-mcp.json',{servers:{wrapitfup:{type:'stdio',...entry}}}],
 ['codex-mcp.toml','[mcp_servers.wrapitfup]\ncommand = '+JSON.stringify(entry.command)+'\nargs = '+JSON.stringify(entry.args)]
]){
 const filename=path.join(dest,file);
 fs.writeFileSync(filename,(typeof config==='string'?config:JSON.stringify(config,null,2))+'\n',{mode:0o600});
 console.log(filename);
}
console.log('Import workbooks from '+store.dir('imports')+'\nNew files go to '+store.dir('exports'));
