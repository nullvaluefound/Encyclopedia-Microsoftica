import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import type {Plugin} from 'vite';
import {contentSecurityPolicy} from './security-headers.ts';

export const publicSite='https://nullvaluefound.github.io/Encyclopedia-Microsoftica/';
export const sitePath=new URL(publicSite).pathname;
export const repository='https://github.com/nullvaluefound/Encyclopedia-Microsoftica';

// Pages serves static files without our local server's custom response headers.
// The document policy must precede preloads. frame-ancestors requires an HTTP header.
const policy=contentSecurityPolicy.split('; ').filter(rule=>!rule.startsWith('frame-ancestors '))
  .map(rule=>rule.startsWith('form-action ')?"form-action 'none'":rule).join('; ');

export function projectPages():Plugin{
  return {
    name:'encyclopedia-github-pages',
    apply:(_config,env)=>env.mode==='pages'&&env.command==='build',
    config:()=>({
      base:sitePath,
      build:{outDir:'dist-pages',copyPublicDir:false},
    }),
    transformIndexHtml:{
      order:'pre',
      handler:html=>html.replace('<meta charset="UTF-8" />',`<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${policy}" />
    <meta name="referrer" content="no-referrer" />
    <link rel="canonical" href="${publicSite}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Encyclopedia Microsoftica" />
    <meta property="og:description" content="An independent, interactive guide to Microsoft Windows. Trace a file open, walk through an API call or experiment in five languages." />
    <meta property="og:url" content="${publicSite}" />
    <meta property="og:image" content="https://raw.githubusercontent.com/nullvaluefound/Encyclopedia-Microsoftica/main/docs/screenshots/atlas.png" />
    <meta property="og:image:alt" content="Interactive Windows architecture map and code playground" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="/src/ui/styles/pages.css" />`),
    },
    async generateBundle(){
      const root=resolve(import.meta.dirname,'..');
      for(const [fileName,path] of [['LICENSE.txt','LICENSE'],['atlas.svg','public/atlas.svg']]){
        this.emitFile({type:'asset',fileName,source:await readFile(resolve(root,path))});
      }
      this.emitFile({type:'asset',fileName:'.nojekyll',source:''});
    },
  };
}
