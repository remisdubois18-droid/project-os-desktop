/**
 * F3 étape 5 — Rendre (`projectfile.handBack`), Reprendre la main (`projectfile.reclaim`), Prolonger (`projectfile.extend`) :
 * transitions, fichier de retour à l’offre vérifiée, pannes, actes locaux, identifiants forgés.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { handBackProject } from '../../src/backend/modules/projectfile/relay';
import { parseProjectFileHeader } from '../../src/core/domain/project-file';
import { parseRelayOffer } from '../../src/core/domain/project-relay';
import { call, callConfirmed, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const pathOf = (r: { fileName: string }) => join(kit.reserved, r.fileName);
const give = (to: string | null = 'Marie', until: string | null = '2026-11-14') => call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });
async function take(path: string, motive?: string, s = kit.marie) {
  const insp = await call(s.app, 'projectfile.inspect', { filePath: path });
  return call(s.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint }, ...(motive === undefined ? {} : { motive }) });
}
const handBack = (s = kit.marie, projectId = kit.seed.projectId) => call(s.app, 'projectfile.handBack', { projectId, plain: true });
const lines = (s: typeof kit.paul) => s.app.requireSession().db.all<any>('SELECT * FROM project_relays ORDER BY rowid');
/** Paul donne à Marie, Marie reprend : Marie tient un prêt. */
async function lent() {
  kit = await relayKit({ lea: true });
  const g = await give();
  await take(pathOf(g));
  return g;
}

describe('F3 — Rendre', () => {
  it('« Rendre » n’existe que pour un prêt tenu : not_lent pour un détenteur définitif, un donneur, un projet sans relais', async () => {
    kit = await relayKit();
    await expect(handBack(kit.paul)).rejects.toMatchObject({ details: { reason: 'not_lent' } });
    const g = await give('Marie', null);
    await expect(handBack(kit.paul)).rejects.toMatchObject({ details: { reason: 'not_lent' } });
    await take(pathOf(g));
    const state = kit.state(kit.marie);
    await expect(handBack()).rejects.toMatchObject({ details: { reason: 'not_lent' } });
    expect(kit.state(kit.marie)).toBe(state);
  });

  it('écrit un fichier « return » à l’offre vérifiée, ferme la ligne handed_back avec l’état commun, trace propre au poste', async () => {
    const g = await lent();
    const paulOffer = parseRelayOffer(JSON.parse(readFileSync(pathOf(g), 'utf8').split('\n')[0]!).relay, JSON.parse(readFileSync(pathOf(g), 'utf8').split('\n')[0]!).history.head.eventId)!;
    kit.marie.clock.set('2026-11-03T10:00:00.000Z');
    const r = await handBack();
    expect(r).toMatchObject({ alreadyHandedBack: false, returnedTo: 'Paul', unchanged: false });
    expect(r.fileName).toMatch(/-retour-[0-9a-f]{8}\.posprojet$/);
    const header = parseProjectFileHeader(readFileSync(pathOf(r)));
    if (!header.ok) throw new Error('en-tête');
    const offer = parseRelayOffer(header.header.relay, header.header.history.head!.eventId)!;
    expect(offer).toMatchObject({ kind: 'return', inReplyTo: paulOffer.relayId, to: { name: 'Paul' }, until: null, takeover: false, from: { name: 'Marie' } });
    const row = lines(kit.marie)[0];
    expect(row).toMatchObject({ role: 'holds', state: 'closed', closed_reason: 'handed_back', file_name: r.fileName, file_body_sha256: r.bodySha256, state_head_event_id: header.header.history.head!.eventId, state_events: header.header.history.events });
    expect(row.state_rows_sha256).toMatch(/^[0-9a-f]{64}$/);
    const ev = kit.marie.app.requireSession().db.all<any>("SELECT * FROM events WHERE entity_kind = 'project_relay_out'");
    expect(ev.map((e) => e.action)).toEqual(['relay_handed_back']);
    expect(JSON.parse(ev[0].data).summary).not.toMatch(/Paul|2026/);
    // Paul voit le retour qui répond à son relais : pas de motif.
    const entries = (await call(kit.paul.app, 'projectfile.list', {})).entries;
    expect(entries.find((e: any) => e.fileName === r.fileName).summary.relay).toMatchObject({ kind: 'return', motiveRequired: false, addressedToMe: false });
  });

  it('refuse, sans rien écrire : projet supprimé, espace d’équipe, dossier injoignable, identifiants forgés', async () => {
    await lent();
    const before = kit.state(kit.marie);
    for (const id of ['../x', '..\\x', '', 'x'.repeat(36), kit.seed.projectId.toUpperCase(), 'ffffffff-ffff-7fff-8fff-ffffffffffff']) {
      await expect(handBack(kit.marie, id), JSON.stringify(id)).rejects.toBeTruthy();
    }
    expect(kit.state(kit.marie)).toBe(before);
    const row = (await call(kit.marie.app, 'projects.get', { id: kit.seed.projectId })).project;
    await call(kit.marie.app, 'projects.delete', { id: kit.seed.projectId, rev: row.rev });
    await expect(handBack()).rejects.toMatchObject({ details: { reason: 'in_trash' } });
    await call(kit.marie.app, 'projects.restore', { id: kit.seed.projectId, rev: (await call(kit.marie.app, 'projects.get', { id: kit.seed.projectId })).project.rev });
    kit.marie.app.requireSession().db.run('UPDATE project_relays SET until_date = until_date'); // sans effet
    const { renameSync } = await import('node:fs');
    renameSync(kit.shared, `${kit.shared}-parti`);
    await expect(handBack()).rejects.toMatchObject({ details: { reason: 'folder_unreachable' } });
    renameSync(`${kit.shared}-parti`, kit.shared);
    expect(lines(kit.marie)[0]).toMatchObject({ state: 'open' });
  });

  it('un disque plein injecté rouvre la ligne (état commun comme avant), sans fichier ni temporaire', async () => {
    await lent();
    const s = kit.marie.app.requireSession();
    const before = JSON.stringify(lines(kit.marie));
    const filesBefore = kit.files();
    await expect(
      handBackProject({ session: s, modules: kit.marie.app.modules, profile: kit.marie.app.profile(), projectId: kit.seed.projectId, plain: true, secrets: kit.marie.secrets }, { beforePublish: () => { throw new Error('disque plein'); } }),
    ).rejects.toBeTruthy();
    expect(JSON.stringify(lines(kit.marie))).toBe(before);
    expect(kit.files()).toEqual(filesBefore);
    expect(s.db.all("SELECT 1 FROM events WHERE action = 'relay_handed_back'")).toEqual([]);
  });
});

describe('F3 — Reprendre la main', () => {
  it('motif requis ; ferme la ligne reclaimed ; trace avec le motif dans changes ; le fichier donné reste dans le dossier', async () => {
    kit = await relayKit();
    const g = await give();
    const files = kit.files();
    const db = kit.paul.app.requireSession().db;
    for (const motive of ['', 'ab', 'x'.repeat(501), 'a\u0000b', `voir ${kit.seed.projectId}`]) {
      await expect(call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive }), JSON.stringify(motive)).rejects.toMatchObject({ details: { reason: expect.stringMatching(/motive_/) } });
    }
    expect(lines(kit.paul)[0].state).toBe('open');
    const r = await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Marie est partie, je reprends' });
    expect(r).toMatchObject({ fileName: g.fileName, projectId: kit.seed.projectId });
    expect(lines(kit.paul)[0]).toMatchObject({ state: 'closed', closed_reason: 'reclaimed', motive: 'Marie est partie, je reprends' });
    expect(kit.files()).toEqual(files);
    expect(existsSync(pathOf(g))).toBe(true);
    const ev = db.all<any>("SELECT * FROM events WHERE action = 'relay_reclaimed'");
    expect(ev).toHaveLength(1);
    expect(ev[0].data).not.toMatch(/Marie/);
    expect(ev[0].changes).toContain('Marie est partie, je reprends');
    await expect(call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'une seconde fois' })).rejects.toMatchObject({ details: { reason: 'not_given' } });
  });

  it('est permis pour un projet supprimé, clos, archivé, et pour une ligne « fichier non écrit »', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    const ins = (id: string) => db.run(`INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, counterpart_name, until_date, opened_at) VALUES (?, ?, 'gave', 'lend', 'open', ?, 'Marie', '2026-11-14', '2026-10-30T09:00:00.000Z')`, id, kit.seed.projectId, id);
    ins('0192f000-0000-7000-8000-00000000f001');
    const row = (await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId })).project;
    await callConfirmed(kit.paul.app, 'projects.delete', { id: kit.seed.projectId, rev: row.rev });
    const r = await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Projet supprimé, je reprends la main' });
    expect(r.fileName).toBeNull();
    expect(lines(kit.paul)[0].state).toBe('closed');
    // Restauré : tout redevient possible.
    await call(kit.paul.app, 'projects.restore', { id: kit.seed.projectId, rev: (await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId })).project.rev });
    expect((await give('Léa', null)).fileName).toBeTruthy();
  });

  it('refuse en espace d’équipe sans rien écrire', async () => {
    kit = await relayKit();
    await give();
    await call(kit.paul.app, 'access.enableTeam', { confirm: true, accountName: 'Paul' });
    const before = JSON.stringify(lines(kit.paul));
    await expect(call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'équipe' })).rejects.toMatchObject({ details: { reason: 'team_space' } });
    await expect(call(kit.paul.app, 'projectfile.relays', {})).rejects.toMatchObject({ details: { reason: 'team_space' } });
    expect(JSON.stringify(lines(kit.paul))).toBe(before);
  });
});

describe('F3 — Prolonger', () => {
  it('change la date de ce poste seulement, bornes de date, jamais pour un don définitif', async () => {
    const g = await lent();
    void g;
    const marieBefore = JSON.stringify(lines(kit.marie));
    await expect(call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-10-29' })).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
    await expect(call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-02-30' })).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
    await expect(call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2029-10-31' })).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
    const r = await call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-12-01' });
    expect(r.until).toBe('2026-12-01');
    expect(lines(kit.paul)[0].until_date).toBe('2026-12-01');
    // L’autre poste garde la date de l’offre qu’il a lue.
    expect(JSON.stringify(lines(kit.marie))).toBe(marieBefore);
    expect(lines(kit.marie)[0].until_date).toBe('2026-11-14');
    const ev = kit.paul.app.requireSession().db.all<any>("SELECT * FROM events WHERE action = 'relay_extended'");
    expect(ev).toHaveLength(1);
    expect(ev[0].data).not.toMatch(/2026/);
    // Un don définitif n’a pas de date à prolonger.
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Léa', until: null });
    await expect(call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-12-01' })).rejects.toMatchObject({ details: { reason: 'not_lent' } });
  });

  it('les échéances de `relays` suivent la date prolongée', async () => {
    await lent();
    await call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-12-01' });
    kit.paul.clock.set('2026-11-20T09:00:00.000Z');
    expect((await call(kit.paul.app, 'projectfile.relays', {}))[0].due).toMatchObject({ state: 'later', text: 'À rendre le 01/12/2026' });
    kit.paul.clock.set('2026-12-04T09:00:00.000Z');
    expect((await call(kit.paul.app, 'projectfile.relays', {}))[0].due).toMatchObject({ state: 'overdue', days: 3 });
  });

  it('identifiants forgés pour reclaim et extend : refusés, rien d’écrit', async () => {
    await lent();
    const before = kit.state(kit.paul);
    for (const id of ['../x', '', 'x'.repeat(36), kit.seed.projectId.toUpperCase()]) {
      await expect(call(kit.paul.app, 'projectfile.reclaim', { projectId: id, motive: 'motif valable' }), id).rejects.toBeTruthy();
      await expect(call(kit.paul.app, 'projectfile.extend', { projectId: id, until: '2026-12-01' }), id).rejects.toBeTruthy();
    }
    expect(kit.state(kit.paul)).toBe(before);
  });
});
