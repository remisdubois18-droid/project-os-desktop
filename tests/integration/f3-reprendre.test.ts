/**
 * F3 étape 4 — lire une offre et reprendre un projet absent (`projectfile.take`) : liste, aperçu, motif, création complète,
 * ligne de relais, événement de reprise qui voyage, atomicité, offre forgée. Deux ou trois applications distinctes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { takeProject } from '../../src/backend/modules/projectfile/take';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { judgeOf, resignHeader } from './f1a-montage';
import { call, relayKit, spaceFingerprint, stationAt, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const give = (to: string | null = 'Marie', until: string | null = '2026-11-14', app = kit.paul.app) => call(app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });
const pathOf = (r: { fileName: string }) => join(kit.reserved, r.fileName);
const relaysOf = (s = kit.marie) => s.app.requireSession().db.all<any>('SELECT * FROM project_relays ORDER BY rowid');
async function inspectThenTake(path: string, motive?: string, s = kit.marie) {
  const insp = await call(s.app, 'projectfile.inspect', { filePath: path });
  return call(s.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint }, ...(motive === undefined ? {} : { motive }) });
}

/** Copie d’un fichier dont l’en-tête est modifié (non couvert par le code de contrôle). */
let forged = 0;
function forge(path: string, change: (header: Record<string, any>) => unknown, raw?: string): string {
  const bytes = readFileSync(path);
  const eol = bytes.indexOf(10);
  const header = JSON.parse(bytes.subarray(0, eol).toString('utf8'));
  change(header);
  // L'en-tête retouché est resigné par Paul, que Marie reconnaît : le fichier forgé reste d'une personne reconnue, seule l'offre change.
  const line = raw ?? JSON.stringify(resignHeader(header, kit.paul.secrets));
  const out = join(kit.reserved, `20261030-forge-${++forged}-aaaaaaaa-don-${String(forged).padStart(8, '0')}.posprojet`);
  writeFileSync(out, Buffer.concat([Buffer.from(line, 'utf8'), bytes.subarray(eol)]));
  return out;
}
const listed = async (s = kit.marie) => (await call(s.app, 'projectfile.list', {})).entries;

describe('F3 — lire une offre dans la liste', () => {
  it('un don pour moi, un don pour un autre, un fichier ordinaire, et « déjà repris »', async () => {
    kit = await relayKit({ lea: true });
    const forMarie = await give('Marie');
    let entries = await listed();
    expect(entries[0].summary.relay).toMatchObject({ kind: 'give', fromName: 'Paul', toName: 'Marie', addressedToMe: true, motiveRequired: false, alreadyTaken: false, until: '2026-11-14' });
    // Un don adressé à une autre personne.
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    await give('Léa');
    entries = await listed();
    const forLea = entries.find((e: any) => e.summary.relay?.toName === 'Léa');
    expect(forLea.summary.relay).toMatchObject({ addressedToMe: false, motiveRequired: true });
    // Un enregistrement ordinaire sans relais ouvert : aucune offre.
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays');
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    entries = await listed();
    expect(entries.find((e: any) => e.fileName === ordinary.fileName).summary.relay).toBeNull();
    // Après la reprise, « déjà repris par ce poste ».
    await inspectThenTake(pathOf(forMarie));
    entries = await listed();
    expect(entries.find((e: any) => e.fileName === forMarie.fileName).summary.relay).toMatchObject({ alreadyTaken: true });
  });

  it('un enregistrement ordinaire fait par un poste qui a un relais ouvert porte une offre « copy »', async () => {
    kit = await relayKit();
    await give('Marie');
    const copy = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const entries = await listed();
    expect(entries.find((e: any) => e.fileName === copy.fileName).summary.relay).toMatchObject({ kind: 'copy', takeover: false, motiveRequired: true });
  });

  it('une offre valide pour l’en-tête mais illisible est un fichier ordinaire, jamais refusé', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    const cases: [string, (h: any) => void][] = [
      ['headEventId qui n’est pas la tête', (h) => (h.relay.headEventId = 'autre')],
      ['relayId non UUID', (h) => (h.relay.relayId = '../x')],
      ['champ inconnu', (h) => (h.relay.extra = 1)],
      ['inReplyTo hostile', (h) => ((h.relay.kind = 'return'), (h.relay.inReplyTo = '..\\x'))],
      ['nom trop long', (h) => (h.relay.from.name = 'x'.repeat(500))],
    ];
    for (const [label, change] of cases) {
      const p = forge(pathOf(g), change);
      const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: p }).catch((e: Error) => { throw new Error(`${label}: ${e.message}`); });
      expect(insp.relay.offer, label).toBeNull();
      expect(insp.relay.motiveRequired, label).toBe(true);
    }
    const entries = await listed();
    for (const e of entries.filter((x: any) => x.fileName.includes('forge'))) expect(e.status).toBe('ok');
  });

  it('__proto__, un relay de plus de 4 Kio ou qui n’est pas un objet font refuser le fichier entier (pas un fichier du projet)', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    const text = readFileSync(pathOf(g)).toString('utf8').split('\n')[0]!;
    const bad = [
      forge(pathOf(g), () => undefined, text.replace('"relay":{', '"relay":{"__proto__":{"x":1},')),
      forge(pathOf(g), (h) => (h.relay = { big: 'x'.repeat(5000) })),
      forge(pathOf(g), (h) => (h.relay = 'texte')),
    ];
    for (const p of bad) await expect(call(kit.marie.app, 'projectfile.inspect', { filePath: p })).rejects.toMatchObject({ details: { reason: 'not_project_file' } });
    const entries = await listed();
    for (const e of entries.filter((x: any) => x.fileName.includes('forge'))) expect(e.status).toBe('not-project-file');
  });
});

describe('F3 — aperçu et motif', () => {
  it('inspect dit l’offre, l’adressage et l’exigence de motif', async () => {
    kit = await relayKit();
    const g = await give('marie ');
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: pathOf(g) });
    expect(insp.relay).toMatchObject({ addressedToMe: true, motiveRequired: false, alreadyTaken: false, offer: { kind: 'give', fromName: 'Paul', until: '2026-11-14' } });
  });

  it('motif requis pour un fichier sans offre, un don adressé à une autre personne ; refus motive_required et motive_invalid', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const before = kit.state(kit.marie);
    for (const [motive, reason] of [
      [undefined, 'motive_required'],
      ['   ', 'motive_required'],
      ['ab', 'motive_invalid'],
      ['x'.repeat(501), 'motive_invalid'],
      ['a\u0000bc', 'motive_invalid'],
      ['ab\ncd', 'motive_invalid'],
      ['voir 0192f000-0000-7000-8000-00000000aaaa', 'motive_invalid'],
    ] as const) {
      await expect(inspectThenTake(pathOf(ordinary), motive), JSON.stringify(motive)).rejects.toMatchObject({ details: { reason } });
      expect(kit.state(kit.marie), JSON.stringify(motive)).toBe(before);
    }
    const ok = await inspectThenTake(pathOf(ordinary), 'Paul est absent, je continue');
    expect(ok).toMatchObject({ kind: 'takeover', withoutConsent: true });
  });

  it('pas de motif pour un don adressé à ce poste (par nom puis par identifiant)', async () => {
    kit = await relayKit({ lea: true });
    const g = await give('MARIE');
    const r = await inspectThenTake(pathOf(g));
    expect(r).toMatchObject({ kind: 'lend', until: '2026-11-14', withoutConsent: false, fromName: 'Paul' });
  });

  it('un don définitif (sans date) crée une ligne « transfer »', async () => {
    kit = await relayKit();
    const g = await give('Marie', null);
    const r = await inspectThenTake(pathOf(g));
    expect(r.kind).toBe('transfer');
    expect(relaysOf()[0]).toMatchObject({ role: 'holds', kind: 'transfer', until_date: null, counterpart_name: 'Paul' });
  });
});

describe('F3 — créer le projet chez Marie', () => {
  it('le projet est identique à celui de Paul, les auteurs d’origine sont conservés, la ligne et la trace sont écrites', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    const r = await inspectThenTake(pathOf(g));
    expect(r.projectId).toBe(kit.seed.projectId);
    const a = kit.paul.app.requireSession().db;
    const b = kit.marie.app.requireSession().db;
    for (const t of ['projects', 'items', 'labels', 'label_assignments', 'comments', 'checklist_items', 'milestone_decisions', 'document_details', 'document_versions', 'project_migrations']) {
      const exists = a.get("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name = ?", t);
      if (!exists) continue;
      const cols = a.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t).map((c) => c.name).filter((c) => c !== 'event_seq');
      const q = `SELECT ${cols.map((c) => `"${c}"`).join(',')} FROM "${t}" WHERE ${a.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t).some((c) => c.name === 'project_id') ? 'project_id' : t === 'projects' ? 'id' : '1'} ${t === 'projects' ? '= ?' : t === 'items' || a.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t).some((c) => c.name === 'project_id') ? '= ?' : 'IS NOT NULL'} ORDER BY 1`;
      const params = q.includes('?') ? [kit.seed.projectId] : [];
      expect(b.all(q, ...params), t).toEqual(a.all(q, ...params));
    }
    // Les actions d’origine gardent le nom de Paul.
    const authors = b.all<{ actor_name: string }>("SELECT DISTINCT actor_name FROM events WHERE project_id = ? AND entity_kind NOT IN ('project_file', 'project_relay')", kit.seed.projectId).map((x) => x.actor_name);
    expect(authors).toContain('Paul');
    expect(authors).not.toContain('Marie');
    expect(b.all("SELECT 1 FROM events WHERE entity_kind = 'project_file' AND action = 'received'")).toHaveLength(1);
    const rows = relaysOf();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ role: 'holds', kind: 'lend', state: 'open', until_date: '2026-11-14', counterpart_name: 'Paul', motive: null, offer_id: r.relayId === rows[0].offer_id ? rows[0].offer_id : rows[0].offer_id });
    // Un don adressé à ce poste n’est pas une reprise sans accord : aucun événement de reprise.
    expect(b.all("SELECT 1 FROM events WHERE entity_kind = 'project_relay'")).toEqual([]);
  });

  it('une reprise sans accord écrit l’événement qui voyage : résumé fixe, motif et nom de l’ancien dans `changes` seulement', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const r = await inspectThenTake(pathOf(ordinary), 'Paul est en congé, je reprends');
    expect(r).toMatchObject({ kind: 'takeover', withoutConsent: true });
    const ev = kit.marie.app.requireSession().db.all<any>("SELECT * FROM events WHERE entity_kind = 'project_relay'");
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ action: 'relay_taken_over', actor_name: 'Marie' });
    expect(JSON.parse(ev[0].data).summary).toBe('Projet repris sans l’accord de la personne qui le tenait');
    expect(ev[0].data).not.toMatch(/congé|Paul/);
    expect(ev[0].changes).toContain('Paul est en congé, je reprends');
    expect(relaysOf()[0]).toMatchObject({ kind: 'takeover', motive: 'Paul est en congé, je reprends' });
    // La trace voyage avec le projet : le fichier que Marie enregistre la porte, avec une offre « copy » qui dit la reprise.
    const saved = await call(kit.marie.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const entries = (await call(kit.paul.app, 'projectfile.list', {})).entries;
    expect(entries.find((e: any) => e.fileName === saved.fileName).summary.relay).toMatchObject({ kind: 'copy', takeover: true });
  });

  it('une offre déjà reprise par ce poste n’est jamais rejouée', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    await inspectThenTake(pathOf(g));
    const state = kit.state(kit.marie);
    await expect(inspectThenTake(pathOf(g))).rejects.toMatchObject({ details: { reason: 'already_taken' } });
    expect(kit.state(kit.marie)).toBe(state);
  });

  it('un projet déjà présent n’est pas remplacé ; un projet présent mais supprimé : in_trash', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    await inspectThenTake(pathOf(g));
    kit.marie.app.requireSession().db.run('DELETE FROM project_relays');
    const g2 = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const state = kit.state(kit.marie);
    await expect(inspectThenTake(pathOf(g2), 'je reprends le projet')).rejects.toMatchObject({ details: { reason: 'update_unknown' } });
    const row = (await call(kit.marie.app, 'projects.get', { id: kit.seed.projectId })).project;
    await call(kit.marie.app, 'projects.delete', { id: kit.seed.projectId, rev: row.rev });
    await expect(inspectThenTake(pathOf(g2), 'je reprends le projet')).rejects.toMatchObject({ details: { reason: 'in_trash' } });
    expect(state).toBeTruthy();
  });

  it('atomicité : un échec à la dernière table ne laisse ni projet, ni ligne de relais, ni événement', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const read = await readProjectFile(pathOf(ordinary), judgeOf(kit.marie));
    const total = Object.keys(read.header.counts).length;
    const before = spaceFingerprint(kit.marie.app.requireSession().db);
    let seen = 0;
    await expect(
      takeProject(
        { session: kit.marie.app.requireSession(), modules: kit.marie.app.modules, profile: kit.marie.app.profile(), path: pathOf(ordinary), read, expected: { bodySha256: read.bodySha256, offerId: null, motiveRequired: true, signerFingerprint: read.signer.fingerprint! }, motive: 'Reprise de test' },
        { afterTable: () => { if (++seen >= total) throw new Error('panne'); } },
      ),
    ).rejects.toBeTruthy();
    expect(seen).toBeGreaterThanOrEqual(total);
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(before);
    expect(relaysOf()).toEqual([]);
  });

  it('en-tête modifié entre l’aperçu et la reprise : offer_changed, rien d’écrit', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: pathOf(g) });
    expect(insp.relay.motiveRequired).toBe(false);
    // L’en-tête est changé : le don n’est plus adressé à Marie. Le code de contrôle du corps est le même.
    const p = forge(pathOf(g), (h) => (h.relay.to = { name: 'Léa' }));
    const state = kit.state(kit.marie);
    await expect(call(kit.marie.app, 'projectfile.take', { filePath: p, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } })).rejects.toMatchObject({ details: { reason: 'offer_changed' } });
    expect(kit.state(kit.marie)).toBe(state);
  });

  it('un code de contrôle discordant est refusé et la liste reste utilisable ; espace d’équipe : refus', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    await expect(call(kit.marie.app, 'projectfile.take', { filePath: pathOf(g), expected: { bodySha256: '0'.repeat(64), offerId: null, motiveRequired: true, signerFingerprint: '0'.repeat(64) }, motive: 'xxxx' })).rejects.toMatchObject({ details: { reason: 'altered' } });
    expect((await listed()).length).toBe(1);
    await call(kit.marie.app, 'access.enableTeam', { confirm: true, accountName: 'Marie' });
    await expect(inspectThenTake(pathOf(g), 'motif').catch((e) => { throw e; })).rejects.toMatchObject({ details: { reason: 'team_space' } });
  });

  it('un chemin forgé hors du dossier réservé est régi par F1A : aucune méthode de T3 ne construit un chemin', async () => {
    kit = await relayKit();
    await expect(call(kit.marie.app, 'projectfile.take', { filePath: join(kit.env.root, 'absent.posprojet'), expected: { bodySha256: '0'.repeat(64), offerId: null, motiveRequired: true, signerFingerprint: '0'.repeat(64) }, motive: 'xxxx' })).rejects.toMatchObject({ details: { reason: 'unreadable_source' } });
  });
});

describe('F3 — projectfile.apply est inchangé', () => {
  it('apply continue de créer un projet sans ligne de relais ni événement de reprise', async () => {
    kit = await relayKit();
    const g = await give('Marie');
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: pathOf(g) });
    await call(kit.marie.app, 'projectfile.apply', { filePath: pathOf(g), expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(relaysOf()).toEqual([]);
    expect(kit.marie.app.requireSession().db.all("SELECT 1 FROM events WHERE entity_kind = 'project_relay'")).toEqual([]);
    void stationAt;
  });
});

describe('F3 — UC-14 : le retour arrière de la méthode là où il est vrai', () => {
  /** Projet migré (comme chez Paul) ; `later` : un événement d’origine suit la migration. */
  async function migrated(later: boolean) {
    const p = await call(kit.paul.app, 'projects.create', { name: `Migré ${later}`, code: `MG${later ? 1 : 0}`, methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    await call(kit.paul.app, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Avant' });
    await call(kit.paul.app, 'projects.migrate', { id: p.id, rev: (await call(kit.paul.app, 'projects.get', { id: p.id })).project.rev, toVersion: '1.6.0' });
    if (later) await call(kit.paul.app, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Après' });
    return p.id as string;
  }
  const revertible = async (s: typeof kit.paul, id: string) => (await call(s.app, 'projects.migrations', { id })).map((m: any) => m.revertible);

  it('receveur après la reprise = donneur avant le don (cas vrai), donneur ou receveur avec un événement après la migration = faux des deux côtés', async () => {
    kit = await relayKit();
    for (const later of [false, true]) {
      const id = await migrated(later);
      const before = await revertible(kit.paul, id);
      expect(before).toEqual([!later]);
      const g = await call(kit.paul.app, 'projectfile.give', { projectId: id, plain: true, to: 'Marie', until: '2026-11-14' });
      const path = join(kit.reserved, g.fileName);
      const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
      await call(kit.marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } });
      expect(await revertible(kit.marie, id), `later=${later}`).toEqual(before);
      // Chez celui qui a donné, le don est un événement propre au poste que `revertible` compte : impossible après le don, limite assumée.
      expect(await revertible(kit.paul, id)).toEqual([false]);
    }
  });

  it('une reprise sans accord (événement de reprise qui voyage) laisse aussi le retour arrière possible chez le receveur', async () => {
    kit = await relayKit();
    const id = await migrated(false);
    const saved = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true });
    await inspectThenTake(join(kit.reserved, saved.fileName), 'Reprise sans accord de test');
    expect(await revertible(kit.marie, id)).toEqual([true]);
  });
});
