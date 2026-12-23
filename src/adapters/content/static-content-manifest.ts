import manifestData from '../../generated/content/file-open.manifest.json' with { type: 'json' };
import { examplesAgree } from '../../domain/simulation/recognizer.ts';
import { buildSearchIndex, stableSerialize, diagnosePack, ContentManifestSchema, type ContentManifest, type ContentReleaseIdentity } from '../../domain/content/index.ts';

export type StaticContentManifestResult =
  | { status: 'ready'; manifest: Readonly<ContentManifest> }
  | { status: 'unavailable'; reason: 'generated-manifest-invalid' };

function freezeTree<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

export function readStaticManifest(data: unknown): StaticContentManifestResult {
  const rejected = { status: 'unavailable', reason: 'generated-manifest-invalid' } as const;
  const parsed = ContentManifestSchema.safeParse(data);
  if (!parsed.success) return rejected;
  const manifest = parsed.data;
  const publication = { pack: manifest.pack, ...manifest.records };
  if (diagnosePack(publication).length
      || !examplesAgree(manifest.examples, manifest.records.languageExamples)
      || Object.values(manifest.reports).some((report) => report.digest !== manifest.digest
        || report.generatedAt !== manifest.generatedAt || report.packId !== manifest.pack.packId
        || report.packVersion !== manifest.pack.version || report.schemaVersion !== manifest.schemaVersion)
      || stableSerialize(buildSearchIndex(publication)) !== stableSerialize(manifest.searchIndex)) return rejected;
  return { status: 'ready', manifest: freezeTree(manifest) };
}

export const staticContentManifest = readStaticManifest(manifestData);

export const releaseIdentity: Readonly<ContentReleaseIdentity> = staticContentManifest.status === 'ready'
  ? Object.freeze({
      appVersion: staticContentManifest.manifest.pack.appVersion,
      packId: staticContentManifest.manifest.pack.packId,
      packVersion: staticContentManifest.manifest.pack.version,
      schemaVersion: staticContentManifest.manifest.schemaVersion,
      digest: staticContentManifest.manifest.digest,
    })
  : Object.freeze({
      appVersion: 'unavailable',
      packId: 'unavailable',
      packVersion: 'unavailable',
      schemaVersion: 1,
      digest: 'unavailable',
    });
