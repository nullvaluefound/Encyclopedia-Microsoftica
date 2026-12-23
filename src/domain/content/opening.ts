import type { WindowsCatalog } from './catalog-schema.ts';

// Produce a self-contained first reading from the published records.
// Every map, article, comparison and source is also in the complete edition.
export function openingCatalog(data:WindowsCatalog):WindowsCatalog {
  const topics=new Set(['windows','file-open']);
  for(const key of topics){
    const related=data.articles[key]?.compare;
    if(related)topics.add(related);
  }
  const chapters=data.chapters.filter(chapter=>topics.has(chapter.id));
  const components=new Set(chapters.flatMap(c=>[...c.steps,...c.extra].flatMap(link=>[link.from,link.to])));
  const entries=data.entries.filter(entry=>components.has(entry.id));
  const used=new Set([...entries,...chapters.flatMap(c=>[...c.steps,...c.extra,c.lab])].flatMap(row=>row.sources));
  const keep=<T>(rows:Record<string,T>,keys:Set<string>)=>Object.fromEntries(
    Object.entries(rows).filter(([id])=>keys.has(id)));
  return {
    ...data,entries,chapters,evidence:{...data.evidence,checks:{}},programs:[],stories:[],infrastructure:[],files:[],listings:[],sources:keep(data.sources,used),
    articles:keep(data.articles,topics),practice:keep(data.practice,topics),bindings:keep(data.bindings,topics),
    contents:[{id:'essentials',title:'Windows architecture',sections:[{title:'Opening maps',topics:[...topics]}]}],
    curriculum:[{title:'Opening maps',summary:'Follow the opening maps through storage and virtual memory.',topics:[...topics],
      transitions:[...topics].slice(1).map(key=>data.articles[key]?.question??'')}],
  };
}
