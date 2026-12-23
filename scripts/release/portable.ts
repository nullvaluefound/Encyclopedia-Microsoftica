import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { openingCatalog } from '../../src/domain/content/opening.ts';
import { stableSerialize } from '../../src/domain/content/ordering.ts';
import { runtimeNotices } from './licenses.ts';
import { hash } from './static-assets.ts';

const root=resolve(import.meta.dirname,'../..');
const escaped=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const grant=(value:string)=>"'sha256-"+createHash('sha256').update(value).digest('base64')+"'";

// Produce a static document from the normal application entry point. No
// file reads, CDN, server, blob scripts, runtime compilation or eval needed.
export async function portablePage(){
  if(staticContentManifest.status!=='ready')throw new Error('Missing validated file manifest');
  const manifest=staticContentManifest.manifest;
  const {catalog}=createDirectory(manifest,windowsCatalog,catalogIdentity.digest);
  const packageInfo=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  if(!catalog||catalog.version!==packageInfo.version||catalog.version!==catalogIdentity.version||
    'sha256:'+hash(stableSerialize(windowsCatalog))!==catalogIdentity.digest||
    'sha256:'+hash(stableSerialize(openingCatalog(catalog)))!==catalogIdentity.openingDigest)
    throw new Error('Recompile the atlas before making a portable release.');
  const result=await build({
    root,configFile:false,plugins:[react()],logLevel:'error',publicDir:false,
    build:{
      target:'es2022',write:false,copyPublicDir:false,modulePreload:false,cssCodeSplit:false,sourcemap:false,
      rolldownOptions:{
        input:join(root,'src/main.tsx'),
        output:{codeSplitting:false,format:'es'},
      },
    },
  });
  if(Array.isArray(result)||!('output'in result))throw new Error('Unexpected portable build output');
  const code=result.output.find(item=>item.type==='chunk'&&item.isEntry);
  const sheet=result.output.find(item=>item.type==='asset'&&item.fileName.endsWith('.css'));
  // Rolldown may report the entry itself for inlined dynamic modules.
  if(result.output.length!==2||code?.type!=='chunk'||sheet?.type!=='asset'||code.imports.length||
    code.dynamicImports.some(name=>name!==code.fileName)||/\bimport\s*\(/.test(code.code))
    throw new Error('Expected a single self-contained script and stylesheet. Found '+result.output.map(file=>
      file.type==='chunk'?[file.fileName,file.isEntry,file.imports,file.dynamicImports].join(' '):file.fileName));
  const icon='data:image/svg+xml;base64,'+(await readFile(join(root,'public/atlas.svg'))).toString('base64');
  const script=code.code.replaceAll('/atlas.svg',icon).replaceAll('\r\n','\n');
  const style=Buffer.from(sheet.source).toString('utf8').replaceAll('\r\n','\n');
  if(!script.includes(icon)||!script.includes(catalogIdentity.digest)||!script.includes(catalogIdentity.openingDigest)
    ||!script.includes(manifest.digest)||/<\s*\/\s*script|<!--/i.test(script)||/<\s*\/\s*style/i.test(style))
    throw new Error('Unverified or unsafe embedded resource');
  const policy=[
    "default-src 'none'",'script-src '+grant(script),'style-src '+grant(style),'img-src data:',
    "connect-src 'none'","base-uri 'none'","form-action 'none'","worker-src 'none'","object-src 'none'",
  ].join('; ');
  const notices=escaped(await runtimeNotices());
  const html=`<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#07111d">
<link rel="icon" href="${icon}" type="image/svg+xml">
<title>Encyclopedia Microsoftica · Portable</title>
<style>${style}</style>
</head>
<body>
<div id="root"><main class="atlas-load" aria-labelledby="atlas-load-title">
        <div class="load-wordmark"><img alt="" src="${icon}" width="38" height="38"><span><b>Micro</b>softica</span></div>
        <div class="load-schematic" aria-hidden="true">
          <i></i><i></i><i></i><i></i><i></i>
        </div>
        <h1 id="atlas-load-title">Opening the Windows atlas</h1>
        <p role="status">Opening the portable atlas…</p>
        <small>If this screen stays here, check that JavaScript is enabled and reopen a complete copy.</small>
      </main></div>
<template id="runtime-notices">${notices}</template>
<script type="module">${script}</script>
</body>
</html>
`;
  return {html,digest:hash(html),version:catalog.version};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {html,digest,version}=await portablePage();
  const folder=join(root,'releases');
  await mkdir(folder,{recursive:true});
  const file=join(folder,'Microsoftica-'+version+'-Portable-'+digest.slice(0,10)+'.html');
  try{await writeFile(file,html,{flag:'wx'});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  if(hash(await readFile(file))!==digest)throw new Error('Portable copy verification failed');
  console.log('Portable atlas '+file+'\nSHA-256 '+digest);
}
