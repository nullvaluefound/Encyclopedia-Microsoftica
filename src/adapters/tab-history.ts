import type { Environment } from '../application/ports.ts';
import type { Context } from '../domain/learning.ts';

// The independently verified opening map and the full workbench share
// one history. This part of the browser adapter never opens storage.
export function tabHistory(): Pick<Environment,'readHash'|'changeHash'|'onHash'> {
  // Store only an opaque entry ID in browser history. View snapshots are local
  // to this tab and discarded on reset. Reloads use the validated route.
  const views = new Map<string, {hash: string; context: Context}>();
  let previous = '';
  const signature = () => `${String(history.state?.atlasEntry)}:${location.hash}`;
  return {
    readHash: () => location.hash,
    changeHash(hash, context, mode) {
      if (mode === 'reset') views.clear();
      try {
        const entry = history.state?.atlasEntry;
        const atlasEntry = mode !== 'push' && views.has(entry) ? entry : crypto.randomUUID();
        const url = hash || location.href.split('#')[0];
        if (mode === 'push') history.pushState({atlasEntry}, '', url);
        else history.replaceState({atlasEntry}, '', url);
        views.set(atlasEntry, {hash, context});
        if (views.size > 80) views.delete(views.keys().next().value ?? '');
        previous = signature();
        return true;
      } catch {
        // A sandbox or a browser's write quota can reject the update. Never
        // let address-bar synchronization block in-memory learning or saves.
        return false;
      }
    },
    onHash(callback) {
      const handle = () => {
        const current = signature();
        if (current === previous) return;
        previous = current;
        const view = views.get(history.state?.atlasEntry);
        callback(location.hash, view?.hash === location.hash ? view.context : undefined);
      };
      window.addEventListener('popstate', handle);
      window.addEventListener('hashchange', handle);
      return () => {
        window.removeEventListener('popstate', handle);
        window.removeEventListener('hashchange', handle);
      };
    },
  };
}
