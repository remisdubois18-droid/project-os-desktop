/**
 * T10a étape 4 : volume. Exactitude sur 5 000 cartes réparties sur 20 projets ; le nombre de lectures SQL ne dépend pas du nombre de
 * cartes d'un projet (une lecture par page de 1 000 lignes) ; le plafond de lignes brutes est dit. **Aucune assertion sur une durée**
 * (un essai de temps instable est un défaut présumé). La mesure (20 000 cartes, quatre tris, individuel et équipe) se lance avec
 * `T10_MESURE=<fichier de sortie> npx vitest run tests/integration/t10-recherche-echelle.test.ts` : elle écrit ses chiffres dans ce
 * fichier et n'asserte rien sur eux (le verdict est au journal de la fiche).
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { SEARCH_RAW_MAX } from '../../src/core/domain/search-rank';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });

/** Remplit un espace par SQL direct (aucun événement : seule la lecture compte ici) : `projects` projets, `perProject` cartes chacun. */
async function remplir(projects: number, perProject: number) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Volume' });
  const db = app.requireSession().db;
  const ids: string[] = [];
  const now = '2026-01-01T00:00:00.000Z';
  let rare = 0;
  for (let p = 0; p < projects; p += 1) {
    const project = await app.call('projects.create', { name: `Projet ${p}`, methodKey: 'builtin.simple' });
    ids.push(project.id);
    db.transaction(() => {
      for (let i = 0; i < perProject; i += 1) {
        const description = i % 97 === 0 ? 'contient zébulon rare' : `texte courant numéro ${i}`;
        if (i % 97 === 0) rare += 1;
        db.run(
          'INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)',
          randomUUID(), project.id, 'action', `A-${i + 1}`, i + 1, `Carte ${p}-${i}`, JSON.stringify({ description }), '{"kind":"manual"}', now, 'x', now, 'x',
        );
      }
    });
  }
  return { app, ids, rare };
}

describe('t10 — volume (exactitude, nombre de lectures, plafond)', () => {
  it('5 000 cartes sur 20 projets : résultat exact', async () => {
    const { app, rare } = await remplir(20, 250);
    expect((await run(app, 'zébulon', { kinds: ['card'] })).total).toBe(rare);
    expect((await run(app, 'zebulon', { kinds: ['card'] })).total).toBe(rare);
    const tous = await run(app, 'carte', { kinds: ['card'], limit: 100 });
    expect(tous).toMatchObject({ total: 5000, more: true, capped: false });
    expect(tous.hits).toHaveLength(100);
    expect((await run(app, 'carte 7-1', { kinds: ['card'] })).total).toBe(222); // « 7-1 » est aussi dans « 17-1… » : un morceau de mot suffit
    expect((await run(app, 'introuvable', { kinds: ['card'] })).total).toBe(0);
  }, 120_000);

  it('plafond de lignes brutes : atteint, il est dit', async () => {
    const { app } = await remplir(2, 2600);
    const r = await run(app, 'carte', { kinds: ['card'], limit: 100 });
    expect(r.total).toBe(SEARCH_RAW_MAX);
    expect(r.capped).toBe(true);
    expect(SEARCH_RAW_MAX).toBe(5000);
  }, 120_000);

  it('le nombre de lectures SQL ne dépend pas du nombre de cartes (une lecture par page de 1 000), index construit', async () => {
    const counts: number[] = [];
    for (const per of [20, 250]) {
      const { app } = await remplir(5, per);
      // Index plein texte (FUN-09) : construit à la première recherche de l'ouverture, par lots ; compté ensuite.
      await run(app, 'carte', { kinds: ['card'] });
      const db = app.requireSession().db;
      let n = 0;
      const all = db.all.bind(db);
      (db as { all: typeof db.all }).all = ((sql: string, ...params: unknown[]) => {
        n += 1;
        return all(sql, ...params);
      }) as typeof db.all;
      await run(app, 'carte', { kinds: ['card'] });
      counts.push(n);
      env.cleanup();
    }
    expect(counts[1]).toBe(counts[0]);
  }, 120_000);
});
