#!/usr/bin/env node
'use strict';
const {storage}=require('./session'),{protocol,parseError,failure}=require('./protocol');
const {once}=require('node:events');
const index=process.argv.indexOf('--workspace');
if(index!==-1&&!process.argv[index+1])throw Error('Specify --workspace directory');
const server=protocol(storage(index===-1?undefined:process.argv[index+1]));
async function send(msg){
 if(msg&&!process.stdout.write(JSON.stringify(msg)+'\n'))await once(process.stdout,'drain');
}
async function main(){
 process.stdin.setEncoding('utf8');
 let line='',over=false;
 for await(const chunk of process.stdin){
   const parts=chunk.split('\n');
   for(const [i,part] of parts.entries()){
     if(!over)line+=part;
     if(line.length>4*1024*1024){over=true;line='';}
     if(i===parts.length-1)break;
     if(over)await send(failure(null,-32600,'Request too large'));
     else if(line.trim()){
       let value;
       try{value=JSON.parse(line);}catch{await send(parseError());line='';continue;}
       await send(server.handle(value));
     }
     line='';over=false;
   }
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
