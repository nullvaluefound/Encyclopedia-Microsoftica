import type { CanonicalRecord, ContentPack } from './schemas.ts';

export function compareKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function compareCanonical(left: CanonicalRecord, right: CanonicalRecord): number {
  return left.order - right.order || compareKeys(left.id, right.id);
}

export function orderContentPack(pack: ContentPack): ContentPack {
  return {
    pack: { ...pack.pack },
    sources: [...pack.sources].sort(compareCanonical),
    claims: [...pack.claims].sort(compareCanonical),
    components: [...pack.components].sort(compareCanonical),
    relationships: [...pack.relationships].sort(compareCanonical),
    workflows: [...pack.workflows].sort(compareCanonical),
    traceEvents: [...pack.traceEvents].sort(compareCanonical),
    languageExamples: [...pack.languageExamples].sort(compareCanonical),
    learningSteps: [...pack.learningSteps].sort(compareCanonical),
    glossaryTerms: [...pack.glossaryTerms].sort(compareCanonical),
  };
}

export function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => compareKeys(left, right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
