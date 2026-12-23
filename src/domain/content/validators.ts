import type { z } from 'zod';
import { diagnostic, diagnosticCodes, type ContentDiagnostic } from './diagnostics.ts';
import { ContentPackSchema, type CanonicalRecord, type ContentPack } from './schemas.ts';

import { projectionDiagnostics, trustDiagnostics } from './integrity.ts';
export { SOURCE_HOST_ALLOWLIST, supportedSource } from './integrity.ts';
const eligibleStates = new Set(['verified', 'qualified-stale']);

function pathText(path: PropertyKey[]): string {
  return path.map(String).join('.');
}

function schemaDiagnostic(issue: z.core.$ZodIssue): ContentDiagnostic {
  const path = pathText(issue.path);
  const field = String(issue.path.at(-1) ?? '');
  if (field === 'id' && issue.code === 'invalid_type') return diagnostic(diagnosticCodes.idMissing, path, issue.message);
  if (field === 'id') return diagnostic(diagnosticCodes.idInvalid, path, issue.message);
  if (field === 'locator') return diagnostic(diagnosticCodes.sourceLocatorMissing, path, issue.message);
  if (issue.path.some((key) => ['sourceIds', 'epistemicLabel', 'confidence', 'applicability', 'reviewState', 'evidenceRole'].includes(String(key)))) {
    return diagnostic(diagnosticCodes.trustFieldMissing, path, issue.message);
  }
  if (path.includes('license')) return diagnostic(diagnosticCodes.assetLicenseIncomplete, path, issue.message);
  return diagnostic(diagnosticCodes.schemaInvalid, path, issue.message);
}

function records(pack: ContentPack): CanonicalRecord[] {
  return [
    ...pack.sources,
    ...pack.claims,
    ...pack.components,
    ...pack.relationships,
    ...pack.workflows,
    ...pack.traceEvents,
    ...pack.languageExamples,
    ...pack.learningSteps,
    ...pack.glossaryTerms,
  ];
}

function findCycles(edges: Map<string, string[]>, code: ContentDiagnostic['code'], path: string): ContentDiagnostic[] {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const found = new Set<string>();
  const walk = (id: string) => {
    if (visiting.has(id)) {
      found.add(id);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const next of edges.get(id) ?? []) walk(next);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of edges.keys()) walk(id);
  return [...found].sort().map((id) => diagnostic(code, path, `Prohibited sequence cycle reaches ${id}.`));
}

function referenceDiagnostics(pack: ContentPack): ContentDiagnostic[] {
  const sourceIds = new Set(pack.sources.map(({ id }) => id));
  const componentIds = new Set(pack.components.map(({ id }) => id));
  const relationshipIds = new Set(pack.relationships.map(({ id }) => id));
  const traceEventIds = new Set(pack.traceEvents.map(({ id }) => id));
  const claimIds = new Set(pack.claims.map(({ id }) => id));
  const learningIds = new Set(pack.learningSteps.map(({ id }) => id));
  const workflowIds = new Set(pack.workflows.map(({ id }) => id));
  const termIds = new Set(pack.glossaryTerms.map(({ id }) => id));
  const diagnostics: ContentDiagnostic[] = [];
  const check = (ids: string[], allowed: Set<string>, path: string) => {
    for (const id of ids) {
      if (!allowed.has(id)) diagnostics.push(diagnostic(diagnosticCodes.referenceBroken, path, `Unknown canonical reference ${id}.`));
    }
  };

  for (const record of records(pack)) {
    if ('sourceIds' in record) check(record.sourceIds, sourceIds, `${record.id}.sourceIds`);
    if ('claimIds' in record) check(record.claimIds, claimIds, `${record.id}.claimIds`);
    if ('claimId' in record) check([record.claimId], claimIds, `${record.id}.claimId`);
  }
  for (const claim of pack.claims) check([claim.subjectId], componentIds, `${claim.id}.subjectId`);
  for (const relationship of pack.relationships) {
    check([relationship.fromId, relationship.toId], componentIds, `${relationship.id}.endpoints`);
  }
  for (const workflow of pack.workflows) {
    check([workflow.rootEventId, ...workflow.eventIds], traceEventIds, `${workflow.id}.events`);
  }
  for (const event of pack.traceEvents) {
    check([event.componentId], componentIds, `${event.id}.componentId`);
    if (event.relationshipId) check([event.relationshipId], relationshipIds, `${event.id}.relationshipId`);
    check(event.nextEventIds, traceEventIds, `${event.id}.nextEventIds`);
  }
  for (const step of pack.learningSteps) {
    check(step.componentIds, componentIds, `${step.id}.componentIds`);
    check(step.nextStepIds, learningIds, `${step.id}.nextStepIds`);
    check([step.termId], termIds, `${step.id}.termId`);
    check([step.eventId], traceEventIds, `${step.id}.eventId`);
    check([step.check.claimId], claimIds, `${step.id}.check.claimId`);
  }
  check([pack.pack.entryWorkflowId], workflowIds, 'pack.entryWorkflowId');
  check([pack.pack.entryLearningStepId], learningIds, 'pack.entryLearningStepId');
  return diagnostics;
}

function reachabilityDiagnostics(pack: ContentPack): ContentDiagnostic[] {
  const byId = new Map(pack.learningSteps.map((step) => [step.id, step]));
  const reached = new Set<string>();
  const visit = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const next of byId.get(id)?.nextStepIds ?? []) visit(next);
  };
  visit(pack.pack.entryLearningStepId);
  return pack.learningSteps
    .filter(({ id }) => !reached.has(id))
    .map(({ id }) => diagnostic(diagnosticCodes.learningUnreachable, `${id}.nextStepIds`, `Learning step ${id} is unreachable from the pack entry step.`));
}

export function validateContentPack(input: unknown): { pack?: ContentPack; diagnostics: ContentDiagnostic[] } {
  const parsed = ContentPackSchema.safeParse(input);
  if (!parsed.success) return { diagnostics: parsed.error.issues.map(schemaDiagnostic) };
  return { pack: parsed.data, diagnostics: diagnosePack(parsed.data) };
}

// The manifest decoder has already applied the same strict record schemas.
// Run the semantic checks once without cloning every authored record again.
export function diagnosePack(pack: ContentPack): ContentDiagnostic[] {
  const diagnostics: ContentDiagnostic[] = [];
  const allRecords = records(pack);

  const ids = new Map<string, string>();
  const displayNames = new Set<string>();
  const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const aliases = new Map(allRecords.map((record) => [record.id, record.id]));
  for (const record of allRecords) {
    for (const [field, value] of Object.entries(record)) {
      if (!['title', 'shortTitle', 'term', 'label'].includes(field)) continue;
      if (typeof value !== 'string' || !eligibleStates.has(record.reviewState)) continue;
      const key = `${record.kind}/${field}/${normalize(value)}`;
      if (displayNames.has(key)) diagnostics.push(diagnostic(diagnosticCodes.schemaInvalid, `${record.id}.${field}`,
        'Use a distinct display name for each published item of this kind.'));
      displayNames.add(key);
    }
    const prefix = ({ 'trace-event': 'trace', 'learning-step': 'learning', 'language-example': 'example', 'glossary-term': 'glossary' } as Record<string, string>)[record.kind] ?? record.kind;
    if (!record.id.startsWith(`${prefix}.`) || record.id.length > 120) {
      diagnostics.push(diagnostic(diagnosticCodes.idInvalid, record.id, 'Use a dotted, namespaced identifier of at most 120 characters.'));
    }
    const owner = ids.get(record.id);
    if (owner) diagnostics.push(diagnostic(diagnosticCodes.idDuplicate, record.id, `Canonical ID duplicates ${owner}.`));
    else ids.set(record.id, record.kind);
    for (const alias of record.aliases) {
      const normalized = normalize(alias);
      const aliasOwner = aliases.get(normalized);
      if (!normalized || aliasOwner) {
        diagnostics.push(diagnostic(diagnosticCodes.aliasDuplicate, `${record.id}.aliases`, `Alias ${JSON.stringify(alias)} duplicates ${aliasOwner}.`));
      } else aliases.set(normalized, record.id);
    }
    if (!eligibleStates.has(record.reviewState)) {
      diagnostics.push(diagnostic(diagnosticCodes.recordIneligible, `${record.id}.reviewState`, `${record.reviewState} records are excluded from publication.`, 'warning'));
    }
  }

  diagnostics.push(...trustDiagnostics(pack), ...projectionDiagnostics(pack));
  if (pack.components.length < 12 || pack.components.length > 20 || pack.relationships.length > 30) {
    diagnostics.push(diagnostic(diagnosticCodes.schemaInvalid, 'pack.records', 'The teaching pack must contain 12–20 components and at most 30 relationships.'));
  }

  diagnostics.push(...referenceDiagnostics(pack));
  diagnostics.push(...reachabilityDiagnostics(pack));
  const traceEdges = new Map(pack.traceEvents.map((event) => [event.id, event.nextEventIds]));
  diagnostics.push(...findCycles(traceEdges, diagnosticCodes.workflowCycle, 'traceEvents'));
  const learningEdges = new Map(pack.learningSteps.map((step) => [step.id, step.nextStepIds]));
  diagnostics.push(...findCycles(learningEdges, diagnosticCodes.workflowCycle, 'learningSteps'));
  diagnostics.sort((a, b) => a.path.localeCompare(b.path, 'en') || a.code.localeCompare(b.code, 'en'));
  return diagnostics;
}

export function filterPublicationEligible(pack: ContentPack): ContentPack {
  const eligible = <T extends { reviewState: string }>(items: T[]) => items.filter((item) => eligibleStates.has(item.reviewState));
  return {
    pack: pack.pack,
    sources: eligible(pack.sources),
    claims: eligible(pack.claims),
    components: eligible(pack.components),
    relationships: eligible(pack.relationships),
    workflows: eligible(pack.workflows),
    traceEvents: eligible(pack.traceEvents),
    languageExamples: eligible(pack.languageExamples),
    learningSteps: eligible(pack.learningSteps),
    glossaryTerms: eligible(pack.glossaryTerms),
  };
}
