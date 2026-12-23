import type { ReactNode } from 'react';
import { Icon } from './Icon';
import '../styles/outcome.css';

// The call's return is separate from the learner's prediction or practice score.
// Keep ordinary values, including BOOL, S_FALSE and empty results, neutral.
const completed=new Set(['Success','STATUS_SUCCESS','ERROR_SUCCESS','S_OK','RPC_S_OK','CR_SUCCESS',
  'HIDP_STATUS_SUCCESS','WBEM_S_NO_ERROR','Succeeded','Query succeeded','Allowed','opened-existing','0 · success']);
const refused=new Set(['Denied','Rejected','Failed','Start failed','RPC_E_CHANGED_MODE','E_NOINTERFACE',
  'DISP_E_BADINDEX','SOCKET_ERROR','AUDCLNT_E_BUFFER_TOO_LARGE','MF_E_NO_SAMPLE_TIMESTAMP','Outside mapping']);
const attention=new Set(['Short read','Partial','Truncated','Warning','Blocked','Wait expired','Busy','WAIT_TIMEOUT',
  'Expired','Over budget','More data','ERROR_MORE_DATA','ERROR_INSUFFICIENT_BUFFER','orcSucceededWithErrors','WBEM_S_FALSE']);
const icons={complete:'check',refused:'close',attention:'conditional',value:'info'} as const;

export function Outcome({status,children}:{status:string;children?:ReactNode}){
  const tone=refused.has(status)?'refused':attention.has(status)?'attention':completed.has(status)?'complete':'value';
  return <strong className="call-outcome" data-tone={tone}>
    <Icon name={icons[tone]} size={16}/>
    <span>{children??status}</span>
  </strong>;
}
