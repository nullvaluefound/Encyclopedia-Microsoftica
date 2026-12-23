import type { labPreset } from '../../application/workbench.ts';
import type { Atlas } from '../../domain/atlas.ts';
import { Dialog } from './Controls';

type Props={
  path:Atlas;
  target:NonNullable<ReturnType<typeof labPreset>>;
  cancel():void;
  keep():void;
  replace():void;
};

export function PresetPrompt({path,target,cancel,keep,replace}:Props){
  return <Dialog title="Keep your draft or load this example?" close={cancel}>
    <p>Loading {target.label} in {path.example(target.exampleId).title} replaces the {target.previous} draft and clears its result in {path.label}.</p>
    <pre>{target.text}</pre>
    <div className="actions">
      <button type="button" onClick={keep}>Open my draft</button>
      <button type="button" onClick={replace}>Replace with {target.label}</button>
      <button type="button" onClick={cancel}>Cancel</button>
    </div>
  </Dialog>;
}
