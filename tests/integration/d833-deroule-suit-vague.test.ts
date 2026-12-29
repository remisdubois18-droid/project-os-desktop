/** D-833 : un déroulé suit sa vague de déploiement quand elle change de date, par l'API réelle. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { localDay, localInstant, localTime } from '../../src/core/reminders/personal';
import { withRecommendedRollout } from '../../src/core/rollout';
import { waveTypeOf } from '../../src/core/rollout/config';
import { testEnv, type TestEnv } from '../helpers/backend';
import { echanger, fermerPostes, memeEtat, modifier, postes, suivre, type Poste } from '../helpers/postes';

let env: TestEnv;
let app: BackendApp;
let def: MethodDefinition;
let projectId: string;
let vague: string;

const methode = (): MethodDefinition => ({ ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' });
const changer = async (fields: Record<string, string | null>, undo = false) => {
  const { rev } = await app.call('items.get', { id: vague });
  return app.call('items.update', { id: vague, rev, fields, ...(undo ? { undo: true } : {}) });
};
const creer = (title: string, jour: string, heure = '20:00', itemId: string | null = vague) =>
  app.call('runsheet.create', { projectId, title, startAt: localInstant(jour, heure)!, itemId, steps: [{ title: 'Couper', offsetMin: 0, durationMin: 10 }] });
const debut = async (id: string) => {
  const at = new Date((await app.call('runsheet.list', { projectId })).find((r) => r.id === id)!.startAt);
  return `${localDay(at)} ${localTime(at)}`;
};
const dits = async () => (await app.call('runsheet.takeMoved', {})).map((r) => r.title);

const TZ = process.env.TZ;
beforeEach(async () => {
  // Un lieu qui change d'heure : les essais tournent souvent en temps universel.
  process.env.TZ = 'Europe/Paris';
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Vagues' });
  def = methode();
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'test.vagues' })).id;
  vague = (await app.call('items.create', { projectId, typeKey: waveTypeOf(def)!, title: 'Vague 1', fields: { debut: '2031-03-10', fin: '2031-03-12' } })).id;
});
afterEach(() => {
  env.cleanup();
  fermerPostes();
  if (TZ === undefined) delete process.env.TZ;
  else process.env.TZ = TZ;
});

describe('la vague change de date', () => {
  it('le déroulé se décale d’autant de jours, à la même heure, même au changement d’heure ; dit une fois, écrit au Journal', async () => {
    const r = await creer('Bascule', '2031-03-11');
    // Du 10 mars au 7 avril : l'heure d'été est passée entre les deux.
    await changer({ debut: '2031-04-07', fin: '2031-04-09' });
    expect(await debut(r.id)).toBe('2031-04-08 20:00');
    expect((await app.call('runsheet.list', { projectId }))[0]!.startAt).toBe('2031-04-08T18:00:00.000Z');
    expect(await dits()).toEqual(['Bascule']);
    expect(await dits()).toEqual([]);
    const [ligne] = (await app.call('history.list', { projectId })).filter((e) => e.action === 'runsheet.moved');
    expect(ligne!.data).toMatchObject({ title: 'Bascule', from: '2031-03-10', to: '2031-04-07' });
  });

  it('début et fin changés l’un après l’autre, dans les deux ordres : un seul décalage', async () => {
    const r = await creer('Bascule', '2031-03-12');
    await changer({ debut: '2031-03-11' });
    await changer({ fin: '2031-03-13' });
    expect(await debut(r.id)).toBe('2031-03-13 20:00');
    await changer({ fin: '2031-03-20' });
    await changer({ debut: '2031-03-18' });
    expect(await debut(r.id)).toBe('2031-03-20 20:00');
  });

  it('« Annuler » ramène ce qui avait suivi, et rien d’autre', async () => {
    const r = await creer('Bascule', '2031-03-10');
    await changer({ debut: '2031-03-17', fin: '2031-03-19' });
    const pose = await creer('Posé ensuite', '2031-03-17');
    await changer({ debut: '2031-03-10', fin: '2031-03-12' }, true);
    expect(await debut(r.id)).toBe('2031-03-10 20:00');
    expect(await debut(pose.id)).toBe('2031-03-17 20:00');
    expect(await dits()).toEqual([]);
  });

  it('une annulation qui défait deux déplacements d’un coup ramène le déroulé', async () => {
    const r = await creer('Bascule', '2031-03-10');
    await changer({ fin: '2031-03-31' });
    await changer({ debut: '2031-03-12' });
    await changer({ debut: '2031-03-17' });
    await changer({ debut: '2031-03-10' }, true);
    expect(await debut(r.id)).toBe('2031-03-10 20:00');
  });

  it('un automatisme qui change encore la date : le déroulé finit au jour de la vague', async () => {
    const r = await creer('Bascule', '2031-03-10');
    const type = waveTypeOf(def)!;
    await app.call('flow.save', { projectId, name: 'Repousser', spec: { typeKey: type, when: { kind: 'field', field: 'debut' }, only: [], then: [{ kind: 'date', field: 'debut', days: 20 }] } });
    await changer({ debut: '2031-03-17', fin: '2031-03-19' });
    const jour = (await app.call('items.get', { id: vague })).fields.debut as string;
    expect(jour).not.toBe('2031-03-17');
    expect(await debut(r.id)).toBe(`${jour} 20:00`);
  });

  it('ne bougent pas : une répétition avant la vague, un déroulé lancé ou terminé, celui d’une autre fiche', async () => {
    const repetition = await creer('Répétition', '2031-03-03');
    const lance = await creer('Lancé', '2031-03-10');
    await app.call('runsheet.start', { id: lance.id });
    const seul = await creer('Sans lien', '2031-03-10', '20:00', null);
    await changer({ debut: '2031-03-17', fin: '2031-03-19' });
    expect([await debut(repetition.id), await debut(lance.id), await debut(seul.id)]).toEqual(['2031-03-03 20:00', '2031-03-10 20:00', '2031-03-10 20:00']);
    expect(await dits()).toEqual([]);
  });

  it('un titre changé, une date retirée puis remise ne déplacent rien', async () => {
    const r = await creer('Bascule', '2031-03-10');
    const { rev } = await app.call('items.get', { id: vague });
    await app.call('items.update', { id: vague, rev, title: 'Vague pilote' });
    await changer({ debut: null });
    await changer({ debut: '2031-05-05', fin: '2031-05-07' });
    expect(await debut(r.id)).toBe('2031-03-10 20:00');
  });

  it('sans date de début, la date de fin compte', async () => {
    await changer({ debut: null });
    const r = await creer('Bascule', '2031-03-12');
    await changer({ fin: '2031-03-14' });
    expect(await debut(r.id)).toBe('2031-03-14 20:00');
  });
});

it('en équipe : sans le droit sur le pilotage, le déroulé reste à sa date et la vague change quand même', async () => {
  const r = await creer('Bascule', '2031-03-10');
  const session = app.requireSession() as unknown as { teamRightsOf: unknown };
  const droits = (pilotage: string) => () => ({ owner: false, rights: { pilotage, taches: 'edit', risques: 'edit', decisions: 'edit', budget: 'edit', temps: 'edit', reunions: 'edit', documents: 'edit', autres: 'edit' } });
  session.teamRightsOf = droits('read');
  expect((await changer({ debut: '2031-03-17', fin: '2031-03-19' })).fields.debut).toBe('2031-03-17');
  expect(await debut(r.id)).toBe('2031-03-10 20:00');
  session.teamRightsOf = droits('edit');
  await changer({ debut: '2031-03-10' });
  await changer({ debut: '2031-03-12' });
  expect(await debut(r.id)).toBe('2031-03-12 20:00');
});

it('en équipe : déplacé une seule fois, et dit seulement là où la vague a été changée', async () => {
  const liste = await postes('Ana', 'Bo');
  const [ana, bo] = liste as [Poste, Poste];
  for (const p of liste) await p.app.call('methods.importDefinition', { definition: methode() });
  const projet = (await ana.app.call('projects.create', { name: 'Site', methodKey: 'test.vagues' })).id;
  const v = await ana.app.call('items.create', { projectId: projet, typeKey: waveTypeOf(def)!, title: 'Vague 1', fields: { debut: '2031-03-10', fin: '2031-03-12' } });
  await ana.app.call('runsheet.create', { projectId: projet, title: 'Bascule', startAt: localInstant('2031-03-11', '20:00')!, itemId: v.id });
  const scope = ana.changes.shareProject(projet);
  suivre([bo], scope);
  echanger(liste);
  await modifier(ana, v.id, { fields: { debut: '2031-03-17', fin: '2031-03-19' } });
  echanger(liste);
  memeEtat(liste, scope);
  for (const p of liste) expect((await p.app.call('runsheet.list', { projectId: projet })).map((r) => r.startAt)).toEqual([localInstant('2031-03-18', '20:00')]);
  expect(await bo.app.call('runsheet.takeMoved', {})).toEqual([]);
  expect(await ana.app.call('runsheet.takeMoved', {})).toHaveLength(1);
});
