// Optional authoring audit for the checked-in examples. This script has no
// browser entry point, takes no input files, and sends text only to parsers.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cppLanguage } from '@codemirror/lang-cpp';
import { windowsCatalog } from '../../src/adapters/content/catalog-data.ts';
import { CatalogSchema } from '../../src/domain/content/catalog-schema.ts';
import { listing, statement } from '../../src/domain/simulation/program.ts';
import { type Language, renderLab } from '../../src/domain/simulation/recognizer.ts';

const catalog=CatalogSchema.parse(windowsCatalog);
type Example={id:string}&Record<Language,string>;
const rows:Example[]=[];
function example(id:string,render:(language:Language)=>string){
  rows.push({id,c:render('c'),csharp:render('csharp'),python:render('python'),
    powershell:render('powershell'),rust:render('rust')});
}
const extensions={python:'py',powershell:'ps1',c:'c',csharp:'cs',rust:'rs'};
example('file-open',language=>readFileSync(join(import.meta.dirname,
  '../../content/packs/file-open/examples/open-existing.'+extensions[language]),'utf8'));
for(const {id,lab} of catalog.chapters){
  for(const index of lab.options.keys()){
    example(id+'-'+index,language=>renderLab(lab,language,index));
  }
}
for(const program of catalog.programs){
  for(const call of program.calls)example(program.id+'-'+call.op,language=>statement(call,language));
  for(const kind of ['starter','solution'] as const){
    example(program.id+'-'+kind,language=>listing(program,language,program[kind]));
  }
}

let failed=false;
const bad:string[]=[];
for(const row of rows){
  const code='void example(){\n'+row.c.replace('#include <windows.h>','')+'\n}';
  cppLanguage.parser.parse(code).iterate({enter(node){
    if(node.type.isError)bad.push(row.id+' at '+node.from+'–'+node.to);
  }});
}
console.log('C/C++ · '+rows.length+' samples · '+bad.length+' parser errors');
for(const id of bad)console.error(id);
failed=bad.length>0;

function syntax(tool:string,args:string[],input:string){
  const check=spawnSync(tool,args,{encoding:'utf8',input,timeout:90_000,windowsHide:true,maxBuffer:8*1024*1024});
  if(check.error)throw check.error;
  if(check.signal)throw Error(tool+' terminated unexpectedly');
  return check;
}

function rust(samples:Example[]):number{
  const wrapped=samples.map(({rust},i)=>'fn sample_'+i+'() {\n'+rust+'\n}').join('\n');
  const check=syntax('rustfmt',['--edition','2021','--emit','stdout','--config','skip_children=true'],wrapped);
  if(check.status===0)return 0;
  if(samples.length===1){
    console.error(samples[0].id,check.stderr.slice(0,350));
    return 1;
  }
  const mid=Math.floor(samples.length/2);
  return rust(samples.slice(0,mid))+rust(samples.slice(mid));
}
const rustErrors=rust(rows);
console.log('Rust · '+rows.length+' samples · '+rustErrors+' invalid snippets');
if(rustErrors)failed=true;
const input=JSON.stringify(rows.map(({id,csharp,powershell,python})=>({id,csharp,powershell,python})));
for(const [tool,args] of [
  ['pwsh',['-NoLogo','-NoProfile','-NonInteractive','-File',join(import.meta.dirname,'syntax.ps1')]],
  ['python',['-I','-S',join(import.meta.dirname,'syntax.py')]],
] as const){
  const check=syntax(tool,[...args],input);
  if(check.stdout)console.log(check.stdout.trim());
  if(check.stderr)console.error(check.stderr.trim());
  if(check.status!==0)failed=true;
}
if(failed)process.exitCode=1;
