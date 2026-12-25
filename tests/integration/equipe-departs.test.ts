/** Quitter l'équipe, y revenir, et deux ordinateurs d'une même personne qui se sont retirés l'un l'autre. */
import { cpSync, renameSync, rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { admet, ana, dossier, equipeAssemblee, membre, Ordinateur, ordinateur, passage, projetPartage, renomme, soi, tour } from '../helpers/equipe-assemblee';
import { depose, dernier, donne, projetATrois, scelle, tours } from '../helpers/equipe-lots';

equipeAssemblee();

const enService = async (nom: string) => (await ana.equipe()).members.find((m) => m.name === nom);
const titres = async (o: Ordinateur, projet: string) => (await o.fiches(projet)).join(' / ');
/** Bo entre de nouveau, comme un ordinateur de plus. Rend ce qu'il voit du projet à chaque pas. */
async function revient(bo: Ordinateur, projet: string, entre: () => Promise<void> = async () => undefined, neuve = false): Promise<string[]> {
  const vus = [await titres(bo, projet)];
  const { code } = await ana.call('team.invite', { who: neuve ? { kind: 'new', name: 'Bo', personId: null, admin: false } : { kind: 'member', memberId: (await enService('Bo'))!.id } });
  await ana.echange();
  await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier });
  for (const o of [bo, ana, bo]) {
    await o.echange();
    vus.push(await titres(bo, projet));
  }
  await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
  for (const o of [ana, bo, bo, ana, bo, ana, bo, ana]) {
    await o.echange();
    if (o === bo) await entre();
    vus.push(await titres(bo, projet));
  }
  return vus;
}

/** Bo part pendant que le dossier partagé est absent : rien ne s'envoie. */
async function partHorsLigne(bo: Ordinateur): Promise<void> {
  renameSync(dossier, `${dossier}-absent`);
  await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
  await passage(bo);
  renameSync(`${dossier}-absent`, dossier);
}
const aVerifier = async (o: Ordinateur) => JSON.stringify((await o.call('team.review', {})).entries);

describe('départ volontaire', () => {
  it('part au premier échange, et les autres l’apprennent', async () => {
    const { bo } = await projetPartage();
    await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
    expect((await bo.call('team.exchange')).toSend).toBe(1);
    await tour(bo, ana);
    expect((await bo.call('team.exchange')).toSend).toBe(0);
    expect((await enService('Bo'))?.devices ?? []).toEqual([]);
  }, 60_000);

  for (const [quand, envoye] of [['après avoir envoyé son départ', true], ['avant d’avoir envoyé son départ', false]] as const) {
    it(`retour ${quand} : il entre, et rien ne disparaît de son projet`, async () => {
      const { bo, projet } = await projetPartage();
      await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Envoyée' });
      await tour(bo, ana);
      await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Pas encore envoyée' });
      if (envoye) {
        await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
        await tour(bo, ana);
      } else await partHorsLigne(bo);
      const vus = await revient(bo, projet);
      expect((await enService('Bo'))!.devices).toHaveLength(1);
      expect((await bo.call('team.overview')).kind).toBe('active');
      expect(new Set(vus).size).toBe(1);
      expect(await titres(ana, projet)).toBe(vus[0]);
    }, 60_000);
  }
});

it('retour, l’application fermée entre chaque passage : rien ne se perd', async () => {
  const { bo, projet, fiche } = await projetPartage();
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Envoyée' });
  await tour(bo, ana);
  await renomme(bo, fiche, 'Renommée par Bo');
  await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
  const vus = await revient(bo, projet, async () => {
    await bo.call('workspace.close');
    await bo.demarre(false);
  });
  expect(new Set(vus)).toEqual(new Set(['Envoyée / Renommée par Bo']));
  expect(await titres(ana, projet)).toBe('Envoyée / Renommée par Bo');
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Ensuite' });
  await tour(bo, ana);
  expect(await titres(ana, projet)).toContain('Ensuite');
}, 60_000);

describe('deux ordinateurs d’une même personne', () => {
  for (const nom of ['le premier', 'le second'] as const) {
    it(`qui se sont retirés l’un l’autre : un administrateur garde ${nom}, qui revient`, async () => {
      const { bo, projet, fiche } = await projetPartage();
      const portable = await ordinateur('Portable');
      await admet(ana, portable, false, (await enService('Bo'))!.id);
      await tour(ana, bo, portable);
      const [a, b] = [soi(bo).device_id, soi(portable).device_id];
      await bo.call('team.removeDevice', { deviceId: b });
      await portable.call('team.removeDevice', { deviceId: a });
      for (let i = 0; i < 3; i++) for (const o of [bo, portable, ana]) await passage(o);
      const [garde, perdu] = nom === 'le premier' ? [bo, b] : [portable, a];
      await ana.call('team.removeDevice', { deviceId: perdu });
      for (let i = 0; i < 4; i++) for (const o of [ana, bo, portable]) await passage(o);
      expect((await garde.call('team.overview')).kind).toBe('active');
      await renomme(ana, fiche, 'Après');
      await tour(ana, garde);
      expect(await titres(garde, projet)).toContain('Après');
    }, 60_000);
  }
});

it('ordinateur retiré qui avait lui-même un retrait à envoyer : il le dit, puis revient avec un nouveau code', async () => {
  const { bo, projet } = await projetPartage();
  const portable = await ordinateur('Portable');
  await admet(ana, portable, false, (await enService('Bo'))!.id);
  await tour(ana, bo, portable);
  await bo.call('team.removeDevice', { deviceId: soi(portable).device_id });
  await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
  await tour(ana, bo);
  const vus = await revient(bo, projet);
  expect((await bo.call('team.overview')).kind).toBe('active');
  expect(new Set(vus).size).toBe(1);
}, 60_000);

describe('retour', () => {
  it('invité comme une nouvelle personne après un départ hors ligne : les échanges passent', async () => {
    const { bo, projet } = await projetPartage();
    await partHorsLigne(bo);
    await revient(bo, projet, undefined, true);
    await donne(projet, bo);
    await tours(2, ana, bo);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Ensuite' });
    await tour(bo, ana);
    expect(await titres(ana, projet)).toContain('Ensuite');
  }, 60_000);

  it('retiré par un administrateur : la saisie refusée reste dans « À vérifier »', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Pas partie' });
    await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
    await tour(ana, ana);
    await passage(bo);
    await revient(bo, projet);
    expect(await aVerifier(bo)).toContain('Pas partie');
  }, 60_000);

  it('base restaurée avant le départ : le travail que l’équipe avait reçu reste', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    cpSync(bo.espace, `${bo.espace}-copie`, { recursive: true });
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Après la copie' });
    await tour(bo, ana);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true, force: true });
    cpSync(`${bo.espace}-copie`, bo.espace, { recursive: true });
    await bo.demarre(false);
    await partHorsLigne(bo);
    await revient(bo, projet);
    expect((await enService('Bo'))!.devices).toHaveLength(1);
    expect(await titres(ana, projet)).toContain('Après la copie');
    expect(await titres(bo, projet)).toContain('Après la copie');
  }, 60_000);

  it('partage arrêté avant le départ, repris après le retour : la saisie pas partie reste dans « À vérifier », et la suite arrive', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await renomme(bo, fiche, 'De Bo');
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana);
    await passage(bo);
    await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
    await revient(bo, projet);
    const profileId = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId } }] });
    await tours(3, ana, bo);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Ensuite' });
    await tours(2, bo, ana);
    expect(await titres(ana, projet)).toBe(await titres(bo, projet));
    expect(await titres(ana, projet)).toBe('Ensuite / Écrire le cahier des charges');
    expect(await aVerifier(bo)).toContain('De Bo');
  }, 60_000);
});

it('une fiche mise à la corbeille, puis modifiée par un lot daté d’avant : le désaccord se dit', async () => {
  const { bo, cy, projet, scope, P } = await projetATrois();
  const f = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'À jeter' });
  const pause = () => new Promise((fait) => setTimeout(fait, 30));
  await pause();
  const wall = Date.now();
  await pause();
  await ana.call('items.delete', { id: f.id, rev: (await ana.call('items.get', { id: f.id })).rev });
  await tours(2, ana, bo, cy);
  const tetes = (de: string) => Object.fromEntries(bo.s.db.all<{ d: string; seq: number; sha256: string }>('SELECT device_id AS d, seq, sha256 FROM team_heads WHERE scope = ? AND device_id <> ? AND sha256 IS NOT NULL', de, soi(bo).device_id).map(({ d, ...h }) => [d, h]));
  const last = dernier(bo, P);
  await depose(bo, P, [scelle(bo, scope, (last?.seq ?? 0) + 1, last?.sha256 ?? null, { seen: tetes(P), teamSeen: tetes('team'), wall, rows: [{ table: 'items', key: [f.id], kind: 'update', cells: [{ column: 'title', value: 'Changée' }] }] })]);
  await tours(3, cy, ana);
  expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
  expect(await aVerifier(ana)).toContain(f.id);
}, 60_000);
