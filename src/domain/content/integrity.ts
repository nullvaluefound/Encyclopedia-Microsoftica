import { diagnostic, diagnosticCodes as codes, type ContentDiagnostic } from './diagnostics.ts';
import type { ContentPack } from './schemas.ts';
import { coversFamilies, teachingLinks } from './file-open.ts';

const requiredExclusions = ['reparse', 'network', 'cache', 'filters', 'virtualization', 'async', 'create-overwrite', 'build-specific'];
const conditionPattern = /^[a-z][a-z0-9_.-]*=[a-z0-9_.-]+(?:&[a-z][a-z0-9_.-]*=[a-z0-9_.-]+)*$/;
export const SOURCE_HOST_ALLOWLIST = ['learn.microsoft.com'] as const;

export function supportedSource(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && SOURCE_HOST_ALLOWLIST.some((host) => host === url.hostname)
      && !/[\s\\\p{Cc}]/u.test(value) && value.startsWith('https://');
  } catch {
    return false;
  }
}

export function trustDiagnostics(pack: ContentPack) {
  const issues: ContentDiagnostic[] = [];
  const sources = new Map(pack.sources.map((record) => [record.id, record]));
  for (const item of [...pack.components, ...pack.claims, ...pack.relationships, ...pack.traceEvents,
    ...pack.workflows, ...pack.glossaryTerms, ...pack.languageExamples, ...pack.learningSteps]) {
    const evidence = item.sourceIds.map((id) => sources.get(id));
    const needsCurrent = item.reviewState === 'verified' || item.confidence.level === 'high';
    if (!evidence.some((source) => source && source.evidenceRole !== 'license'
      && (!needsCurrent || source.reviewState !== 'qualified-stale'))) {
      issues.push(diagnostic(codes.trustFieldMissing, `${item.id}.sourceIds`,
        'Use reviewed technical evidence or qualify this record and reassess its confidence.'));
    }
  }
  for (const record of [...pack.sources, ...pack.languageExamples]) {
    const { license } = record;
    if (record.kind === 'source' && record.reviewedAt < record.accessedAt) {
      issues.push(diagnostic(codes.trustFieldMissing, `${record.id}.reviewedAt`, 'Review the source on or after its access date.'));
    }
    if (record.kind === 'source' && record.updatedAt && record.updatedAt > record.reviewedAt && record.reviewState === 'verified') {
      issues.push(diagnostic(codes.sourceReviewDue, `${record.id}.reviewedAt`, 'The source changed after its last review. Recheck or qualify it.'));
    }
    if (record.kind === 'source' && license.mode === 'copied' && (!record.upstreamAsset || record.reviewState !== 'verified')) {
      issues.push(diagnostic(codes.assetLicenseIncomplete, `${record.id}.upstreamAsset`, 'Name and re-verify the exact copied asset before including it.'));
    }
    if (record.kind === 'language-example' && license.mode === 'copied') {
      issues.push(diagnostic(codes.assetLicenseIncomplete, `${record.id}.license`,
        'Use an original example. This schema cannot identify and verify the upstream artifact of a copied example.'));
    }
    if (record.kind === 'source' && !supportedSource(record.url)) {
      issues.push(diagnostic(codes.sourceUrlUnsupported, `${record.id}.url`, 'Use an allowlisted HTTPS source without credentials or a custom port.'));
    }
    if (license.url && !supportedSource(license.url)) {
      issues.push(diagnostic(codes.sourceUrlUnsupported, `${record.id}.license.url`, 'The license URL must be on an approved HTTPS origin.'));
    }
    if ((license.mode === 'copied' && (!license.verified || !license.url))
        || (record.kind === 'language-example' && (license.mode === 'link-only' || !license.verified))) {
      issues.push(diagnostic(codes.assetLicenseIncomplete, `${record.id}.license`, 'Examples need verified reuse rights. Copied assets also need a license URL.'));
    }
  }
  return issues;
}

export function projectionDiagnostics(pack: ContentPack) {
  const issues: ContentDiagnostic[] = [];
  const orphan = (path: string, message: string) => issues.push(diagnostic(codes.projectionOrphan, path, message));
  const nodes = new Map(pack.components.map((node) => [node.id, node]));
  const edges = new Map(pack.relationships.map((edge) => [edge.id, edge]));
  const events = new Map(pack.traceEvents.map((event) => [event.id, event]));
  const used = new Set<string>();
  const predicates = new Map<string, Map<string, string>[]>();
  const subjects = new Map(pack.claims.map((claim) => [claim.id, claim.subjectId]));
  for (const [point, [claim, component]] of Object.entries(teachingLinks)) {
    if (subjects.get(claim) !== component || !pack.traceEvents.some((event) => event.componentId === component)) {
      orphan(`simulation.${point}`, 'Link the modeled value to its reviewed claim and an active participant.');
    }
  }
  if (pack.learningSteps.find((s) => s.id === pack.pack.entryLearningStepId)?.componentIds[0] !== teachingLinks.call[1]) {
    orphan('simulation.call', 'Start the lesson at the application-facing API.');
  }
  if (pack.languageExamples.length !== 5 || new Set(pack.languageExamples.map((e) => e.language)).size !== 5) {
    orphan('languageExamples', 'Require one example per language family.');
  }
  if (pack.workflows.length !== 1) orphan('workflows', 'This scenario requires one entry workflow.');
  if (pack.learningSteps.length !== 4 || new Set(pack.learningSteps.map((s) => s.check.outcome)).size !== 4) {
    orphan('learningSteps', 'Require all four distinct assessed outcomes.');
  }
  for (const step of pack.learningSteps) {
    if (new Set(step.check.choices).size !== step.check.choices.length
      || !step.componentIds.includes(events.get(step.eventId)?.componentId ?? '')
      || !step.componentIds.includes(subjects.get(step.check.claimId) ?? '')) {
      orphan(step.id, 'Use distinct answers and link the explanation and trace to this lesson.');
    }
    const parents = pack.learningSteps.filter((s) => s.nextStepIds.includes(step.id));
    if (parents.length !== Number(step.id !== pack.pack.entryLearningStepId)
      || step.nextStepIds.length > 1 || parents.some((s) => s.order >= step.order)) {
      orphan(step.id, 'The lesson sequence must be a single ordered path.');
    }
  }

  for (const edge of pack.relationships) {
    const from = nodes.get(edge.fromId);
    const to = nodes.get(edge.toId);
    if (!edge.claimIds.some((id) => [edge.fromId, edge.toId].includes(subjects.get(id) ?? ''))) {
      orphan(edge.id, 'A directed link needs an explanatory claim for one of its endpoints.');
    }
    if (edge.projections.some((view) => !from?.projections.includes(view) || !to?.projections.includes(view))) {
      orphan(`${edge.id}.projections`, 'Both endpoints must appear in every declared view.');
    }
    for (const endpoint of [from,to]) {
      const families = endpoint?.applicability.windowsFamilies;
      if (!families) continue;
      if (!coversFamilies(families, edge.applicability.windowsFamilies)) {
        orphan(`${edge.id}.applicability`, 'Both endpoints must cover every declared Windows family for the relationship.');
      }
    }
    if (!conditionPattern.test(edge.condition)) {
      issues.push(diagnostic(codes.conditionInvalid, `${edge.id}.condition`, 'Use deterministic key=value expressions.'));
      continue;
    }
    const terms = new Map<string, string>();
    for (const term of edge.condition.split('&')) {
      const [key = '', value = ''] = term.split('=');
      if (terms.has(key)) issues.push(diagnostic(codes.conditionOverlap, `${edge.id}.condition`, 'A condition key can appear only once.'));
      terms.set(key, value);
    }
    const key = [edge.fromId, edge.toId, edge.relationshipType].join('/');
    const others = predicates.get(key) ?? [];
    if (others.some((other) => [...terms].every(([k, v]) => !other.has(k) || other.get(k) === v))) {
      issues.push(diagnostic(codes.conditionOverlap, `${edge.id}.condition`, 'Another rule for the same directed relationship matches these conditions.'));
    }
    predicates.set(key, [...others, terms]);
  }
  for (const workflow of pack.workflows) {
    const ids = workflow.eventIds;
    if (ids[0] !== workflow.rootEventId || new Set(ids).size !== ids.length) {
      orphan(`${workflow.id}.eventIds`, 'Start at the root and list each event exactly once.');
    }
    const exclusions = new Set(workflow.exclusions.map(({ id }) => id));
    if (exclusions.size !== workflow.exclusions.length || requiredExclusions.some((name) => !exclusions.has(`exclusion.${name}`))) {
      orphan(`${workflow.id}.exclusions`, 'Keep all eight file-open exclusions and use unique IDs.');
    }
    ids.forEach((id, index) => {
      const event = events.get(id);
      const next = events.get(ids[index + 1] ?? '');
      if (!event) return;
      used.add(id);
      const edge = edges.get(event.relationshipId ?? '');
      const views = ['trace', 'layer', 'graph'] as const;
      if (!views.every((view) => nodes.get(event.componentId)?.projections.includes(view))) {
        orphan(id, 'Make each trace component available in the layer, graph and trace views.');
      }
      if (next) {
        if (event.nextEventIds.length !== 1 || event.nextEventIds[0] !== next.id || next.order <= event.order) {
          orphan(`${id}.nextEventIds`, 'The ordered walkthrough and its next event disagree.');
        }
        if (!edge || !views.every((view) => edge.projections.includes(view)) || edge.fromId !== event.componentId || edge.toId !== next.componentId) {
          orphan(`${id}.relationshipId`, 'Specify the directed trace relationship to the next component.');
        }
      } else if (event.nextEventIds.length || event.relationshipId) {
        orphan(`${id}.nextEventIds`, 'The terminal event must end the walkthrough.');
      }
    });
  }
  for (const event of pack.traceEvents) if (!used.has(event.id)) orphan(event.id, 'Event does not belong to a workflow.');
  for (const node of pack.components) {
    if (!pack.claims.some((claim) => claim.subjectId === node.id)) orphan(node.id, 'Cite a claim for the component.');
    if (node.projections.length === 0 || (node.projections.includes('trace') && !pack.traceEvents.some((event) => event.componentId === node.id))) {
      orphan(`${node.id}.projections`, 'Component is missing a required projection.');
    }
  }
  for (const edge of pack.relationships) {
    if (edge.projections.includes('trace') && !pack.traceEvents.some((event) => event.relationshipId === edge.id)) {
      orphan(`${edge.id}.projections`, 'Trace relationship is unused.');
    }
  }
  return issues;
}
