import type { Atlas, Component, Projection } from '../domain/atlas.ts';
import type { Context, Envelope, Study } from '../domain/learning.ts';
import type { Range, Language } from '../domain/simulation/recognizer.ts';

export type StorageMode = 'durable' | 'memory' | 'portable' | 'quarantined' | 'readonly' | 'conflict' | 'migrated' | 'unsaved';
export type Snapshot = { data: Envelope | null; mode: StorageMode; message: string };
export type Operation = { ok: boolean; snapshot: Snapshot };
export interface LearningStateRepository {
  load(): Promise<Snapshot>;
  save(study: Study): Promise<Operation>;
  replace(study: Study): Promise<Operation>;
  reset(): Promise<Operation>;
  inspect(study: Study): Envelope;
  subscribe(listener: () => void): () => void;
}

export interface Environment {
  repository: LearningStateRepository;
  readHash(): string;
  changeHash(hash: string, context: Context, mode: 'push' | 'replace' | 'reset'): boolean;
  onHash(callback: (hash: string, context?: Context) => void): () => void;
  reduced(): boolean;
  onReduced(callback: (reduced: boolean) => void): () => void;
  later(callback: () => void, delay: number): () => void;
  download(text: string,format?:'guide'): void;
}
export type CodeProbe={offset:number;box?:{x:number;y:number;width:number;height:number}};
export type EditorProps = {
  description?:string;
  probe?(point?:CodeProbe):void;
  followLine?:number|undefined;
  text: string; language: Language; revision: number; label: string; issue: string;
  highlight: Range | null; secondHighlight?:Range|undefined; jump: Range | null; issueRange?:Range|undefined;
  change(text: string): void; locate(line: number, column: number): void; rejectSize(): void;
};
export type GraphProps = {
  zoomLevels:Map<string,number>;
  follow:boolean;
  travelSeconds?:number|undefined;
  atlas: Atlas; projection: Projection; selectedId: string; traceId: string; graphId: string;
  layerName(layer:Component['layer']):string;
  select(id: string): void;
};
