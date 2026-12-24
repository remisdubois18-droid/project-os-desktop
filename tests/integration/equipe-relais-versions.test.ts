/**
 * Équipe assemblée : un ordinateur montre une version de ses lots aux uns, une autre aux autres. Le travail de chacun continue d'arriver, et tous finissent
 * par montrer la même chose, quel que soit l'ordre dans lequel ils ont lu (D-533). À la main : `EQUIPE_GRAINE=7 npx vitest run equipe-relais-versions`.
 */
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { RELAY_LIMITS } from '../../src/backend/modules/team/changes/relay';
import { deviceCard, readEnvelope, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { drawIdentity } from '../../src/backend/modules/team/keys/identity';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { teamScopeKey, type TeamAct, type TeamHeads, type TeamRow } from '../../src/core/contracts/team';
import { formatHlc } from '../../src/core/team/hlc';
import { admet, ana, dossier, equipeAssemblee, ordinateur, profil, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { attente, cle, copie, depose, depot, dernier, donne, efface, etat, exemplaire, exemplaires, force, id, liens, noms, profils, projetATrois, remet, retire, scelle, signal, suite, TEAM, tours, trois, type Lot } from '../helpers/equipe-lots';
import { hasard } from '../helpers/hasard';

equipeAssemblee();
const TEMPS = { ...BOOK_TIMES };
const LIMITES = { ...RELAY_LIMITS };
beforeEach(() => void Object.assign(BOOK_TIMES, { relayMs: 0, versionsMs: 0 }));
afterEach(() => {
  Object.assign(BOOK_TIMES, TEMPS);
  Object.assign(RELAY_LIMITS, LIMITES);
});

const lus = (o: Ordinateur, de: Ordinateur) => liens(o, de).length;
/** Ce que ce poste a jugé des lots de ces ordinateurs. */
const verdicts = (o: Ordinateur, de: readonly Ordinateur[]) =>
  o.s.db.all(`SELECT scope, device_id, seq, sha256, state, reason FROM team_ops WHERE sha256 IS NOT NULL AND device_id IN (${de.map((d) => `'${id(d)}'`).join(', ')}) ORDER BY scope, device_id, seq`);
/** Ce que l'application de `o` citerait de l'équipe dans son premier lot du projet. */
const vus = (o: Ordinateur, scope: string) => Object.fromEntries(o.s.db.all<{ d: string; seq: number; sha256: string }>('SELECT device_id AS d, seq, sha256 FROM team_heads WHERE scope = ? AND device_id <> ? AND sha256 IS NOT NULL', scope, id(o)).map(({ d, ...h }) => [d, h]));
const vu = (o: Ordinateur, P: string) => ({ teamSeen: vus(o, 'team'), seen: vus(o, P) });
/** Les lignes qu'écrirait l'application de `o` en créant cette fiche. Rien n'en part. */
async function creation(o: Ordinateur, projectId: string, title: string, P: string): Promise<{ id: string; rows: TeamRow[] }> {
  const last = dernier(o, P)?.seq ?? 0;
  const { id: fiche } = await o.call('items.create', { projectId, typeKey: 'action', title });
  const rows = o.s.db.all<{ tbl: string; key: string; kind: TeamRow['kind']; cells: string }>('SELECT tbl, key, kind, cells FROM team_rows WHERE scope = ? AND device_id = ? AND seq > ? ORDER BY seq, n', P, id(o), last)
    .map((r) => ({ table: r.tbl, key: JSON.parse(r.key), kind: r.kind, cells: JSON.parse(r.cells) }) as TeamRow);
  return { id: fiche, rows };
}
/** De même, avec les siens : ce que tiendrait un ordinateur qui a tout lu, sauf `sans`. */
const deSes = (o: Ordinateur, scope: string, sans = ''): TeamHeads =>
  Object.fromEntries(o.s.db.all<{ d: string; seq: number; sha256: string }>('SELECT device_id AS d, seq, sha256 FROM team_heads WHERE scope = ? AND sha256 IS NOT NULL AND device_id <> ?', scope, sans).map(({ d, ...h }) => [d, h]));
const nouveauProfil = () => ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });

describe('un ordinateur dont deux versions circulent', () => {
  it.each(['en place', 'effacé'])('son dossier %s : ce qu’écrit qui a lu la version longue se lit chez qui a lu la courte', async (sien) => {
    const { bo, cy } = await trois();
    const last = dernier(ana, 'team', bo);
    copie(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 1));
    await tour(ana);
    remet(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 2));
    await tour(cy);
    if (sien === 'effacé') efface(bo);
    await force(cy, [[], []]);
    await tours(8, ana, cy);
    expect([attente(ana), attente(cy)]).toEqual([0, 0]);
    expect(verdicts(ana, [ana, cy])).toEqual(verdicts(cy, [ana, cy]));
    expect(dernier(ana, 'team', cy)).toEqual(dernier(cy, 'team'));
  }, 240_000);

  it('de même dans un projet, et pour qui entre ensuite', async () => {
    const { bo, cy, projet, scope, P } = await projetATrois();
    const last = dernier(ana, P, bo);
    copie(bo);
    await depose(bo, P, suite(bo, scope, last, 1));
    await tour(ana);
    remet(bo);
    await depose(bo, P, suite(bo, scope, last, 2));
    await tour(cy);
    for (const title of ['Travail de Cy 1', 'Travail de Cy 2']) {
      await cy.call('items.create', { projectId: projet, typeKey: 'action', title });
      await tours(6, cy, ana);
    }
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await donne(projet, dan);
    await tours(6, ana, dan, cy);
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Travail de Cy 1', 'Travail de Cy 2']));
    for (const o of [ana, dan]) expect(await o.fiches(projet), o.nom).toEqual(await cy.fiches(projet));
  }, 240_000);

  it('dossier effacé : qui tient l’autre version prend celle que l’équipe retient', async () => {
    const { bo, cy } = await trois();
    const last = dernier(ana, 'team', bo);
    copie(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 1));
    await tour(cy);
    remet(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 1));
    await tour(ana);
    efface(bo);
    await nouveauProfil();
    await tours(8, ana, cy);
    expect(liens(cy, bo)).toEqual(liens(ana, bo));
    expect(await profils(cy)).toContain('Neuf');
  }, 240_000);

  it('de même dans un projet : le travail de l’ordinateur retenu y reste', async () => {
    const { bo, cy, projet, scope, P } = await projetATrois();
    copie(bo);
    await depose(bo, P, suite(bo, scope, dernier(ana, P, bo), 1));
    await tour(cy);
    remet(bo);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Fiche de Bo' });
    await tour(bo, ana);
    efface(bo);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Fiche d’Ana' });
    await tours(10, ana, cy);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Fiche de Bo', 'Fiche d’Ana']));
  }, 240_000);

  it('une version citée avant que son début ne soit là ne s’installe pas à la place de l’autre', async () => {
    const { bo, cy } = await trois();
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(ana, bo, cy, dan, ana);
    const debut = suite(bo, TEAM, dernier(ana, 'team', bo), 1);
    const [courte, longue] = [suite(bo, TEAM, debut[0], 2), suite(bo, TEAM, debut[0], 4)];
    const own = dernier(cy, 'team');
    await depose(cy, 'team', [scelle(cy, TEAM, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: { seq: longue.at(-1)!.seq, sha256: longue.at(-1)!.sha256 } } })]);
    for (const l of longue) await depot(cy).putBlob(exemplaire(cy, 'team', bo, l), l.bytes, signal);
    await tour(dan);
    await depose(bo, 'team', [...debut, ...courte]);
    await tour(dan);
    for (const l of longue) await depot(cy).removeBlob(exemplaire(cy, 'team', bo, l), signal);
    await tour(ana);
    for (const nom of ['Bo', 'Cy']) await retire(nom);
    await tours(6, ana, dan);
    expect(liens(dan, bo)).toEqual(liens(ana, bo));
    expect(attente(dan)).toBe(0);
  }, 240_000);

  it('une version longue à moitié reprise, puis retirée, n’empêche pas de lire celle que l’équipe a reçue', async () => {
    const { bo, cy, projet, scope, P } = await projetATrois();
    const dan = await ordinateur('Dan');
    const last = dernier(ana, P, bo);
    const [courte, longue] = [suite(bo, scope, last, 4), suite(bo, scope, last, 8)];
    await depose(bo, P, courte);
    await tour(ana);
    efface(bo);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    await admet(ana, dan);
    await donne(projet, dan);
    await tours(1, ana, dan, ana, ana);
    const own = dernier(cy, P);
    await depose(cy, P, [scelle(cy, scope, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: { seq: longue.at(-1)!.seq, sha256: longue.at(-1)!.sha256 } } })]);
    for (const l of longue) await depot(cy).putBlob(exemplaire(cy, P, bo, l), l.bytes, signal);
    RELAY_LIMITS.lots = 6;
    await tours(3, dan);
    for (const l of longue.slice(2)) await depot(cy).removeBlob(exemplaire(cy, P, bo, l), signal);
    await tours(6, dan);
    RELAY_LIMITS.lots = LIMITES.lots;
    await tours(5, ana, dan);
    expect(await dan.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await dan.fiches(projet)).toContain('Honnête');
    expect([attente(ana), attente(dan)]).toEqual([0, 0]);
  }, 240_000);

  it('celui d’un administrateur : le retrait qu’il a fait est jugé pareil partout', async () => {
    const [bo, cy, dan] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan')];
    await admet(ana, bo, true);
    await admet(ana, cy);
    await admet(ana, dan);
    await tour(ana, bo, cy, dan, ana, bo, cy, dan);
    copie(bo);
    await depose(bo, 'team', suite(bo, TEAM, dernier(ana, 'team', bo), 1));
    await tour(ana);
    remet(bo);
    await bo.call('team.removeMember', { memberId: (await bo.equipe()).members.find((m) => m.name === 'Cy')!.id });
    await tour(bo, dan);
    await force(cy, [[], []]);
    await tours(8, ana, dan);
    expect(await noms(dan)).toEqual(await noms(ana));
    expect(liens(dan, cy)).toEqual(liens(ana, cy));
    expect([attente(ana), attente(dan)]).toEqual([0, 0]);
  }, 240_000);

  it('la date de l’une ne refuse pas chez les uns ce que les autres acceptent', async () => {
    const { bo, cy } = await trois();
    const last = dernier(ana, 'team', bo);
    const [n, avant] = [(last?.seq ?? 0) + 1, last?.sha256 ?? null];
    const tard = Date.now() + 200_000;
    copie(bo);
    await depose(bo, 'team', [scelle(bo, TEAM, n, avant)]);
    await tour(ana);
    remet(bo);
    const autre = scelle(bo, TEAM, n, avant, { wall: tard });
    await depose(bo, 'team', [autre]);
    await tour(cy);
    // Dan cite la version datée du futur, sans en suivre l'horloge.
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(cy);
    const own = dernier(dan, 'team');
    await depose(dan, 'team', [scelle(dan, TEAM, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: { seq: autre.seq, sha256: autre.sha256 } } })]);
    await tours(8, cy, ana);
    const deDan = [ana, cy].map((o) => verdicts(o, [dan]));
    expect(deDan[1]).toEqual(deDan[0]);
    expect(deDan[0]).toHaveLength((own?.seq ?? 0) + 1);
    expect([attente(ana), attente(cy)]).toEqual([0, 0]);
  }, 240_000);

  it.each(['en place', 'retiré ensuite'])('%s : la fiche qu’une seule version crée, modifiée par qui l’a lue, est jugée pareil par tous', async (cas) => {
    const { bo, cy, projet, scope, P } = await projetATrois();
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await donne(projet, dan);
    await tours(2, ana, dan, cy);
    const last = dernier(ana, P, bo);
    const equipe = vu(bo, P);
    const neuve = await creation(bo, projet, 'Fiche de Bo', P);
    const [n, avant] = [(last?.seq ?? 0) + 1, last?.sha256 ?? null];
    copie(bo);
    await depose(bo, P, [scelle(bo, scope, n, avant, { rows: neuve.rows, ...equipe })]);
    await tours(1, cy);
    expect(await cy.fiches(projet)).toContain('Fiche de Bo');
    await renomme(cy, neuve.id, 'Relue par Cy');
    await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'Sous-tâche de Cy', parentId: neuve.id });
    remet(bo);
    await depose(bo, P, [scelle(bo, scope, n, avant, { ...equipe })]);
    await tours(1, dan);
    efface(bo);
    // Cy et Dan réunissent les deux versions ; Ana n'en a lu aucune.
    await tours(4, cy, dan);
    await tours(8, ana, cy, dan);
    if (cas !== 'en place') await retire('Bo');
    await tours(6, ana, cy, dan);
    expect([attente(ana), attente(cy), attente(dan)]).toEqual([0, 0, 0]);
    for (const o of [cy, dan]) {
      expect(await o.fiches(projet), o.nom).toEqual(await ana.fiches(projet));
      expect(verdicts(o, [ana, cy, dan]), o.nom).toEqual(verdicts(ana, [ana, cy, dan]));
    }
  }, 240_000);

  it.each(['à temps', 'après les autres'])('l’inscription d’un membre, dans la version retenue, arrive %s : même verdict', async (quand) => {
    const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
    await admet(ana, bo, true);
    await admet(ana, cy);
    const projet = (await ana.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const { id: fiche } = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Commune' });
    await ana.call('team.shareProject', { projectId: projet, access: [] });
    await donne(projet, cy);
    await tours(2, ana, bo, cy);
    const scope = etat(ana).listProjects()[0]!;
    const P = teamScopeKey(scope);
    copie(bo);
    const last = dernier(ana, 'team', bo);
    const autre = scelle(bo, TEAM, (last?.seq ?? 0) + 1, last?.sha256 ?? null);
    const nouveau = randomUUID();
    await force(bo, [[{ kind: 'member-add', member: { id: nouveau, name: 'Zoé', personId: null, admin: false } }]]);
    await tours(1, ana);
    if (quand === 'à temps') await tours(1, cy);
    efface(bo);
    const coffre = new MemorySecretStore();
    const zoe = drawIdentity(coffre, soi(ana).team_id);
    const modif = (await profil('Modification')).id;
    const retenu = ana.s.db.get<{ seal: string }>("SELECT seal FROM team_links WHERE scope = 'team' AND device_id = ? ORDER BY seq DESC LIMIT 1", id(bo))!;
    const actes: TeamAct[][] = [
      [{ kind: 'device-add', device: deviceCard(zoe, nouveau, 'Poste Zoé') }],
      [{ kind: 'access-set', project: scope, memberId: nouveau, access: { kind: 'profile', profileId: modif }, cut: {} }],
      [{ kind: 'device-forked', first: JSON.parse(retenu.seal), second: readEnvelope(autre.bytes)!.seal }],
    ];
    await force(ana, actes);
    await retire('Bo');
    BOOK_TIMES.relayMs = 3_600_000;
    await tour(ana);
    expect(etat(ana).refusedActs.size).toBe(0);
    // Zoé écrit dans le projet sans dire qu'elle a reçu le lot de Bo.
    const key = cle(ana, scope);
    const rows: TeamRow[] = [{ table: 'items', kind: 'update', key: [fiche], cells: [{ column: 'title', value: 'Titre de Zoé' }] }];
    const { bytes } = sealOp(zoe,
      { format: 'project-os/team-op', version: 1, teamId: soi(ana).team_id, scope, deviceId: zoe.deviceId, seq: 1, previous: null, stamp: formatHlc({ wall: Date.now() + 5000, counter: 0, node: zoe.deviceId }), seen: deSes(ana, P), teamSeen: deSes(ana, 'team', id(bo)), keyId: key.keyId },
      { id: randomUUID(), gestureId: randomUUID(), memberId: nouveau, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows, files: [], acts: [] }, key.key);
    await openTeamTransport(ana.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(ana).team_id, deviceId: zoe.deviceId }).append(P, 1, [bytes], signal);
    await tours(2, cy, ana);
    BOOK_TIMES.relayMs = 0;
    const lu = (o: Ordinateur) => o.s.db.get('SELECT state, reason FROM team_ops WHERE scope = ? AND device_id = ?', P, zoe.deviceId);
    await tours(8, ana, cy);
    expect(liens(cy, bo)).toEqual(liens(ana, bo));
    expect(lu(cy)).toEqual(lu(ana));
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
  }, 240_000);

  const GRAINES = process.env.EQUIPE_GRAINE ? process.env.EQUIPE_GRAINE.split(',').map(Number) : [5, 107];
  it.each(GRAINES)('au hasard des lectures et des versions, tirage %i : même équipe, même projet', async (graine) => {
    const h = hasard(graine);
    const { bo, cy, projet, scope, P } = await projetATrois();
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await donne(projet, dan);
    await tours(2, ana, dan, cy);
    const honnetes = [ana, cy, dan];
    const equipe = vu(bo, P);
    const versions = ['une', 'autre'].map((nom) => ({ nom, derniers: { team: dernier(ana, 'team', bo), [P]: dernier(ana, P, bo) } as Record<string, Lot | { seq: number; sha256: string } | undefined> }));
    for (const v of versions) copie(bo, v.nom);
    for (let i = 0; i < 24; i++) {
      const geste = h.nombre(10);
      const o = h.parmi(honnetes)!;
      if (geste < 4) {
        const v = h.parmi(versions)!;
        const [cle_, de] = h.nombre(4) === 0 ? (['team', TEAM] as const) : ([P, scope] as const);
        const was = v.derniers[cle_];
        const rows = de === TEAM ? [] : (await creation(bo, projet, `Version ${v.nom} ${i}`, P)).rows;
        remet(bo, v.nom);
        const lot = scelle(bo, de, (was?.seq ?? 0) + 1, was?.sha256 ?? null, { rows, ...(was || de === TEAM ? {} : equipe), wall: Date.now() + h.nombre(120_000) });
        await depose(bo, cle_, [lot]);
        v.derniers[cle_] = lot;
        copie(bo, v.nom);
      } else if (geste < 5) efface(bo);
      else if (geste < 6) await o.call('items.create', { projectId: projet, typeKey: 'action', title: `Fiche ${i} de ${o.nom}` }).catch(() => undefined);
      else if (geste < 9) {
        const fiches = await o.call('items.list', { projectId: projet });
        const deBo = fiches.filter((f) => f.title.startsWith('Version'));
        await renomme(o, h.parmi(deBo.length > 0 ? deBo : fiches)!.id, `Titre ${i} de ${o.nom}`).catch(() => undefined);
      }
      await tours(1, h.parmi(honnetes)!);
    }
    if (h.nombre(2) === 0) await retire('Bo').catch(() => undefined);
    await tours(10, ...honnetes);
    for (const o of [cy, dan]) {
      expect(verdicts(o, honnetes), o.nom).toEqual(verdicts(ana, honnetes));
      expect(await o.fiches(projet), o.nom).toEqual(await ana.fiches(projet));
      expect(await noms(o), o.nom).toEqual(await noms(ana));
    }
    expect(honnetes.map(attente)).toEqual([0, 0, 0]);
  }, 480_000);
});

describe('un envoi redonné', () => {
  it('abîmé une fois dans le dossier, il est refait', async () => {
    const { bo, cy } = await trois();
    copie(bo);
    await force(bo, [[], []]);
    await tour(ana);
    remet(bo);
    await nouveauProfil();
    await tours(1, ana, cy, ana, ana);
    const donnes = await exemplaires(ana);
    const cibles = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).filter((f) => donnes.some((n) => f.includes(n)));
    expect(cibles.length).toBeGreaterThan(0);
    for (const f of cibles) writeFileSync(f, readFileSync(f).fill(120));
    await tours(8, cy, ana);
    expect(await profils(cy)).toContain('Neuf');
    expect(attente(cy)).toBe(0);
  }, 240_000);

  it('quitte le dossier une fois reçu, même si celui qui l’a redonné a redémarré', async () => {
    const { bo, cy } = await trois();
    copie(bo);
    await force(bo, [[], []]);
    await tour(ana);
    remet(bo);
    await nouveauProfil();
    await tours(1, ana, cy, ana, ana);
    expect((await exemplaires(ana)).length).toBeGreaterThan(0);
    await ana.call('workspace.close');
    await ana.demarre(false);
    await tours(5, cy, ana);
    expect(await profils(cy)).toContain('Neuf');
    expect(await exemplaires(ana)).toEqual([]);
    expect(ana.s.db.all('SELECT name FROM team_given')).toEqual([]);
  }, 240_000);

  it.each(['sans', 'avec'])('cité aussi sous un numéro inventé, %s exemplaire sous ce faux nom : il se reprend quand même', async (faux) => {
    const { bo, cy } = await trois();
    await force(bo, [[], []]);
    await tour(ana, cy);
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await force(bo, [[], []]);
    await tour(ana, cy);
    const cible = dernier(ana, 'team', bo)!;
    efface(bo);
    await nouveauProfil();
    await tour(ana, cy);
    const [own, invente] = [dernier(cy, 'team'), { seq: 9_999, sha256: cible.sha256 }];
    await depose(cy, 'team', [scelle(cy, TEAM, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: invente } })]);
    const { envelope } = ana.s.db.get<{ envelope: string }>("SELECT envelope FROM team_kept WHERE scope = 'team' AND device_id = ? AND seq = ?", id(bo), cible.seq)!;
    if (faux === 'avec') await depot(cy).putBlob(exemplaire(cy, 'team', bo, invente), Buffer.from(envelope, 'utf8'), signal);
    await tours(6, dan, ana);
    expect(await profils(dan)).toContain('Neuf');
  }, 240_000);
});

describe('un ordinateur écarté', () => {
  it('un lot lointain, cité par un complice puis déposé, ne fait pas lire la suite', async () => {
    const { bo, cy } = await trois();
    const vieille = cle(bo);
    const loin = scelle(bo, TEAM, 100_000, 'e'.repeat(64));
    const own = dernier(cy, 'team');
    await depose(cy, 'team', [scelle(cy, TEAM, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: { seq: loin.seq, sha256: loin.sha256 } } })]);
    await tour(ana);
    for (const nom of ['Bo', 'Cy']) await retire(nom);
    await tour(ana, ana);
    const avant = lus(ana, bo);
    const chezBo = depot(bo) as unknown as { placeRun(scope: string, run: { from: number; to: number; envelopes: Uint8Array[] }, signal: AbortSignal): Promise<void> };
    await chezBo.placeRun('team', { from: loin.seq, to: loin.seq, envelopes: [loin.bytes] }, signal);
    await depose(bo, 'team', suite(bo, TEAM, dernier(ana, 'team', bo), 20, vieille)).catch(() => undefined);
    await tours(4, ana);
    expect(lus(ana, bo)).toBe(avant);
  }, 240_000);

  it('par un administrateur, écarté lui-même ensuite par un autre : dossiers effacés, tous lisent la même équipe', async () => {
    const [bo, cy, dan] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan')];
    await admet(ana, bo, true);
    await admet(ana, cy);
    await admet(ana, dan);
    await tour(ana, bo, cy, dan, ana, bo, cy, dan);
    await bo.call('team.removeMember', { memberId: (await bo.equipe()).members.find((m) => m.name === 'Cy')!.id });
    await force(cy, [[], []]);
    await tour(ana, bo, dan);
    await retire('Bo');
    await nouveauProfil();
    await tour(ana);
    for (const o of [bo, cy]) efface(o);
    await tours(6, ana, dan);
    expect(await noms(dan)).toEqual(await noms(ana));
    expect(liens(dan, cy)).toEqual(liens(ana, cy));
    expect(await profils(dan)).toContain('Neuf');
    const eva = await ordinateur('Eva');
    await admet(ana, eva);
    await tours(5, ana, eva);
    expect(await noms(eva)).toEqual(await noms(ana));
    expect(etat(eva).wantedVersions(TEAM)).toEqual(etat(ana).wantedVersions(TEAM));
  }, 240_000);
});
