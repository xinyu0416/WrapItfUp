import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);

// Independent release contract. A changed source string must not also
// silently become the new expected string in the release check.
const approved=Object.freeze({
  shortZH:'未經書面許可，不得複製、改名、重新散布或部署本專案。',
  shortEN:'No copying, rebranding, redistribution, or deployment without written permission.',
  fullZH:'WrapItfUp 可供使用者建立並匯出自己的架構圖與 RTL。未經書面同意，不得複製、重新包裝、重新命名、散布，或將本專案或高度相似版本部署成公司內部／商業工具。使用者畫的圖與匯出的檔案屬於使用者。',
  fullEN:'You may use WrapItfUp to create and export your own architecture diagrams and RTL. Without written permission, you may not copy, repackage, rename or distribute this project, or deploy this project or a substantially similar version as an internal corporate or commercial tool. You own the diagrams you create and the files you export.',
  fingerprint:'WIU-XINYU0416-ARCHITECTURE-EDITOR-2026'
});

export async function releaseMetadata(){
  // Exercise the actual MCP initialization response, without starting a
  // transport, creating a session folder, opening a file, or running tools.
  const {protocol,versions}=require('../mcp/protocol.js');
  const reply=protocol({}).handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:versions[0],capabilities:{},clientInfo:{name:'release-check',version:'1'}}});
  return {
    notice:require('../src/usage-notice170.js'),
    license:await readFile(new URL('../LICENSE.txt',import.meta.url),'utf8'),
    pkg:require('../package.json'),release:require('../src/release.js'),
    serverInfo:reply.result?.serverInfo
  };
}
export function checkNotices(html,sources,{notice,license,pkg,release,serverInfo}){
  const fail=part=>{throw Error('WrapItfUp release notice check failed: '+part);};
  const header=/^\s*(?:<!doctype\s+html\s*>\s*)?<!--([\s\S]*?)-->/i.exec(html);
  if(!header?.[1].includes(approved.fingerprint))fail('HTML opening fingerprint comment');
  const source=sources.get('src/usage-notice170.js');
  if(!source||!html.includes('>'+source+'</script>')||!source.includes('WIUUsageNotice'))fail('embedded usage-notice170.js');
  for(const [key,value] of Object.entries(approved)){
    if(notice?.[key]!==value||!source.includes(value))fail('usage-notice170.js '+key);
  }
  for(const [file,fields] of [['src/architecture-editor.js',['shortZH','shortEN']],
                               ['src/learn169.js',['fullZH','fullEN','fingerprint']]]){
    if(!['WIUUsageNotice',...fields].every(field=>sources.get(file)?.includes(field)))fail(file+' usage notice');
  }
  if(!/^Copyright\s+©\s+2026\s+XINYU0416\s*$/m.test(license)||
     !/^作者\s*\/\s*Author\s+XINYU0416\s*$/m.test(license))fail('LICENSE.txt author or year');
  for(const key of ['fullZH','fullEN','fingerprint']){
    if(!license.includes(approved[key]))fail('LICENSE.txt '+key);
  }
  if(serverInfo?.fingerprint!==approved.fingerprint)fail('MCP serverInfo.fingerprint');
  if(serverInfo.name!==pkg.name||serverInfo.version!==pkg.version||
     pkg.version!=='0.'+release.number+(String(release.number).includes('.')?'':'.0'))fail('MCP serverInfo.version');
}
