/**
 * Mesure de la recherche plein texte (audit FUN-09 / US-038, critère « un mot trouvé en moins de 300 ms sur 50 000 objets »).
 * Comme la mesure de T10, **aucune assertion sur une durée** (un essai de temps instable est un défaut présumé) : lancée avec
 * `RECHERCHE_MESURE=<fichier de sortie> npx vitest run tests/integration/recherche-plein-texte-mesure.test.ts`, elle écrit ses
 * chiffres dans ce fichier ; sans la variable, elle est passée. Le résultat (nombre de lignes) est, lui, vérifié.
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { SearchService } from '../../src/backend/modules/search/service';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const out = process.env.RECHERCHE_MESURE;

describe('recherche plein texte — mesure sur 50 000 objets', () => {
  it.skipIf(!out)('cartes, commentaires et versions : construction de l’index, puis requêtes avec et sans index', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Mesure' });
    const db = app.requireSession().db;
    const now = '2026-01-01T00:00:00.000Z';
    const PROJECTS = 20;
    const CARDS = 2000; // par projet : 40 000 cartes
    const COMMENTS = 500; // par projet : 10 000 commentaires
    let rare = 0;
    for (let p = 0; p < PROJECTS; p += 1) {
      const project = await app.call('projects.create', { name: `Projet ${p}`, methodKey: 'builtin.simple' });
      db.transaction(() => {
        const cards: string[] = [];
        for (let i = 0; i < CARDS; i += 1) {
          const id = randomUUID();
          cards.push(id);
          const description = i % 997 === 0 ? 'contient le mot zébulon, rare' : `Texte courant de la carte numéro ${i} : relance du prestataire, suivi du budget, planning des travaux.`;
          if (i % 997 === 0) rare += 1;
          db.run(
            'INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)',
            id, project.id, 'action', `A-${i + 1}`, i + 1, `Carte ${p}-${i}`, JSON.stringify({ description }), '{"kind":"manual"}', now, 'x', now, 'x',
          );
        }
        for (let c = 0; c < COMMENTS; c += 1) {
          db.run(
            'INSERT INTO card_comments (id, item_id, project_id, author_id, text, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            randomUUID(), cards[c * 4]!, project.id, 'x', `Commentaire ${c} : penser à relancer la commission de sécurité.`, now, 'x', now, 'x',
          );
        }
      });
    }
    const session = app.requireSession();
    const indexed = new SearchService(session);
    const direct = new SearchService(session, { index: false });
    const time = async (s: SearchService, query: string) => {
      const t0 = performance.now();
      const r = await s.run({ query, includeTrash: false });
      return { ms: Math.round(performance.now() - t0), rows: r.rows.length };
    };
    const lines: string[] = [`Objets : ${PROJECTS * (CARDS + COMMENTS)} (${PROJECTS * CARDS} cartes, ${PROJECTS * COMMENTS} commentaires)`];
    const build = await time(indexed, 'zébulon');
    lines.push(`Première recherche (construction de l'index comprise) : ${build.ms} ms`);
    expect(build.rows).toBe(rare);
    for (const q of ['zébulon', 'zebul', 'commission sécurité', 'carte 7-1', 'introuvable', 'de']) {
      const a = [await time(indexed, q), await time(indexed, q), await time(indexed, q)];
      const b = await time(direct, q);
      expect(a[0]!.rows).toBe(b.rows);
      lines.push(`« ${q} » : ${a[0]!.rows} lignes ; avec index ${a.map((x) => x.ms).join(' / ')} ms ; lecture directe ${b.ms} ms`);
    }
    writeFileSync(out!, `${lines.join('\n')}\n`);
  }, 600_000);
});
