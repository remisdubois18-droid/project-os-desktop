/** « À vérifier » se relit après chaque changement : chercher les ajouts perdus part de la corbeille, jamais de toutes les lignes échangées. */
import { afterEach, expect, it } from 'vitest';
import { fermerPostes, partage } from '../helpers/postes';

afterEach(fermerPostes);

it('des milliers de commentaires, corbeille vide : la page se calcule sans les parcourir', async () => {
  const { postes: [a], projet, fiche } = await partage('Ana', 'Bao');
  const { s, app } = a!;
  s.tx(() => {
    for (let i = 0; i < 4_000; i++) s.db.run('INSERT INTO card_comments (id, item_id, project_id, author_id, text, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, fiche, projet, 'moi', 'Vu', s.now(), 'Ana', s.now(), 'Ana');
  });
  await app.call('team.review', {});
  const plan: string[] = [];
  const all = s.db.all.bind(s.db);
  const espion = ((sql: string, ...p: never[]) => {
    if (sql.includes('CROSS JOIN')) plan.push(...all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, ...p).map((r) => r.detail));
    return all(sql, ...p);
  }) as typeof s.db.all;
  s.db.all = espion;
  s.tx(() => s.db.run('UPDATE items SET title = ? WHERE id = ?', 'Encore', fiche));
  await app.call('team.review', {});
  expect(plan.length).toBeGreaterThan(0);
  // Seules les fiches se parcourent ; tout le reste se cherche par son index.
  expect(plan.filter((d) => d.startsWith('SCAN') && !/^SCAN i\b/.test(d))).toEqual([]);
});
