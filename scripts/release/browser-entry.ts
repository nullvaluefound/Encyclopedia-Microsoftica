import {strict as assert} from 'node:assert';
import type {Page} from '@playwright/test';

// A fresh Firefox page can deliver the response, paint the correct route
// and complete its lifecycle while the driver is still waiting for commit.
// Observe the actual response and document. Never reuse a previous document.
export async function openAtlasPage(page:Page,url:string,digest:string){
  assert.equal(page.url(),'about:blank');
  const request=new URL(url);
  assert.equal(request.hostname,'127.0.0.1');
  request.hash='';
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.request().isNavigationRequest()&&r.frame()===page.mainFrame()&&r.url()===request.href),
    page.evaluate(target=>location.assign(target),url),
  ]);
  assert.equal(response.status(),200);
  await page.waitForFunction(({digest,base})=>{
    const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
    return location.href.split('#')[0]===base&&document.readyState==='complete'&&
      !!navigation?.loadEventEnd&&document.querySelector('[data-atlas-digest]')?.getAttribute('data-atlas-digest')===digest;
  },{digest,base:request.href});
}
