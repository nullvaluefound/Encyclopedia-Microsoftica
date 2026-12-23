import { resolve } from 'node:path';
import { compileContentPack, ContentCompilationError } from './compiler.ts';

const projectRoot = resolve(import.meta.dirname, '../..');
const inputDir = resolve(projectRoot, process.env.MICROSOFTICA_CONTENT_INPUT ?? 'content/packs/file-open');
const outputDir = resolve(projectRoot, process.env.MICROSOFTICA_CONTENT_OUTPUT ?? 'src/generated/content');
const generatedAt = process.env.MICROSOFTICA_GENERATED_AT;

try {
  const result = await compileContentPack({ inputDir, outputDir, ...(generatedAt ? { generatedAt } : {}) });
  for (const warning of result.diagnostics.filter(({ severity }) => severity === 'warning')) {
    console.warn(`${warning.code} ${warning.path} ${warning.message}`);
  }
  console.log(`${result.manifest.pack.packId}@${result.manifest.pack.version} ${result.manifest.digest}`);
} catch (error) {
  if (error instanceof ContentCompilationError) {
    for (const item of error.diagnostics) console.error(`${item.code} ${item.path} ${item.message}`);
  } else console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
