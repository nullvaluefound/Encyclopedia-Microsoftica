import { z } from '../validation.ts';

export const canonicalIdPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/;
export const sha256Pattern = /^sha256:[a-f0-9]{64}$/;

export const CanonicalIdSchema = z.string().max(120).regex(canonicalIdPattern);
export const VersionSchema = z.string().max(32).regex(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/);
export const FilterValueSchema = z.string().trim().min(1).max(120);
// Local atlas records have references and structural checks. Publication
// eligibility for an independently maintained pack still requires its own review.
export const ReviewStateSchema = z.enum(['draft', 'source-linked', 'verified', 'qualified-stale', 'withheld', 'superseded']);
export const EpistemicLabelSchema = z.enum(['documented', 'inferred', 'pedagogical']);
export const ConfidenceSchema = z.strictObject({
  level: z.enum(['high', 'medium', 'low']),
  rationale: z.string().trim().min(12),
});
export const ApplicabilitySchema = z.strictObject({
  windowsFamilies: z.array(FilterValueSchema).min(1),
  scenario: z.string().trim().min(1),
  conditions: z.array(z.string().trim().min(1)),
  exclusions: z.array(z.string().trim().min(1)),
});
export const LicenseSchema = z.strictObject({
  mode: z.enum(['link-only', 'original', 'copied']),
  name: z.string().trim().min(1),
  url: z.string().trim().min(1).optional(),
  verified: z.boolean(),
  usageNote: z.string().trim().min(1),
});

const CanonicalRecordSchema = z.strictObject({
  id: CanonicalIdSchema,
  order: z.number().int().nonnegative(),
  aliases: z.array(z.string().trim().min(1)),
  reviewState: ReviewStateSchema,
});

const TrustEnvelopeSchema = z.strictObject({
  sourceIds: z.array(CanonicalIdSchema).min(1),
  epistemicLabel: EpistemicLabelSchema,
  confidence: ConfidenceSchema,
  applicability: ApplicabilitySchema,
});

export const SourceSchema = CanonicalRecordSchema.extend({
  kind: z.literal('source'),
  publisher: z.string().trim().min(1),
  title: z.string().trim().min(1),
  url: z.string().trim().min(1),
  locator: z.string().trim().min(1),
  accessedAt: z.string().date(),
  reviewedAt: z.string().date(),
  updatedAt: z.string().date().optional(),
  upstreamVersion: z.string().trim().min(1).optional(),
  upstreamAsset: z.string().trim().min(1).optional(),
  evidenceRole: z.enum(['primary-contract', 'architecture-path', 'driver-model', 'license']),
  applicability: ApplicabilitySchema,
  license: LicenseSchema,
  usageNote: z.string().trim().min(1),
});

export const ClaimSchema = CanonicalRecordSchema.extend({
  kind: z.literal('claim'),
  subjectId: CanonicalIdSchema,
  statement: z.string().trim().min(20),
}).merge(TrustEnvelopeSchema);

export const ComponentSchema = CanonicalRecordSchema.extend({
  kind: z.literal('component'),
  shortTitle: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1),
  componentType: z.enum(['application', 'api', 'library', 'boundary', 'kernel-service', 'request', 'driver', 'device-stack', 'result', 'service', 'runtime', 'resource', 'hardware', 'protocol', 'framework', 'format', 'subsystem', 'firmware', 'object', 'architecture', 'provider', 'interface']),
  layer: z.enum(['user-mode', 'native-api', 'trust-boundary', 'kernel-services', 'io-stack', 'completion', 'hardware', 'platform', 'services', 'infrastructure']),
  responsibility: z.string().trim().min(20),
  projections: z.array(z.enum(['layer', 'graph', 'trace'])),
}).merge(TrustEnvelopeSchema);

export const RelationshipSchema = CanonicalRecordSchema.extend({
  kind: z.literal('relationship'),
  claimIds: z.array(CanonicalIdSchema).min(1),
  fromId: CanonicalIdSchema,
  toId: CanonicalIdSchema,
  relationshipType: z.enum(['calls', 'crosses', 'delegates', 'checks', 'creates', 'dispatches', 'passes-to', 'completes', 'returns-to', 'uses', 'hosts', 'represents', 'relates', 'manages', 'describes', 'provides', 'schedules', 'queries', 'translates', 'reads', 'signals', 'selects', 'supports', 'contains']),
  label: z.string().trim().min(3),
  condition: FilterValueSchema,
  projections: z.array(z.enum(['layer', 'graph', 'trace'])).min(1),
}).merge(TrustEnvelopeSchema);

export const WorkflowSchema = CanonicalRecordSchema.extend({
  kind: z.literal('workflow'),
  title: z.string().trim().min(1),
  rootEventId: CanonicalIdSchema,
  eventIds: z.array(CanonicalIdSchema).min(1),
  exclusions: z.array(z.strictObject({ id: CanonicalIdSchema, label: z.string().trim().min(1), rationale: z.string().trim().min(12) })).min(1),
}).merge(TrustEnvelopeSchema);

export const TraceEventSchema = CanonicalRecordSchema.extend({
  kind: z.literal('trace-event'),
  title: z.string().trim().min(1),
  componentId: CanonicalIdSchema,
  relationshipId: CanonicalIdSchema.optional(),
  nextEventIds: z.array(CanonicalIdSchema),
  summary: z.string().trim().min(20),
}).merge(TrustEnvelopeSchema);

export const LanguageExampleSchema = CanonicalRecordSchema.extend({
  kind: z.literal('language-example'),
  title: z.string().trim().min(1),
  subset: z.string().trim().min(20),
  language: z.enum(['c', 'csharp', 'rust', 'python', 'powershell']),
  file: z.string().trim().min(1),
  claimIds: z.array(CanonicalIdSchema).min(1),
  license: LicenseSchema,
}).merge(TrustEnvelopeSchema);

export const OutcomeSchema = z.enum(['sequence','boundary','responsibility','trust']);
export const LearningStepSchema = CanonicalRecordSchema.extend({
  kind: z.literal('learning-step'),
  goal: z.string().trim().min(20),
  instruction: z.string().trim().min(20),
  termId: CanonicalIdSchema,
  eventId: CanonicalIdSchema,
  check: z.strictObject({
    outcome: OutcomeSchema,
    prompt: z.string().trim().min(10),
    choices: z.array(z.string().trim().min(1)).length(3),
    answer: z.number().int().min(0).max(2),
    rationale: z.string().trim().min(20),
    claimId: CanonicalIdSchema,
  }),
  title: z.string().trim().min(1),
  componentIds: z.array(CanonicalIdSchema).min(1),
  nextStepIds: z.array(CanonicalIdSchema),
}).merge(TrustEnvelopeSchema);

export const GlossaryTermSchema = CanonicalRecordSchema.extend({
  kind: z.literal('glossary-term'),
  claimId: CanonicalIdSchema,
  term: z.string().trim().min(1),
  definition: z.string().trim().min(20),
}).merge(TrustEnvelopeSchema);

export const PackMetadataSchema = z.strictObject({
  schemaVersion: z.literal(1),
  packId: CanonicalIdSchema,
  version: VersionSchema,
  title: z.string().trim().min(1),
  appVersion: VersionSchema,
  scenario: z.strictObject({
    operation: z.literal('file.open'),
    access: z.literal('read'),
    disposition: z.literal('OPEN_EXISTING'),
    locality: z.literal('local'),
    completion: z.literal('synchronous'),
  }),
  entryWorkflowId: CanonicalIdSchema,
  entryLearningStepId: CanonicalIdSchema,
});

export const ContentPackSchema = z.strictObject({
  pack: PackMetadataSchema,
  sources: z.array(SourceSchema),
  claims: z.array(ClaimSchema),
  components: z.array(ComponentSchema),
  relationships: z.array(RelationshipSchema),
  workflows: z.array(WorkflowSchema),
  traceEvents: z.array(TraceEventSchema).max(500),
  languageExamples: z.array(LanguageExampleSchema),
  learningSteps: z.array(LearningStepSchema).max(500),
  glossaryTerms: z.array(GlossaryTermSchema),
});

export const SearchRecordSchema = z.strictObject({
  id: CanonicalIdSchema,
  kind: z.string(),
  order: z.number().int(),
  title: z.string(),
  aliases: z.array(z.string()),
  tokens: z.array(z.string()),
});

export const ContentManifestSchema = z.strictObject({
  manifestType: z.literal('ContentManifest@1'),
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime(),
  digest: z.string().regex(sha256Pattern),
  pack: PackMetadataSchema,
  records: ContentPackSchema.omit({ pack: true }),
  examples: z.record(CanonicalIdSchema, z.string().min(1)),
  searchIndex: z.array(SearchRecordSchema),
  reports: z.strictObject({
    validation: z.record(z.string(), z.unknown()),
    coverage: z.record(z.string(), z.unknown()),
  }),
});

export type ContentPack = z.infer<typeof ContentPackSchema>;
export type ContentManifest = z.infer<typeof ContentManifestSchema>;
export interface ContentReleaseIdentity {
  appVersion: string;
  packId: string;
  packVersion: string;
  schemaVersion: number;
  digest: string;
}
export type CanonicalRecord =
  | ContentPack['sources'][number]
  | ContentPack['claims'][number]
  | ContentPack['components'][number]
  | ContentPack['relationships'][number]
  | ContentPack['workflows'][number]
  | ContentPack['traceEvents'][number]
  | ContentPack['languageExamples'][number]
  | ContentPack['learningSteps'][number]
  | ContentPack['glossaryTerms'][number];
