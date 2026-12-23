import {readFile} from 'node:fs/promises';
import {resolve, relative} from 'node:path';
import {expect, it} from 'vitest';
import {publicSite, repository} from '../../config/pages.ts';
import {sourcePaths} from '../../scripts/release/source.ts';
import {parseHash} from '../../src/application/navigation.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {createAtlas} from '../../src/domain/atlas.ts';

const root=resolve(import.meta.dirname,'../..');
const read=(path:string)=>readFile(resolve(root,path),'utf8');
const names=sourcePaths(await read('scripts/release/source-files.txt'));

it('publishes the license, project metadata and every local page and illustration linked from Markdown',async()=>{
  const metadata=JSON.parse(await read('package.json'));
  expect(metadata.homepage).toBe(publicSite);
  expect(metadata.repository).toBe(repository.replace('https://github.com/','github:'));
  expect(metadata.license).toBe('MIT');
  expect(names).toContain('LICENSE');
  const referenced=new Set<string>();
  for(const doc of names.filter(name=>name.endsWith('.md'))){
    for(const [,href] of (await read(doc)).matchAll(/(?:\]\(|(?:href|src)=")([^\s")]+)/g)){
      const path=href.split('#')[0];
      if(!path||path.startsWith('https://'))continue;
      const target=relative(root,resolve(root,doc,'..',decodeURIComponent(path))).replaceAll('\\','/');
      expect(names.some(name=>name===target||name.startsWith(target+'/')),doc+' → '+path).toBe(true);
      referenced.add(target);
    }
  }
  for(const name of names.filter(name=>name.startsWith('docs/screenshots/')))expect(referenced).toContain(name);
});

it('resolves the reader guides and README deep links against the shipped Windows catalog',async()=>{
  if(staticContentManifest.status!=='ready')throw new Error('Compile the file-open pack first');
  const atlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
  const fragments=new Set<string>();
  for(const doc of ['README.md','docs/visual-guide.md','docs/workbench.md']){
    const links=(await read(doc)).split(publicSite+'#/').slice(1);
    expect(links.length,doc).toBeGreaterThan(5);
    for(const link of links){
      const hash='#/'+link.split(/[\s")]/,1)[0];
      expect(parseHash(atlas,hash).ok,doc+' → '+hash).toBe(true);
      fragments.add(hash);
    }
  }
  expect(fragments.size).toBeGreaterThan(15);
});
