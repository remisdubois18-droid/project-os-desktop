/**
 * Équipe assemblée : ce qu'un ordinateur a lu et cite, les autres finissent par le lire aussi, même si son auteur l'a retiré du dossier. Un ordinateur
 * écarté ne se lit pas plus loin que ce que l'équipe en a reçu (D-533).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { RELAY_LIMITS } from '../../src/backend/modules/team/changes/relay';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { sealOp } from '../../src/backend/modules/team/keys/envelope';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { teamScopeKey, type TeamHeads } from '../../src/core/contracts/team';
import { formatHlc } from '../../src/core/team/hlc';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { attente, cle, copie, depose, depot, dernier, donne, efface, etat, exemplaire, exemplaires, fiches, force, id, moi, noms, profils, remet, scelle, signal, suite, TEAM, tours, trois } from '../helpers/equipe-lots';

equipeAssemblee();
const TEMPS = { ...BOOK_TIMES };
const LIMITES = { ...RELAY_LIMITS };
beforeEach(() => void (BOOK_TIMES.relayMs = 0));
afterEach(() => {
  Object.assign(BOOK_TIMES, TEMPS);
  Object.assign(RELAY_LIMITS, LIMITES);
});

describe('un envoi lu par un seul ordinateur', () => {
  it('retiré ensuite du dossier par son auteur : les autres le reçoivent, et le retrait de son auteur avec', async () => {
    const { bo, cy } = await trois();
    copie(bo);
    await force(bo, [[], [], []], cle(bo));
    await tour(ana);
    remet(bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(4, ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    expect(await profils(cy)).toContain('Neuf');
    expect(attente(cy)).toBe(0);
    expect((await passage(cy)).problem).toBeNull();
    // Qui entre plus tard, celui qui l'a redonné n'étant plus seul à le garder.
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tours(3, ana, dan);
    expect(await profils(dan)).toContain('Neuf');
  }, 240_000);

  it('le dossier d’une personne partie est effacé : qui entre ensuite lit tout', async () => {
    const { bo, cy } = await trois();
    await force(bo, [[], []], cle(bo));
    await tour(ana, cy);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tour(ana, cy);
    efface(bo);
    const dan = await ordinateur('Dan');
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Dan', personId: null, admin: false } });
    await tours(1, ana);
    await dan.call('team.join', { code, deviceLabel: 'Poste Dan', folderPath: dossier });
    await tours(1, dan, ana, dan);
    await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
    await tours(5, ana, dan);
    expect(attente(dan)).toBe(0);
    expect(await profils(dan)).toContain('Neuf');
    expect(await noms(dan)).toEqual(['Ana', 'Cy', 'Dan']);
  }, 240_000);

  it('une longue suite se rend en plusieurs passages', async () => {
    RELAY_LIMITS.lots = 2;
    const { bo, cy } = await trois();
    copie(bo);
    await force(bo, [[], [], [], [], []], cle(bo));
    await tour(ana);
    remet(bo);
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(12, ana, cy);
    expect(await profils(cy)).toContain('Neuf');
  }, 240_000);

  it('un faux exemplaire déposé sous son nom ne le cache pas', async () => {
    const { bo, cy } = await trois();
    copie(bo);
    await force(bo, [[]], cle(bo));
    await tour(ana);
    const { name } = exemplaire(ana, 'team', bo);
    remet(bo);
    await depot(bo).putBlob({ scope: 'team', kind: 'file', name }, randomBytes(400), signal);
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(4, ana, cy);
    expect(await profils(cy)).toContain('Neuf');
  }, 240_000);

  it('retiré par son auteur dans un projet : ce qui le cite se lit quand même', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await donne(projet, cy);
    await tour(ana, bo, ana, bo);
    const at = teamScopeKey(etat(ana).listProjects()[0]!);
    for (const title of ['Un', 'Deux']) {
      await bo.call('items.create', { projectId: projet, typeKey: 'action', title });
      await bo.echange();
    }
    await tour(ana);
    await depot(bo).retire(at, dernier(bo, at)!.seq - 1, signal);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tours(5, ana, cy);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Un', 'Deux', 'Honnête']));
  }, 240_000);

  it('chacun en tient une autre version, et le dossier est vidé : le double se prouve et tous continuent', async () => {
    const { bo, cy } = await trois();
    const last = dernier(ana, 'team', bo);
    copie(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 1));
    await tour(cy);
    remet(bo);
    await depose(bo, 'team', suite(bo, TEAM, last, 2));
    await tour(ana);
    remet(bo);
    BOOK_TIMES.versionsMs = 0;
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(6, ana, cy);
    await ana.call('team.removeMember', { memberId: (await ana.equipe()).members.find((m) => m.name === 'Bo')!.id });
    await tours(6, ana, cy);
    expect(await profils(cy)).toContain('Neuf');
  }, 240_000);

  it('dans un projet dont l’accès est retiré puis rendu, le dossier de l’auteur effacé entre-temps', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    await donne(projet, cy);
    await tour(ana, bo, cy, ana, bo, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: moi(cy).self()!.member_id, access: { kind: 'none' } });
    await tours(2, ana, cy, bo);
    for (const title of ['Un', 'Deux']) {
      await bo.call('items.create', { projectId: projet, typeKey: 'action', title });
      await bo.echange();
    }
    await tours(2, ana, cy);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    await tours(2, ana, cy);
    efface(bo);
    await donne(projet, cy);
    await tours(6, ana, cy);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
  }, 240_000);

  it('rien ne se redépose tant que chacun lit le dossier', async () => {
    const { bo, cy } = await trois();
    await force(bo, [[]], cle(bo));
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(4, ana, cy, bo);
    expect(await exemplaires(ana)).not.toContain(exemplaire(ana, 'team', bo).name);
  }, 240_000);

  it('dire à tort n’avoir rien reçu ne fait redéposer qu’une fois', async () => {
    const { bo, cy } = await trois();
    await force(bo, Array.from({ length: 10 }, () => []), cle(bo));
    await tour(ana, cy, ana, cy);
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tour(ana, cy, ana, cy);
    await depot(cy).acknowledge({ team: { [id(ana)]: dernier(cy, 'team', ana)!.seq } }, signal);
    await tours(3, ana);
    const { name } = exemplaire(ana, 'team', bo);
    expect(await exemplaires(ana)).toContain(name);
    const lit = vi.spyOn(FolderTransport.prototype, 'getBlob');
    await passage(ana);
    const comparaisons = fiches();
    expect(lit.mock.calls.filter(([{ name: lu }]) => !comparaisons.has(lu)).length).toBeLessThan(3);
    lit.mockRestore();
    // Une fois reçus pour de bon, les exemplaires d'ici partent.
    await force(ana, [[]], cle(ana));
    await tours(4, cy, ana);
    expect(await exemplaires(ana)).not.toContain(name);
  }, 240_000);
});

describe('un ordinateur écarté', () => {
  it('ne se lit pas plus loin que ce que l’équipe en a reçu', async () => {
    const { bo, cy } = await trois();
    const vieille = cle(bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana, cy);
    const lus = (o: Ordinateur) => o.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_links WHERE device_id = ?', id(bo))!.n;
    const avant = [ana, cy].map(lus);
    await force(bo, Array.from({ length: 5 }, () => []), vieille);
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tour(ana, cy, ana, cy);
    expect([ana, cy].map(lus)).toEqual(avant);
    expect(await profils(cy)).toContain('Neuf');
    // Qui arrive ensuite n'en lit pas plus.
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(dan, ana, dan);
    expect(lus(dan)).toBe(avant[0]);
    expect(await profils(dan)).toContain('Neuf');
  }, 240_000);

  it('ce qu’un membre en place en a lu avant de connaître le retrait se lit chez tous', async () => {
    const { bo, cy } = await trois();
    const vieille = cle(bo);
    // Cy reçoit un lot qu'Ana n'a pas encore quand elle retire Bo.
    await force(bo, [[]], vieille);
    await tour(cy);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana);
    expect([dernier(ana, 'team', bo), dernier(cy, 'team', bo)?.seq]).toEqual([undefined, 1]);
    await force(cy, [[]], cle(cy));
    await tours(4, cy, ana);
    expect(attente(ana)).toBe(0);
    expect(dernier(ana, 'team', cy)).toEqual(dernier(cy, 'team'));
  }, 240_000);

  it('un envoi arrivé tard, cité par une personne retirée ensuite : qui entre lit le même projet', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await donne(projet, cy);
    await tour(ana, bo, cy, ana, bo, cy);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Connue de tous' });
    await tour(bo, ana, cy);
    copie(bo);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Vu par Cy seul' });
    await tour(bo, cy);
    copie(bo, 'complet');
    remet(bo); // la synchronisation n'a pas encore apporté ce lot à Ana
    await ana.call('team.removeMember', { memberId: (await ana.equipe()).members.find((m) => m.name === 'Bo')!.id });
    await tour(ana);
    remet(bo, 'complet'); // le voilà
    await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête de Cy' });
    await tours(3, cy, ana);
    expect(await ana.fiches(projet)).toContain('Honnête de Cy');
    await ana.call('team.removeMember', { memberId: (await membre(cy)).id });
    await tours(3, ana);
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await donne(projet, dan);
    await tours(6, ana, dan);
    expect(await dan.fiches(projet)).toEqual(await ana.fiches(projet));
  }, 240_000);

  it('une citation inventée ne fait pas lire la suite', async () => {
    const { bo, cy } = await trois();
    const vieille = cle(bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana, cy);
    const own = dernier(cy, 'team');
    await depose(cy, 'team', [scelle(cy, TEAM, (own?.seq ?? 0) + 1, own?.sha256 ?? null, { seen: { [id(bo)]: { seq: 9_999, sha256: 'a'.repeat(64) } } })]);
    await tour(ana);
    await force(bo, Array.from({ length: 20 }, () => []), vieille);
    await tour(ana, ana);
    expect(ana.s.db.get<{ n: number }>("SELECT count(*) AS n FROM team_links WHERE scope = 'team' AND device_id = ?", id(bo))!.n).toBe(0);
  }, 240_000);

  it('deux personnes écartées qui se citent n’arrêtent personne', async () => {
    const { bo, cy } = await trois();
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(ana, dan, ana);
    copie(bo);
    await force(bo, [[]], cle(bo));
    await tour(cy);
    await force(cy, [[]], cle(cy));
    remet(bo);
    await tour(ana, dan);
    for (const nom of ['Bo', 'Cy']) await ana.call('team.removeMember', { memberId: (await ana.equipe()).members.find((m) => m.name === nom)!.id });
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await tours(4, ana, dan);
    expect(await profils(dan)).toContain('Neuf');
    expect(await noms(dan)).toEqual(['Ana', 'Dan']);
    expect((await passage(dan)).problem).toBeNull();
    const eva = await ordinateur('Eva');
    await admet(ana, eva);
    await tours(3, ana, eva);
    expect(await noms(eva)).toEqual(['Ana', 'Dan', 'Eva']);
  }, 240_000);

  it('l’envoi qu’il a fait citer une version inventée ne retient plus personne une fois jugé par un autre', async () => {
    const { bo, projet } = await projetPartage();
    const [bo2, cy] = [await ordinateur('Bo2'), await ordinateur('Cy')];
    await admet(bo, bo2, false, (await membre(bo)).id);
    await admet(ana, cy);
    await donne(projet, cy);
    await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Fiche de Bo' });
    await tour(bo, ana, bo2);
    const scope = etat(ana).listProjects()[0]!;
    const at = teamScopeKey(scope);
    await force(bo2, [[{ kind: 'device-remove', deviceId: id(bo), cut: { [at]: {} } }]], cle(bo2));
    await tour(bo2);
    const ring = moi(bo2).ring();
    const keyId = etat(bo2).keyIdsOf(scope).findLast((x) => ring.get(scope, x) !== null)!;
    const seen: TeamHeads = { [id(bo)]: { seq: dernier(bo, at)!.seq, sha256: 'f'.repeat(64) } };
    const { bytes } = sealOp(
      moi(bo2).identity(),
      { format: 'project-os/team-op', version: 1, teamId: soi(bo2).team_id, scope, deviceId: id(bo2), seq: 1, previous: null, stamp: formatHlc({ wall: Date.now() + 1000, counter: 0, node: id(bo2) }), seen, teamSeen: teamChangesOf(bo2.s).heads('team'), keyId },
      { id: randomUUID(), gestureId: randomUUID(), memberId: moi(bo2).self()!.member_id, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [] },
      ring.get(scope, keyId)!,
    );
    await depot(bo2).append(at, 1, [bytes], signal);
    await tours(2, ana);
    await ana.call('team.removeDevice', { deviceId: id(bo2) });
    await tours(2, ana);
    await ana.call('team.removeDevice', { deviceId: id(bo) });
    await tours(2, ana);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    await tours(4, ana, cy);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Fiche de Bo', 'Honnête']));
  }, 240_000);
});
