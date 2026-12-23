import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { textflowResult, caretX, endings, groups, lengths, marks, measure, sizes, wrapText } from '../../domain/textflow-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/textflow-figures.css';

type Picture=Drawing<'textflow'>;
type Chosen={chosen:0|1|2};
function Cells({text,extent,edge,start=0,limit=10}:{text:string;extent?:number;edge?:number;start?:number;limit?:number}){
  return <div className="type-line" aria-hidden="true">
    {Array.from('0123456789',key=>{
      const i=Number(key);
      const char=text[i-start];
      return <span key={key} data-in={i>=start&&i-start<(extent??text.length)} data-extra={i>=limit&&!!char&&char!==' '}
        data-space={char===' '}>{char===' '?'·':char}</span>;
    })}
    <span className="type-box" style={{width:limit*10+'%'}}/>
    {edge!==undefined&&<span className="type-edge" style={{left:edge*10+'%'}}/>}
  </div>;
}

function Box({chosen}:Chosen){
  const [align,set]=useState(0);
  const count=lengths[chosen];
  const start=align===0?0:align===1?(10-count)/2:10-count;
  return <>
    <div className="type-sample">
      <small>Input · selected range</small>
      <Cells text="NT MAP" extent={count} edge={count}/>
      <small>80 DIP box · placed text</small>
      <div className="type-strip">
        <div style={{left:start*10+'%',width:count*10+'%'}}>
          {Array.from('NT MAP'.slice(0,count),char=><span key={char}>{char===' '?'·':char}</span>)}
        </div>
      </div>
    </div>
    <ExploreOptions title="Move the complete advance" labels={['Leading','Center','Trailing']} active={align} choose={set}/>
    <Readout label={'Start '+start*8+' · end '+(start+count)*8+' DIPs'}>
      {count+' positions advance '+count*8+' DIPs. '+start*8+' DIPs on the left and '+(10-start-count)*8+' on the right. Dots mark spaces.'}
    </Readout>
  </>;
}
function Spaces({chosen}:Chosen){
  const [placement,set]=useState(0);
  const gap=' '.repeat(endings[chosen]);
  const text=placement===1?'N'+gap+'T':'NT'+gap;
  const result=measure(text);
  return <>
    <div className="type-sample">
      <small>Width · {result.width} DIPs</small>
      <Cells text={text} extent={result.width/8} edge={result.width/8}/>
      <small>With trailing spaces · {result.all} DIPs</small>
      <Cells text={text} edge={result.all/8}/>
    </div>
    <ExploreOptions title="Place the spaces" labels={['After T','Between N and T']} active={placement} choose={set}/>
    <Readout label={'Difference '+(result.all-result.width)+' DIPs'}>
      {!gap?'The selected line contains no spaces.':placement===1?'A space between letters counts toward both widths.':'The second measurement includes the spaces after the last letter.'}
    </Readout>
  </>;
}
function Breaking({chosen}:Chosen){
  const [width,set]=useState(0);
  const count=width===0?4:width===1?7:10;
  const {lines,summary}=wrapText(chosen,count);
  return <>
    <div className="type-sample">
      <small>{['Whole words','Characters','No wrapping'][chosen]} · {count*8} DIPs</small>
      {lines.map(line=><Cells key={line} text={line} limit={count}/>)}
    </div>
    <ExploreOptions title="Column width in cells" labels={['4 cells','7 cells','10 cells']} active={width} choose={set}/>
    <Readout label={summary}>
      {lines.map(line=>line.trimEnd()).join(' / ')}. The outline marks the column. Letters beyond its right edge overflow.
    </Readout>
  </>;
}
function Runs({chosen}:Chosen){
  const [at,set]=useState(1);
  const current=groups[at]??groups[1];
  return <>
    <div className="type-sample">
      <small>UTF-16 → clusters</small>
      <div className="type-units" aria-hidden="true">
        {groups.map((g,i)=><div key={g.label} data-active={i===at} style={{flex:g.units.length}}>
          <div>{g.units.map(unit=><code key={unit}>{unit}</code>)}</div>
          <b>{g.label}</b>
        </div>)}
      </div>
      <small>{sizes[chosen]} slots offered · {groups.length} needed</small>
      <div className="type-buffers" aria-hidden="true">
        {[1,2,3,4].map(slot=><span key={slot} data-have={slot<=sizes[chosen]} data-need={slot<=groups.length}>
          {slot<=groups.length?(slot<=sizes[chosen]?slot:'Short'):slot<=sizes[chosen]?'Spare':'—'}
        </span>)}
      </div>
    </div>
    <ExploreOptions title="Inspect the prepared text" labels={['A','G clef','B']} active={at} choose={set}/>
    <Readout label={current.label+' · length '+current.units.length}>
      {current.units.join(' + ')} in UTF-16. {chosen===1?'This shows the source text. The supplied metrics array is too small to read.':'One cluster record describes this range.'}
    </Readout>
  </>;
}
function Caret({chosen}:Chosen){
  const [side,set]=useState(0);
  const [origin,move]=useState(0);
  const offset=origin===0?24:origin===1?0:48;
  const start=offset/8;
  const x=caretX(marks[chosen],side===1);
  return <>
    <div className="type-sample">
      <small>Layout · {x} DIPs</small>
      <Cells text="MAP" limit={3} edge={x/8}/>
      <small>Drawing surface · {offset+x} DIPs</small>
      <div className="type-frame">
        <Cells text="MAP" start={start} edge={start+x/8}/>
        <span style={{left:start*10+'%'}}/>
      </div>
    </div>
    <ExploreOptions title={'Side of '+'MAP'[marks[chosen]]} labels={['Leading','Trailing']} active={side} choose={set}/>
    <ExploreOptions title="Surface offset" labels={['24 DIPs','0 DIPs','48 DIPs']} active={origin} choose={move}/>
    <Readout label={'Surface x '+(x+offset)+' DIPs'}>
      {x+' + '+offset+' = '+(x+offset)+'. The outer point moves with the layout. The thin bar marks the chosen caret edge.'}
    </Readout>
  </>;
}

export function DirectWriteFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'box':return <Box chosen={chosen}/>;
      case 'spaces':return <Spaces chosen={chosen}/>;
      case 'breaking':return <Breaking chosen={chosen}/>;
      case 'runs':return <Runs chosen={chosen}/>;
      case 'caret':return <Caret chosen={chosen}/>;
    }
  }
  return <Probe summary={textflowResult(picture)??''}>{panel()}</Probe>;
}
