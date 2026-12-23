export const diagnosticCodes = {
  schemaInvalid: 'CONTENT_SCHEMA_INVALID',
  idMissing: 'CONTENT_ID_MISSING',
  idInvalid: 'CONTENT_ID_INVALID',
  idDuplicate: 'CONTENT_ID_DUPLICATE',
  referenceBroken: 'CONTENT_REFERENCE_BROKEN',
  workflowCycle: 'CONTENT_WORKFLOW_CYCLE',
  learningUnreachable: 'CONTENT_LEARNING_UNREACHABLE',
  aliasDuplicate: 'CONTENT_ALIAS_DUPLICATE',
  conditionInvalid: 'CONTENT_CONDITION_INVALID',
  conditionOverlap: 'CONTENT_CONDITION_OVERLAP',
  projectionOrphan: 'CONTENT_PROJECTION_ORPHAN',
  sourceLocatorMissing: 'CONTENT_SOURCE_LOCATOR_MISSING',
  sourceReviewDue: 'CONTENT_SOURCE_REVIEW_DUE',
  trustFieldMissing: 'CONTENT_TRUST_FIELD_MISSING',
  sourceUrlUnsupported: 'CONTENT_SOURCE_URL_UNSUPPORTED',
  assetLicenseIncomplete: 'CONTENT_ASSET_LICENSE_INCOMPLETE',
  recordIneligible: 'CONTENT_RECORD_INELIGIBLE',
} as const;

export type DiagnosticCode = (typeof diagnosticCodes)[keyof typeof diagnosticCodes];

export interface ContentDiagnostic {
  diagnosticType: 'Diagnostic@1';
  code: DiagnosticCode;
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export function diagnostic(code: DiagnosticCode, path: string, message: string, severity: 'error' | 'warning' = 'error'): ContentDiagnostic {
  return { diagnosticType: 'Diagnostic@1', code, severity, path, message };
}
