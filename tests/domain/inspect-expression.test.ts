import { expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { readGuide } from '../../src/application/code-guide.ts';
import { inspectExpression } from '../../src/application/inspect-expression.ts';
import { atlasFor, createAtlas } from '../../src/domain/atlas.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);

it('recognizes a full call and each editable expression across every topic and language',()=>{
  let examples=0;
  const errors:string[]=[];
  for(const id of root.directory.slices.keys()){
    const atlas=atlasFor(root,id);
    for(const example of atlas.records.languageExamples){
      examples++;
      const text=atlas.examples[example.id]??'';
      const guide=readGuide(atlas,example,text);
      if(!guide){errors.push('unrecognized '+example.id);continue;}
      const info=(offset:number)=>inspectExpression(atlas,guide,offset,false);
      expect(info(guide.call.range.start)?.title).toBe(atlas.call);
      for(const field of [guide.input,guide.secondary]){
        if(!field)continue;
        expect(info(field.range.start)?.title).toBe(field.name);
        expect(info(field.range.end-1)?.secondary).toBe(field===guide.secondary);
      }
      for(const [part,arg] of (guide.signature?.args??[]).entries()){
        if(!arg.range)continue;
        const match=info(arg.range.start);
        if(match?.step!=='Input'&&match?.part!==part)errors.push(example.id+'/'+part);
      }
      expect(info(-1)).toBeUndefined();
      expect(info(text.length)).toBeUndefined();
    }
  }
  expect(examples).toBe(root.directory.slices.size*5);
  expect(errors).toEqual([]);
},20000);

it('maps the caret to exact columns and prefers a literal to an enclosing argument',()=>{
  const windows=atlasFor(root,'workflow.windows');
  const python=windows.records.languageExamples.find(item=>item.language==='python');
  const c=windows.records.languageExamples.find(item=>item.language==='c');
  if(!python||!c)throw new Error('Missing read example');
  const sample=windows.examples[python.id]?.replace('32','97')??'';
  const guide=readGuide(windows,python,sample);
  if(!guide)throw new Error('Missing guide');
  const value=sample.indexOf('97');
  expect(inspectExpression(windows,guide,value+2,true)?.label).toContain('1–512');
  expect(inspectExpression(windows,guide,value+2,false)).toBeUndefined();
  const requested=sample.lastIndexOf('requested');
  expect(inspectExpression(windows,guide,requested+4,false)?.title).toBe('nNumberOfBytesToRead');
  expect(inspectExpression(windows,guide,sample.indexOf('byref'),false)?.title).toBe('lpNumberOfBytesRead');
  const number=sample.indexOf('512');
  expect(inspectExpression(windows,guide,number,true)).toBeUndefined();
  expect(readGuide(windows,python,sample+'\nunknown()')).toBeUndefined();
  const cGuide=readGuide(windows,c,windows.examples[c.id]??'');
  if(!cGuide)throw new Error('Missing C example');
  expect(inspectExpression(windows,cGuide,cGuide.input.range.start,true)?.step).toBe('Input');
});
