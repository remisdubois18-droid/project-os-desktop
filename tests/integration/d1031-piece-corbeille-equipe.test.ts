/** D-1031 dans un projet partagé : une pièce retirée part chez tous ; elle se restaure sur l'ordinateur où elle a été retirée, et revient chez tous. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, env, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

it('retirée, restaurée, puis effacée pour de bon par une autre personne que celle qui l’a jointe', async () => {
  const { bo, projet, fiche } = await projetPartage();
  const chemin = join(env.root, 'zorglub.pdf');
  writeFileSync(chemin, 'plan de la salle');
  const { files } = await bo.call('cardfile.add', { itemId: fiche, sourcePath: chemin });
  await tour(bo, ana);
  const pieces = async (o: typeof bo) => (await o.call('cardfile.list', { itemId: fiche })).files.map((f) => [f.fileName, f.state]);
  expect(await pieces(ana)).toEqual([['zorglub.pdf', 'available']]);

  await ana.call('cardfile.remove', { id: files[0]!.id });
  await tour(ana, bo);
  expect(await pieces(bo)).toEqual([]);
  expect(await bo.call('trash.list', { projectId: projet })).toEqual([]);
  expect(await ana.call('trash.list', { projectId: projet })).toMatchObject([{ kind: 'file', title: 'zorglub.pdf' }]);

  await ana.call('trash.restore', { kind: 'file', id: files[0]!.id });
  await tour(ana, bo);
  expect(await pieces(bo)).toEqual([['zorglub.pdf', 'available']]);

  const [again] = (await ana.call('cardfile.list', { itemId: fiche })).files;
  await ana.call('cardfile.remove', { id: again!.id });
  await ana.call('trash.empty', { projectId: projet });
  await tour(ana, bo);
  await tour(bo, ana);
  for (const o of [ana, bo]) expect(await pieces(o)).toEqual([]);
  // La pièce n'était que dans cette corbeille : le Journal de l'équipe reste entier, et rien n'est refusé aux autres.
  expect(await ana.call('trash.list', { projectId: projet })).toEqual([]);
  expect(ana.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE instr(COALESCE(data, ''), 'purged') > 0")!.n).toBe(0);
});
