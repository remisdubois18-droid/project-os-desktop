/**
 * Équipe assemblée face à un membre, un ancien administrateur ou un ordinateur volé qui emploie un client modifié (D-533, D-542) : personne d'autre n'est
 * arrêté, rien n'est lu ni écrit après un retrait, et l'écran dit ce qui attend.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { VERSIONS_LIMITS } from '../../src/backend/modules/team/changes/versions-note';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { contentName, notePlace } from '../../src/backend/modules/team/keys/content';
import { deviceCard, openOp, readEnvelope, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { drawIdentity, type DeviceIdentity } from '../../src/backend/modules/team/keys/identity';
import { closeScopeKey, drawScopeKey, type ScopeKey } from '../../src/backend/modules/team/keys/scope-keys';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { teamPort } from '../../src/backend/modules/team/members/ports';
import { EXCHANGE_TIMES, openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import type { TeamLedger } from '../../src/backend/modules/team/transport/ledger';
import { TEAM_LIMITS, teamScopeKey, type TeamAct, type TeamHeads, type TeamScope, type TeamTransport } from '../../src/core/contracts/team';
import { formatHlc } from '../../src/core/team/hlc';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, portee, profil, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const signal = new AbortController().signal;
const TEAM: TeamScope = { kind: 'team' };
const moi = (o: Ordinateur) => new Membership(o.s, o.coffre);
const etat = (o: Ordinateur) => moi(o).state()!;
const carte = (o: Ordinateur) => etat(o).listDevices().find((d) => d.device.id === soi(o).device_id)!.device;
const cleEnService = (o: Ordinateur, scope: TeamScope = TEAM) => moi(o).ring().current(etat(o), scope);
const noms = async (o: Ordinateur) => (await o.equipe()).members.map((m) => m.name);
/** Client modifié : écrit ces actes sans essai à blanc, sous la clé voulue. */
function force(o: Ordinateur, acts: TeamAct[], key?: ScopeKey): void {
  o.marque();
  const m = moi(o);
  o.s.tx(() => void teamPort(o.s, 'log').write({ method: 'pirate', acts, memberId: m.self()!.member_id, identity: m.identity(), key: key ?? cleEnService(o)! }));
}
const remise = (o: Ordinateur, scope: TeamScope, key: ScopeKey, a: Ordinateur[], fausse = false): TeamAct => ({
  kind: 'key-turn', scope, keyId: key.keyId,
  for: a.map((x) => closeScopeKey(fausse ? { keyId: key.keyId, key: randomBytes(32) } : key, { teamId: soi(o).team_id, scope }, carte(x))),
});
const depot = (o: Ordinateur, deviceId: string): TeamTransport => openTeamTransport(o.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(o).team_id, deviceId });
const lot = (who: DeviceIdentity, scope: TeamScope, key: ScopeKey, seen: TeamHeads) =>
  sealOp(who, { format: 'project-os/team-op', version: 1, teamId: who.teamId, scope, deviceId: who.deviceId, seq: 1, previous: null, stamp: formatHlc({ wall: Date.now() + 1000, counter: 0, node: who.deviceId }), seen, teamSeen: {}, keyId: key.keyId },
    { id: randomUUID(), gestureId: randomUUID(), memberId: randomUUID(), method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [] }, key.key).bytes;
const dernier = (o: Ordinateur, scope: string) => o.s.db.get<{ envelope: string; seq: number; sha256: string }>('SELECT envelope, seq, sha256 FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq DESC LIMIT 1', scope, soi(o).device_id)!;
const lit = (envelope: string, key: Uint8Array) => JSON.stringify(openOp(readEnvelope(Buffer.from(envelope))!.envelope, key));
/** Lot de l'équipe qui en cite un qui n'existe pas, ou dont l'empreinte est fausse : il attend chez tous ceux qui le lisent. */
async function attend(o: Ordinateur, acts: TeamAct[], seen: TeamHeads, key = cleEnService(o)!): Promise<void> {
  const { device_id: deviceId, team_id: teamId, member_id: memberId } = moi(o).self()!;
  const t = depot(o, deviceId);
  const tete = (await t.heads(signal)).find((h) => h.scope === 'team' && h.deviceId === deviceId);
  const { bytes } = sealOp(moi(o).identity(), { format: 'project-os/team-op', version: 1, teamId, scope: TEAM, deviceId, seq: (tete?.seq ?? 0) + 1, previous: tete?.sha256 ?? null, stamp: formatHlc({ wall: Date.now(), counter: 0, node: deviceId }), seen, teamSeen: {}, keyId: key.keyId },
    { id: randomUUID(), gestureId: randomUUID(), memberId, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts }, key.key);
  await t.append('team', (tete?.seq ?? 0) + 1, [bytes], signal);
}
async function trois() {
  const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
  await admet(ana, bo);
  await admet(ana, cy);
  await tour(ana, bo, cy, ana, bo, cy);
  return { bo, cy };
}

describe('un membre ne peut pas arrêter les autres', () => {
  it('un lot fermé avec une clé remise à une seule personne : elle la remet à tous', async () => {
    const { bo, cy } = await trois();
    const k = drawScopeKey();
    force(bo, [remise(bo, TEAM, k, [ana, bo]), remise(bo, TEAM, k, [cy], true)]);
    force(bo, [], k);
    await tour(bo, ana);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana, cy);
    expect([await noms(ana), await noms(cy)]).toEqual([['Ana', 'Cy'], ['Ana', 'Cy']]);
    expect(cleEnService(cy)?.keyId).toBe(cleEnService(ana)!.keyId);
    for (const o of [ana, cy]) expect(cleEnService(o)?.keyId).not.toBe(k.keyId);
    // La clé est remise une fois, pas à chaque passage.
    const avant = dernier(ana, 'team').seq;
    await tour(ana, cy, ana, cy);
    expect(dernier(ana, 'team').seq).toBe(avant);
  }, 120_000);
  it('de même dans un projet', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo, cy, ana, bo, cy);
    const scope = etat(ana).listProjects()[0]!;
    const k = drawScopeKey();
    force(bo, [remise(bo, scope, k, [ana, bo])]);
    // La clé en service n'est plus la sienne : son client ferme ses fiches avec la clé qu'il a choisie.
    const bon = cleEnService(bo, scope)!;
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Fermée à part' });
    await bo.echange();
    const { envelope, seq } = dernier(bo, teamScopeKey(scope));
    const lue = readEnvelope(Buffer.from(envelope))!.envelope;
    const autre = sealOp(moi(bo).identity(), { ...lue.header, keyId: k.keyId }, openOp(lue, bon.key)!, k.key);
    // Remplacé dans le dossier avant que quiconque ne l'ait lu.
    const chezBo = join(dossier, '.project-os-equipe', soi(bo).device_id);
    rmSync(chezBo, { recursive: true });
    const t = depot(bo, soi(bo).device_id);
    for (const s of ['team', teamScopeKey(scope)]) {
      const lots = bo.s.db.all<{ envelope: string }>('SELECT envelope FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', s, soi(bo).device_id).map((r): Buffer => Buffer.from(r.envelope));
      if (s !== 'team') lots[seq - 1] = autre.bytes;
      await t.append(s, 1, lots, signal);
    }
    await ana.echange();
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    await tour(ana, cy, ana, cy);
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Fermée à part', 'Honnête']));
  }, 120_000);

  it.each([false, true])('deux versions d’un lot, une par lecteur : la preuve passe devant ce qu’elle retient (fausse preuve posée avant : %s)', async (fausse) => {
    const { bo, cy } = await trois();
    if (fausse) {
      const { seal } = readEnvelope(Buffer.from(dernier(ana, 'team').envelope))!;
      const faux = (tag: number) => ({ ...seal, header: { ...seal.header, deviceId: soi(bo).device_id, seq: 1 }, tag: Buffer.alloc(16, tag).toString('base64') });
      force(bo, [{ kind: 'device-forked', first: faux(1), second: faux(2) }]);
      await tour(bo, ana, cy);
    }
    const chezBo = join(dossier, '.project-os-equipe', soi(bo).device_id);
    const avant = join(env.root, 'avant');
    cpSync(chezBo, avant, { recursive: true });
    const cle = cleEnService(bo)!;
    force(bo, []);
    await tour(bo, ana);
    const a = dernier(bo, 'team');
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await passage(ana);
    rmSync(chezBo, { recursive: true });
    cpSync(avant, chezBo, { recursive: true });
    const { envelope } = readEnvelope(Buffer.from(a.envelope))!;
    const b = sealOp(moi(bo).identity(), envelope.header, { ...openOp(envelope, cle.key)!, id: randomUUID() }, cle.key);
    await depot(bo, soi(bo).device_id).append('team', a.seq, [b.bytes], signal);
    await tour(cy, ana);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    for (let i = 0; i < 3; i++) await tour(ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    expect((await cy.equipe()).profiles.map((p) => p.name)).toContain('Neuf');
    expect(etat(cy).refusedActs).toEqual(etat(ana).refusedActs);
  }, 120_000);

  it.each([false, true])('trop d’ordinateurs à lui : l’équipe n’en admet que quelques-uns (chacun écrit aussi, limite ramenée à 8 : %s)', async (ecrivent) => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo, ana, bo);
    const { member_id: memberId, team_id: teamId } = moi(bo).self()!;
    const coffre = new MemorySecretStore();
    const siens = Array.from({ length: ecrivent ? 9 : 513 }, () => drawIdentity(coffre, teamId));
    force(bo, siens.map((i) => ({ kind: 'device-add', device: deviceCard(i, memberId, 'x') })));
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    if (ecrivent) {
      const { sha256, seq } = dernier(bo, 'team');
      for (const i of siens) await depot(bo, i.deviceId).append('team', 1, [lot(i, TEAM, cleEnService(bo)!, { [soi(bo).device_id]: { seq, sha256 } })], signal);
      Object.assign(TEAM_LIMITS, { devices: 8 });
    }
    await ana.echange();
    expect((await ana.equipe()).members.find((m) => m.id === memberId)!.devices).toHaveLength(7);
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    await ana.call('team.removeMember', { memberId });
    await ana.echange();
    await ana.call('team.saveProfile', { profileId: null, name: 'Encore', cells: {} });
    expect(await noms(ana)).toEqual(['Ana']);
  }, 240_000);
  it('plusieurs complices remplissent l’équipe : un administrateur retire et inscrit encore', async () => {
    const { bo, cy } = await trois();
    const coffre = new MemorySecretStore();
    // Douze ordinateurs vont écrire : plus que n'en cite un en-tête.
    Object.assign(TEAM_LIMITS, { devices: 5 });
    for (const o of [bo, cy]) {
      const siens = Array.from({ length: 6 }, () => drawIdentity(coffre, soi(o).team_id));
      force(o, siens.map((i) => ({ kind: 'device-add', device: deviceCard(i, moi(o).self()!.member_id, 'x') })));
      await o.echange();
      const { sha256, seq } = dernier(o, 'team');
      for (const i of siens) await depot(o, i.deviceId).append('team', 1, [lot(i, TEAM, cleEnService(o)!, { [soi(o).device_id]: { seq, sha256 } })], signal);
    }
    await ana.echange();
    for (const o of [bo, cy]) await ana.call('team.removeMember', { memberId: moi(o).self()!.member_id });
    await tour(ana, ana);
    expect(await noms(ana)).toEqual(['Ana']);
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(ana, dan);
    expect(await noms(dan)).toEqual(['Ana', 'Dan']);
  }, 240_000);
  it('l’administrateur qui les a inscrits est retiré ensuite : les ordinateurs gardés sont les mêmes partout', async () => {
    const eve = await ordinateur('Eve');
    const cy = await ordinateur('Cy');
    const bo = await ordinateur('Bo');
    await admet(ana, eve, true);
    await admet(ana, cy);
    await tour(ana, eve, cy, ana, eve, cy);
    await admet(eve, bo);
    await tour(eve, bo, ana, cy, eve, bo);
    const coffre = new MemorySecretStore();
    const siens = Array.from({ length: 9 }, () => drawIdentity(coffre, soi(bo).team_id));
    force(bo, siens.map((i) => ({ kind: 'device-add', device: deviceCard(i, moi(bo).self()!.member_id, 'x') })));
    // Cy reçoit les ajouts avant le retrait, Ana après l'avoir décidé.
    await tour(bo, cy);
    await ana.call('team.removeMember', { memberId: moi(eve).self()!.member_id });
    await tour(ana, cy, bo, ana, cy, bo);
    const gardes = (o: Ordinateur) => etat(o).listDevices().map((d) => `${d.device.id} ${d.removed}`).sort();
    expect(gardes(ana)).toHaveLength(4 + 6);
    expect(gardes(cy)).toEqual(gardes(ana));
    expect(gardes(bo)).toEqual(gardes(ana));
    expect(gardes(ana).filter((d) => d.endsWith('true'))).toHaveLength(1);
  }, 120_000);
  it('au bout de sa part, une personne honnête apprend quoi faire', async () => {
    const { bo } = await trois();
    const coffre = new MemorySecretStore();
    const ajoute = () => moi(bo).commit('essai', [{ kind: 'device-add', device: deviceCard(drawIdentity(coffre, soi(bo).team_id), moi(bo).self()!.member_id, 'x') }]);
    bo.marque();
    for (let i = 0; i < 6; i++) bo.s.tx(ajoute);
    expect(() => bo.s.tx(ajoute)).toThrow(/Un administrateur de l’équipe peut en ajouter/);
  }, 120_000);

  it('une clé remise à un ordinateur inventé reste en service', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await tour(cy, ana, bo);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, cy, bo, ana, cy, bo);
    const scope = etat(ana).listProjects()[0]!;
    const cle = cleEnService(cy, scope)!;
    force(cy, [{ kind: 'key-turn', scope, keyId: cle.keyId, for: [closeScopeKey(cle, { teamId: soi(cy).team_id, scope }, { id: randomUUID(), exchangeKey: carte(ana).exchangeKey })] }]);
    await tour(cy, bo);
    expect(cleEnService(bo, scope)?.keyId).toBe(cle.keyId);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Part tout de suite' });
    expect((await passage(bo)).toSend).toBe(0);
  }, 120_000);

  it('un texte long remis à un seul poste, puis retiré du dossier : ce poste le redépose', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, bo, cy, ana, bo, cy);
    Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
    const item = await bo.call('items.get', { id: fiche });
    await bo.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, description: 'mot '.repeat(2_000) } });
    await tour(bo, ana);
    const contenus = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes(soi(bo).device_id) && f.parentPath.includes('contenus'));
    expect(contenus.length).toBeGreaterThan(0);
    for (const f of contenus) rmSync(join(f.parentPath, f.name));
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Honnête' });
    const rythme = BOOK_TIMES.textsMs;
    BOOK_TIMES.textsMs = 0;
    try {
      await tour(ana, cy, cy);
    } finally {
      BOOK_TIMES.textsMs = rythme;
    }
    expect(await cy.fiches(projet)).toContain('Honnête');
    expect((await cy.call('items.get', { id: fiche })).fields.description).toContain('mot mot');
  }, 120_000);
  it('un texte long disparu du dossier avant que personne ne l’ait lu : son auteur le remet', async () => {
    const { bo, fiche } = await projetPartage();
    Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
    const contenus = () => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes('contenus') && f.parentPath.includes(soi(ana).device_id));
    const avant = new Set(contenus().map((f) => f.name));
    const item = await ana.call('items.get', { id: fiche });
    await ana.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, description: 'mot '.repeat(2_000) } });
    await tour(ana);
    const neufs = contenus().filter((f) => !avant.has(f.name));
    expect(neufs.length).toBeGreaterThan(0);
    for (const f of neufs) rmSync(join(f.parentPath, f.name));
    await renomme(ana, fiche, 'Écrit après le texte');
    await tour(ana, bo);
    expect((await bo.call('items.get', { id: fiche })).title).not.toBe('Écrit après le texte');
    const rythme = BOOK_TIMES.textsMs;
    BOOK_TIMES.textsMs = 0;
    try {
      await tour(ana, bo, bo);
    } finally {
      BOOK_TIMES.textsMs = rythme;
    }
    const recu = await bo.call('items.get', { id: fiche });
    expect(recu.title).toBe('Écrit après le texte');
    expect(recu.fields.description).toContain('mot mot');
  }, 120_000);
  it('… et le remet encore après une base restaurée, quand son ordinateur a pris une identité neuve', async () => {
    const { bo, fiche } = await projetPartage();
    Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
    const item = await bo.call('items.get', { id: fiche });
    await bo.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, description: 'mot '.repeat(2_000) } });
    await tour(bo);
    await bo.call('workspace.close');
    const copie = join(env.root, 'copie');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    // Deux lots partis après la copie : au retour, l'équipe en sait plus que cette base.
    await renomme(bo, fiche, 'Parti après la copie');
    await tour(bo, ana);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    cpSync(copie, bo.espace, { recursive: true });
    await bo.demarre(false);
    const avant = soi(bo).device_id;
    for (let i = 0; i < 4; i++) await tour(bo, ana);
    expect(soi(bo).device_id).not.toBe(avant);
    // Parti sous l'ancienne identité, puis disparu : la neuve le remet.
    const projet = teamScopeKey(etat(ana).listProjects()[0]!).slice(8);
    const contenus = () => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes('contenus') && f.parentPath.includes(projet));
    expect(contenus().length).toBeGreaterThan(0);
    for (const f of contenus()) rmSync(join(f.parentPath, f.name));
    const rythme = BOOK_TIMES.textsMs;
    BOOK_TIMES.textsMs = 0;
    try {
      await tour(bo);
    } finally {
      BOOK_TIMES.textsMs = rythme;
    }
    expect(contenus().map((f) => f.parentPath.includes(soi(bo).device_id))).toContain(true);
  }, 120_000);
  it('un texte redéposé, puis effacé pour de bon, quitte les postes au ménage et ne repart plus', async () => {
    const { bo, projet, fiche } = await projetPartage();
    Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
    const contenus = () => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes('contenus') && f.parentPath.includes(teamScopeKey(etat(ana).listProjects()[0]!).slice(8)));
    const avant = contenus().length;
    const item = await bo.call('items.get', { id: fiche });
    await bo.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, description: 'mot '.repeat(2_000) } });
    await tour(bo, ana);
    const effaces = () => { for (const f of contenus()) rmSync(join(f.parentPath, f.name)); };
    expect(contenus().length).toBeGreaterThan(avant);
    effaces();
    const rythme = BOOK_TIMES.textsMs;
    BOOK_TIMES.textsMs = 0;
    try {
      await tour(ana);
      expect(contenus().some((f) => f.parentPath.includes(soi(ana).device_id))).toBe(true);
      await ana.call('items.delete', { id: fiche, rev: (await ana.call('items.get', { id: fiche })).rev });
      await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: fiche }] });
      await tour(ana, bo, ana, bo);
      const cle = portee(ana);
      const textes = (o: Ordinateur) => o.s.db.get<{ n: number }>("SELECT count(*) AS n FROM team_texts WHERE text LIKE '%mot mot%'")!.n;
      expect([textes(ana), textes(bo)]).not.toContain(0);
      const recus = (o: Ordinateur) => teamChangesOf(o.s).received()[cle]!;
      for (const [o, autre] of [[ana, bo], [bo, ana]] as const) {
        expect(teamChangesOf(o.s).tidy(cle, { deposited: 1e6, others: [{ deviceId: soi(autre).device_id, received: recus(autre), made: recus(o)[soi(autre).device_id] ?? 0, teamMade: 0 }] })).toBe(true);
        expect(textes(o)).toBe(0);
      }
      effaces();
      await tour(ana, bo, ana, bo);
      expect(contenus()).toEqual([]);
    } finally {
      BOOK_TIMES.textsMs = rythme;
    }
  }, 120_000);
});

describe('un administrateur ne garde rien de caché', () => {
  it('une clé de projet qu’il tire sans se nommer ne sert pas', async () => {
    const { bo: cy, projet } = await projetPartage();
    const eve = await ordinateur('Eve');
    await admet(ana, eve, true);
    await tour(eve, ana, cy, eve, ana, cy);
    const scope = etat(ana).listProjects()[0]!;
    const k = drawScopeKey();
    force(eve, [remise(eve, scope, k, [ana, cy])]);
    await tour(eve, ana, cy, ana, cy);
    const ecrit = async (title: string) => {
      await ana.call('items.create', { projectId: projet, typeKey: 'action', title });
      await ana.echange();
      const { envelope } = dernier(ana, teamScopeKey(scope));
      expect(lit(envelope, cleEnService(ana, scope)!.key)).toContain(title);
      expect(lit(envelope, k.key)).toBe('null');
    };
    await ecrit('Avant son retrait');
    await ana.call('team.removeMember', { memberId: (await membre(eve)).id });
    await tour(ana, cy, ana, cy);
    await ecrit('Après son retrait');
  }, 120_000);
  it('de fausses remises n’arrêtent pas les envois d’un projet', async () => {
    const { bo: cy, projet } = await projetPartage();
    const eve = await ordinateur('Eve');
    await admet(ana, eve, true);
    await tour(eve, ana, cy, eve, ana, cy);
    force(eve, [remise(eve, etat(ana).listProjects()[0]!, drawScopeKey(), [ana, cy], true)]);
    await tour(eve, ana, cy);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Parti' });
    await tour(ana, cy);
    expect(await cy.fiches(projet)).toContain('Parti');
  }, 120_000);
  it('une fausse clé de l’équipe se remplace, avant comme après son retrait', async () => {
    const eve = await ordinateur('Eve');
    const cy = await ordinateur('Cy');
    await admet(ana, eve, true);
    await admet(ana, cy);
    await tour(ana, eve, cy, ana, eve, cy);
    const vieille = cleEnService(eve)!;
    force(eve, [remise(eve, TEAM, drawScopeKey(), [ana, cy], true)]);
    await tour(eve, ana, cy);
    expect(cleEnService(cy)?.keyId).toBe(cleEnService(ana)!.keyId);
    await ana.call('team.removeMember', { memberId: moi(eve).self()!.member_id });
    await tour(ana, cy, ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    await ana.call('team.saveProfile', { profileId: null, name: 'Profil secret', cells: {} });
    await tour(ana, cy);
    expect(lit(dernier(ana, 'team').envelope, vieille.key)).toBe('null');
    expect((await cy.equipe()).profiles.map((p) => p.name)).toContain('Profil secret');
  }, 120_000);
  it('une clé juste pour l’un et fausse pour l’autre : le retrait de son auteur se lit partout', async () => {
    const eve = await ordinateur('Eve');
    const cy = await ordinateur('Cy');
    await admet(ana, eve, true);
    await admet(ana, cy);
    await tour(ana, eve, cy, ana, eve, cy);
    const k = drawScopeKey();
    force(eve, [remise(eve, TEAM, k, [ana, eve]), remise(eve, TEAM, k, [cy], true)]);
    await eve.echange();
    force(eve, [], k);
    await tour(eve, ana, cy);
    await ana.call('team.removeMember', { memberId: moi(eve).self()!.member_id });
    await tour(ana, cy, ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    expect(cleEnService(cy)?.keyId).toBe(cleEnService(ana)!.keyId);
  }, 120_000);
});

describe('retraits', () => {
  it.each([false, true])('un ordinateur retiré n’écrit plus, même si un inconnu a posé un lot (%s)', async (pose) => {
    const { bo, cy } = await trois();
    const projet = (await bo.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await bo.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Avant' });
    const scope = etat(bo).listProjects()[0]!;
    if (pose) {
      const inconnu = drawIdentity(new MemorySecretStore(), soi(bo).team_id);
      await depot(bo, inconnu.deviceId).append(teamScopeKey(scope), 1, [lot(inconnu, scope, { keyId: randomUUID(), key: Buffer.alloc(32) }, {})], signal);
    }
    await tour(bo, ana, cy, bo, ana, cy);
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await tour(ana, cy, ana, cy);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrit après le retrait' });
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    await tour(ana, cy, ana, cy);
    expect(await cy.fiches(projet)).toEqual(['Avant']);
  }, 120_000);

  it('un second ordinateur efface le travail du premier : un administrateur le rend', async () => {
    const { bo, projet } = await projetPartage();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo, bo2);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Fiche de Bo' });
    await tour(bo, ana, bo2);
    force(bo2, [{ kind: 'device-remove', deviceId: soi(bo).device_id, cut: { [portee(bo2)]: {} } }]);
    await tour(bo2, ana);
    expect(await ana.fiches(projet)).not.toContain('Fiche de Bo');
    await ana.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await tour(ana, ana);
    // Rien ne revient tout seul : ce pourrait être un ordinateur volé, écarté à raison.
    expect(await ana.fiches(projet)).not.toContain('Fiche de Bo');
    await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
    await tour(ana, ana);
    expect(await ana.fiches(projet)).toContain('Fiche de Bo');
  }, 120_000);
  it('un ordinateur volé écarté par le second, lui-même remplacé ensuite : ce que le voleur écrit ne revient pas', async () => {
    const { bo, projet } = await projetPartage();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo, bo2);
    await bo2.call('team.removeDevice', { deviceId: soi(bo).device_id });
    await bo2.echange();
    // Le voleur tait qu'il connaît le retrait.
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Du voleur' });
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    await tour(ana, ana);
    await ana.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await tour(ana, ana);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges']);
  }, 120_000);
});

describe('clés, versions et remises sans fin', () => {
  it.each([false, true])('la clé d’une personne retirée se transmet pour relire, jamais pour écrire (se nomme : %s)', async (seNomme) => {
    const { bo, cy } = await trois();
    const vieille = cleEnService(bo)!;
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await tour(ana, cy, ana, cy);
    const k = drawScopeKey();
    force(bo, [remise(bo, TEAM, k, seNomme ? [ana, bo] : [ana])], vieille);
    force(bo, [], k);
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    await tour(ana, cy, ana, cy);
    for (const o of [ana, cy]) expect(cleEnService(o)?.keyId).not.toBe(k.keyId);
    await ana.call('team.saveProfile', { profileId: null, name: 'Profil secret', cells: {} });
    await tour(ana, cy);
    expect(lit(dernier(ana, 'team').envelope, k.key)).toBe('null');
    expect((await cy.equipe()).profiles.map((p) => p.name)).toContain('Profil secret');
  }, 120_000);
  it('de même pour qui n’a jamais eu accès au projet', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await tour(ana, bo, cy, ana, bo, cy);
    const scope = etat(ana).listProjects()[0]!;
    const k = drawScopeKey();
    force(cy, [remise(cy, scope, k, [ana])]);
    await cy.echange();
    await depot(cy, soi(cy).device_id).append(teamScopeKey(scope), 1, [lot(moi(cy).identity(), scope, k, {})], signal);
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(cleEnService(o, scope)?.keyId).not.toBe(k.keyId);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Secret' });
    await bo.echange();
    expect(lit(dernier(bo, teamScopeKey(scope)).envelope, k.key)).toBe('null');
  }, 120_000);

  it.each([false, true])('deux versions d’un lot, puis le dossier ramené d’avant : ceux qui en tiennent une se les échangent (fausses citations : %s)', async (fausses) => {
    const { bo, cy } = await trois();
    const rythme = BOOK_TIMES.versionsMs;
    BOOK_TIMES.versionsMs = 0;
    try {
      if (fausses) {
        const eve = await ordinateur('Eve');
        await admet(ana, eve);
        force(bo, []);
        await tour(ana, bo, cy, eve, ana, bo, cy, eve);
        VERSIONS_LIMITS.most = 2;
        await attend(eve, [], Object.fromEntries([ana, bo].map((o) => [soi(o).device_id, { seq: 1, sha256: '0'.repeat(64) }])));
        await tour(cy);
        await ana.call('team.removeMember', { memberId: (await membre(eve)).id });
      }
      const chezBo = join(dossier, '.project-os-equipe', soi(bo).device_id);
      const avant = join(env.root, 'avant');
      cpSync(chezBo, avant, { recursive: true });
      const remet = (): void => {
        rmSync(chezBo, { recursive: true });
        cpSync(avant, chezBo, { recursive: true });
      };
      const cle = cleEnService(bo)!;
      force(bo, []);
      await tour(bo, ana);
      const a = dernier(bo, 'team');
      await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
      const { envelope } = readEnvelope(Buffer.from(a.envelope))!;
      const b = sealOp(moi(bo).identity(), envelope.header, { ...openOp(envelope, cle.key)!, id: randomUUID() }, cle.key);
      remet();
      await depot(bo, soi(bo).device_id).append('team', a.seq, [b.bytes], signal);
      await tour(cy);
      remet();
      await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
      for (let i = 0; i < 4; i++) await tour(ana, cy);
      expect(await noms(cy)).toEqual(['Ana', 'Cy']);
      expect((await cy.equipe()).profiles.map((p) => p.name)).toContain('Neuf');
      // Une fois réglé, plus rien ne s'écrit.
      const fin = [ana, cy].map((o) => dernier(o, 'team').seq);
      await tour(ana, cy, ana, cy);
      expect([ana, cy].map((o) => dernier(o, 'team').seq)).toEqual(fin);
    } finally {
      BOOK_TIMES.versionsMs = rythme;
      VERSIONS_LIMITS.most = 50;
    }
  }, 120_000);

  it('des preuves justes mais énormes, dans des lots qui attendent, n’arrêtent pas les échanges', async () => {
    const { bo, cy } = await trois();
    const gros = () => Object.fromEntries(Array.from({ length: TEAM_LIMITS.devices }, () => [randomUUID(), { seq: 1, sha256: '0'.repeat(64) }]));
    const [seen, cle] = [gros(), cleEnService(bo)!];
    const id = moi(bo).identity();
    const scelle = (seq: number) => sealOp(id, { format: 'project-os/team-op', version: 1, teamId: id.teamId, scope: TEAM, deviceId: id.deviceId, seq, previous: '0'.repeat(64), stamp: formatHlc({ wall: Date.now(), counter: 0, node: id.deviceId }), seen, teamSeen: {}, keyId: cle.keyId },
      { id: randomUUID(), gestureId: randomUUID(), memberId: randomUUID(), method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [] }, cle.key).seal;
    const preuves = Array.from({ length: 80 }, (_, i): TeamAct => ({ kind: 'device-forked', first: scelle(1_000 - i), second: scelle(1_000 - i) }));
    for (let i = 0; i < 80; i += 40) await attend(bo, preuves.slice(i, i + 40), { [soi(cy).device_id]: { seq: 9_999, sha256: '0'.repeat(64) } });
    await tour(ana, cy, ana, cy);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    expect(etat(ana).openCuts()).toEqual([]);
    const fin = dernier(ana, 'team').seq;
    await tour(ana, cy, ana);
    expect(dernier(ana, 'team').seq).toBe(fin);
  }, 240_000);
  it('un responsable qui retient la clé d’un lot que les autres citent : son accès retiré, elle se transmet', async () => {
    const { bo: cy, projet } = await projetPartage();
    const eve = await ordinateur('Eve');
    await admet(ana, eve);
    const memberId = (await membre(eve)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId, access: { kind: 'owner' } });
    await tour(ana, cy, eve, ana, cy, eve);
    const scope = etat(ana).listProjects()[0]!;
    const k = drawScopeKey();
    await depot(eve, soi(eve).device_id).append(teamScopeKey(scope), 1, [lot(moi(eve).identity(), scope, k, {})], signal);
    await attend(eve, [remise(eve, scope, k, [ana])], { [soi(cy).device_id]: { seq: 9_999, sha256: '0'.repeat(64) } });
    await tour(ana, ana);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Suivante' });
    await ana.call('team.setAccess', { projectId: projet, memberId, access: { kind: 'none' } });
    await tour(ana, cy, ana, cy);
    expect(await cy.fiches(projet)).toContain('Suivante');
  }, 120_000);

  it('la clé des premiers lots arrive après plus de deux cents autres', async () => {
    const eve = await ordinateur('Eve');
    const cy = await ordinateur('Cy');
    await admet(ana, eve, true);
    await admet(ana, cy);
    await tour(ana, eve, cy, ana, eve, cy);
    const k = drawScopeKey();
    force(eve, [remise(eve, TEAM, k, [eve, ana]), remise(eve, TEAM, k, [cy], true)]);
    await eve.echange();
    // Ana écrit beaucoup avant que son poste ne remette la clé à Cy.
    for (let i = 0; i < 205; i++) force(ana, [], k);
    await tour(ana);
    await ana.call('team.removeMember', { memberId: moi(eve).self()!.member_id });
    await tour(ana, cy, ana, cy);
    expect(await noms(cy)).toEqual(['Ana', 'Cy']);
    expect((await cy.equipe()).members).toHaveLength(2);
  }, 240_000);

  it('des milliers de fausses remises d’une personne retirée ne ralentissent pas les autres', async () => {
    const { bo, cy } = await trois();
    const vieille = cleEnService(bo)!;
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await tour(ana, cy);
    const [fausse] = (remise(bo, TEAM, drawScopeKey(), [ana], true) as Extract<TeamAct, { kind: 'key-turn' }>).for;
    force(bo, Array.from({ length: 50 }, () => ({ kind: 'key-turn' as const, scope: TEAM, keyId: randomUUID(), for: Array.from({ length: TEAM_LIMITS.devices }, () => fausse!) })), vieille);
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    await ana.echange();
    const debut = performance.now();
    for (let i = 0; i < 5; i++) await ana.echange();
    await ana.call('team.saveProfile', { profileId: null, name: 'Vite', cells: {} });
    // Bien au-dessus du temps attendu, bien en dessous de celui d'un nouvel essai de chaque remise.
    expect(performance.now() - debut).toBeLessThan(6_000);
  }, 240_000);

  it('une réserve de clés inconnues ne retarde pas la clé neuve', async () => {
    const { bo, cy } = await trois();
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    const reserve = Array.from({ length: 40 }, drawScopeKey);
    force(bo, reserve.map((k) => remise(bo, TEAM, k, [ana])));
    for (const k of reserve) force(bo, [], k);
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await tour(ana, dan, cy);
    Object.assign(TEAM_LIMITS, { acts: 8 });
    ana.marque();
    await ana.call('team.removeMember', { memberId: moi(dan).self()!.member_id });
    Object.assign(TEAM_LIMITS, { acts: 1_000 });
    // La clé neuve part avec le retrait, dans le même lot.
    expect(cleEnService(ana)).not.toBeNull();
    await tour(ana, cy, ana, cy);
    expect(cleEnService(cy)?.keyId).toBe(cleEnService(ana)!.keyId);
    for (const k of reserve) expect(cleEnService(cy)?.keyId).not.toBe(k.keyId);
  }, 180_000);

  it('un lot juste posé à la place d’un autre se dit abîmé', async () => {
    const { bo } = await trois();
    force(bo, []);
    await tour(bo, ana);
    const premier = await depot(bo, soi(bo).device_id).read({ scope: 'team', deviceId: soi(bo).device_id, from: 1, to: 1 }, signal);
    const suivant = dernier(bo, 'team').seq + 1;
    const livre = teamPort(ana.s, 'log') as unknown as TeamLedger;
    expect(() => livre.receive('team', soi(bo).device_id, suivant, premier)).toThrow(/ne vient pas de l’ordinateur/);
  }, 120_000);

  it('la clé tirée dans un lot qui attend n’est remise à personne : il écarte peut-être quelqu’un', async () => {
    const { bo, cy } = await trois();
    const eve = await ordinateur('Eve');
    await admet(ana, eve, true);
    await tour(ana, eve, bo, cy, ana, eve, bo, cy);
    const [chezCy, avant, apres] = [join(dossier, '.project-os-equipe', soi(cy).device_id), join(env.root, 'cy-avant'), join(env.root, 'cy-apres')];
    cpSync(chezCy, avant, { recursive: true });
    force(cy, []);
    await tour(cy, eve);
    // L'envoi de Cy n'est pas encore arrivé chez Ana : le retrait, qui le cite, attend.
    cpSync(chezCy, apres, { recursive: true });
    rmSync(chezCy, { recursive: true });
    cpSync(avant, chezCy, { recursive: true });
    await eve.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await eve.call('team.saveProfile', { profileId: null, name: 'Après le retrait', cells: {} });
    await tour(eve);
    await passage(ana);
    await passage(ana);
    expect(await noms(ana)).toContain('Bo');
    rmSync(chezCy, { recursive: true });
    cpSync(apres, chezCy, { recursive: true });
    await tour(ana, eve, cy, ana, eve, cy);
    await ana.call('team.saveProfile', { profileId: null, name: 'Profil secret', cells: {} });
    await tour(ana, eve);
    expect(await noms(ana)).not.toContain('Bo');
    await passage(bo);
    // Les lots qui l'écartent restent lisibles par Bo ; rien de ce qui suit ne l'est.
    const cles = moi(bo).ring().keysOf(TEAM);
    const lus = [ana, eve].flatMap((o) => o.s.db.all<{ envelope: string }>("SELECT envelope FROM team_ops WHERE scope = 'team' AND device_id = ?", soi(o).device_id)).flatMap((l) => cles.map((k) => lit(l.envelope, k)));
    expect(lus.join()).toContain('member-remove');
    expect(lus.join()).not.toMatch(/Après le retrait|Profil secret/);
  }, 180_000);

  it('une note ou un texte illisible n’arrête pas le reste du passage', async () => {
    const { bo, cy } = await trois();
    const { FolderTransport } = await import('../../src/backend/modules/team/transport/folder/transport');
    const { TeamTransportError } = await import('../../src/core/contracts/team');
    const place = notePlace(soi(bo).team_id, 'versions', soi(bo).device_id);
    await depot(bo, soi(bo).device_id).putBlob({ scope: 'team', kind: 'file', name: contentName(place, cleEnService(bo)!.key) }, Buffer.from('x'), signal);
    const lecture = vi.spyOn(FolderTransport.prototype, 'getBlob').mockRejectedValue(new TeamTransportError('damaged', 'Illisible.'));
    try {
      BOOK_TIMES.versionsMs = 0;
      await ana.call('team.removeMember', { memberId: moi(cy).self()!.member_id });
      await tour(ana, ana);
      expect(lecture).toHaveBeenCalled();
      expect(etat(ana).openCuts()).toEqual([]);
    } finally {
      BOOK_TIMES.versionsMs = 5 * 60_000;
      lecture.mockRestore();
    }
  }, 120_000);

  it('des milliers de fausses preuves dans un lot qui attend se contrôlent une fois, et n’alertent personne', async () => {
    const { bo, cy } = await trois();
    const vieille = cleEnService(bo)!;
    const { header } = readEnvelope(Buffer.from(dernier(ana, 'team').envelope))!.seal;
    const faux = (i: number) => ({ header: { ...header, seq: 1 }, iv: Buffer.alloc(12, i).toString('base64'), tag: Buffer.alloc(16, i >> 8).toString('base64'), data: 'a'.repeat(64), signature: Buffer.alloc(64, i).toString('base64') });
    const acts = Array.from({ length: 1_000 }, (_, i) => ({ kind: 'device-forked', first: faux(i), second: faux(i + 1) }) as TeamAct);
    const corps = { id: randomUUID(), gestureId: randomUUID(), memberId: moi(bo).self()!.member_id, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts };
    const suite = moi(bo).self()!;
    const precedent = bo.s.db.get<{ seq: number; sha256: string }>("SELECT seq, sha256 FROM team_ops WHERE scope = 'team' AND device_id = ? ORDER BY seq DESC LIMIT 1", suite.device_id);
    const attente = sealOp(moi(bo).identity(), { format: 'project-os/team-op', version: 1, teamId: suite.team_id, scope: TEAM, deviceId: suite.device_id, seq: (precedent?.seq ?? 0) + 1, previous: precedent?.sha256 ?? null, stamp: formatHlc({ wall: Date.now(), counter: 0, node: suite.device_id }), seen: { [soi(cy).device_id]: { seq: 9_999, sha256: '0'.repeat(64) } }, teamSeen: {}, keyId: vieille.keyId }, corps, vieille.key);
    await depot(bo, suite.device_id).append('team', (precedent?.seq ?? 0) + 1, [attente.bytes], signal);
    await tour(cy);
    // Le lot est déjà chez Cy quand son auteur est retiré ; déposé après, il ne se lirait plus.
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await tour(ana);
    EXCHANGE_TIMES.stalledMs = 0;
    await tour(cy, cy);
    expect(cy.s.db.get("SELECT count(*) AS n FROM team_ops WHERE state = 'waiting'")).toEqual({ n: 1 });
    const debut = performance.now();
    for (let i = 0; i < 5; i++) expect(await passage(cy)).toMatchObject({ waiting: 0, problem: null });
    expect(performance.now() - debut).toBeLessThan(3_000);
  }, 180_000);

  it('une personne qui a épuisé sa part la retrouve au passage d’un administrateur', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo, ana, bo);
    const coffre = new MemorySecretStore();
    const ajoute = () => moi(bo).commit('essai', [{ kind: 'device-add', device: deviceCard(drawIdentity(coffre, soi(bo).team_id), moi(bo).self()!.member_id, 'x') }]);
    bo.marque();
    for (let i = 0; i < 6; i++) bo.s.tx(ajoute);
    expect(() => bo.s.tx(ajoute)).toThrow(/réessayez/);
    await tour(bo, ana, bo);
    bo.marque();
    bo.s.tx(ajoute);
    await tour(bo, ana);
    const deBo = (o: Ordinateur) => etat(o).listDevices().filter((d) => d.device.memberId === moi(bo).self()!.member_id).map((d) => d.device.id).sort();
    expect(deBo(ana)).toHaveLength(8);
    expect(deBo(bo)).toEqual(deBo(ana));
    const { seq } = dernier(ana, 'team');
    await tour(ana, bo, ana);
    expect(dernier(ana, 'team').seq).toBe(seq);
  }, 120_000);

  it('ce qu’une personne retirée dépose encore n’alerte personne', async () => {
    const { bo, cy } = await trois();
    const vieille = cleEnService(bo)!;
    await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
    await tour(ana, cy, ana, cy);
    force(bo, [], vieille);
    force(bo, [], drawScopeKey());
    await teamPort(bo.s, 'log').send(depot(bo, soi(bo).device_id), signal);
    EXCHANGE_TIMES.stalledMs = 0;
    await tour(ana, cy, ana, cy, ana, cy);
    for (const o of [ana, cy]) expect(await passage(o)).toMatchObject({ waiting: 0, problem: null });
  }, 120_000);
});

it('un envoi qui attend trop longtemps se dit à l’écran', async () => {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
  await tour(ana, bo, cy, ana, bo, cy);
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
  await tour(bo, ana);
  await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Cite Bo' });
  await ana.echange();
  // Le dossier a perdu les envois de Bo : ceux d'Ana les citent.
  rmSync(join(dossier, '.project-os-equipe', soi(bo).device_id), { recursive: true });
  expect(await passage(cy)).toMatchObject({ waiting: 1, problem: null });
  EXCHANGE_TIMES.stalledMs = 0;
  for (let i = 0; i < 2; i++) await passage(cy);
  expect((await passage(cy)).problem?.message).toMatch(/attendent depuis un moment un envoi qui n’arrive pas/);
  await bo.echange();
  expect(await passage(cy)).toMatchObject({ waiting: 0, problem: null });
}, 60_000);

it('un envoi d’un Project OS plus récent : l’écran dit aussitôt lequel, et de mettre celui-ci à jour', async () => {
  const { bo, cy } = await trois();
  force(bo, []);
  const { seq, envelope } = dernier(bo, 'team');
  const cle = cleEnService(bo)!;
  const lu = readEnvelope(Buffer.from(envelope))!.envelope;
  const op = openOp(lu, cle.key)!;
  const recent = sealOp(moi(bo).identity(), lu.header, { ...op, schema: '0'.repeat(64), rows: [{ table: 'table_de_demain', key: [randomUUID()], kind: 'insert', cells: [] }] }, cle.key);
  await depot(bo, soi(bo).device_id).append('team', seq, [recent.bytes], signal);
  // Dès le premier passage : la raison est certaine.
  const vue = await passage(cy);
  expect(vue).toMatchObject({ waiting: 1, problem: { kind: 'needsUpdate' } });
  expect(vue.problem?.message).toBe('Des envois de l’ordinateur « Poste Bo » (Bo) viennent d’une version plus récente de Project OS. Mettez Project OS à jour sur cet ordinateur : ils arriveront ensuite.');
}, 60_000);

describe('accès, clés et retraits qui se croisent', () => {
  const id = (o: Ordinateur) => soi(o).device_id;
  const donne = async (par: Ordinateur, projectId: string, qui: Ordinateur, profilOuResponsable: string) =>
    par.call('team.setAccess', { projectId, memberId: moi(qui).self()!.member_id, access: profilOuResponsable === 'owner' ? { kind: 'owner' } : { kind: 'profile', profileId: (await profil(profilOuResponsable)).id } });
  const envoie = (o: Ordinateur) => teamPort(o.s, 'log').send(depot(o, id(o)), signal);
  const lotDe = (who: DeviceIdentity, scope: TeamScope, key: ScopeKey, seq: number, previous: string | null, seen: TeamHeads = {}, teamSeen: TeamHeads = {}, acts: TeamAct[] = []) =>
    sealOp(who, { format: 'project-os/team-op', version: 1, teamId: who.teamId, scope, deviceId: who.deviceId, seq, previous, stamp: formatHlc({ wall: Date.now(), counter: seq, node: who.deviceId }), seen, teamSeen, keyId: key.keyId },
      { id: randomUUID(), gestureId: randomUUID(), memberId: randomUUID(), method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts }, key.key);

  it('accès donné par un responsable pendant qu’on lui retire ce rôle : la clé change', async () => {
    const { bo, projet } = await projetPartage();
    const [eve, dan] = [await ordinateur('Eve'), await ordinateur('Dan')];
    await admet(ana, eve, true);
    await admet(ana, dan);
    await donne(ana, projet, bo, 'owner');
    await tour(ana, bo, eve, dan, ana, bo, eve, dan);
    const scope = etat(ana).listProjects()[0]!;
    await donne(bo, projet, dan, 'Lecture');
    await donne(ana, projet, bo, 'Modification');
    await tour(bo, eve, ana, bo, eve, dan, ana, bo, eve, dan, ana, dan);
    expect(etat(ana).accessOf(scope, moi(dan).self()!.member_id).kind).toBe('none');
    const enService = cleEnService(ana, scope)!.keyId;
    expect(moi(dan).ring().get(scope, enService)).toBeNull();
    expect(moi(bo).ring().get(scope, enService)).not.toBeNull();
  }, 120_000);

  it('ordinateur inscrit par un ordinateur que deux personnes retirent : la clé de l’équipe change', async () => {
    const [bo, eve, bo2, bo3] = [await ordinateur('Bo'), await ordinateur('Eve'), await ordinateur('Bo2'), await ordinateur('Bo3')];
    await admet(ana, eve, true);
    await admet(ana, bo);
    await tour(ana, eve, bo, ana, eve, bo);
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, eve, bo, bo2, ana, eve, bo, bo2);
    // Eve retire Bo2 sans avoir reçu l'inscription de Bo3.
    await admet(bo2, bo3, false, (await membre(bo2)).id);
    await tour(bo2, bo, ana, bo3, bo, ana, bo3);
    await eve.call('team.removeDevice', { deviceId: id(bo2) });
    await bo.call('team.removeDevice', { deviceId: id(bo2) });
    await tour(bo, ana, bo3, bo, ana, bo3, eve, ana, bo, eve, ana, bo);
    await passage(bo3);
    expect(etat(ana).listDevices().some((d) => d.device.id === id(bo3))).toBe(false);
    expect(moi(bo3).ring().get(TEAM, cleEnService(ana)!.keyId)).toBeNull();
  }, 120_000);

  it('personne admise par une administratrice pendant qu’on lui retire ce rôle : la clé de l’équipe change', async () => {
    const [eve, dan] = [await ordinateur('Eve'), await ordinateur('Dan')];
    await admet(ana, eve, true);
    await tour(ana, eve, ana, eve);
    await admet(eve, dan);
    await ana.call('team.setAdmin', { memberId: moi(eve).self()!.member_id, admin: false });
    await tour(ana, eve, ana, eve, ana);
    expect((await ana.equipe()).members.some((m) => m.id === moi(dan).self()!.member_id)).toBe(false);
    expect(moi(dan).ring().get(TEAM, cleEnService(ana)!.keyId)).toBeNull();
    expect(cleEnService(eve)!.keyId).toBe(cleEnService(ana)!.keyId);
  }, 120_000);

  it('deux ordinateurs qui se relaient ne repoussent pas l’heure : la lecture finit par compter', async () => {
    const { bo } = await trois();
    const siens = [0, 1].map(() => drawIdentity(new MemorySecretStore(), soi(bo).team_id));
    force(bo, siens.map((i) => ({ kind: 'device-add', device: deviceCard(i, moi(bo).self()!.member_id, 'x') })));
    const projet = (await bo.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await bo.call('team.shareProject', { projectId: projet, access: [] });
    await tour(bo);
    const at = teamScopeKey(etat(bo).listProjects()[0]!);
    const k = { keyId: randomUUID(), key: Buffer.alloc(32) };
    const paires = siens.map((i) => [lotDe(i, etat(bo).listProjects()[0]!, k, 1, null).bytes, lotDe(i, etat(bo).listProjects()[0]!, k, 2, '0'.repeat(64)).bytes]);
    const pose = async (n: number, trouble: boolean) => {
      rmSync(join(dossier, '.project-os-equipe', siens[n]!.deviceId, at), { recursive: true, force: true });
      await depot(bo, siens[n]!.deviceId).append(at, 1, trouble ? paires[n]! : paires[n]!.slice(0, 1), signal);
    };
    const regardee = () => ana.s.db.get('SELECT 1 AS x FROM team_looked WHERE scope = ?', at) !== undefined;
    const heldMs = BOOK_TIMES.heldMs;
    BOOK_TIMES.heldMs = 1_500;
    try {
      await pose(0, true);
      await pose(1, false);
      await passage(ana);
      expect(regardee()).toBe(false);
      const debut = performance.now();
      for (let i = 1; performance.now() - debut < 4_000 && !regardee(); i++) {
        await pose(i % 2, true);
        await pose((i + 1) % 2, false);
        await passage(ana);
      }
      expect(regardee()).toBe(true);
    } finally {
      BOOK_TIMES.heldMs = heldMs;
    }
  }, 120_000);

  /** Bo et ses deux ordinateurs, Ana et Cy, autour d'un projet que Bo a partagé depuis le premier. */
  async function quatre() {
    const [bo, bo2, cy] = [await ordinateur('Bo'), await ordinateur('Bo2'), await ordinateur('Cy')];
    await admet(ana, bo);
    await admet(ana, cy);
    await tour(ana, bo, cy, ana, bo, cy);
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
    const projet = (await bo.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const profileId = (await profil('Modification')).id;
    await bo.call('team.shareProject', { projectId: projet, access: [ana, cy].map((o) => ({ memberId: moi(o).self()!.member_id, access: { kind: 'profile' as const, profileId } })) });
    return { bo, bo2, cy, projet };
  }

  it('l’arrêt d’un partage par un ordinateur volé ne revient pas quand un administrateur le retire à son tour', async () => {
    const { bo, bo2, cy, projet } = await quatre();
    await tour(bo, bo2, ana, cy, bo, bo2, ana, cy);
    await bo.call('team.unshareProject', { projectId: projet });
    await tour(bo, ana);
    // Bo le retire depuis son autre ordinateur, sans avoir reçu l'arrêt ; Ana aussi, sans avoir reçu ce retrait : il part de lui-même, elle ne relit rien avant.
    await bo2.call('team.removeDevice', { deviceId: id(bo) });
    await ana.call('team.removeDevice', { deviceId: id(bo) });
    await tour(bo2, ana, cy, bo2, ana, cy, bo2, ana, cy);
    for (const o of [ana, cy]) expect((await o.equipe()).projects).toHaveLength(1);
  }, 120_000);

  it.each([1, 2])('partir de l’équipe avec %d ordinateur(s) se dit aux autres, et les clés changent', async (n) => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo, ana, bo);
    const bo2 = n === 2 ? await ordinateur('Bo2') : null;
    if (bo2) {
      await admet(bo, bo2, false, (await membre(bo)).id);
      await tour(ana, bo, bo2, ana, bo, bo2);
    }
    const part = bo2 ?? bo;
    await part.call('team.removeMember', { memberId: moi(part).self()!.member_id });
    await passage(part);
    await tour(ana, ana);
    expect(etat(ana).listDevices().filter((d) => d.removed)).toHaveLength(n);
    for (const o of bo2 ? [bo, bo2] : [bo]) expect(moi(o).ring().get(TEAM, cleEnService(ana)!.keyId)).toBeNull();
  }, 120_000);

  it('un projet que cet ordinateur ne suit pas ne se cite pas dans un retrait : le travail de la personne reste', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await donne(ana, projet, cy, 'Modification');
    await tour(ana, bo, cy, ana, bo, cy);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail de Bo' });
    await tour(bo, ana, cy, bo, ana, cy);
    const bo2 = await ordinateur('Bo2');
    // Copie reçue autrement : le projet partagé ne la remplace pas.
    const ligne = bo.s.db.get<Record<string, string | number | null>>('SELECT * FROM projects WHERE id = ?', projet)!;
    const cols = Object.keys(ligne);
    bo2.s.tx(() => void bo2.s.db.run(`INSERT INTO projects (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => ligne[c]!)));
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
    await bo2.call('team.removeDevice', { deviceId: id(bo) });
    await tour(bo2, ana, cy, bo2, ana, cy);
    for (const o of [ana, cy]) expect(await o.fiches(projet)).toContain('Travail de Bo');
  }, 120_000);

  it('partage arrêté à tort puis revenu : la saisie faite entre-temps part, pas l’ancienne valeur de la case voisine', async () => {
    const [bo, bo2, cy] = [await ordinateur('Bo'), await ordinateur('Bo2'), await ordinateur('Cy')];
    await admet(ana, bo, true);
    await admet(ana, cy);
    await tour(ana, bo, cy, ana, bo, cy);
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
    const projet = (await ana.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Titre un' })).id;
    await ana.call('team.shareProject', { projectId: projet, access: [bo, cy].map((o) => ({ memberId: moi(o).self()!.member_id, access: { kind: 'owner' as const } })) });
    await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
    const scope = etat(ana).listProjects()[0]!;
    const at = teamScopeKey(scope);
    const debut = teamChangesOf(ana.s).heads(at)[id(ana)]!;
    const { rev } = await ana.call('items.get', { id: fiche });
    await ana.call('items.update', { id: fiche, rev, title: 'Titre deux' });
    await tour(ana, bo, cy, ana, bo, cy);
    // L'ordinateur volé d'un administrateur arrête le partage en ne citant que le début du projet.
    force(bo2, [{ kind: 'project-unshare', project: scope, cut: { [at]: { [id(ana)]: debut } } }]);
    await envoie(bo2);
    await tour(cy, cy);
    expect(await cy.fiches(projet)).toEqual(['Titre un']);
    const item = await cy.call('items.get', { id: fiche });
    await cy.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, responsable: 'Saisie de Cy' } });
    await bo.call('team.removeDevice', { deviceId: id(bo2) });
    await tour(bo, ana, cy, bo, ana, cy, bo, ana, cy);
    for (const o of [ana, bo, cy]) {
      expect(await o.fiches(projet)).toEqual(['Titre deux']);
      expect(JSON.stringify(await o.call('items.get', { id: fiche }))).toContain('Saisie de Cy');
    }
  }, 120_000);

  it('retrait écrit après une version qu’un membre remplace par une autre, datée plus tard : il vaut chez tous', async () => {
    const [bo, cy, dan] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan')];
    for (const o of [dan, bo, cy]) await admet(ana, o);
    await tour(ana, bo, cy, ana, bo, cy);
    const versionsMs = BOOK_TIMES.versionsMs;
    BOOK_TIMES.versionsMs = 0;
    try {
      const [avant, chezBo] = [join(env.root, 'avant'), join(dossier, '.project-os-equipe', id(bo))];
      cpSync(chezBo, avant, { recursive: true });
      const [k, tete] = [cleEnService(bo)!, teamChangesOf(bo.s).heads('team')[id(bo)]];
      force(bo, []);
      await envoie(bo);
      await tour(ana);
      await ana.call('team.removeMember', { memberId: moi(dan).self()!.member_id });
      await tour(ana);
      rmSync(chezBo, { recursive: true });
      cpSync(avant, chezBo, { recursive: true });
      await depot(bo, id(bo)).append('team', (tete?.seq ?? 0) + 1, [lotDe(moi(bo).identity(), TEAM, k, (tete?.seq ?? 0) + 1, tete?.sha256 ?? null).bytes], signal);
      await tour(cy, ana, cy, ana, cy, ana, cy);
      await ana.call('team.removeMember', { memberId: moi(bo).self()!.member_id });
      await tour(ana, cy, ana, cy);
      for (const o of [ana, cy]) expect(await noms(o)).toEqual(['Ana', 'Cy']);
    } finally {
      BOOK_TIMES.versionsMs = versionsMs;
    }
  }, 120_000);

  it('deux mille fiches d’ordinateur redites ne ralentissent pas les autres', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo, ana, bo);
    const seen = teamChangesOf(ana.s).heads('team');
    const lots: Buffer[] = [];
    for (let seq = 1, previous: string | null = null; seq <= 2_000; seq++) {
      const l = lotDe(moi(bo).identity(), TEAM, cleEnService(bo)!, seq, previous, seq === 1 ? seen : {}, {}, [seq === 1 ? { kind: 'member-admin', memberId: moi(bo).self()!.member_id, admin: true, cut: {} } : { kind: 'device-add', device: carte(bo) }]);
      // Le premier lot tente aussi de se nommer administrateur : l'acte est refusé, et ne doit rien coûter.
      lots.push(l.bytes);
      previous = l.sha256;
    }
    await depot(bo, id(bo)).append('team', 1, lots, signal);
    await passage(ana);
    const debut = performance.now();
    moi(ana).state();
    await ana.call('team.saveProfile', { profileId: null, name: 'Neuf', cells: {} });
    const duree = performance.now() - debut;
    // Marge large : quelques centaines de millisecondes ici.
    expect(duree).toBeLessThan(5_000);
  }, 120_000);
});
