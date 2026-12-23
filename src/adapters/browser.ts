import type { Environment } from '../application/ports.ts';
import type { Atlas } from '../domain/atlas.ts';
import type { tabHistory } from './tab-history.ts';
import { LocalLearning } from './storage/repository.ts';
import { PortableLearning } from './storage/portable.ts';

export function browserEnvironment(atlas: Atlas, navigation:ReturnType<typeof tabHistory>): Environment {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  return {
    ...navigation,
    // GitHub Pages project sites share a browser origin. Keep study data out of origin storage there.
    repository: import.meta.env.MODE==='pages'||location.protocol==='file:'?new PortableLearning(atlas):new LocalLearning(atlas),
    reduced: () => preference.matches,
    onReduced(callback) {
      const handle = () => callback(preference.matches);
      preference.addEventListener('change', handle);
      return () => preference.removeEventListener('change', handle);
    },
    later(callback, delay) {
      const timer = window.setTimeout(callback, delay);
      return () => window.clearTimeout(timer);
    },
    download(text,format) {
      const guide=format==='guide';
      const href = URL.createObjectURL(new Blob([text], { type: guide?'text/plain;charset=utf-8':'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = guide?'microsoftica-study-guide.txt':'microsoftica-learning.json';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    },
  };
}
