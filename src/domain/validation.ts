import { z } from 'zod';

// Use Zod's ordinary schema traversal in every environment. Its optional
// generated validator probes a capability the atlas explicitly forbids.
z.config({ jitless: true });
export { z };
