import { compareKeys } from './ordering.ts';
import type { ContentPack } from './schemas.ts';

export interface SearchIndexRecord {
  id: string;
  kind: string;
  order: number;
  title: string;
  aliases: string[];
  tokens: string[];
}

function tokensFor(values: string[]): string[] {
  // Atlas identifiers are ASCII. One normalized string per record keeps
  // word boundaries and removes thousands of per-field locale lookups.
  const line=values.join(' ').normalize('NFKC').toLowerCase();
  return [...new Set(line.split(/[^a-z0-9]+/).filter(Boolean))].sort();
}

export function buildSearchIndex(pack: ContentPack): SearchIndexRecord[] {
  const titleFor = (record: { id: string; aliases: string[] } & Record<string, unknown>) =>
    String(record.title ?? record.term ?? record.statement ?? record.label ?? record.id);
  return [
    ...pack.components,
    ...pack.relationships,
    ...pack.languageExamples,
    ...pack.sources,
    ...pack.claims,
    ...pack.workflows,
    ...pack.traceEvents,
    ...pack.learningSteps,
    ...pack.glossaryTerms,
  ]
    .map((record) => ({
      id: record.id,
      kind: record.kind,
      order: record.order,
      title: titleFor(record),
      aliases: [...record.aliases].sort(),
      tokens: tokensFor([record.id, titleFor(record), ...record.aliases]),
    }))
    .sort((left, right) => left.order - right.order || compareKeys(left.id, right.id));
}
