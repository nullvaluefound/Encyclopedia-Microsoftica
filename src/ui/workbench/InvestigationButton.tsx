import {createContext,useContext} from 'react';
import {investigate} from '../../domain/investigations.ts';
import {dialogOpener} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/investigation-button.css';

type Access={pin:string;show(id:string):void};
export const InvestigationAccess=createContext<Access|undefined>(undefined);

export function InvestigationButton({where}:{where:'labs'|'path'|'article'|'pin'|'help'}){
  const {state,atlas}=useBench();
  const access=useContext(InvestigationAccess);
  if(!atlas.directory.catalog||!access)return null;
  const pinned=where==='pin';
  const reading=where==='article';
  const id=reading?atlas.workflow.id:access.pin||(pinned?'':atlas.workflow.id);
  const plan=id?investigate(atlas.directory,state.study,id):undefined;
  if(!plan)return null;
  const count=plan.done+'/'+plan.total;
  const name=pinned?'Return to investigation':reading?'Investigate this question':'Investigations';
  return <button type="button" aria-label={name} aria-description={pinned?count+' goals · '+plan.article.question:undefined} title={pinned?plan.article.question:name}
    aria-haspopup="dialog" className={'invest-open inv-'+where}
    onClick={dialogOpener(()=>{
      if(!pinned&&!reading)document.querySelector<HTMLDialogElement>('#top dialog[open]')?.close();
      access.show(id);
    })}>
    <Icon name="compass" size={where==='labs'?22:16}/>
    {pinned?<><span>Investigation</span><b>{count}</b></>:
      <span>{name}{where==='labs'&&<small>
        {access.pin?'Resume · '+plan.topic.label+' · '+count+' goals':'Connect the diagram, code and questions in one plan'}
      </small>}</span>}
    {where==='labs'&&<Icon name="next" size={16}/>}
  </button>;
}
