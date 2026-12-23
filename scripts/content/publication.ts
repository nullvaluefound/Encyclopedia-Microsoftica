import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const snapshot = 'file-open.manifest.json';

function contains(parent: string, child: string): boolean {
  const subpath = relative(parent, child);
  return !isAbsolute(subpath) && subpath !== '..' && !subpath.startsWith(`..${sep}`);
}

async function safeDirectory(input: string, output: string, filenames: string[]) {
  const directory = resolve(output);
  const parent = dirname(directory);
  if (directory === parent || contains(directory, resolve(input)) || contains(resolve(input), directory))
    throw new Error('Choose separate content input and output directories.');
  await mkdir(parent, { recursive: true });
  const realParent = await realpath(parent);
  const realOutput = join(realParent, basename(directory));
  const realInput = await realpath(input);
  if (contains(realOutput, realInput) || contains(realInput, realOutput)) throw new Error('Input and output overlap.');
  await mkdir(realOutput, { recursive: true });
  if ((await lstat(realOutput)).isSymbolicLink()) throw new Error('The output must be a real directory.');
  const entries = await readdir(realOutput, { withFileTypes: true });
  if (entries.some((entry) => !entry.isFile() || !filenames.includes(entry.name))) {
    throw new Error('Output contains files outside this compiler’s inventory.');
  }
  return realOutput;
}

// Only the manifest is a release boundary. It carries all reports, examples and
// search records so a reader never needs multiple file reads to see a release.
export async function publishSnapshot(
  input: string, output: string, files: Record<string, string>, promote: typeof rename = rename,
  restore: typeof rename = rename,
): Promise<void> {
  const names = [...Object.keys(files).filter((name) => name !== snapshot), snapshot];
  const destination = await safeDirectory(input, output, names);
  const lock = `${destination}.publishing`;
  await mkdir(lock);
  let staging: string | undefined;
  const replaced: string[] = [];
  const previous = new Set<string>();
  const failed: unknown[] = [];
  try {
    staging = await mkdtemp(`${destination}.stage-`);
    for (const name of names) {
      const existing = join(destination, name);
      const data = await readFile(existing).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      if (data) {
        previous.add(name);
        await writeFile(join(staging, `${name}.previous`), data);
      }
      await writeFile(join(staging, name), files[name] as string, 'utf8');
    }
    for (const name of names) {
      await promote(join(staging, name), join(destination, name));
      replaced.push(name);
    }
  } catch (error) {
    if (staging) {
      for (const name of replaced.reverse()) {
        try {
          if (previous.has(name)) await restore(join(staging, `${name}.previous`), join(destination, name));
          else await unlink(join(destination, name));
        } catch (problem) {
          failed.push(problem);
        }
      }
      if (failed.length) throw new AggregateError([error, ...failed],
        `Rollback incomplete. Recover the remaining backups in ${staging}.`);
    }
    throw error;
  } finally {
    // The temporary folder only contains our own staged files. Cleanup trouble
    // must never turn a successful snapshot commit into a reported failure.
    if (staging && !failed.length) {
      for (const name of names) {
        await unlink(join(staging, name)).catch(() => undefined);
        await unlink(join(staging, `${name}.previous`)).catch(() => undefined);
      }
      await rmdir(staging).catch(() => console.warn('Content staging cleanup pending.'));
    }
    await rmdir(lock).catch(() => console.warn('Content publication lock cleanup pending.'));
  }
}
