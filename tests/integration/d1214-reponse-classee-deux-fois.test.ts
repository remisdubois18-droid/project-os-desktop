/** D-1214 : la même réponse de formulaire classée par deux personnes avant d'échanger se dit, et ses deux fiches se fusionnent. */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { itemSlots, starterForm } from '../../src/core/forms';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { pageResponse } from '../helpers/reponse-recue';

equipeAssemblee();

async function formulaire(projectId: string) {
  const dir = mkdtempSync(join(tmpdir(), 'd1214-'));
  const { method } = await ana.app.call('projects.get', { id: projectId });
  const definition = starterForm({ kind: 'item', typeKey: 'action' }, itemSlots(method.definition.objectTypes.find((t) => t.key === 'action')!));
  const form = await ana.app.call('form.save', { projectId, definition });
  const { path } = await ana.app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(dir, 'f') });
  const filePath = join(dir, 'r.posreponse');
  writeFileSync(filePath, pageResponse(readFileSync(path, 'utf8'), 'Camille', { [definition.questionnaire.questions[0]!.field.key]: 'Changer le lecteur' }));
  const lit = (o: Ordinateur) => o.app.call('form.readResponse', { projectId, filePath });
  const classe = async (o: Ordinateur, again?: true) => {
    const p = await lit(o);
    return o.app.call('form.acceptResponse', { formId: form.id, filePath, digest: p.digest, title: p.title, fields: p.fields, ...(again && { again }) });
  };
  const doubles = async (o: Ordinateur) => (await o.app.call('form.list', { projectId }))[0]!.twins.map((g) => g.map((a) => [a.id, a.by]));
  return { lit, classe, doubles };
}

it('chacun voit les deux fiches et qui les a classées ; la fusion fait disparaître l’avis', async () => {
  const { bo, projet } = await projetPartage();
  const { lit, classe, doubles } = await formulaire(projet);
  await tour(ana, bo);
  const [a, b] = [await classe(ana), await classe(bo)];
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) expect(await doubles(o)).toEqual([[[a.id, 'Ana'], [b.id, 'Bo']]]);
  // Bo apprend que son numéro a changé, et pourquoi il y a deux fiches.
  const avis = (await bo.app.call('team.review', {})).entries.filter((e) => e.itemId === b.id).map((e) => e.message);
  expect(avis).toEqual([expect.stringMatching(/La même réponse de formulaire a aussi été classée par Ana, en A-\d+ : fusionnez les deux fiches depuis « Formulaires »\.$/)]);
  expect((await ana.app.call('team.review', {})).entries).toEqual([]);
  // Une des deux à la corbeille, comme le fait la fusion.
  const { rev } = await ana.app.call('items.get', { id: b.id });
  await ana.app.call('items.delete', { id: b.id, rev });
  await tour(ana, bo);
  for (const o of [ana, bo]) expect(await doubles(o)).toEqual([]);
  expect((await lit(bo)).already).toMatchObject({ id: a.id, by: 'Ana' });
}, 120_000);

it('la réponse déjà classée dit par qui et en quelle fiche ; la classer encore en le sachant ne se signale pas', async () => {
  const { bo, projet } = await projetPartage();
  const { lit, classe, doubles } = await formulaire(projet);
  expect(await lit(ana)).toMatchObject({ alreadyAt: null, already: null });
  const a = await classe(ana);
  await tour(ana, bo);
  expect((await lit(bo)).already).toEqual({ id: a.id, ref: a.ref, title: 'Changer le lecteur', by: 'Ana' });
  await expect(classe(bo)).rejects.toMatchObject({ code: 'CONFLICT' });
  const b = await classe(bo, true);
  await tour(bo, ana);
  for (const o of [ana, bo]) {
    expect(await doubles(o)).toEqual([]);
    expect((await lit(o)).already?.id).toBe(b.id);
  }
}, 120_000);
