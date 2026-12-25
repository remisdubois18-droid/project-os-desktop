/** Qui est là, qui a ouvert quoi, ce qui est confié (D-540), entre de vrais Espaces de travail et par un vrai dossier partagé. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESENCE_TIMES, presenceOf, teamPresenceOf } from '../../src/backend/modules/team/life/presence';
import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { computeForYou } from '../../src/core/activity';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...PRESENCE_TIMES };
/** Aucun tour ne part de lui-même : l'essai les demande. */
beforeEach(() => void Object.assign(PRESENCE_TIMES, { lookMs: 3_600_000, soonMs: 3_600_000, beatMs: 0 }));
afterEach(() => {
  vi.useRealTimers();
  Object.assign(PRESENCE_TIMES, TEMPS);
});

const service = (o: Ordinateur) => presenceOf(o.s, null as never);
const ici = (o: Ordinateur, opened: { projectId: string; itemId: string; editing: boolean } | null = null, active = true) => o.call('team.here', { active, opened });
const tourne = async (...qui: Ordinateur[]) => {
  for (const o of qui) await service(o).round();
};
const vus = async (o: Ordinateur) => (await o.call('team.presence')).present;
const signe = (o: Ordinateur): string => {
  const trouve = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? trouve(join(dir, e.name)) : e.name === 'ici.json' ? [join(dir, e.name)] : []));
  return trouve(dossier).find((f) => f.includes(soi(o).device_id))!;
};
const avance = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('qui est là', () => {
  it('un collègue présent se voit, avec la fiche qu’il modifie ; parti, il s’efface', async () => {
    const { bo, projet, fiche } = await projetPartage();
    expect(await ici(ana)).toMatchObject({ team: true, shown: true, present: [] });
    await ici(bo, { projectId: projet, itemId: fiche, editing: true });
    await tourne(bo, ana);
    const [vu, ...reste] = await vus(ana);
    expect(reste).toEqual([]);
    expect(vu).toMatchObject({ name: 'Bo', me: false, deviceLabel: 'Poste Bo', opened: [{ projectId: projet, itemId: fiche, kind: 'item', editing: true }] });
    expect(teamPresenceOf(ana.s).openedBy(projet, fiche)).toMatchObject([{ name: 'Bo', itemId: fiche, editing: true }]);
    expect(teamPresenceOf(ana.s).openedBy(projet, projet)).toEqual([]);

    await ici(bo, null, false);
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('le dossier partagé n’apprend ni le projet ni la fiche', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ici(bo, { projectId: projet, itemId: fiche, editing: true });
    await tourne(bo);
    const texte = readFileSync(signe(bo), 'utf8');
    const contenu = Buffer.from((JSON.parse(texte) as { data: string }).data, 'base64').toString('utf8');
    for (const secret of [projet, fiche, 'editing']) expect(texte + contenu).not.toContain(secret);
  });

  it('un projet que la personne n’a pas ouvert reste caché : on la voit là, sans la fiche', async () => {
    const { bo } = await projetPartage();
    const seul = (await ana.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: seul, typeKey: 'action', title: 'Privé' })).id;
    await ici(ana, { projectId: seul, itemId: fiche, editing: false });
    await ici(bo);
    await tourne(ana, bo);
    expect(await vus(bo)).toMatchObject([{ name: 'Ana', opened: [] }]);
    // Partagé sans accès pour Bo : pas davantage.
    await ana.call('team.shareProject', { projectId: seul, access: [] });
    await tour(ana, bo);
    await tourne(ana, bo);
    expect(await vus(bo)).toMatchObject([{ name: 'Ana', opened: [] }]);
  });

  it('un signe de plus de deux minutes ne se montre plus, et un ancien signe remis en place non plus', async () => {
    const { bo } = await projetPartage();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    await ici(ana);
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toHaveLength(1);
    const ancien = readFileSync(signe(bo));
    avance(PRESENCE_TIMES.freshMs + 1);
    expect(await vus(ana)).toEqual([]);

    await ici(ana);
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toHaveLength(1);
    await ici(bo, null, false);
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
    writeFileSync(signe(bo), ancien);
    await tourne(ana);
    expect(await vus(ana)).toEqual([]);

    // Un ordinateur qui vient de démarrer ne connaît pas la dernière heure : l'âge écrit suffit.
    await ana.app.call('workspace.close');
    await ana.demarre(false);
    await ici(ana);
    await tourne(ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('deux ordinateurs à cinq minutes d’écart se voient dès le second signe', async () => {
    const { bo } = await projetPartage();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    await ici(ana);
    for (const attendu of [0, 1]) {
      avance(-5 * 60_000);
      await ici(bo);
      await tourne(bo);
      avance(5 * 60_000 + 1_000);
      await tourne(ana);
      expect(await vus(ana)).toHaveLength(attendu);
    }
  });

  it('un ordinateur retiré ne se montre plus, même si son signe est encore là', async () => {
    const { bo } = await projetPartage();
    await ici(ana);
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toHaveLength(1);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    expect(await vus(ana)).toEqual([]);
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('masquée, la personne ne dit rien et ne voit personne ; son signe est retiré tout de suite', async () => {
    const { bo } = await projetPartage();
    await ici(ana);
    await ici(bo);
    await tourne(bo, ana, bo);
    expect(await vus(bo)).toHaveLength(1);
    expect(await bo.call('team.setPresence', { shown: false })).toMatchObject({ shown: false, present: [] });
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
    expect(await vus(bo)).toEqual([]);
    await bo.call('team.setPresence', { shown: true });
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toHaveLength(1);
  });

  it('à la fermeture, le signe est retiré ; un document ouvert garde la présence sans personne devant l’écran', async () => {
    const { bo, projet, fiche } = await projetPartage();
    teamPresenceOf(bo.s).setOpened('documents', [{ projectId: projet, itemId: fiche, kind: 'document', editing: true, since: '2026-12-24T08:00:00.000Z' }]);
    await tourne(bo);
    await ici(ana);
    await tourne(ana);
    expect(teamPresenceOf(ana.s).openedBy(projet)).toMatchObject([{ kind: 'document', since: '2026-12-24T08:00:00.000Z' }]);
    await bo.app.call('workspace.close');
    await tourne(ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('pendant la fermeture, un dernier battement de l’écran ne redépose rien', async () => {
    const { bo } = await projetPartage();
    await ici(ana);
    await ici(bo);
    await tourne(bo, ana);
    await service(bo).leave();
    await ici(bo);
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('un retrait qui échoue est refait au tour suivant', async () => {
    const { bo } = await projetPartage();
    await ici(ana);
    await ici(bo);
    await tourne(bo, ana);
    const beside = vi.spyOn(teamExchangeOf(bo.s, bo.app.settings), 'beside').mockResolvedValue(null);
    await bo.call('team.setPresence', { shown: false });
    await tourne(bo, ana);
    expect(await vus(ana)).toHaveLength(1);
    beside.mockRestore();
    await tourne(bo, ana);
    expect(await vus(ana)).toEqual([]);
  });

  it('place en panne : rien n’attend, rien ne lève, et l’état des échanges ne change pas', async () => {
    const { bo } = await projetPartage();
    await ici(bo);
    const echange = teamExchangeOf(bo.s, bo.app.settings);
    expect(await echange.beside(() => Promise.reject(new Error('panne')))).toBeNull();
    expect(echange.view().problem).toBeNull();
  });

  it('sans équipe : rien', async () => {
    const seul = await ordinateur('Cléo');
    expect(await ici(seul)).toEqual({ team: false, shown: true, present: [], ownMarks: [] });
    await tourne(seul);
    expect(teamPresenceOf(seul.s).openedBy('x')).toEqual([]);
  });
});

describe('confié et mentionné', () => {
  it('ce qu’un collègue confie est dit avec son nom ; ce que la personne se donne depuis son autre ordinateur, non', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const definition = (await bo.call('projects.get', { id: projet })).method.definition;
    const champ = definition.objectTypes.find((t) => t.key === 'action')!.roles!.assignee!;
    const donne = async (o: Ordinateur, id: string) => {
      const item = await o.call('items.get', { id });
      await o.call('items.update', { id, rev: item.rev, fields: { [champ]: 'Bo' } });
    };
    await donne(ana, fiche);
    await tour(ana, bo);
    const deux = await ordinateur('Bo2');
    await admet(ana, deux, false, (await membre(bo)).id);
    const sienne = (await deux.call('items.create', { projectId: projet, typeKey: 'action', title: 'De mon portable' })).id;
    await donne(deux, sienne);
    await tour(deux, bo);

    const itemIds = [fiche, sienne];
    expect(await bo.call('team.handedOver', { name: 'Bo', itemIds })).toMatchObject([{ itemId: fiche, by: 'Ana' }]);
    expect(await bo.call('team.handedOver', { name: 'Ana', itemIds })).toEqual([]);

    // « Pour vous » reconnaît les gestes faits ailleurs par la même personne.
    const { ownMarks } = await bo.call('team.presence');
    expect(ownMarks).toHaveLength(2);
    expect(ownMarks).toContain(idMark(soi(deux).device_id));
    const events = await bo.call('history.list', { projectId: projet, kinds: ['item', 'comment'] });
    const me = { actorId: (await bo.call('profile.get')).id, name: 'Bo' };
    const lignes = (plus: object) => computeForYou([{ id: projet, name: 'Site', definition, events }], { ...me, ...plus }, []).lines.map((l) => l.itemId);
    expect(lignes({ ownMarks })).toEqual([fiche]);
    expect(lignes({}).sort()).toEqual([...itemIds].sort());
  });

  it('confié sous une autre écriture de la personne, fusionnée depuis : toujours dit avec le nom du collègue', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const champ = (await ana.call('projects.get', { id: projet })).method.definition.objectTypes.find((t) => t.key === 'action')!.roles!.assignee!;
    await ana.call('items.update', { id: fiche, rev: (await ana.call('items.get', { id: fiche })).rev, fields: { [champ]: 'B. Persan' } });
    await tour(ana, bo);
    await bo.call('people.merge', { keep: 'Bo', absorb: 'B. Persan', confirmed: true });
    expect(await bo.call('team.handedOver', { name: 'Bo', itemIds: [fiche] })).toMatchObject([{ itemId: fiche, by: 'Ana' }]);
  });
});
