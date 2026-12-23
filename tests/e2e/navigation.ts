import {expect,test,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {openAtlasPage} from '../../scripts/release/browser-entry.ts';

const {digest}=JSON.parse(readFileSync(new URL('../../src/generated/windows/catalog.json',import.meta.url),'utf8'));
if(typeof digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(digest))throw Error('Rebuild the atlas before testing');

// A shell can replace its opening hash before Firefox reports a matching
// commit to the driver. Check the actual HTTP response, document lifecycle,
// catalog identity and route, in that order. Only use this on fresh pages.
export async function openPublished(page:Page,path:string){
  const base=test.info().project.use.baseURL;
  if(!base)throw Error('Missing test origin');
  const url=new URL(path,base);
  if(url.origin!==base||url.pathname!=='/')throw Error('Unexpected application address');
  await openAtlasPage(page,url.href,digest);
}

export async function startAtlas(page:Page, topic:'windows'|'file-open'='windows'){
  await openPublished(page,topic==='windows'?'/':'/#/file-open');
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.'+topic,{timeout:15_000});
  await expect(page.locator('#top')).toBeVisible();
}
