import type { GuideReading } from '../../application/code-guide.ts';
import type { MappedParameter } from '../../domain/call-guide.ts';
import { Icon } from './Icon';

const directions={input:'Input',output:'Output',both:'Input and output',unused:'Omitted here'};
const icons={input:'next',output:'back',both:'swap',unused:'info'} as const;

function Expression({reading,entry}:{reading:GuideReading;entry:MappedParameter}){
  const item=entry.range;
  const input=reading.input.range;
  const secondary=reading.secondary?.range;
  const canChange=!!item && [input,secondary].some(point=>point&&item.start<=point.start&&item.end>=point.end);
  return <div className="argument-expression">
    <small>{reading.fragment.example.title} · {item?'Line '+item.line:'Handled by binding'}</small>
    {item?<code>{entry.code}</code>:<span>This example leaves the parameter to its binding.</span>}
    {canChange&&<span>Contains an editable value</span>}
  </div>;
}

type Props={
  reading:GuideReading;
  second?:GuideReading;
  index:number;
  choose(index:number):void;
};
export function Arguments({reading,second,index,choose}:Props){
  if(!reading.signature)return null;
  const {guide,args}=reading.signature;
  const item=args[index];
  const other=second?.signature?.args[index];
  return <div className="argument-reader">
    <fieldset>
      <legend>{args.length?'Inspect arguments and return value':'Inspect return value'}</legend>
      <div className="argument-choices">
        <button type="button" aria-pressed={!item} onClick={()=>choose(-1)}>Return · {guide.type}</button>
        {args.map((entry,i)=><button type="button" key={entry.name} aria-pressed={index===i}
          title={directions[entry.flow]} onClick={()=>choose(i)}>
          <span>{i+1}</span>{entry.name}
        </button>)}
      </div>
    </fieldset>
    <div role="status" aria-atomic="true" className="argument-card">
      {item?<div>
        <div className="argument-title" data-flow={item.flow}>
          <code>{item.name}</code><span><Icon name={icons[item.flow]} size={15}/>{directions[item.flow]}</span>
        </div>
        <div className="argument-values">
          <Expression reading={reading} entry={item}/>
          {second&&other&&<Expression reading={second} entry={other}/>}
        </div>
        <p>{item.note}</p>
      </div>:<>
        <div className="argument-title">
          <code>{guide.type}</code>
          <span>{args.length?args.length+(args.length===1?' parameter':' parameters'):'No arguments'}</span>
        </div>
        <p>{guide.result}</p>
      </>}
    </div>
  </div>;
}
