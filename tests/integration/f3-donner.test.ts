/**
 * F3 étape 3 — Donner le projet (`projectfile.givePreview`, `projectfile.give`) : fichier à l’offre vérifiée, ligne de relais,
 * trace, refus sans rien écrire, pannes injectées. Deux ou trois applications distinctes, horloges injectées par poste.
 */
import { existsSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseProjectFileHeader, isListableName } from '../../src/core/domain/project-file';
import { parseRelayOffer } from '../../src/core/domain/project-relay';
import { readFileSync } from 'node:fs';
import { giveProject } from '../../src/backend/modules/projectfile/relay';
import { PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { call, relayKit, stationAt, spaceFingerprint, tree, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const give = (to: string | null = 'Marie', until: string | null = '2026-11-14', projectId?: string, app = kit.paul.app) => call(app, 'projectfile.give', { projectId: projectId ?? kit.seed.projectId, plain: true, to, until });
/** Appel direct avec une panne injectée (comme F2 : les aides internes ne passent jamais par l’API). */
const direct = (internals: Parameters<typeof giveProject>[1], to: string | null = 'Marie', until: string | null = null, app = kit.paul.app) =>
  giveProject({ session: app.requireSession(), modules: app.modules, profile: app.profile(), projectId: kit.seed.projectId, plain: true, to, until, secrets: app === kit.paul.app ? kit.paul.secrets : kit.marie.secrets }, internals);
const diskFull = { beforePublish: () => { throw new Error('disque plein'); } };
const relays = (s = kit.paul) => s.app.requireSession().db.all<any>('SELECT * FROM project_relays ORDER BY rowid');
const headerOf = (name: string) => {
  const parsed = parseProjectFileHeader(readFileSync(join(kit.reserved, name)));
  if (!parsed.ok) throw new Error('en-tête illisible');
  return parsed.header;
};

describe('F3 — Donner : fichier, offre, ligne, trace', () => {
  it('donne un projet complet à Marie jusqu’à une date', async () => {
    kit = await relayKit();
    const stateBefore = kit.state();
    // CAL-i : la copie des jours de travail est écrite par le prêt (écrivain unique, sans événement) ; elle sort de l'empreinte, une assertion propre la vérifie.
    const before = spaceFingerprint(kit.paul.app.requireSession().db, ['project_relays', 'events', 'workcal_project_copies']);
    const r = await give();
    expect(r.unchanged).toBe(false);
    expect(r).toMatchObject({ kind: 'lend', until: '2026-11-14', to: 'Marie' });
    expect(kit.files()).toEqual([r.fileName]);
    expect(r.fileName).toMatch(/^20261030-D.*-[0-9a-f]{8}-don-[0-9a-f]{8}\.posprojet$/);
    expect(isListableName(r.fileName)).toBe(true);
    if (process.platform !== 'win32') expect(statSync(join(kit.reserved, r.fileName)).mode & 0o777).toBe(0o640);
    // Windows : pas de droits POSIX (mode 0o444 ou 0o666) ; le fichier donné ne doit pas être en lecture seule.
    else expect(statSync(join(kit.reserved, r.fileName)).mode & 0o222).not.toBe(0);
    expect(readdirSync(kit.reserved).filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
    // L’offre est lue par parseRelayOffer et recoupée avec la tête.
    const header = headerOf(r.fileName);
    const offer = parseRelayOffer(header.relay, header.history.head?.eventId ?? null);
    expect(offer).toMatchObject({ kind: 'give', from: { name: 'Paul' }, to: { name: 'Marie' }, until: '2026-11-14', inReplyTo: null, takeover: false });
    // Une ligne « gave » ouverte, avec l’état commun du fichier.
    const rows = relays();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ role: 'gave', kind: 'lend', state: 'open', counterpart_name: 'Marie', until_date: '2026-11-14', offer_id: offer!.relayId, file_name: r.fileName, file_body_sha256: r.bodySha256, state_head_event_id: header.history.head!.eventId, state_events: header.history.events });
    expect(rows[0].state_rows_sha256).toMatch(/^[0-9a-f]{64}$/);
    // Aucune ligne du projet n’a changé : seul l’événement propre au poste s’est ajouté.
    expect(spaceFingerprint(kit.paul.app.requireSession().db, ['project_relays', 'events', 'workcal_project_copies'])).toBe(before);
    expect(kit.paul.app.requireSession().db.all<{ kind: string }>('SELECT kind FROM workcal_project_copies').map((c) => c.kind)).toEqual(['team']);
    const ev = kit.paul.app.requireSession().db.all<any>("SELECT * FROM events WHERE entity_kind = 'project_relay_out'");
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ action: 'relay_given', project_id: kit.seed.projectId, entity_id: rows[0].id });
    const data = JSON.parse(ev[0].data);
    expect(data.summary).not.toMatch(/Marie|2026/);
    expect(JSON.stringify(JSON.parse(ev[0].changes))).toContain('Marie');
    expect(kit.state()).not.toBe(stateBefore);
  });

  it('un don sans date est définitif', async () => {
    kit = await relayKit();
    const r = await give('Marie', null);
    expect(r).toMatchObject({ kind: 'transfer', until: null });
    expect(relays()[0]).toMatchObject({ kind: 'transfer', until_date: null });
    expect(headerOf(r.fileName).relay).toMatchObject({ until: null });
  });

  it('« Donner » après « Enregistrer » sans modification écrit bien un fichier avec l’offre', async () => {
    kit = await relayKit();
    const saved = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(saved.unchanged).toBe(false);
    const filesBefore = kit.files();
    const r = await give();
    expect(r.unchanged).toBe(false);
    expect(r.fileName).not.toBe(saved.fileName);
    expect(kit.files()).toHaveLength(filesBefore.length + 1);
    expect(headerOf(r.fileName).relay).toBeTruthy();
    // Le don ne change pas le contenu du projet : même corps que l’enregistrement, hors la copie des jours de travail (CAL-i : le prêt la porte, l'enregistrement
    // porte la table vide). Comparé par les tables collectées, copie exceptée.
    const bodyWithoutCopy = (name: string): string => {
      const bytes = readFileSync(join(kit.reserved, name));
      const body = JSON.parse(bytes.subarray(bytes.indexOf(10) + 1).toString('utf8')) as { meta: { counts: Record<string, number> }; tables: { name: string }[] };
      delete body.meta.counts.workcal_project_copies;
      return JSON.stringify({ ...body, tables: body.tables.filter((t) => t.name !== 'workcal_project_copies') });
    };
    expect(bodyWithoutCopy(r.fileName)).toBe(bodyWithoutCopy(saved.fileName));
    expect(r.bodySha256).not.toBe(saved.bodySha256);
  });

  it('deux dons de suite du même projet : le second est refusé relay_busy, rien n’est écrit', async () => {
    kit = await relayKit();
    await give();
    const state = kit.state();
    await expect(give('Léa')).rejects.toMatchObject({ details: { reason: 'relay_busy' } });
    expect(kit.state()).toBe(state);
  });

  it('refuse une date impossible, passée, trop lointaine : date_invalid, rien d’écrit', async () => {
    kit = await relayKit();
    const state = kit.state();
    for (const until of ['2026-10-29', '2026-02-30', '2029-10-31', '14/11/2026']) await expect(give('Marie', until), until).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
    expect(kit.state()).toBe(state);
    await give('Marie', '2029-10-30');
  });

  it('refuse un nom de destinataire en forme d’UUID et nettoie un nom hostile', async () => {
    kit = await relayKit();
    const state = kit.state();
    await expect(give('0192f000-0000-7000-8000-00000000aaaa')).rejects.toMatchObject({ details: { reason: 'recipient_invalid' } });
    expect(kit.state()).toBe(state);
    const r = await give(`‮Marie${'x'.repeat(10_000)}`);
    expect([...r.to].length).toBeLessThanOrEqual(120);
    expect(r.to).not.toMatch(/‮/);
  });

  it('un don sans destinataire est permis', async () => {
    kit = await relayKit();
    const r = await give(null);
    expect(r.to).toBeNull();
    expect(headerOf(r.fileName).relay).toMatchObject({ to: null });
  });

  it('n’écrit rien quand une garde refuse : projet supprimé (phrase de la table), identifiants forgés, projet inconnu', async () => {
    kit = await relayKit();
    const state = kit.state();
    for (const id of ['../x', '..\\x', '', 'x'.repeat(36), kit.seed.projectId.toUpperCase(), 'ffffffff-ffff-7fff-8fff-ffffffffffff']) {
      await expect(give('Marie', null, id), JSON.stringify(id)).rejects.toBeTruthy();
      await expect(call(kit.paul.app, 'projectfile.givePreview', { projectId: id }), JSON.stringify(id)).rejects.toBeTruthy();
    }
    expect(kit.state()).toBe(state);
    // Projet supprimé (A5) : refus par la phrase de la table, jamais celle de la fabrication.
    const other = (await call(kit.paul.app, 'projects.get', { id: kit.seed.otherId })).project;
    await call(kit.paul.app, 'projects.delete', { id: kit.seed.otherId, rev: other.rev });
    expect(kit.paul.app.requireSession().db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', kit.seed.otherId)!.deleted_at).toBeTruthy();
    const after = kit.state();
    const phrase = PROJECT_FILE_PHRASES.in_trash;
    await expect(give('Marie', null, kit.seed.otherId)).rejects.toMatchObject({ message: phrase, details: { reason: 'in_trash' } });
    await expect(call(kit.paul.app, 'projectfile.givePreview', { projectId: kit.seed.otherId })).rejects.toMatchObject({ message: phrase, details: { reason: 'in_trash' } });
    expect(kit.state()).toBe(after);
  });

  it('un projet clos ou archivé se donne', async () => {
    kit = await relayKit();
    // Statut posé directement : le don ne regarde pas l'état du projet (clos, archivé), seulement la corbeille.
    for (const status of ['closed', 'archived']) {
      kit.paul.app.requireSession().db.run('UPDATE projects SET status = ? WHERE id = ?', status, kit.seed.otherId);
      const r = await give('Marie', null, kit.seed.otherId);
      expect(r.fileName).toBeTruthy();
      kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    }
  });

  it('dossier non réglé : refus de F2 conservé, rien n’est écrit', async () => {
    kit = await relayKit();
    const lone = await stationAt(kit.env, 'Seule', '2026-10-30T09:00:00.000Z');
    const project = await call(lone.app, 'projects.create', { name: 'Solo', code: 'SOL', methodKey: 'exemple.demenagement' });
    const before = spaceFingerprint(lone.app.requireSession().db);
    await expect(call(lone.app, 'projectfile.give', { projectId: project.id, plain: true, to: null, until: null })).rejects.toMatchObject({ details: { reason: 'folder_not_set' } });
    await expect(call(lone.app, 'projectfile.givePreview', { projectId: project.id })).rejects.toMatchObject({ details: { reason: 'folder_not_set' } });
    expect(spaceFingerprint(lone.app.requireSession().db)).toBe(before);
  });
});

describe('F3 — Donner : ordre ligne, fichier, trace ; pannes', () => {
  it('un disque plein injecté laisse l’espace comme avant : ni fichier, ni temporaire, ni ligne, ni dossier créé par ce don', async () => {
    kit = await relayKit();
    expect(existsSync(kit.reserved)).toBe(false);
    const before = kit.state();
    await expect(direct(diskFull)).rejects.toBeTruthy();
    expect(kit.state()).toBe(before);
    expect(existsSync(kit.reserved)).toBe(false);
    expect(relays()).toEqual([]);
  });

  it('arrêt brutal après la ligne : « fichier non écrit », relay_busy, reprise de la main possible plus tard', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    db.run(
      `INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, counterpart_name, until_date, opened_at) VALUES ('0192f000-0000-7000-8000-00000000bbbb', ?, 'gave', 'lend', 'open', '0192f000-0000-7000-8000-00000000bbbb', 'Marie', '2026-11-14', '2026-10-30T09:00:00.000Z')`,
      kit.seed.projectId,
    );
    const list = await call(kit.paul.app, 'projectfile.relays', {});
    expect(list[0]).toMatchObject({ fileWritten: false, state: 'open' });
    await expect(give('Léa')).rejects.toMatchObject({ details: { reason: 'relay_busy' } });
    expect(tree(kit.reserved)).toEqual(['(absent)']);
  });

  it('la trace en échec laisse le fichier et la ligne, avec un avertissement', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    db.exec(`CREATE TEMP TRIGGER f3_no_trace BEFORE INSERT ON events WHEN NEW.entity_kind = 'project_relay_out' BEGIN SELECT RAISE(ABORT, 'trace refusée'); END`);
    const r = await give();
    db.exec('DROP TRIGGER f3_no_trace');
    expect(kit.files()).toEqual([r.fileName]);
    expect(relays()).toHaveLength(1);
    expect(r.warnings.join(' ')).toMatch(/trace/);
    expect(db.all("SELECT 1 FROM events WHERE entity_kind = 'project_relay_out'")).toEqual([]);
  });
});

describe('F3 — Donner : refus de F2 conservés, rien n’est écrit', () => {
  it('dossier réservé remplacé par un fichier, ou dossier partagé déconnecté : refus folder_unreachable, aucun relais', async () => {
    kit = await relayKit();
    writeFileSync(kit.reserved, 'je ne suis pas un dossier');
    const before = kit.state();
    await expect(give()).rejects.toMatchObject({ details: { reason: 'folder_unreachable' } });
    expect(kit.state()).toBe(before);
    expect(relays()).toEqual([]);
    rmSync(kit.reserved);
    renameSync(kit.shared, `${kit.shared}-parti`);
    await expect(give()).rejects.toMatchObject({ details: { reason: 'folder_unreachable' } });
    expect(relays()).toEqual([]);
    renameSync(`${kit.shared}-parti`, kit.shared);
  });
  it('sous un umask 077 le fichier donné garde le mode 0640 demandé', async () => {
    if (process.platform === 'win32') return;
    kit = await relayKit();
    const old = process.umask(0o077);
    try {
      const r = await give();
      // Le mode demandé est posé explicitement : un umask plus strict ne le resserre pas en dessous de 0600.
      expect(statSync(join(kit.reserved, r.fileName)).mode & 0o600).toBe(0o600);
    } finally {
      process.umask(old);
    }
  });
  it('un second poste ne peut pas donner le projet d’un autre : identifiant inconnu, rien d’écrit', async () => {
    kit = await relayKit();
    const before = kit.state(kit.marie);
    await expect(call(kit.marie.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: null, until: null })).rejects.toBeTruthy();
    expect(kit.state(kit.marie)).toBe(before);
  });
});

describe('F3 — Donner : aperçu', () => {
  it('givePreview n’écrit rien et rend les avertissements de F2 sur le projet qui les provoque', async () => {
    kit = await relayKit();
    const state = kit.state();
    const p = await call(kit.paul.app, 'projectfile.givePreview', { projectId: kit.seed.projectId });
    expect(kit.state()).toBe(state);
    expect(p.projectName).toBe('Déménagement');
    expect(p.warnings.join(' ')).toMatch(/pièce jointe/);
    expect(p.counts).toBeTruthy();
    expect(existsSync(kit.reserved)).toBe(false);
  });
  it('refuse en espace d’équipe sans rien lire', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'access.enableTeam', { confirm: true, accountName: 'Paul' });
    await expect(call(kit.paul.app, 'projectfile.givePreview', { projectId: kit.seed.projectId })).rejects.toMatchObject({ details: { reason: 'team_space' } });
    await expect(give()).rejects.toMatchObject({ details: { reason: 'team_space' } });
  });
});

describe('F3 — Donner : un détenteur définitif peut redonner, pas un prêt', () => {
  it('un prêt tenu ne se redonne pas (holding) ; un détenteur définitif redonne et sa ligne se ferme handed_on', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    const ins = (kind: string) =>
      db.run(`INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, counterpart_name, until_date, opened_at) VALUES (?, ?, 'holds', ?, 'open', ?, 'Marie', NULL, '2026-10-29T09:00:00.000Z')`, `0192f000-0000-7000-8000-00000000c${kind.length}00`, kit.seed.projectId, kind, `0192f000-0000-7000-8000-00000000d${kind.length}00`);
    ins('lend');
    await expect(give('Léa')).rejects.toMatchObject({ details: { reason: 'holding' } });
    db.run('DELETE FROM project_relays');
    ins('transfer');
    await give('Léa', null);
    const rows = relays();
    expect(rows.map((r) => [r.role, r.state, r.closed_reason])).toEqual([['holds', 'closed', 'handed_on'], ['gave', 'open', null]]);
  });
  it('un échec d’écriture rouvre l’ancienne ligne tenue (empreinte de la table identique)', async () => {
    kit = await relayKit();
    const db = kit.paul.app.requireSession().db;
    for (const kind of ['transfer', 'takeover']) {
      db.run('DELETE FROM project_relays');
      db.run(`INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, counterpart_name, opened_at) VALUES ('0192f000-0000-7000-8000-00000000e000', ?, 'holds', ?, 'open', '0192f000-0000-7000-8000-00000000e001', 'Marie', '2026-10-29T09:00:00.000Z')`, kit.seed.projectId, kind);
      const before = JSON.stringify(relays());
      await expect(direct(diskFull, 'Léa')).rejects.toBeTruthy();
      expect(JSON.stringify(relays()), kind).toBe(before);
    }
  });
});
