import { atlasFor,type Atlas } from './atlas.ts';
import type { curriculum } from './learning.ts';

export type PathPlan=ReturnType<typeof curriculum>['paths'][number];
// Reading order is editorial. Only relationships already present within the
// topic are candidates for a preview. Never draw a cross-topic call edge.
export function previewPath(root:Atlas,plan:PathPlan){
  return plan.members.map((member,i)=>{
    const path=atlasFor(root,member.id);
    const article=root.directory.catalog?.articles[member.id.slice(9)];
    const links=path.events.flatMap(event=>{
      if(!event.relationshipId)return [];
      const edge=path.edge(event.relationshipId);
      const start=path.node(edge.fromId),end=path.node(edge.toId);
      return [{event,edge,start,end}];
    });
    const take=links.find(l=>l.start.id===path.labAnchor)
      ??links.find(l=>l.end.id===path.labAnchor)??links[0];
    if(!take)throw new Error('Missing example relationship in '+member.title);
    return {member,links,take,article,call:path.call,transition:plan.transitions[i],
      lesson:member.next??path.entry,anchor:path.labAnchor};
  });
}
