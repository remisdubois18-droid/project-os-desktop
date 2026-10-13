import type { OneComponentManifest } from '../src/core/documents/one';
export function inspectOneComponent(directory: string, expectedManifestSha256?: string): Promise<{ manifest: OneComponentManifest; manifestSha256: string }>;
export function oneManifestPins(root?: string): Promise<Readonly<Record<string, string>>>;
