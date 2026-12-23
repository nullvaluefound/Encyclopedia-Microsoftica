import { preview } from 'vite';
import type { FullConfig } from '@playwright/test';

// Owning the preview directly avoids leaving child shells behind on Windows.
export default async function setup(config: FullConfig) {
  const url = new URL(config.projects[0].use.baseURL ?? '');
  const instance = await preview({ preview: { host: url.hostname, port: Number(url.port), strictPort: true } });
  return async () => { await instance.close(); };
}
