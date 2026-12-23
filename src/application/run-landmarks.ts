import type {Atlas} from '../domain/atlas.ts';
import type {LabResult, Simulation} from '../domain/simulation/engine.ts';

type Marker={index:number;role:string;name:string};
type Reading={inputs:string;output:string;status:string;markers:Marker[]};

// This relates a completed run to stops on the lesson’s path. A different
// input can change which component explains a result, never the trace.
// Plain text stays in the editor, including the file-open lesson’s path.
export function runLandmarks(atlas:Atlas,result:LabResult|null,open:Simulation|null):Reading|undefined {
  const lab=atlas.chapter?.lab;
  const stops=atlas.events;
  const call=stops.findIndex(event=>event.componentId===atlas.labAnchor);
  function markers(index:number,role:string){
    const list:Marker[]=[];
    function mark(at:number,title:string) {
      const event=stops[at];
      if(event)list.push({index:at,role:title,name:atlas.node(event.componentId).shortTitle});
    }
    if(index===call)mark(call,'Call & result focus');
    else {
      mark(call,'Call');
      mark(index,role);
    }
    return list;
  }
  if(lab){
    if(!result?.outcome)return;
    const {ir,outcome:{status,output,focus}}=result;
    const calc=lab.calculation;
    const more=calc&&'factor' in calc&&ir.factor!==undefined?' · '+calc.factor.name+' '+ir.factor:'';
    return {inputs:lab.parameter+' '+ir.argument+more,status,output,
      markers:markers(stops.findIndex(event=>event.componentId==='component.'+focus),'Result focus')};
  }
  if(!open?.outcome)return;
  const shared=open.ir.share==='read';
  const completion=atlas.explain('result').traceId;
  return {inputs:shared?'Share read':'Exclusive',status:'First open succeeds',
    output:open.outcome.compatibleReader==='permitted'?'Compatible reader allowed':'Compatible reader blocked',
    markers:markers(stops.findIndex(event=>event.id===completion),'Completion')};
}
