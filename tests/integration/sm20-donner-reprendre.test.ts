/**
 * SM-20 (4) — donner puis reprendre un projet dont `items.method_element` porte une réunion attendue (UC-42). Postes simulés, jamais deux PC.
 * Modèle : `sm17-donner-reprendre`. Aucune migration dans ce lot : la colonne est celle de `core.0016`.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { setForgeSigner } from './f1a-montage';
import { call, signKit, takeFile, type SignKit } from './f1b-montage';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function methode(key: string): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', obligation: 'required' }];
  return d as MethodDefinition;
}

describe('SM-20 (4) — donner puis reprendre un projet dont une réunion attendue est tenue', () => {
  let kit: SignKit;
  beforeAll(async () => {
    kit = await signKit();
    await call(kit.paul.app, 'projectfile.createSigner', {});
    setForgeSigner(kit.paul.vault.inner);
  }, 240_000);
  afterAll(() => kit?.env.cleanup());

  it('le fichier est accepté ; `method_element` est gardé ; la même réunion est tenue chez la personne qui reprend ; elle peut finir l’étape', async () => {
    const def = methode('user.sm20_donne');
    await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const id = (await call(kit.paul.app, 'projects.create', { name: 'Projet à réunions', code: 'SM20', methodKey: def.key })).id as string;
    const r = await call(kit.paul.app, 'items.create', { projectId: id, typeKey: 'reunion', title: 'Lancement', fields: { date_reunion: '2026-11-20' }, methodElement: 'reu_lancement' });
    await call(kit.paul.app, 'items.transition', { id: r.id, rev: r.rev, to: 'tenue' });
    const vue = async (app: typeof kit.paul.app) => (await call(app, 'phases.overview', { projectId: id })) as Json;
    const detail = (o: Json) => o.checks.find((c: Json) => c.message === 'Réunions obligatoires tenues');
    const chezPaul = await vue(kit.paul.app);
    expect(detail(chezPaul)).toMatchObject({ ok: true, detail: '1 sur 1 tenue.' });

    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);

    const lignes = kit.marie.app.requireSession().db.all<Json>('SELECT title, method_element FROM items WHERE project_id = ?', id);
    expect(lignes).toEqual([{ title: 'Lancement', method_element: 'reu_lancement' }]);
    expect(detail(await vue(kit.marie.app))).toEqual(detail(chezPaul));
    const rev = (await call(kit.marie.app, 'projects.get', { id })).project.rev;
    const fin = await call(kit.marie.app, 'phases.decide', { projectId: id, rev, phaseKey: 'cadrage', kind: 'approved' });
    expect(fin.current).toBe('realisation');
  }, 180_000);
});
