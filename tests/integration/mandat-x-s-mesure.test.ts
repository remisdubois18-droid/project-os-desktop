/**
 * Mandat D-288, tranche X-S — mesure de la famille « Documents » de la recherche globale, à la manière de T10 (étape 12 de la fiche
 * `docs/chantiers/T10-RECHERCHE-GLOBALE.md` : médiane de trois passes, `search.run` complet filtre compris). Hors preuve : écrit ses
 * chiffres dans le fichier `T10_MESURE` et n'asserte aucune durée (un essai de temps est instable), seulement que le monde mesuré
 * trouve ce qu'il doit trouver. Lancer :
 * `T10_MESURE=<fichier> npx vitest run tests/integration/mandat-x-s-mesure.test.ts`.
 *
 * Monde : 20 projets × 20 documents × 5 versions d'environ 30 000 signes (2 000 versions, environ 60 millions de signes), sans carte
 * ni commentaire en plus (le coût mesuré est celui des versions). Deux espaces : versions toutes différentes (cas courant : chaque
 * version change le texte) et versions identiques à la précédente (fichier redéposé sans changement de texte).
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { SEARCH_KINDS } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});

const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });

const PROJECTS = 20;
const DOCS_PER_PROJECT = 20;
const VERSIONS = 5;
const TEXT_SIZE = 30_000;

/** Texte d'environ 30 000 signes, propre au document ; « courant » partout, « zébulon » dans un document sur 97 seulement. */
function baseText(doc: number): string {
  const parts: string[] = [];
  let n = 0;
  let size = 0;
  while (size < TEXT_SIZE) {
    const line = `Article ${n} du document ${doc} : le titulaire exécute la prestation selon le cahier des clauses techniques, texte courant numéro ${n}. `;
    parts.push(line);
    size += line.length;
    n += 1;
  }
  if (doc % 97 === 0) parts.splice(Math.floor(parts.length / 2), 0, 'Clause zébulon rare. ');
  return parts.join('');
}

async function espace(identical: boolean): Promise<BackendApp> {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const db = app.requireSession().db;
  const now = '2026-01-01T00:00:00.000Z';
  let doc = 0;
  for (let p = 0; p < PROJECTS; p += 1) {
    const project = await app.call('projects.create', { name: `Projet ${p}`, methodKey: 'builtin.simple' });
    db.transaction(() => {
      for (let d = 0; d < DOCS_PER_PROJECT; d += 1, doc += 1) {
        const id = randomUUID();
        db.run(
          'INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)',
          id, project.id, 'document', `DOC-${d + 1}`, d + 1, `Cahier ${p}-${d}`, '{}', '{"kind":"manual"}', now, 'x', now, 'x',
        );
        db.run('INSERT INTO document_details (document_id, project_id, template_id, working_path, created_at, created_by) VALUES (?, ?, NULL, ?, ?, ?)', id, project.id, `m/${doc}.docx`, now, 'x');
        const base = baseText(doc);
        for (let v = 1; v <= VERSIONS; v += 1) {
          // Versions différentes : une phrase propre à la version, en tête ; identiques : le même texte que la version précédente.
          const text = identical ? base : `Révision ${v} du document ${doc}. ${base}`;
          db.run(
            "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES (?, ?, ?, 'imported', 'x.docx', ?, 1, 'x', ?, ?, 'x', ?)",
            randomUUID(), id, v, `m/${doc}-${v}.docx`, text, now, project.id,
          );
        }
      }
    });
  }
  return app;
}

const median = async (f: () => Promise<unknown>): Promise<number> => {
  const t: number[] = [];
  for (let i = 0; i < 3; i += 1) {
    const s = performance.now();
    await f();
    t.push(performance.now() - s);
  }
  return t.sort((a, b) => a - b)[1]!;
};

describe.skipIf(!process.env.T10_MESURE)('X-S — mesure (hors preuve : écrit ses chiffres, n’asserte aucune durée)', () => {
  it('2 000 versions d’environ 30 000 signes : mot courant, mot rare, mot absent, avec et sans la famille « Documents »', async () => {
    const out: Record<string, number | string> = {
      machine: process.env.T10_MACHINE ?? 'non nommée',
      projets: PROJECTS,
      documents: PROJECTS * DOCS_PER_PROJECT,
      versions: PROJECTS * DOCS_PER_PROJECT * VERSIONS,
      'signes par version (environ)': TEXT_SIZE,
    };
    const words: [string, string][] = [['mot courant', 'courant'], ['mot rare', 'zébulon'], ['mot absent', 'absentqwerty']];
    const without = SEARCH_KINDS.filter((k) => k !== 'document');
    for (const [world, identical] of [['versions différentes', false], ['versions identiques', true]] as const) {
      const app = await espace(identical);
      for (const [wname, q] of words) {
        out[`${world} · ${wname} · sans documents (ms)`] = Math.round(await median(() => run(app, q, { kinds: without })));
        out[`${world} · ${wname} · avec documents (ms)`] = Math.round(await median(() => run(app, q)));
        out[`${world} · ${wname} · total`] = (await run(app, q)).total;
      }
      // Garde-fous du monde mesuré (QA-N06) : le mot courant est trouvé, le mot absent ne l'est pas ; aucune durée n'est jugée.
      expect(out[`${world} · mot courant · total`]).toBeGreaterThan(0);
      expect(out[`${world} · mot rare · total`]).toBeGreaterThan(0);
      expect(out[`${world} · mot absent · total`]).toBe(0);
      out[`${world} · mémoire tas (Mo)`] = Math.round(process.memoryUsage().heapUsed / 1e6);
    }
    writeFileSync(process.env.T10_MESURE!, JSON.stringify(out, null, 2));
  }, 900_000);
});
