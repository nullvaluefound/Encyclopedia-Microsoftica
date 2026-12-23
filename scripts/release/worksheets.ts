import {strict as assert} from 'node:assert';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from '@playwright/test';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';
import {fieldCourse} from './field-course.ts';
import {text} from './start.ts';
import {hash} from './static-assets.ts';

const root=resolve(import.meta.dirname,'../..');
if(staticContentManifest.status!=='ready')throw Error('Missing file-open content');
const atlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const {SHEETS}=fieldCourse(atlas,'',text);
const styles=(await readFile(join(import.meta.dirname,'start/styles.css'),'utf8')).replaceAll('\r\n','\n');
const title='Microsoftica '+catalogIdentity.version+' · Windows field course · Worksheets and answer key';
// Only print the paper questions and answer sheets. No file URLs, learner
// data, scripts, attachments or external resources belong in the PDF.
const document='<!doctype html><html lang="en" class="printing"><head><meta charset="utf-8"><title>'+text(title)+
  '</title><style>'+styles+'</style></head><body><div id="worksheets">'+SHEETS+'</div></body></html>';
assert(!/<\/style/i.test(styles)&&!/<(?:script|a\s|iframe|img|video)\b/i.test(SHEETS));
const browser=await chromium.launch();
const pdf=await (async()=>{
  try{
    const page=await browser.newPage({offline:true,javaScriptEnabled:false});
    await page.emulateMedia({media:'print'});
    await page.setContent(document);
    assert.equal(await page.locator('.sheet').count(),7);
    assert.equal(await page.locator('.sheet article').count(),20);
    return await page.pdf({preferCSSPageSize:true,tagged:true,outline:true,printBackground:true});
  }finally{
    await browser.close();
  }
})();
const bytes=pdf.toString('latin1');
assert.equal(bytes.match(/\/Type\s*\/Page\b/g)?.length,7,'Recheck the question and key page breaks');
assert(!/\/(?:JavaScript|EmbeddedFile|URI|Launch|OpenAction)\b|file:\/\//i.test(bytes));
assert(bytes.includes('/StructTreeRoot')&&bytes.includes('/Outlines'));
// Use the catalog review date as the edition timestamp. Retain identical
// byte lengths to preserve all offsets within the PDF cross-reference table.
const day=catalogIdentity.reviewed.replaceAll('-','');
assert(/^\d{8}$/.test(day));
const dates=[...bytes.matchAll(/\/(?:CreationDate|ModDate) \(D:(\d{14})\+00'00'\)/g)];
assert.equal(dates.length,2);
for(const m of dates)pdf.write(day+'000000',m.index+m[0].indexOf('D:')+2,14,'ascii');
const digest=hash(pdf);
const file='Microsoftica-Atlas-'+catalogIdentity.version+'-Worksheets.pdf';
for(const dir of [join(root,'output','pdf'),join(root,'releases')]){
  await mkdir(dir,{recursive:true});
  const target=join(dir,file);
  try{await writeFile(target,pdf,{flag:'wx'});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  assert.equal(hash(await readFile(target)),digest,'Keep any earlier worksheets separately before updating '+file);
}
console.log(file+' · '+digest+' · 7 pages · 10 lessons');
