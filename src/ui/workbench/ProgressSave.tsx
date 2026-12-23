import { useBench } from './session';

export function ProgressSave(){
  const {saving,saved,needsBackup}=useBench();
  const durable=saved.mode==='durable'||saved.mode==='migrated';
  const label=saving?'Saving progress…':durable?'Progress saved locally':
    needsBackup?'Progress in this tab · Export before closing':'Progress in this tab';
  return <small className="progress-save" aria-live="polite" data-saved={!saving&&durable}>{label}</small>;
}
