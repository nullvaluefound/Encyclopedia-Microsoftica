import { useContext, type ReactNode } from 'react';
import { readLab, recognize } from '../../domain/simulation/recognizer.ts';
import { StepTarget } from './StepButton';
import type { Range } from '../../domain/simulation/recognizer.ts';
import { Icon } from './Icon';
import { useBench } from './session';
import { tokens } from '../../application/snippet';

function highlighted(line: string) {
  let from = 0;
  const pieces: ReactNode[] = [];
  for (const part of tokens(line)) {
    pieces.push(line.slice(from,part.from));
    pieces.push(<span key={part.from} className={`syntax-${part.tone}`}>{line.slice(part.from,part.to)}</span>);
    from = part.to;
  }
  pieces.push(line.slice(from));
  return pieces;
}

// A callback ref follows the actual mark across steps and releases both
// targets when the preview is replaced. Only scroll the line, never the page.
function revealMark(token:HTMLElement|null){
  const row=token?.parentElement;
  if(!row||!token)return;
  const reveal=()=>{
    const box=token.getBoundingClientRect();
    const content=row.getBoundingClientRect();
    const start=box.left-content.left+row.scrollLeft;
    row.scrollLeft=Math.max(0,Math.min(start,start+box.width+18-content.width));
  };
  reveal();
  const observer=new ResizeObserver(reveal);
  observer.observe(row);
  return ()=>{observer.disconnect();row.scrollLeft=0;};
}

function excerpt(line:string, point?:Range) {
  if (!point) return <>{highlighted(line.slice(0,120))}{line.length>120&&'…'}</>;
  const start=point.column-1;
  const end=start+point.end-point.start;
  // Keep the whole prefix for ordinary lines. Cap the tokenizer's work on
  // long single-line edits, even when the call appears near the end.
  const first=Math.max(0,start-120);
  const limit=Math.max(end,first+120);
  return <>{first>0&&'…'}{highlighted(line.slice(first,start))}
    <mark ref={revealMark} key={start+'-'+end}>{line.slice(start,end)}</mark>
    {highlighted(line.slice(end,limit))}{line.length>limit&&'…'}</>;
}

export function CodePreview({expanded}:{expanded:boolean}) {
  const target=useContext(StepTarget);
  const {atlas, state, current, dispatch} = useBench();
  const example = atlas.example(current.exampleId);
  const sample = state.draft;
  const dirty = sample!==atlas.examples[current.exampleId];
  const reading = atlas.chapter && readLab(atlas.chapter.lab,example.language,sample);
  const result = reading ? null : recognize(example.language,sample);
  const input = atlas.mappedInput(current.traceId,current.selectedId);
  const call=reading?.ok&&atlas.event(current.traceId).componentId===atlas.labAnchor;
  const point = reading?.ok ? call?reading.call:reading.range : result?.ok && input ? result.ranges[input] : undefined;
  const focus = point?.line ?? (result?.ok?result.ranges.call.line:1);
  const all = sample.split(/\r\n|\r|\n/);
  const count=expanded?12:5;
  const first = Math.max(0,Math.min(focus-(expanded?4:2),all.length-count));
  const lines = all.slice(first,first+count).map((text,i) => ({text, number:first+i+1}));
  const mapping = reading ? call?'call':'argument' : input;
  const prompt = point ? 'Edit '+mapping+' · Ln '+point.line : 'Edit in simulator';
  function edit(){
    target.pending=point?{exampleId:example.id,range:point}:undefined;
    dispatch({type:'pane',pane:'simulation'});
  }
  return <>
    <button type="button" className="text-link preview-jump" onClick={edit}>
      <Icon name="code" size={16}/>{prompt}<Icon name="next" size={14}/>
    </button>
    <button type="button" className="code-preview"
      aria-label={`Edit ${example.title} in simulator`+(point?`, ${mapping} on line ${point.line}`:'')}
      onClick={edit}>
      <span className="preview-title"><Icon name="code" size={15}/>{example.title} · {dirty ? 'Your draft' : 'Example'}
        <span>{prompt} <Icon name="next" size={13}/></span>
      </span>
      <code aria-hidden="true">{lines.map((line) =>
        <span key={line.number} className="code-line" data-mapping={line.number===point?.line ? mapping : undefined}>
          <i>{line.number}</i><span>{excerpt(line.text,line.number===point?.line?point:undefined)}</span>
        </span>)}</code>
    </button>
  </>;
}
