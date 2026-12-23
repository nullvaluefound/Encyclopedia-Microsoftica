import type { Atlas, Component, Edge } from './atlas.ts';
import type { Box } from './layout.ts';

import type { Figure } from './diagram.ts';

const mid = (n:Box)=>n.x+n.width/2;
const center = (n:Box)=>n.y+n.height/2;
const point=(n:number)=>Math.round(n*2)/2;
const path=(coordinates:number[][])=>coordinates.map(pair=>pair.map(point).join(',')).join(' L');

type Channel = {gap:number; start:number; end:number; level:number};
type Terminal = {id:string; upper:boolean; toward:number; x:number};
type Bend = {edge:Edge;side:number|undefined;source:Terminal;target:Terminal;across:Channel;arrival?:Channel};

// Color intervals on a common axis. Non-overlapping runs can share a lane.
// Using the whole unfiltered set keeps bends stable when filters change.
function reserveLane(occupied:[number,number][][],a:number,b:number,clearance:number) {
  const lo=Math.min(a,b), hi=Math.max(a,b);
  let lane=0;
  while(occupied[lane]?.some(([start,end])=>lo<=end+clearance&&hi>=start-clearance))lane++;
  const intervals=occupied[lane]??[];
  intervals.push([lo,hi]);
  occupied[lane]=intervals;
  return lane;
}

// Route adjacent cells directly. Longer paths use a channel between
// rows, and a side lane when they cross an intervening row of cells.
export function groupedFigure(atlas:Atlas,available:number,tall:number):Figure {
  const ordered=atlas.events.map(e=>atlas.node(e.componentId));
  const participants=new Set(ordered.map(node=>node.id));
  const nodes=[...ordered,...atlas.nodes.filter(n=>!participants.has(n.id))];
  const width=Math.max(598,Math.floor(available));
  const gutter=width>920 ? 145 : 110;
  const columns=Math.max(2,Math.min(5,Math.floor((width-gutter-24)/145)));
  const order:Component['layer'][]=['user-mode','native-api','services','infrastructure','trust-boundary','kernel-services','io-stack','platform','hardware','completion'];
  const rows:Component[][]=[];
  const lanes=new Map<string,number>();
  const groupRows:{layer:Component['layer'];start:number;end:number}[]=[];
  for(const layer of order){
    const members=nodes.filter(n=>n.layer===layer);
    if(!members.length)continue;
    const start=rows.length;
    for(let i=0;i<members.length;i+=columns) {
      const row=members.slice(i,i+columns);
      for(const node of row)lanes.set(node.id,rows.length);
      rows.push(row);
    }
    groupRows.push({layer,start,end:rows.length});
  }
  const all=atlas.records.relationships;
  const directs:Edge[]=[];
  const sides=new Map<string,{left:boolean;index:number}>();
  const left:[number,number][][]=[],right:[number,number][][]=[];
  const rowOf=(id:string)=>lanes.get(id)??0;
  const columnOf=(id:string)=>rows[rowOf(id)]?.findIndex(n=>n.id===id)??0;
  const relative=(id:string)=>(columnOf(id)+.5)/(rows[rowOf(id)]?.length??1);
  for (const edge of all) {
    const {fromId:a,toId:b}=edge;
    if(Math.abs(rowOf(a)-rowOf(b))<2)continue;
    const toLeft=relative(a)+relative(b)+.25*(left.length-right.length)<1;
    const index=reserveLane(toLeft?left:right,rowOf(a),rowOf(b),0);
    sides.set(edge.id,{left:toLeft,index});
  }

  const boxes=new Map<string,Box>();
  const links=new Map<string,string>();
  const xOffset=gutter+left.length*9;
  const usable=width-xOffset-7-right.length*9;
  for(const row of rows) {
    const stride=usable/row.length;
    const w=Math.min(235,stride-28);
    for(const [i,node] of row.entries()) {
      boxes.set(node.id,{x:xOffset+(i+.5)*stride-w/2,y:0,width:w,height:0});
    }
  }
  const portSets=new Map<string,Terminal[]>();
  const terminal=(id:string,upper:boolean,toward:number)=>{
    const label=id+(upper?'.top':'.bottom');
    const item={id,upper,toward,x:0};
    const group=portSets.get(label)??[];
    group.push(item);
    portSets.set(label,group);
    return item;
  };
  const channel=(gap:number):Channel=>({gap,start:0,end:0,level:0});
  const bends:Bend[]=[];
  for(const edge of all) {
    const {fromId:a,toId:b}=edge;
    const boxA=boxes.get(a),boxB=boxes.get(b);
    if(!boxA||!boxB) continue;
    const origin=rowOf(a), destination=rowOf(b);
    const same=origin===destination;
    if(same && Math.abs(columnOf(a)-columnOf(b))===1){directs.push(edge);continue;}
    const side=sides.get(edge.id);
    const x=side ? (side.left?gutter+side.index*9:width-8-side.index*9) : undefined;
    const above=same ? mid(boxA)>mid(boxB) : origin>destination;
    const source=terminal(a,above,x??mid(boxB));
    const target=terminal(b,same?above:!above,x??mid(boxA));
    bends.push({edge,side:x,source,target,across:channel(origin+(source.upper?0:1)),
      ...(x===undefined?{}:{arrival:channel(destination+(target.upper?0:1))})});
  }
  // Give each incident edge a distinct port along its chosen cell boundary.
  for(const group of portSets.values()){
    group.sort((a,b)=>a.toward-b.toward);
    for(const [i,p] of group.entries()){
      const b=boxes.get(p.id);
      if(b)p.x=mid(b)+(i-(group.length-1)/2)*Math.min(24,(b.width-26)/group.length);
    }
  }
  const channels:Channel[]=[];
  for(const bend of bends){
    bend.across.start=bend.source.x;
    bend.across.end=bend.side??bend.target.x;
    channels.push(bend.across);
    if(bend.arrival && bend.side!==undefined){
      bend.arrival.start=bend.side;
      bend.arrival.end=bend.target.x;
      channels.push(bend.arrival);
    }
  }
  const levels=Array.from({length:rows.length+1},():[number,number][][]=>[]);
  channels.sort((a,b)=>Math.min(a.start,a.end)-Math.min(b.start,b.end));
  for(const item of channels)item.level=reserveLane(levels[item.gap]??[],item.start,item.end,10);
  const minSpaces=levels.map((list,i)=>list.length ? 20+(list.length-1)*9 : i===0||i===rows.length?10:18);
  const space=minSpaces.reduce((a,b)=>a+b,0);
  const height=Math.max(52*rows.length+space,Math.floor(tall));
  const cell=Math.min(68,(height-space)/rows.length);
  const spare=(height-space-rows.length*cell)/(rows.length+1);
  const gaps=minSpaces.map(n=>n+spare);
  const centers:number[]=[];
  let y=0;
  for(const [i,gap] of gaps.entries()){
    centers.push(y+gap/2);
    y+=gap;
    for(const n of rows[i]??[]){
      const b=boxes.get(n.id);
      if(b){b.y=y;b.height=cell;}
    }
    y+=cell;
  }
  const bands=groupRows.map(({layer,start,end})=>{
    const top=start===0?3:centers[start]??3;
    const bottom=end===rows.length?height-3:centers[end]??height-3;
    return {layer,y:top,height:bottom-top};
  });
  const at=(p:Terminal)=>{
    const b=boxes.get(p.id);
    return [p.x,b?b.y+(p.upper?0:cell):0];
  };
  const track=(c:Channel)=>(centers[c.gap]??0)+9*(c.level-((levels[c.gap]?.length??1)-1)/2);
  for(const {edge,source,target,across,arrival,side} of bends) {
    const points=[at(source),[source.x,track(across)]];
    if(arrival&&side!==undefined)points.push([side,track(across)],[side,track(arrival)]);
    points.push([target.x,track(arrival??across)],at(target));
    links.set(edge.id,'M'+path(points));
  }
  for(const edge of directs){
    const a=boxes.get(edge.fromId),b=boxes.get(edge.toId);
    if(!a||!b)continue;
    const dir=Math.sign(mid(b)-mid(a));
    const pair=directs.some(other=>other.fromId===edge.toId&&other.toId===edge.fromId);
    const baseline=center(a)+(pair?-8*dir:0);
    links.set(edge.id,'M'+path([[mid(a)+dir*a.width/2,baseline],[mid(b)-dir*b.width/2,baseline]]));
  }
  return {width,height,gutter,bands,boxes,links,main:new Set(atlas.events.map(e=>e.relationshipId ?? ''))};
}
