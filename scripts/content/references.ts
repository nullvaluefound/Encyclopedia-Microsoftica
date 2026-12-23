import { setTimeout as wait } from 'node:timers/promises';
import { supportedSource } from '../../src/domain/content/integrity.ts';

type Observation = {
  status:number;
  address:string;
  published?:string;
  title?:string;
  detail?:string;
};

export function readMetadata(html:string) {
  // Learn may republish the page shell without revising the article.
  // The <local-time> in the footer carries the reader-visible article date.
  const published=html.match(/<local-time\b(?=[^>]*\bdata-article-date-source\b)[^>]*\bdatetime=["'](\d{4}-\d{2}-\d{2})T/i)?.[1];
  const title=html.match(/<title[^>]*>([^<]{1,500})<\/title>/i)?.[1]?.trim().replace(/\s+/g,' ');
  return {published,title};
}

// Follow only redirects to the publisher's public documentation. No credentials,
// storage, lesson identifiers or learner data travel with a request.
export async function observe(address:string,read:typeof fetch=fetch):Promise<Observation>{
  try{
    for(let redirects=0;redirects<=5;redirects++){
      if(!supportedSource(address))return {status:0,address,detail:'Unsupported publisher'};
      const response=await read(address,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(16000)});
      const status=response.status;
      if(status>=300&&status<400&&response.headers.has('location')){
        await response.body?.cancel();
        address=new URL(response.headers.get('location')??'',address).href;
        continue;
      }
      if(!response.ok||!response.headers.get('content-type')?.includes('text/html')){
        await response.body?.cancel();
        return {address,status,detail:response.ok?'Missing article':'HTTP '+status};
      }
      const meta=readMetadata(await response.text());
      return {address,status,...meta,...(!meta.title||/404 - page not found|sign in to your account/i.test(meta.title)
        ?{detail:'Missing article'}:{})};
    }
    return {address,status:0,detail:'Redirect limit'};
  }catch{
    return {address,status:0,detail:'Request failed'};
  }
}

export async function checkPage(url:string){
  let result=await observe(url);
  if(!result.status||result.status===429||result.status>=500){
    await wait(result.status===429?30000:1800);
    result=await observe(url);
  }
  return result;
}

// A complete example can cite setup and cleanup APIs that have no separate
// call in the step-by-step lab. Keep those links visible in the audit.
export function listingReferences(rows:readonly {topic:string;sources:readonly string[]}[]){
  const references=new Map<string,string[]>();
  for(const row of rows)for(const key of new Set(row.sources)){
    const id='source.atlas.'+key;
    const topics=references.get(id)??[];
    topics.push(row.topic);
    references.set(id,topics);
  }
  return references;
}

type Reference={reviewedAt:string;updatedAt?:string;reviewState:string};
export function flags(source:Reference,today:string,web?:Observation){
  const issues:string[]=[];
  if(Date.parse(today)-Date.parse(source.reviewedAt)>=365*86400000)issues.push('review-due');
  // This report checks page freshness. Count the local source-linked state
  // separately so a current reference never grants editorial approval.
  if(source.reviewState!=='verified'&&source.reviewState!=='source-linked')issues.push(source.reviewState);
  if(web?.detail)issues.push('unavailable');
  if(web?.published&&web.published>source.reviewedAt)issues.push('changed-since-review');
  if(web?.published&&source.updatedAt&&web.published!==source.updatedAt)issues.push('different-update-date');
  return issues;
}
