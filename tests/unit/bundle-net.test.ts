/**
 * Contrôle après regroupement (`scripts/bundle-net.mjs`, coordination ; revues Q23-3, Q23B-1 à Q23B-3 du pré-câblage
 * Q-23) : sur des métadonnées d'esbuild témoins, un paquet regroupé hors des composants distribués, sans licence
 * permissive, hors de sa portée ou hors des dépendances de sa couche est refusé ; les paquets acceptés alimentent l'avis.
 */
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { createBundleNet } from '../../scripts/bundle-net.mjs';

const NM = resolve('node_modules');
const entry = (name: string, license = 'MIT') => [resolve(NM, name), { name, version: '1.0.0', license, dir: resolve(NM, name) }] as const;
const shipped = new Map([entry('zod'), entry('react'), entry('imapflow'), entry('lucide-react', 'ISC'), entry('copyleft', 'GPL-3.0')]);
const identity = (p: string) => p;

function run(inputs: Record<string, string[]>): { problems: string[]; bundled: string[] } {
  const net = createBundleNet(shipped, { srcRoot: resolve('src'), realpath: identity });
  const metafile = { inputs: Object.fromEntries(Object.entries(inputs).map(([k, imps]) => [k, { imports: imps.map((path) => ({ path, kind: 'import-statement' })) }])) };
  net.checkMetafile(metafile);
  return { problems: [...net.problems] as string[], bundled: [...net.bundled.values()].map((e: { name: string }) => e.name).sort() };
}

describe('contrôle après regroupement', () => {
  it('imports permis : aucun écart, paquets regroupés retenus pour l’avis', () => {
    const r = run({
      'src/backend/modules/connectors/mail-wire.ts': ['node_modules/imapflow/lib/imap-flow.js', 'node_modules/zod/index.js'],
      'src/renderer/components/icons.tsx': ['node_modules/lucide-react/dist/esm/lucide-react.js'],
      'node_modules/imapflow/lib/imap-flow.js': [],
    });
    expect(r.problems).toEqual([]);
    expect(r.bundled).toEqual(['imapflow', 'lucide-react', 'zod']);
  });

  it.each([
    ['paquet hors des composants distribués', { 'src/main/main.ts': ['node_modules/semver/index.js'] }, /hors des composants distribués.*semver/],
    ['licence non permissive', { 'node_modules/react/index.js': ['node_modules/copyleft/index.js'] }, /sans licence permissive : copyleft/],
    ['bibliothèque hors de sa portée', { 'src/backend/modules/meetings/service.ts': ['node_modules/imapflow/lib/imap-flow.js'] }, /« imapflow » n'est permis que dans backend\/modules\/connectors\//],
    ['icônes hors de icons.tsx', { 'src/renderer/main.tsx': ['node_modules/lucide-react/dist/esm/lucide-react.js'] }, /« lucide-react » n'est permis que dans renderer\/components\/icons\.tsx/],
    ['paquet distribué hors de la couche', { 'src/main/main.ts': ['node_modules/react/index.js'] }, /paquet « react » non autorisé dans la couche « main »/],
  ])('%s : refusé', (_label, inputs, message) => {
    const r = run(inputs as Record<string, string[]>);
    expect(r.problems.join('\n')).toMatch(message);
  });
});
