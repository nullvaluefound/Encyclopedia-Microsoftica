import { describe, expect, it } from 'vitest';
import { flags, observe, readMetadata, listingReferences } from '../../scripts/content/references.ts';

const url='https://learn.microsoft.com/en-us/windows/';
const title='<title>Windows documentation</title>';
const html='<meta name="updated_at" content="2026-03-30T08:45:00Z" />'+title+
  '<local-time format="twoDigitNumeric"\ndatetime="2026-03-11T08:45:00Z"\ndata-article-date-source="calculated">2026-03-11</local-time>';
const source={reviewedAt:'2026-03-09',updatedAt:'2026-02-28',reviewState:'verified'};
describe('Publisher reference audit',()=>{
  it('keeps example evidence distinct from citations in the main records',()=>{
    const linked=listingReferences([
      {topic:'windows',sources:['pipe-create','pipe-write','pipe-create']},
      {topic:'ipc',sources:['pipe-create']},
    ]);
    expect([...linked]).toEqual([
      ['source.atlas.pipe-create',['windows','ipc']],
      ['source.atlas.pipe-write',['windows']],
    ]);
    expect(linked.has('source.pipe-create')).toBe(false);
    expect(listingReferences([]).size).toBe(0);
  });

  it('marks the first day a review becomes due',()=>{
    expect(flags(source,'2027-03-08')).toEqual([]);
    expect(flags(source,'2027-03-09')).toEqual(['review-due']);
  });

  it('handles changed dates, old reviews and publisher pages without a published date',()=>{
    expect(readMetadata(html)).toEqual({title:'Windows documentation',published:'2026-03-11'});
    expect(readMetadata(title).published).toBeUndefined();
    expect(flags(source,'2026-12-21')).toEqual([]);
    expect(flags(source,'2027-03-10',{status:200,address:url,...readMetadata(html)}))
      .toEqual(['review-due','changed-since-review','different-update-date']);
    expect(flags({...source,reviewState:'source-linked'},'2026-05-01')).toEqual([]);
    expect(flags({...source,reviewState:'source-linked'},'2027-03-11',{status:503,address:url,detail:'Unavailable'}))
      .toEqual(['review-due','unavailable']);
    expect(flags({...source,reviewState:'qualified-stale'},'2026-05-01')).toEqual(['qualified-stale']);
  });
  it('permits publisher redirects and keeps requests inside the documentation host',async()=>{
    const seen:string[]=[];
    const web=await observe(url,async (input,init)=>{
      seen.push(String(input));
      expect(init?.credentials).toBe('omit');
      expect(init?.redirect).toBe('manual');
      if(seen.length===1)return Response.redirect(url+'client',302);
      return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}});
    });
    expect(web.published).toBe('2026-03-11');
    expect(seen).toEqual([url,url+'client']);
    const blocked=await observe(url,async input=>{
      seen.push(String(input));
      return Response.redirect('https://example.com/changed');
    });
    expect(blocked.detail).toBe('Unsupported publisher');
    expect(seen).toEqual([url,url+'client',url]);
    const loop=await observe(url,async()=>Response.redirect(url));
    expect(loop.detail).toBe('Redirect limit');
  });
  it('returns a review flag without modifying source dates when an article is unavailable',async()=>{
    const copy={...source};
    for(const response of [new Response(html,{status:404}),new Response('<title>404 - Page not found</title>',{headers:{'content-type':'text/html'}}),new Response('plain')]){
      const failed=await observe(url,async()=>response);
      expect(flags(source,'2026-12-21',failed)).toEqual(['unavailable']);
    }
    const offline=await observe(url,async()=>{throw Error('offline');});
    expect(offline.detail).toBe('Request failed');
    expect(source).toEqual(copy);
  });
});
