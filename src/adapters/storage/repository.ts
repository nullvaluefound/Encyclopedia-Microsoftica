import Dexie, { type Table, type Transaction } from 'dexie';
import type { LearningStateRepository, Operation, Snapshot } from '../../application/ports.ts';
import type { Atlas } from '../../domain/atlas.ts';
import { maxRevision, restore, type Envelope, type Study } from '../../domain/learning.ts';

const databaseName = 'microsoftica-learning';
const conflictMessage = 'Another tab changed your learning state. Your current work is in memory. Export it before reloading the saved version.';
const memoryMessage = 'Storage is unavailable. Changes stay in this tab. Export before leaving. Older local records may remain.';
const badMessage = 'A damaged or incompatible record was isolated. New work stays in this tab until you reset or replace local data.';
const exhaustedMessage = 'The local revision limit was reached. Saved records are read-only. Export this session before leaving.';
// Cold profiles can take several seconds to create or unlock IndexedDB.
// Keep a finite deadline so a persistent lock still opens a tab-only session.
const loadTimeout = 4500;
type SaveBatch = { study: Study; result: Promise<Operation> };
const futureMessage = 'A newer schema or pack is stored on this device. It stays read-only. Export this session or reopen with a newer app.';

export class LocalLearning implements LearningStateRepository {
  private readonly db = new Dexie(databaseName);
  private readonly records: Table<unknown, string>;
  private readonly atlas: Atlas;
  private readonly channel: BroadcastChannel | undefined;
  private current: Snapshot = { data: null, mode: 'memory', message: memoryMessage };
  private revision = 0;
  private queue: Promise<void> = Promise.resolve();
  private queued: SaveBatch | undefined;
  private sessionOnly = false;

  constructor(atlas: Atlas) {
    this.atlas = atlas;
    this.db.version(1).stores({ records: '' });
    this.records = this.db.table('records');
    try { this.channel = new BroadcastChannel(databaseName); } catch { /* revision checks still run */ }
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  inspect(study: Study): Envelope {
    return {
      ...(this.atlas.directory.catalog ? {schemaVersion:2 as const,catalogVersion:this.atlas.directory.catalog.version,packDigest:this.atlas.manifest.digest}
        : {schemaVersion:1 as const}), revision: this.revision, updatedAt: this.current.data?.updatedAt ?? new Date().toISOString(),
      packId: this.atlas.pack.packId, packVersion: this.atlas.pack.version,
      digest: this.atlas.directory.digest, study,
    };
  }

  private counter(counter: unknown) {
    if (counter === undefined) return 0;
    if (typeof counter !== 'number' || !Number.isSafeInteger(counter) || counter < 0) throw new Error('Invalid revision.');
    return counter;
  }

  private notify(revision: number) {
    try { this.channel?.postMessage(revision); } catch { /* revision checks are authoritative */ }
  }

  load(): Promise<Snapshot> {
    this.queued=undefined;
    return this.enqueue(async () => {
      let expired = false;
      let pending: Transaction | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            expired = true;
            try { pending?.abort(); } catch { /* A completed transaction cannot be aborted. */ }
            reject(new Error('Learning storage timed out.'));
          }, loadTimeout);
        });
        // A blocked database may open after the deadline. The abandoned
        // transaction must neither change records nor adopt its result.
        let revision = 0;
        let isolated = false;
        const read = this.db.transaction('rw', this.records, async (transaction): Promise<Snapshot> => {
          if (expired) throw new Error('Abandoned load.');
          pending = transaction;
          const [count,raw,quarantine]=await this.records.bulkGet(['revision','study','quarantine']);
          revision=this.counter(count);
          const restored = raw === undefined ? null : restore(this.atlas, raw);
          if (revision >= maxRevision) {
            return { data: restored?.ok && restored.value.revision === revision ? restored.value : null,
              mode: 'readonly', message: exhaustedMessage };
          }
          if (restored && !restored.ok && restored.error === 'newer') return { data: null, mode: 'readonly', message: futureMessage };
          if (quarantine !== undefined) {
            // Do not replace an existing backup if two records coexist.
            return raw === undefined ? { data: null, mode: 'quarantined', message: badMessage }
              : { data: null, mode: 'readonly', message: 'Saved and isolated records coexist. Both are protected. Export this session before leaving.' };
          }
          if (!restored) return { data: null, mode: 'durable', message: '' };
          if (!restored.ok || restored.value.revision !== revision) {
            if (expired) throw new Error('Abandoned load.');
            await this.records.put(raw, 'quarantine');
            await this.records.delete('study');
            await this.records.put(++revision, 'revision');
            isolated = true;
            return { data: null, mode: 'quarantined', message: badMessage };
          }
          if (restored.migrated) return {
            data: restored.value, mode: 'migrated',
            message: 'Saved data used an earlier format or pack. Compatible progress was restored. Review the saved items for changed anchors.',
          };
          return { data: restored.value, mode: 'durable', message: '' };
        });
        this.current = await Promise.race([read, deadline]);
        this.revision = revision;
        this.sessionOnly = false;
        if (isolated) this.notify(revision);
      } catch {
        this.current = { mode: 'memory', message: memoryMessage, data: this.current.data };
        this.sessionOnly = true;
      } finally {
        clearTimeout(timer);
      }
      return this.current;
    });
  }

  private commit(readStudy: () => Study | null, deliberate: boolean): Promise<Operation> {
    return this.enqueue(async () => {
      const study=readStudy();
      if (this.revision >= maxRevision) {
        this.current = { ...this.current, mode: 'readonly', message: exhaustedMessage };
        return { ok: false, snapshot: this.current };
      }
      const next = this.revision + 1;
      const data = study ? { ...this.inspect(study), revision: next, updatedAt: new Date().toISOString() } : null;
      if (data && !restore(this.atlas, data).ok) {
        return { ok: false, snapshot: { ...this.current, mode: 'unsaved', message: 'The session could not be verified. The last saved version is unchanged.' } };
      }
      if (this.current.mode === 'conflict' || this.current.mode === 'readonly' || (!deliberate && this.current.mode === 'quarantined')) {
        return { ok: false, snapshot: this.current };
      }
      if (this.sessionOnly) {
        this.revision = next;
        this.current = { data, mode: 'memory', message: memoryMessage };
        return { ok: true, snapshot: this.current };
      }
      try {
        const committed = await this.db.transaction('rw', this.records, async () => {
          const [count,prior,quarantine]=await this.records.bulkGet(['revision','study','quarantine']);
          if (this.counter(count) !== this.revision) return false;
          const quarantined = quarantine !== undefined;
          if (quarantined !== (this.current.mode === 'quarantined')) return false;
          if ((prior !== undefined) !== !!this.current.data) return false;
          if (prior !== undefined) {
            const check = restore(this.atlas, prior);
            if (!check.ok || check.value.revision !== this.revision) return false;
          }
          if (deliberate) await this.records.delete('quarantine');
          // Retain only a monotonic counter after deletion to prevent a stale tab
          // from resurrecting an earlier state after a reset.
          if(data)await this.records.bulkPut([data,next],['study','revision']);
          else {
            await this.records.delete('study');
            await this.records.put(next,'revision');
          }
          const [readBack,actual,isolated]=await this.records.bulkGet(['revision','study','quarantine']);
          if (this.counter(readBack) !== next || isolated !== undefined
              || (data ? JSON.stringify(actual) !== JSON.stringify(data) : actual !== undefined)) throw new Error('Read-back failed.');
          return true;
        });
        if (!committed) {
          this.current = { ...this.current, mode: 'conflict', message: conflictMessage };
          return { ok: false, snapshot: this.current };
        }
        this.revision = next;
        const migrated = this.current.mode === 'migrated' && !deliberate;
        this.current = { data, mode: migrated ? 'migrated' : 'durable', message: migrated ? this.current.message : '' };
        this.notify(next);
        return { ok: true, snapshot: this.current };
      } catch {
        // No success is reported for a failed import or reset. The transaction
        // rolled back, and the visible study remains available for export.
        this.sessionOnly = true;
        this.current = {
          data: deliberate ? this.current.data : data, mode: 'memory',
          message: (deliberate ? 'Replacement failed. Saved records were not removed. ' : '') + memoryMessage,
        };
        return { ok: false, snapshot: this.current };
      }
    });
  }
  save(study: Study) {
    // Each change supplies the entire immutable study. During a slow write
    // retain just the latest pending snapshot. Never alter a running commit
    // or combine saves across an explicit load, import or reset.
    if(this.queued){
      this.queued.study=study;
      return this.queued.result;
    }
    const batch:SaveBatch={study,result:this.commit(()=>{
      if(this.queued===batch)this.queued=undefined;
      return batch.study;
    },false)};
    this.queued=batch;
    return batch.result;
  }
  replace(study: Study) { this.queued=undefined; return this.commit(()=>study, true); }
  reset() { this.queued=undefined; return this.commit(()=>null, true); }

  subscribe(listener: () => void) {
    const changed = (event: MessageEvent<unknown>) => {
      if (typeof event.data !== 'number' || event.data <= this.revision || this.sessionOnly) return;
      this.current = { ...this.current, mode: 'conflict', message: conflictMessage };
      listener();
    };
    this.channel?.addEventListener('message', changed);
    return () => this.channel?.removeEventListener('message', changed);
  }
}
