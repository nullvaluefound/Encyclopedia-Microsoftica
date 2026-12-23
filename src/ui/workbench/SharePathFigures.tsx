import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {books,documents,draft,drives,forms,map,pairs,parts,sharepathResult,statusCodes} from '../../domain/sharepath-model.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/sharepath-figures.css';

type Picture=Drawing<'sharepath'>;

function Split({path,focus}:{path:string;focus:number}){
  const {host,share,tail}=parts(path);
  return <div className="sm-parts"><span data-on={focus===0}>{host}</span>
    {share&&<span data-on={focus===1}>{share}</span>}{tail&&<span data-on={focus===2}>{tail}</span>}</div>;
}

function Question({picture}:{picture:Picture}){
  const [at,set]=useState(0);
  const {scene,chosen}=picture;
  const result=sharepathResult(picture);
  switch(scene){
    case 'root':{
      const path=forms[chosen];
      const {host,share,tail}=parts(path);
      return <>
        <Split path={path} focus={at-1}/>
        <ExploreOptions title="Inspect the path" labels={['Result','Server','Share','Suffix']} active={at} choose={set}/>
        <Readout label={[result,host,share||'Missing share',tail||'No suffix'][at]}>
          {['Only the share root matches the specific syntax test.','The server name is a string in this exercise.',
            share?'This component identifies books under the server.':'The first string stops at the server.',
            tail?'The suffix locates a document below the share.':'Nothing follows the final component.'][at]}
        </Readout>
      </>;
    }
    case 'compare':{
      const paths=pairs[chosen];
      return <>
        {paths.map(p=><Split key={p} path={p} focus={at?2:1}/>)}
        <ExploreOptions title="Inspect both names" labels={['Roots','Remainders']} active={at} choose={set}/>
        <Readout label={at?'Below the two roots':result}>
          {at?(chosen===2?'The first path has no suffix.':'The two file names differ.'):
            (chosen===2?'The model uses the documented rule. Compare the recorded result.':'Compare the server and the highlighted share name.')}
        </Readout>
      </>;
    }
    case 'drive':
      return <>
        <div className="sm-line"><b>{drives[chosen]}</b><span>→</span>
          <span>{[books,'Remembered only','Local device'][chosen]}</span></div>
        <ExploreOptions title="Inspect this local name" labels={['Status','Output name']} active={at} choose={set}/>
        <Readout label={at?(chosen?'No usable output':books):result}>
          {at?(chosen?'Ignore the name buffer after this error.':'The connection root omits the file suffix.'):
            ['The current mapping can supply a resource name.','The connection is remembered but unavailable.',
              'There is no redirection for this local device.'][chosen]}
        </Readout>
      </>;
    case 'name':{
      const path=documents[chosen];
      return <>
        <b>{['R:'+map,'R:'+draft,'T:\\Local.txt'][chosen]}</b>
        {path&&<Split path={path} focus={at?at:-1}/>}
        <ExploreOptions title="Inspect the output" labels={['Universal','Connection','Remaining']} active={at} choose={set}/>
        <Readout label={path?[path,books,parts(path).tail][at]:statusCodes[2]}>
          {!path?'No name fields can be used for the local device.':
            [chosen===1?'This planned document need not exist yet.':'The full name does not depend on a drive letter.',
              'The share name ends without a trailing separator.','The remainder begins with a backslash.'][at]}
        </Readout>
      </>;
    }
    case 'remote':
      return <>
        <div className="sm-flags">
          <span data-on={!!(chosen&2)}>2 · Offline<b>{(chosen&2)?'Set':'Clear'}</b></span>
          <span data-on={!!(chosen&1)}>1 · Loopback<b>{(chosen&1)?'Set':'Clear'}</b></span>
        </div>
        <ExploreOptions title="Inspect the record" labels={['Flags','Protocol ID']} active={at} choose={set}/>
        <Readout label={at?'0x00020000 · SMB':result}>
          {at?'Every example has the same Protocol value.':'Flags AND 3 gives '+chosen+'. The two indicators are tested separately.'}
        </Readout>
      </>;
  }
}

export function SharePathFigure({picture}:{picture:Picture}){
  return <div className="sharepath-figure"><Probe summary={sharepathResult(picture)}>
    <Question picture={picture}/>
  </Probe></div>;
}
