import { createHash } from 'node:crypto';
import { EvidenceSchema } from '../../src/domain/content/reading-evidence.ts';
import { labLanguages, type Listing } from '../../src/domain/content/catalog-schema.ts';
import observed from '../../content/packs/windows/observed.json' with {type:'json'};

export const extensions={c:'cpp',csharp:'cs',rust:'rs',python:'py',powershell:'ps1'} as const;
export const labels={c:'C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'} as const;
export const sourceText=(item:Listing,language:keyof typeof extensions)=>item.code[language].join('\n')+'\n';

// Observations come from independent, reviewed Windows runs. The build
// may compare them but never runs a listing or refreshes its own baseline.
export function checkObservations(listings:Listing[],data:unknown=observed) {
  const evidence=EvidenceSchema.parse(data);
  const topics=new Set(listings.map(item=>item.topic));
  if(topics.size!==listings.length||Object.keys(evidence.checks).length!==topics.size)
    throw new Error('The set of complete programs differs from the verified set.');
  for(const item of listings) {
    const row=evidence.checks[item.topic];
    if(!row||row.output!==item.results.map(result=>result.text).join('\n'))
      throw new Error('Check the recorded Windows output for '+item.topic);
    for(const key of labLanguages) {
      const run=row.runs[key];
      const hash=createHash('sha256').update(sourceText(item,key),'utf8').digest('hex');
      if(run.sha256!==hash||Date.parse(run.testedAt)>Date.now())
        throw new Error('Review and retest the complete '+labels[key]+' program for '+item.topic);
    }
  }
  return evidence;
}
