import {readFile, readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const html=await readFile(path.join(root,'dist/index.html'),'utf8');
const forbidden=[/gt-reference-data/,/gt-page-\d+/,/TEMPLATE_B64/,/(?:Function|Sub)\s+EmbeddedStencilBase64/i,/original_sha256/,/company_review/,/Confidential/i,/Realtek Corp/i,/\/project\//,/tcsh_crosscheck/,/2026-10-16/,/Joan\s*Tseng/i];
for(const pattern of forbidden) if(pattern.test(html)) throw Error('Public artifact contains prohibited reference: '+pattern);
if(/<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["'][^"']+["']/i.test(html)) throw Error('Offline artifact has external script/style references');
if(/\b(?:fetch|XMLHttpRequest|sendBeacon)\s*\(/.test(html)) throw Error('Review new network access before publication');
const shim=await readFile(path.join(root,'src/assembly-toolchain-assets.js'),'utf8');
if(!/originals:\s*\{\}/.test(shim)||! /references:\s*\{\}/.test(shim)) throw Error('External tool assets must remain empty');
const require=createRequire(import.meta.url);
const assets=require('../src/assembly-toolchain-assets.js');
if(Object.keys(assets.originals).length || Object.keys(assets.references).length ||
   require('../src/assembly-bundle.js').referenceFiles().length) throw Error('Unexpected reference files');
if(/bundle-reference|gen-top-reference\.zip/.test(html)) throw Error('Retired reference download found');
// The public repository also exposes files that are never linked from the page.
if(existsSync(path.join(root,'.git'))){
  const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0');
  const attachments=tracked.filter(p=>/\.(?:pdf|docx?|pptx?|xlsx?|vsdx?|vssx?|zip|7z|rar|tar|gz|exe|dll)$/i.test(p));
  if(attachments.length)throw Error('Review document, binary or archive before public release: '+attachments.join(', '));
}
for(const entry of await readdir(path.join(root,'src'),{withFileTypes:true})){
  if(entry.isFile()&&/\.(?:js|css|md)$/.test(entry.name))continue;
  if(!entry.isDirectory()||!['editor','commands'].includes(entry.name))throw Error('Unexpected source asset: '+entry.name);
  for(const file of await readdir(path.join(root,'src',entry.name),{withFileTypes:true})){
    const name=entry.name+'/'+file.name;
    if(!file.isFile()||!file.name.endsWith('.js')||!html.includes('data-wiu-source="'+name+'"'))
      throw Error('Unexpected or unbundled source asset: '+name);
  }
}
console.log('PASS: self-contained HTML, empty external-tool assets, no private manual or embedded stencil, no application upload client.');
