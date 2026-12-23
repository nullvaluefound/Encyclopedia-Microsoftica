import type { Atlas } from './atlas.ts';

// Follow event positions. The same component may be visited twice, for
// example when a file request returns to the application.
export function traceCard(atlas:Atlas,step:number,round:number){
  const event=atlas.events[step],next=atlas.events[step+1];
  if(!event?.relationshipId||!next)return;
  const edge=atlas.edge(event.relationshipId);
  if(edge.fromId!==event.componentId||edge.toId!==next.componentId)return;
  const source=atlas.node(edge.fromId),target=atlas.node(edge.toId);
  const adjacent=new Set(atlas.related(source.id).map(e=>e.fromId===source.id?e.toId:e.fromId));
  const others=atlas.nodes.filter(n=>n.id!==target.id&&n.id!==source.id);
  const shift=(round+step*3)%others.length;
  const weight=(node:typeof source)=>Number(node.layer===target.layer)+Number(adjacent.has(node.id));
  const choices=others.slice(shift).concat(others.slice(0,shift))
    .sort((a,b)=>weight(b)-weight(a)).slice(0,3);
  const position=(step*7+round+target.order+event.order*3)%(choices.length+1);
  choices.splice(position,0,target);
  return {source,target,choices,edge,event};
}

export type Recall=Record<number,string>;
export function recalled(atlas:Atlas,mastery:Recall){
  if(atlas.events.length<2)return false;
  return atlas.events.slice(1).every((event,i)=>mastery[i]===event.componentId);
}

export type Drill={
  round:number;
  steps:number[];
  turn:number;
  mistakes:string[];
  clue:boolean;
  solved:boolean;
  mastery:Recall;
};
export function startDrill(atlas:Atlas,round=0):Drill{
  return {round,steps:atlas.events.slice(1).map((_,i)=>i),turn:0,mistakes:[],clue:false,solved:false,mastery:{}};
}
export function guess(atlas:Atlas,state:Drill,id:string):Drill{
  const step=state.steps[state.turn];
  if(step===undefined||state.solved||state.mistakes.includes(id))return state;
  const card=traceCard(atlas,step,state.round);
  if(!card?.choices.some(node=>node.id===id))return state;
  if(id!==card.target.id)return {...state,mistakes:[...state.mistakes,id]};
  const independent=!state.clue&&!state.mistakes.length;
  return {...state,solved:true,mastery:independent?{...state.mastery,[step]:id}:state.mastery};
}
export function advanceDrill(state:Drill):Drill{
  if(!state.solved)return state;
  return {...state,turn:state.turn+1,mistakes:[],clue:false,solved:false};
}
export function retryDrill(state:Drill):Drill{
  if(state.turn<state.steps.length)return state;
  const steps=state.steps.filter(step=>!state.mastery[step]);
  if(!steps.length)return state;
  return {...state,steps,turn:0,round:state.round+1};
}
