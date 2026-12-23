import { focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export function ReferenceLink(){
  const {atlas,dispatch}=useBench();
  if(!atlas.directory.catalog)return null;
  return <button type="button" className="text-link" onClick={()=>{
    dispatch({type:'navigate',route:'api'});
    focusAfterOpen('api');
  }}><Icon name="source" size={15}/>{atlas.chapter?.lab.helper?'Helper':'API'} reference</button>;
}
