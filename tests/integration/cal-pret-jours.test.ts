/**
 * CAL-i (D-136 Q1, Q5 (a), D-177) — les jours de travail voyagent avec un projet prêté : Paul prête « Déménagement » à Marie, qui compte
 * ce projet avec les jours portés par le prêt (équipe de Paul, Claire absente du 2026-08-10 au 2026-08-14), en lecture seule. Deux postes
 * individuels (et Léa quand il le faut), horloges injectées, dates écrites en dur. L'attendu est écrit d'après les jours posés par l'essai.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { giveProject } from '../../src/backend/modules/projectfile/relay';
import { carriedStateOf, readCalendarOf, readCalendars } from '../../src/backend/modules/workcal/read';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { isWorkday } from '../../src/core/domain/workdays';
import { demenagementMethod } from './f1a-montage';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';
import { pathIn, setDay, sql, takeAt } from './f3-retour-montage';
import { publishWithOwner, VIEW } from './t11-exec-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;
const span = (from: string, to = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const MON_FRI = null;
const COPIES = 'workcal_project_copies';

/** Paul : Alsace-Moselle (le 26 décembre 2030 est férié chez lui), fermé le jeudi 24 décembre 2026 ; Claire absente du 10 au 14 août 2026. */
async function paulSetsDays(): Promise<void> {
  await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-24')], worked: [], alsaceMoselle: true, holidaysOff: [] });
  await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
  // Claire est nommée dans le projet : une carte lui est confiée, avec une charge (la ressource est le responsable).
  await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Commander les licences', fields: { responsable: 'Claire', debut: '2026-08-03', echeance: '2026-08-17', charge: 10 } });
}
const lend = (until = '2026-11-20') => call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until });
const copies = (s = kit.paul) => sql<{ id: string; project_id: string; kind: string; name: string | null; data: string }>(s, `SELECT * FROM ${COPIES} ORDER BY kind, name`);
const eventActions = (s = kit.paul) => sql<{ action: string }>(s, 'SELECT action FROM events ORDER BY seq').map((e) => e.action);
const dbOf = (s = kit.marie) => s.app.requireSession().db;

async function lentToMarie(): Promise<{ gift: { fileName: string } }> {
  await paulSetsDays();
  const gift = await lend();
  setDay(kit, '2026-08-02');
  await takeAt(pathIn(kit, gift), kit.marie);
  return { gift };
}

describe('CAL-i : le prêt écrit la copie chez le prêteur', () => {
  it('une ligne pour l’équipe, une par personne nommée ; aucun événement de plus que `relay_given`, aucun `workcal.*`', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const before = eventActions();
    await lend();
    expect(copies().map((c) => [c.kind, c.name])).toEqual([['person', 'Claire'], ['team', null]]);
    const added = eventActions().slice(before.length);
    expect(added).toEqual(['relay_given']);
    expect(added.some((a) => a.startsWith('workcal.'))).toBe(false);
  });

  it('`givePreview` n’écrit rien (empreinte identique) et rend `workdays` avec ses dates', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const before = spaceFingerprint(dbOf(kit.paul));
    const preview = await call(kit.paul.app, 'projectfile.givePreview', { projectId: P() });
    expect(spaceFingerprint(dbOf(kit.paul))).toBe(before);
    expect(preview.workdays).toBeDefined();
    expect(JSON.stringify(preview.workdays)).toContain('Claire');
    expect(JSON.stringify(preview.workdays)).toContain('2026-08-10');
    expect(copies()).toEqual([]);
  });

  it('un don définitif n’écrit aucune copie, retire l’ancienne chez le prêteur, et son fichier porte la table vide', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const first = await lend();
    expect(copies().length).toBe(2);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Je reprends la main' });
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: null });
    expect(copies()).toEqual([]);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: pathIn(kit, gift) });
    expect(insp.counts?.[COPIES] ?? 0).toBe(0);
    expect(first.fileName).not.toBe(gift.fileName);
  });

  it('les refus laissent l’empreinte identique : relais déjà ouvert, projet trop gros après la collecte', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    // Projet trop gros après la collecte : limite « tables » injectée (la copie est alors déjà écrite, puis rétablie).
    const before = spaceFingerprint(dbOf(kit.paul));
    await expect(
      giveProject({ session: kit.paul.app.requireSession(), modules: kit.paul.app.modules, profile: kit.paul.app.profile(), projectId: P(), plain: true, to: 'Marie', until: '2026-11-20', secrets: kit.paul.secrets }, { limits: { tables: 3 } }),
    ).rejects.toBeTruthy();
    expect(spaceFingerprint(dbOf(kit.paul))).toBe(before);
    expect(copies()).toEqual([]);
    await lend();
    const afterLend = spaceFingerprint(dbOf(kit.paul));
    await expect(lend()).rejects.toMatchObject({ details: { reason: 'relay_busy' } });
    expect(spaceFingerprint(dbOf(kit.paul))).toBe(afterLend);
  });

  it('le refus « dossier non réglé » laisse l’empreinte identique : aucune copie écrite', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    await call(kit.paul.app, 'documents.setFolder', { folderPath: null });
    const before = spaceFingerprint(dbOf(kit.paul));
    await expect(lend()).rejects.toMatchObject({ details: { reason: 'folder_not_set' } });
    expect(spaceFingerprint(dbOf(kit.paul))).toBe(before);
    expect(copies()).toEqual([]);
  });

  it('un disque plein injecté rétablit la copie d’avant', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    await lend();
    const first = copies();
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Reprise' });
    await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-31')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const before = spaceFingerprint(dbOf(kit.paul));
    await expect(
      giveProject({ session: kit.paul.app.requireSession(), modules: kit.paul.app.modules, profile: kit.paul.app.profile(), projectId: P(), plain: true, to: 'Marie', until: '2026-11-20', secrets: kit.paul.secrets }, { beforeWrite: () => { throw Object.assign(new Error('disque plein'), { code: 'ENOSPC' }); } }),
    ).rejects.toBeTruthy();
    expect(copies()).toEqual(first);
    expect(spaceFingerprint(dbOf(kit.paul))).toBe(before);
  });
});

describe('CAL-i : chez Marie, le projet se compte avec les jours portés', () => {
  it('`workcal.get().carried` contient le projet ; `readCalendars(db, { projectId })` remplit `project` et rend `people` vide', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const state = await call(kit.marie.app, 'workcal.get', {});
    expect(state.carried).toHaveLength(1);
    expect(state.carried![0]).toMatchObject({ projectId: P() });
    expect(state.carried![0]!.calendar?.people.map((p: { name: string }) => p.name)).toEqual(['Claire']);
    expect(state.project).toBeNull();
    const withProject = readCalendars(dbOf(), { projectId: P() });
    expect(withProject.project).not.toBeNull();
    expect(withProject.people).toEqual([]);
    for (const other of [undefined, kit.seed.otherId]) {
      const c = readCalendars(dbOf(), other ? { projectId: other } : undefined);
      expect(c.project).toBeNull();
    }
    expect(carriedStateOf(dbOf(), P())).toBe('carried');
    expect(carriedStateOf(dbOf(), kit.seed.otherId)).toBeNull();
  });

  it('le calendrier de Claire chez Marie est, jour par jour sur 2026 et 2030, celui de Claire chez Paul (le 26 décembre 2030 compris)', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const chezPaul = readCalendarOf(dbOf(kit.paul), 'Claire').calendar;
    const chezMarie = readCalendarOf(dbOf(), 'Claire', { projectId: P() }).calendar;
    const days = (y: number) => Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(y, 0, 1 + i))).filter((d) => d.getUTCFullYear() === y).map((d) => d.toISOString().slice(0, 10));
    for (const y of [2026, 2030]) for (const iso of days(y)) expect(isWorkday(chezMarie, iso), iso).toBe(isWorkday(chezPaul, iso));
    expect(isWorkday(chezMarie, '2030-12-26')).toBe(false);
    // Sans le projet, Marie compte avec ses propres jours (équipe au départ) : le 26 décembre 2030 y est travaillé.
    expect(isWorkday(readCalendarOf(dbOf(), 'Claire').calendar, '2030-12-26')).toBe(true);
  });

  it('Marie nommée et ayant ses propres jours : pour ce projet, le calendrier de l’équipe de Paul ; sans projet, ses propres jours', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Carte de Marie', fields: { responsable: 'Marie' } });
    await lentToMarie();
    await call(kit.marie.app, 'workcal.setPerson', { account: null, name: 'Marie', rhythms: [], off: [span('2026-08-12', '2026-08-12', 'pm')], worked: [] });
    const wed = '2026-08-12';
    const porte = readCalendarOf(dbOf(), 'Marie', { projectId: P() });
    expect(porte.person).toBeNull();
    expect(isWorkday(porte.calendar, wed)).toBe(true);
    expect(calendarFor('Marie', readCalendars(dbOf())).person).toBe('Marie');
  });

  it('lecture seule : `workcal.setTeam` et `workcal.setPerson` chez Marie ne touchent pas la copie', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const before = copies(kit.marie);
    expect(before.length).toBe(2);
    await call(kit.marie.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-09-01')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await call(kit.marie.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [], worked: [] });
    expect(copies(kit.marie)).toEqual(before);
  });

  it('chez Paul (`gave`), pas de `carried` ; si Paul change ses jours après le prêt, son compte change, pas celui de Marie', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    expect((await call(kit.paul.app, 'workcal.get', {})).carried).toBeUndefined();
    await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-24'), span('2026-12-31')], worked: [], alsaceMoselle: true, holidaysOff: [] });
    expect(isWorkday(readCalendarOf(dbOf(kit.paul), 'Claire').calendar, '2026-12-31')).toBe(false);
    expect(isWorkday(readCalendarOf(dbOf(), 'Claire', { projectId: P() }).calendar, '2026-12-31')).toBe(true);
  });

  it('`listRelays` : `workdays` vaut « carried » chez Marie, le champ est absent chez Paul', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const marie = await call(kit.marie.app, 'projectfile.relays', {});
    const paul = await call(kit.paul.app, 'projectfile.relays', {});
    expect(marie.find((r: { role: string }) => r.role === 'holds')).toMatchObject({ workdays: 'carried' });
    expect(paul.find((r: { role: string }) => r.role === 'gave')).not.toHaveProperty('workdays');
  });
});

describe('CAL-i : après « Rendre », un nouveau prêt, une reprise', () => {
  it('après « Rendre » la copie reste (F3D) et `carried` est toujours rendu ; le retour est appliqué chez Paul sans toucher à la copie', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const mine = copies(kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(copies(kit.marie)).toEqual(mine);
    expect((await call(kit.marie.app, 'workcal.get', {})).carried).toHaveLength(1);
    const paulBefore = copies();
    const done = await takeAt(pathIn(kit, back), kit.paul);
    expect(done.mode).toBe('updated');
    expect(copies()).toEqual(paulBefore);
  });

  it('un nouveau prêt met la copie à jour chez Marie ; « Prolonger », chez Paul puis chez Marie, ne change la copie d’aucun des deux, même après un changement des jours de Paul', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    await takeAt(pathIn(kit, back), kit.paul);
    await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-24'), span('2026-12-31')], worked: [], alsaceMoselle: true, holidaysOff: [] });
    const again = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-25' });
    setDay(kit, '2026-08-03');
    await takeAt(pathIn(kit, again), kit.marie);
    expect(isWorkday(readCalendarOf(dbOf(), null, { projectId: P() }).calendar, '2026-12-31')).toBe(false);
    // Après ce prêt, Paul ferme aussi le lundi 4 janvier 2027 : seul un nouveau prêt referait la copie, jamais « Prolonger ».
    await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-24'), span('2026-12-31'), span('2027-01-04')], worked: [], alsaceMoselle: true, holidaysOff: [] });
    const chezPaul = copies();
    const chezMarie = copies(kit.marie);
    expect(chezPaul).toHaveLength(2);
    expect(chezMarie).toEqual(chezPaul);
    // « Prolonger » chez Paul : la copie vit dans sa base ; l'appel doit réussir (jamais avalé) et ne change que sa date.
    const parPaul = await call(kit.paul.app, 'projectfile.extend', { projectId: P(), until: '2026-12-01' });
    expect(parPaul.until).toBe('2026-12-01');
    expect(sql<{ until_date: string }>(kit.paul, "SELECT until_date FROM project_relays WHERE project_id = ? AND state = 'open'", P())).toEqual([{ until_date: '2026-12-01' }]);
    expect(copies()).toEqual(chezPaul);
    // « Prolonger » chez Marie (la date de son poste seulement) : sa copie ne change pas non plus.
    const parMarie = await call(kit.marie.app, 'projectfile.extend', { projectId: P(), until: '2026-11-30' });
    expect(parMarie.until).toBe('2026-11-30');
    expect(copies(kit.marie)).toEqual(chezMarie);
    expect(isWorkday(readCalendarOf(dbOf(), null, { projectId: P() }).calendar, '2027-01-04')).toBe(true);
  });

  it('reprise sans accord d’un prêt sans destinataire : la copie est reçue mais ignorée, Marie compte avec ses propres jours (point (k))', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: null, until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie, 'Paul est absent');
    expect(copies(kit.marie).length).toBe(2);
    expect(carriedStateOf(dbOf(), P())).toBeNull();
    expect((await call(kit.marie.app, 'workcal.get', {})).carried).toBeUndefined();
    expect(readCalendars(dbOf(), { projectId: P() }).project).toBeNull();
  });

  it('receveur d’un don définitif : rien n’est servi', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: null });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    expect(copies(kit.marie)).toEqual([]);
    expect((await call(kit.marie.app, 'workcal.get', {})).carried).toBeUndefined();
  });

  it('receveur d’un don définitif : une copie reçue avant (prêt rendu) est retirée par la mise à jour, et Marie compte avec ses propres jours', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    await takeAt(pathIn(kit, back), kit.paul);
    expect(copies(kit.marie)).toHaveLength(2);
    expect(carriedStateOf(dbOf(), P())).toBe('carried');
    setDay(kit, '2026-08-03');
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: null });
    expect(copies()).toEqual([]);
    expect((await takeAt(pathIn(kit, gift), kit.marie)).mode).toBe('updated');
    expect(copies(kit.marie)).toEqual([]);
    expect(carriedStateOf(dbOf(), P())).toBeNull();
    expect((await call(kit.marie.app, 'workcal.get', {})).carried).toBeUndefined();
    // Le 26 décembre 2030, férié chez Paul seulement (Alsace-Moselle), est travaillé chez Marie pour ce projet.
    expect(isWorkday(readCalendarOf(dbOf(), 'Claire', { projectId: P() }).calendar, '2030-12-26')).toBe(true);
  });

  it('reprise sans accord d’un prêt adressé à Léa, repris par Marie avec un motif : la copie est reçue mais ignorée, Marie compte avec ses propres jours (point (k))', async () => {
    kit = await relayKit({ lea: true, start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    expect((await call(kit.marie.app, 'projectfile.inspect', { filePath: pathIn(kit, gift) })).relay.motiveRequired).toBe(true);
    expect((await takeAt(pathIn(kit, gift), kit.marie, 'Léa est absente')).mode).toBe('created');
    expect(copies(kit.marie)).toHaveLength(2);
    expect(carriedStateOf(dbOf(), P())).toBeNull();
    expect((await call(kit.marie.app, 'workcal.get', {})).carried).toBeUndefined();
    expect(readCalendars(dbOf(), { projectId: P() }).project).toBeNull();
    // Claire est absente du 10 au 14 août chez Paul ; chez Marie, sans jours portés, le lundi 10 août est travaillé.
    expect(isWorkday(readCalendarOf(dbOf(), 'Claire', { projectId: P() }).calendar, '2026-08-10')).toBe(true);
  });
});

describe('CAL-i : charge et règles du projet prêté', () => {
  it('`finance.workload` du projet est identique chez Marie et chez Paul (répartition et capacité de la période)', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const paul = await call(kit.paul.app, 'finance.workload', { projectId: P() });
    const marie = await call(kit.marie.app, 'finance.workload', { projectId: P() });
    // Même répartition et même capacité ; seule l'origine des jours diffère : « jours du projet » chez Marie, la personne ou l'équipe chez Paul.
    const withoutOrigin = (v: unknown): string => JSON.stringify(v, (k, x) => (k === 'origin' ? undefined : x));
    expect(withoutOrigin(marie)).toBe(withoutOrigin(paul));
    expect(JSON.stringify(marie)).toContain('"origin":"project"');
  });

  it('`finance.workload` identique chez Marie et chez Paul quand la ressource est un champ texte (« Intervenant »), et pour un élément restauré de la corbeille par Marie', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    // Méthode d'essai : la charge des actions va à l'« Intervenant » (champ texte), distinct du responsable.
    const def = structuredClone(demenagementMethod()) as MethodDefinition;
    def.key = 'essai.charge_intervenant';
    def.name = 'Charge par intervenant (essai)';
    def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'intervenant', label: 'Intervenant', type: 'text' });
    def.modules = { ...def.modules, finance: { ...(def.modules?.finance as object), workload: { types: [{ typeKey: 'action', loadField: 'charge', resourceField: 'intervenant' }], period: 'week', unit: 'j' } } };
    await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const pid = (await call(kit.paul.app, 'projects.create', { name: 'Cloisons', methodKey: def.key })).id as string;
    // Chez Paul : Claire absente du 10 au 14 août, Lou du 17 au 21 août (aucun compte, aucun jour noté chez Marie).
    await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
    await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Lou', rhythms: [], off: [span('2026-08-17', '2026-08-21')], worked: [] });
    await call(kit.paul.app, 'items.create', { projectId: pid, typeKey: 'action', title: 'Poser les cloisons', fields: { responsable: 'Paul', intervenant: 'Claire', debut: '2026-08-03', echeance: '2026-08-21', charge: 10 } });
    const doomed = await call(kit.paul.app, 'items.create', { projectId: pid, typeKey: 'action', title: 'Démonter les étagères', fields: { responsable: 'Paul', intervenant: 'Lou', debut: '2026-08-10', echeance: '2026-08-28', charge: 6 } });
    for (const resource of ['Claire', 'Lou']) await call(kit.paul.app, 'finance.setCapacity', { projectId: pid, resource, capacity: 5 });
    await call(kit.paul.app, 'items.delete', { id: doomed.id, rev: doomed.rev });
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: pid, plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    const withoutOrigin = (v: unknown): string => JSON.stringify(v, (k, x) => (k === 'origin' ? undefined : x));
    const workload = (s: typeof kit.paul) => call(s.app, 'finance.workload', { projectId: pid });
    // 1. Ressource en champ texte : même répartition et même capacité de la période qu'avec les jours de Paul.
    const paul1 = await workload(kit.paul);
    const marie1 = await workload(kit.marie);
    expect(JSON.stringify(paul1)).toContain('Claire');
    expect(withoutOrigin(marie1)).toBe(withoutOrigin(paul1));
    expect(JSON.stringify(marie1)).toContain('"origin":"project"');
    // 2. Marie restaure l'élément de la corbeille, puis rend : Paul applique le retour ; les deux comptent Lou avec les jours de Paul.
    const trashed = await call(kit.marie.app, 'items.get', { id: doomed.id });
    await call(kit.marie.app, 'items.restore', { id: doomed.id, rev: trashed.rev });
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: pid, plain: true });
    expect((await takeAt(pathIn(kit, back), kit.paul)).mode).toBe('updated');
    const paul2 = await workload(kit.paul);
    const marie2 = await workload(kit.marie);
    expect(JSON.stringify(paul2)).toContain('Lou');
    expect(withoutOrigin(marie2)).toBe(withoutOrigin(paul2));
    expect(JSON.stringify(marie2)).toContain('"origin":"project"');
  });

  it('copie illisible (forgée) : l’entrée vaut `calendar: null`, `listRelays` dit « unreadable », `finance.workload` compte en jours du calendrier', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    dbOf().exec(`UPDATE ${COPIES} SET data = '{"motif":"congé"}' WHERE kind = 'person'`);
    const state = await call(kit.marie.app, 'workcal.get', {});
    expect(state.carried).toEqual([{ projectId: P(), calendar: null }]);
    expect(carriedStateOf(dbOf(), P())).toBe('unreadable');
    // Le serveur refuse de compter ce projet avec d'autres jours que ceux du prêt : `PosError` `VALIDATION` / `carried_unreadable` (donc `rule.claimFired` refuse).
    expect(() => readCalendars(dbOf(), { projectId: P() })).toThrowError(expect.objectContaining({ code: 'VALIDATION', details: { reason: 'carried_unreadable' } }));
    expect(() => readCalendarOf(dbOf(), 'Claire', { projectId: P() })).toThrow();
    // Un autre projet ou aucun projet : inchangé.
    expect(() => readCalendars(dbOf())).not.toThrow();
    const relays = await call(kit.marie.app, 'projectfile.relays', {});
    expect(relays.find((r: { role: string }) => r.role === 'holds')).toMatchObject({ workdays: 'unreadable' });
    const work = await call(kit.marie.app, 'finance.workload', { projectId: P() });
    expect(JSON.stringify(work)).toMatch(/jours du calendrier/);
  });

  it('`portfolio.workload` chez Marie compte le projet emprunté avec les jours portés par le prêt (CAL-l : la limite, Demande I5, est levée)', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const portfolio = await call(kit.marie.app, 'portfolio.workload', {});
    expect(portfolio).toBeDefined();
    expect(JSON.stringify(portfolio)).toMatch(/Projet emprunté « /);
  });
});

describe('CAL-i : `rule.claimFired` chez Marie (projet libre à tableau)', () => {
  it('le 2026-08-06, avec les jours de Paul : accepté ; sans la copie (jours de Marie), refusé', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await publishWithOwner(kit.paul.app, 'essai.libre');
    const project = await call(kit.paul.app, 'projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    await call(kit.paul.app, 'board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] });
    const item = await call(kit.paul.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Carte de Claire', fields: { echeance: '2026-08-17', responsable: 'Claire' } });
    const st = await call(kit.paul.app, 'rule.create', { projectId: project.id, viewKey: VIEW, name: 'Bientôt', spec: { when: { kind: 'dueIn', days: 3 }, only: [], then: [{ kind: 'comment', text: 'À relancer' }] }, enabled: true });
    await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until: '2026-11-20' });
    for (const s of [kit.paul, kit.marie]) s.clock.set('2026-08-06T10:00:00.000Z');
    await takeAt(pathIn(kit, gift), kit.marie);
    const claim = (id = project.id) => call(kit.marie.app, 'rule.claimFired', { projectId: id, ruleId: st.rules[0]!.id, itemId: item.id, fireKey: '2026-08-17:in3', today: '2026-08-06' });
    await expect(claim()).resolves.toMatchObject({ fireKey: '2026-08-17:in3' });
    // Sans la copie, Marie compterait avec ses jours : jeudi 6, vendredi 7, lundi 10… ne font que 3 le 13 (la règle ne part pas le 6).
    dbOf().exec(`DELETE FROM ${COPIES}`);
    dbOf().exec('DELETE FROM rule_fired');
    await expect(claim()).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });
});

describe('CAL-i : copie réécrite ou retirée chez le prêteur pendant un retour attendu (parcours de f3-gardes-usage)', () => {
  async function marieReturnsAfterPaulReclaimed(secondGift: 'lend' | 'transfer'): Promise<void> {
    kit = await relayKit({ lea: true, start: '2026-08-01T09:00:00.000Z' });
    await paulSetsDays();
    const g1 = await lend();
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, g1), kit.marie);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: P(), motive: 'Marie est absente' });
    // Paul ferme le jeudi 24 décembre (déjà fermé) et le 31 : la copie sera remplacée (prêt à Léa) ou retirée (don définitif à Léa).
    await call(kit.paul.app, 'workcal.setTeam', { rhythm: MON_FRI, closed: [span('2026-12-24'), span('2026-12-31')], worked: [], alsaceMoselle: true, holidaysOff: [] });
    const before = copies();
    await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: secondGift === 'lend' ? '2026-11-25' : null });
    const after = copies();
    if (secondGift === 'lend') expect(after.map((c) => c.data)).not.toEqual(before.map((c) => c.data));
    else expect(after).toEqual([]);
    const a1 = await call(kit.marie.app, 'items.get', { id: kit.seed.items.a1 });
    await call(kit.marie.app, 'items.update', { id: kit.seed.items.a1, rev: a1.rev, title: 'Travail de Marie' });
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect((await takeAt(pathIn(kit, back), kit.paul)).mode).toBe('updated');
    const lines = sql<{ closed_reason: string | null }>(kit.paul, "SELECT closed_reason FROM project_relays WHERE role = 'gave' ORDER BY rowid").map((l) => l.closed_reason);
    expect(lines).toEqual(['reclaimed', 'superseded']);
  }
  it('prêt à Léa (copie remplacée) : le retour de Marie est accepté (`updated`), la ligne de Léa se ferme `superseded`', () => marieReturnsAfterPaulReclaimed('lend'));
  it('don définitif à Léa (copie retirée) : le retour de Marie est accepté de même', () => marieReturnsAfterPaulReclaimed('transfer'));
});

describe('CAL-i : `isTeamSpace` et le lecteur serveur s’accordent', () => {
  it('individuel puis équipe : la même réponse des deux côtés', async () => {
    const { isTeamSpace } = await import('../../src/backend/modules/projectfile/service');
    const { isTeamDb } = await import('../../src/backend/modules/workcal/read');
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    const session = kit.paul.app.requireSession();
    expect([isTeamSpace(session), isTeamDb(session.db)]).toEqual([false, false]);
    await call(kit.paul.app, 'access.enableTeam', { confirm: true, accountName: 'Paul' });
    expect([isTeamSpace(kit.paul.app.requireSession()), isTeamDb(kit.paul.app.requireSession().db)]).toEqual([true, true]);
  });
});
