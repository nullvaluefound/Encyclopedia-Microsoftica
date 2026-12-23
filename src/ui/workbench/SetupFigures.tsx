import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { setupResult, features, states, packages, imageNotes, installs, checks, recoveryAction } from '../../domain/setup-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';

type Picture=Drawing<'setup'>;
type Chosen={chosen:0|1|2};

function Feature({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Look up a product feature" labels={features} active={at} choose={set}/>
    <div className="figure-facts">
      {states.map((state,i)=><div key={state} data-active={at===i}><span>{features[i]}</span><b>{state}</b></div>)}
    </div>
    <Readout label={features[at]+' · '+states[at]}>All three names are known. Only the editor is installed locally in this product.</Readout>
  </>;
}

function ImageFeature({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Compare feature records" labels={['Installed','Pending','Removed']} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active><small>Query</small><b>S_OK</b></div>
      <div data-active={at===0}><small>Feature</small><b>{imageNotes[at]}</b></div>
    </div>
    <Readout label={'DismState'+packages[at]}>
      {['The feature and its metadata are available.','This successful read describes an unfinished install.','Feature data is gone. A metadata record remains.'][at]}
    </Readout>
  </>;
}

function Updates({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const {errors,restart}=installs[at]??installs[chosen];
  return <>
    <ExploreOptions title="Read an installation result" labels={['First','Second','Third']} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active={errors}><small>Operation</small><b>{errors?'With errors':'Succeeded'}</b></div>
      <div data-active={restart}><small>Restart</small><b>{restart?'Yes':'No'}</b></div>
    </div>
    <Readout label={errors?'Check individual results':restart?'Restart needed':'Complete'}>
      A restart flag answers one question. Read the operation result separately.
    </Readout>
  </>;
}

function Recovery({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const {saved,canceled}=checks[at]??checks[chosen];
  return <>
    <ExploreOptions title="Compare independent checkpoints" labels={['Saving','Canceled','Finished']} active={at} choose={set}/>
    <Rail items={['Unit 1','Unit 2','Unit 3']} active={saved-1}/>
    <Readout label={saved+' of 3 saved · '+recoveryAction(saved,canceled)}>
      The callback reports cancellation as {String(canceled)}. The app supplies the saved count.
    </Readout>
  </>;
}

export function SetupFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'features':return <Feature chosen={chosen}/>;
      case 'parent':return <ImageFeature chosen={chosen}/>;
      case 'summary':return <Updates chosen={chosen}/>;
      case 'recovery':return <Recovery chosen={chosen}/>;
    }
  }
  return <Probe summary={setupResult(picture)??''}>{panel()}</Probe>;
}
