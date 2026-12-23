import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {connections} from '../../src/domain/connections.ts';
import {topicNetwork} from '../../src/domain/topic-network.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';

if(staticContentManifest.status!=='ready')throw Error('Compile the file-open pack first.');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const {directory}=root;
const graph=connections(directory,root.workflow.id);
const network=topicNetwork(directory);

// Build a second, unranked adjacency list from the records. A route with
// valid individual hops could still miss a destination or take a detour.
type Neighbors=Map<string,Set<string>>;
function neighbors(items:readonly {id:string}[]){
  return new Map(items.map(({id})=>[id,new Set<string>()]));
}
const either=neighbors(graph.sorted);
const forward=neighbors(graph.sorted);
const shared=neighbors(network.sorted);
const appearances=new Map<string,Set<string>>();
for(const record of directory.index.values()){
  if(record.kind==='component')assert(either.has(record.id));
  if(record.kind!=='relationship')continue;
  const from=either.get(record.fromId),to=either.get(record.toId);
  const directed=forward.get(record.fromId);
  assert(from&&to&&directed);
  from.add(record.toId);
  to.add(record.fromId);
  directed.add(record.toId);
}
for(const [topic,slice] of directory.slices){
  assert(shared.has(topic));
  for(const component of slice.records.components){
    const group=appearances.get(component.id)??new Set<string>();
    group.add(topic);
    appearances.set(component.id,group);
  }
}
for(const group of appearances.values()){
  for(const a of group)for(const b of group)if(a!==b)shared.get(a)?.add(b);
}

function distances(adjacency:Neighbors,start:string){
  const queue=[start],result=new Map([[start,0]]);
  for(const current of queue){
    const next=adjacency.get(current),depth=result.get(current);
    assert(next&&depth!==undefined);
    for(const id of next){
      if(result.has(id))continue;
      result.set(id,depth+1);
      queue.push(id);
    }
  }
  return result;
}

function check<T>(adjacency:Neighbors,paths:(id:string)=>Map<string,T[]>,
  advance:(origin:string,hop:T)=>string,connected=true){
  const byLength:number[]=[];
  let longestExample:string[]=[];
  let maxLength=0,pairs=0,checkedHops=0;
  for(const id of adjacency.keys()){
    const expected=distances(adjacency,id);
    if(connected)assert.equal(expected.size,adjacency.size,'Disconnected at '+id);
    const routes=paths(id);
    assert.equal(routes.size,expected.size,'Destination count at '+id);
    for(const [destination,steps] of routes){
      assert.equal(steps.length,expected.get(destination));
      if(id===destination)continue;
      let current=id;
      for(const hop of steps)current=advance(current,hop);
      assert.equal(current,destination);
      checkedHops+=steps.length;
      pairs++;
      const index=steps.length-1;
      byLength[index]=(byLength[index]??0)+1;
      if(steps.length>maxLength){
        maxLength=steps.length;
        longestExample=[id,destination];
      }
    }
  }
  assert(pairs>0);
  return {entries:adjacency.size,orderedPairsWithoutSelf:pairs,checkedHops,
    meanLength:Number((checkedHops/pairs).toFixed(2)),maxLength,longestExample,byLength};
}
function checkComponents(directed:boolean){
  return check(directed?forward:either,id=>graph.from(id,directed),(current,hop)=>{
    const {edge,origin,destination,reverse,topicId}=hop;
    if(directed)assert(!reverse);
    assert.equal(origin.id,current);
    assert.equal(edge[reverse?'toId':'fromId'],current);
    assert.equal(edge[reverse?'fromId':'toId'],destination.id);
    assert.equal(directory.index.get(edge.id),edge);
    assert(directory.members.get(edge.id)?.includes(topicId));
    return destination.id;
  },!directed);
}
const components=checkComponents(false);
const forwardOnly=checkComponents(true);
const topics=check(shared,network.routes,(current,hop)=>{
  assert.equal(current,hop.from.id);
  assert(hop.shared.length>0);
  for(const node of hop.shared){
    const group=appearances.get(node.id);
    assert(group?.has(current)&&group.has(hop.to.id));
  }
  return hop.to.id;
});

const report={version:catalogIdentity.version,digest:catalogIdentity.digest,
  testedAt:new Date().toISOString(),components,forwardOnly,topics};
await mkdir(resolve('.tmp'),{recursive:true});
await writeFile(resolve('.tmp/routes.json'),JSON.stringify(report,null,2)+'\n');
for(const [group,data] of Object.entries({components,forwardOnly,topics})){
  console.log(group,data.orderedPairsWithoutSelf,'ordered pairs,',data.checkedHops,'hops, max',data.maxLength);
}
