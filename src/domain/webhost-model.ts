import type {Drawing} from './illustration.ts';

export const bindings=[
  {protocol:'http',port:80,host:'library.example',owner:'Library'},
  {protocol:'https',port:443,host:'library.example',owner:'Library'},
  {protocol:'https',port:443,host:'archive.example',owner:'Archive'},
] as const;

export const apps=[
  {path:'/',pool:'LibraryPool'},
  {path:'/books',pool:'LibraryPool'},
  {path:'/events',pool:'BookingPool'},
] as const;

export const folders=[
  {path:'/',target:'Catalog'},
  {path:'/covers',target:'Artwork'},
  {path:'/samples',target:'Excerpts'},
] as const;

export const queues=[
  {limit:12,waiting:6},{limit:10,waiting:9},{limit:8,waiting:8},
] as const;
export function prefix(path:string){
  return path==='/'?'':path;
}

export function queueState(choice:0|1|2,arrivals:number){
  const {limit,waiting}=queues[choice];
  const held=Math.min(limit,waiting+arrivals);
  return {limit,waiting,held,free:limit-held,excess:waiting+arrivals-held};
}

export function webhostResult({scene,chosen}:Drawing<'webhost'>){
  const record=bindings[chosen],app=apps[chosen],directory=folders[chosen],state=queueState(chosen,0);
  switch(scene){
    case 'bindings':return record.protocol+' · '+record.owner;
    case 'apps':return app.path+' · '+prefix(app.path)+'/index.html';
    case 'folders':return directory.path+' · /books'+prefix(directory.path);
    case 'pools':return app.pool+' · '+app.path;
    case 'queue':return state.limit+' maximum · '+state.free+' free';
  }
}
