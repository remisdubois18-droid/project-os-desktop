/**
 * Demandes et arbitrages entre administrateurs (D-543), sur l'équipe assemblée : ce que des copies de projet, des retours dans l'équipe ou un envoi
 * illisible pourraient abîmer. Chaque cas vient d'une relecture qui l'avait vu échouer.
 */
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatHlc } from '../../src/core/team/hlc';
import { ADMIN_TABLES } from '../../src/backend/modules/team/changes/admin-scope';
import { sealOp } from '../../src/backend/modules/team/keys/envelope';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, profil, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const JOUR = '2026-11-02';
const demandes = async (o: Ordinateur) => (await o.call('portfolio.requests')).requests;
const titres = async (o: Ordinateur) => (await demandes(o)).map((r) => r.title).sort();
const cites = async (o: Ordinateur) => (await o.call('portfolio.arbitrations', {}))[0]!.projects.map((p) => p.projectId);
const nomme = async (qui: Ordinateur, admin: boolean) => ana.call('team.setAdmin', { memberId: (await membre(qui)).id, admin });
/** `rev` compte les écritures de chaque ordinateur. */
const etat = (o: Ordinateur) => Object.fromEntries(ADMIN_TABLES.map((t) => [t, o.s.db.all<Record<string, unknown>>(`SELECT * FROM ${t}`).map(({ rev: _rev, ...r }) => JSON.stringify(r)).sort()]));
const projet = async (o: Ordinateur, name: string) => (await o.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
const arbitrer = (o: Ordinateur, projectId: string) => o.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: JOUR, decision: 'On garde.', projects: [{ projectId, note: 'prioritaire' }] });
const lecture = async (o: Ordinateur) => ({ memberId: (await membre(o)).id, access: { kind: 'profile' as const, profileId: (await profil('Lecture')).id } });
const effacer = async (o: Ordinateur, projectId: string): Promise<void> => {
  const { rev, name } = (await o.call('projects.get', { id: projectId })).project;
  await o.call('projects.delete', { id: projectId, rev });
  await o.call('trash.purgeProject', { projectId, confirmName: name });
};

describe('effacer une copie n’efface pas le projet', () => {
  it('partage arrêté, l’autre administrateur efface sa copie : l’arbitrage et la demande gardent le projet, chez les deux', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const d = await ana.call('portfolio.createRequest', { title: 'Toiture' });
    const acceptee = await ana.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'accepted', note: 'Oui' });
    const id = await projet(ana, 'Site public');
    await ana.call('portfolio.convertRequest', { id: d.id, rev: acceptee.rev, projectId: id });
    await arbitrer(ana, id);
    await ana.call('team.shareProject', { projectId: id, access: [await lecture(bo)] });
    await tour(ana, bo, ana, bo);
    await ana.call('team.unshareProject', { projectId: id });
    await tour(ana, bo, ana, bo);
    await effacer(bo, id);
    await tour(bo, ana, bo, ana);
    for (const o of [ana, bo]) {
      expect(await cites(o), o.nom).toEqual([id]);
      expect((await demandes(o))[0], o.nom).toMatchObject({ status: 'converted', projectId: id });
    }
    expect(etat(bo)).toEqual(etat(ana));

    // Le vrai projet effacé par qui l'a partagé : tous le retirent.
    await effacer(ana, id);
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(await cites(o), o.nom).toEqual([]);
    expect(etat(bo)).toEqual(etat(ana));
  }, 120_000);

  it('un simple membre partage à son tour sa copie, puis l’efface : l’arbitrage garde le projet', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo, true);
    await admet(ana, cleo);
    const id = await projet(ana, 'Site public');
    await arbitrer(ana, id);
    await ana.call('team.shareProject', { projectId: id, access: [await lecture(cleo)] });
    await tour(ana, cleo, bo, ana);
    await ana.call('team.unshareProject', { projectId: id });
    await tour(ana, cleo, bo, ana);
    await cleo.call('team.shareProject', { projectId: id, access: [await lecture(bo)] });
    await tour(cleo, bo, ana, cleo, bo);
    await effacer(cleo, id);
    await tour(cleo, bo, ana, bo, ana);
    for (const o of [ana, bo]) expect(await cites(o), o.nom).toEqual([id]);
    expect(etat(bo)).toEqual(etat(ana));
  }, 120_000);

  it('effacé pendant que la personne n’administrait plus l’équipe : dit à son retour', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const id = await projet(bo, 'Privé de Bo');
    await arbitrer(bo, id);
    await tour(bo, ana, bo, ana);
    await nomme(bo, false);
    await tour(ana, bo, ana, bo);
    await effacer(bo, id);
    await tour(bo, ana);
    expect(await cites(ana)).toEqual([id]);
    await nomme(bo, true);
    await tour(ana, bo, ana, bo, ana);
    expect(etat(bo)).toEqual(etat(ana));
    expect(JSON.stringify(etat(ana))).not.toContain('Privé de Bo');
  }, 120_000);

  it.each(['après son retour', 'pendant son absence'])('une personne retirée puis admise de nouveau efface son projet %s : tous le retirent', async (quand) => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const id = await projet(bo, 'Privé de Bo');
    await arbitrer(bo, id);
    await tour(bo, ana, bo, ana);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana);
    await passage(bo);
    await passage(bo);
    if (quand === 'pendant son absence') await effacer(bo, id);
    await admet(ana, bo, true);
    await tour(ana, bo, ana, bo, ana, bo);
    if (quand === 'après son retour') await effacer(bo, id);
    await tour(bo, ana, bo, ana, bo, ana);
    expect(etat(bo)).toEqual(etat(ana));
    expect(JSON.stringify(etat(ana))).not.toContain('Privé de Bo');
  }, 120_000);

  it('copie reçue par fichier d’un projet d’avant l’équipe, jamais partagé : effacée par l’autre, le projet reste cité', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    const id = await projet(bo, 'Ancien de Bo');
    const filePath = join(env.root, 'copie.posprojet');
    await bo.call('projectfile.build', { projectId: id, filePath, plain: true });
    await cleo.call('projectfile.recognize', { filePath, name: 'Bo' });
    const vu = await cleo.call('projectfile.inspect', { filePath });
    await cleo.call('projectfile.apply', { filePath, expected: { bodySha256: vu.bodySha256, signerFingerprint: vu.signature.fingerprint! } });
    await admet(ana, bo, true);
    await admet(ana, cleo, true);
    await arbitrer(bo, id);
    await tour(bo, ana, cleo, bo, ana, cleo);
    await effacer(cleo, id);
    await tour(cleo, bo, ana, cleo, bo);
    for (const o of [ana, bo, cleo]) expect(await cites(o), o.nom).toEqual([id]);
  }, 120_000);
});

describe('donner ce que l’on avait', () => {
  it('deux administrateurs ont chacun un critère « Valeur » : il n’en reste qu’un, et chaque demande garde son score', async () => {
    const bo = await ordinateur('Bo');
    for (const o of [ana, bo]) {
      const critere = await o.call('portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
      const d = await o.call('portfolio.createRequest', { title: `De ${o.nom}` });
      await o.call('portfolio.setRequestScore', { id: d.id, criterionId: critere.id, score: 4 });
    }
    await admet(ana, bo, true);
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) {
      expect((await o.call('portfolio.requests')).criteria.map((c) => c.name), o.nom).toEqual(['Valeur']);
      expect((await demandes(o)).map((r) => r.score), o.nom).toEqual([75, 75]);
    }
  }, 120_000);

  it('retirée de l’équipe puis admise de nouveau, une personne redonne ses demandes', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    await ana.call('portfolio.createRequest', { title: 'Toiture' });
    await tour(ana, bo, ana, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana);
    await passage(bo);
    await passage(bo);
    await bo.call('portfolio.createRequest', { title: 'Pour moi' });
    await ana.call('portfolio.createRequest', { title: 'Après' });
    await tour(ana);
    await admet(ana, bo, true);
    await tour(ana, bo, ana, bo, ana, bo);
    expect(await titres(ana)).toEqual(['Après', 'Pour moi', 'Toiture']);
    expect(etat(bo)).toEqual(etat(ana));
  }, 120_000);

  it('un ancien administrateur écrit avec la clé d’avant, en citant des envois qui n’existent pas : ni lu, ni attendu', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo, true);
    await admet(ana, cleo, true);
    const { id } = await bo.call('portfolio.createRequest', { title: 'De Bo' });
    await tour(bo, ana, cleo, bo, ana, cleo);
    const m = new Membership(bo.s, bo.coffre);
    const [moi, membreBo, cle] = [m.identity(), m.self()!.member_id, m.ring().current(m.state()!, { kind: 'admins' })!];
    await nomme(bo, false);
    await tour(ana, bo, ana, cleo);
    const avant = bo.s.db.get<{ seq: number; sha256: string }>("SELECT seq, sha256 FROM team_ops WHERE scope = 'admins' AND device_id = ? ORDER BY seq DESC", moi.deviceId)!;
    const faux = sealOp(moi, { format: 'project-os/team-op', version: 1, teamId: moi.teamId, scope: { kind: 'admins' }, deviceId: moi.deviceId, seq: avant.seq + 1, previous: avant.sha256, stamp: formatHlc({ wall: Date.now(), counter: 0, node: moi.deviceId }), seen: { [soi(ana).device_id]: { seq: 999, sha256: 'a'.repeat(64) } }, teamSeen: {}, keyId: cle.keyId }, { id: randomUUID(), gestureId: randomUUID(), memberId: membreBo, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [{ table: 'portfolio_requests', key: [id], kind: 'update', cells: [{ column: 'title', value: 'Récrite' }] }], files: [], acts: [] }, cle.key);
    await openTeamTransport(bo.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: moi.teamId, deviceId: moi.deviceId }).append('admins', avant.seq + 1, [faux.bytes], new AbortController().signal);
    await ana.call('portfolio.createRequest', { title: 'Après' });
    await tour(ana, cleo, ana, cleo);
    for (const o of [ana, cleo]) {
      expect(await titres(o), o.nom).toEqual(['Après', 'De Bo']);
      expect((await o.call('team.exchange')).waiting, o.nom).toBe(0);
    }
  }, 120_000);

  it('un simple membre dépose un envoi illisible chez les administrateurs : rien ne l’attend', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await bo.call('portfolio.createRequest', { title: 'De Bo' });
    await admet(ana, cleo);
    await admet(ana, bo);
    const id = new Membership(cleo.s, cleo.coffre).identity();
    const faux = sealOp(id, { format: 'project-os/team-op', version: 1, teamId: id.teamId, scope: { kind: 'admins' }, deviceId: id.deviceId, seq: 1, previous: null, stamp: formatHlc({ wall: Date.now(), counter: 0, node: id.deviceId }), seen: {}, teamSeen: {}, keyId: randomUUID() }, { id: randomUUID(), gestureId: randomUUID(), memberId: new Membership(cleo.s, cleo.coffre).self()!.member_id, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [] }, Buffer.alloc(32, 7));
    await openTeamTransport(cleo.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(cleo).team_id, deviceId: id.deviceId }).append('admins', 1, [faux.bytes], new AbortController().signal);
    await nomme(bo, true);
    await tour(ana, bo, ana, bo, ana, bo, ana);
    expect(await titres(ana)).toEqual(['De Bo']);
    for (const o of [ana, bo]) expect((await o.call('team.exchange')).waiting, o.nom).toBe(0);
  }, 120_000);
});
