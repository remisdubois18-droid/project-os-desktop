/**
 * D2B, étape 4 (UC-37, UC-42) : module `cardfiles` sur l'API réelle et une base temporaire, fichiers fabriqués. Ajout par
 * `sourcePath` (octet pour octet, contenu au magasin), bornes (128 Mio à l'ajout, 20 pièces, nom de 80 caractères), programmes
 * refusés dès l'ajout, types de carte, retrait (chemin recalculé, jamais lu tel quel), états du fichier, ligne hostile reçue
 * d'un autre poste, droits, trace, compteurs, export et sauvegarde. Le transport (une seule opération captée, octets d'un
 * poste à l'autre) est essayé à l'étape 6.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { CARD_FILE_MAX_BYTES, CARD_FILE_MAX_PER_ITEM } from '../../src/core/domain/card-notes';
import { PROGRAM_IMPORT_REFUSAL } from '../../src/core/documents/program-files';
import { journalActionText } from '../../src/core/journal/action-labels';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const WS = { kind: 'workspace' } as const;
const INTERNAL = /empreinte|magasin|rejeu|identifiant|\bSHA\b|\(s\)|lien : jamais|EBUSY|ENOENT|EACCES/i;

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 1' });
  const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 2' });
  return { app, dir, alpha, a1, a2 };
}

const src = (name: string, content: string | Buffer = 'contenu de la pièce') => {
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  const p = join(dir, name);
  writeFileSync(p, content);
  return p;
};
const rows = (app: BackendApp) => app.requireSession().db.all<Record<string, unknown>>('SELECT * FROM card_files ORDER BY added_at, id');
const contents = (dir: string) => (existsSync(join(dir, 'files', '.contents')) ? readdirSync(join(dir, 'files', '.contents')).length : 0);
const eventsOf = async (app: BackendApp, entityId: string) => (await app.call('history.list', { entityId, limit: 200 })).filter((e) => e.entityKind === 'card_file');

describe('ajout par sourcePath (a)', () => {
  it('la ligne porte nom, taille et projet ; le fichier est posé octet pour octet au chemin dérivé ; le contenu est au magasin', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const bytes = Buffer.from('%PDF-1.4 contenu fabriqué\n'.repeat(50));
    const list = await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('Rapport final.pdf', bytes) });
    expect(list.files).toHaveLength(1);
    const f = list.files[0]!;
    expect(f).toMatchObject({ itemId: a1.id, fileName: 'Rapport final.pdf', size: bytes.length, state: 'available', program: false, addedBy: 'Testeur' });
    const row = rows(app)[0]!;
    expect(row).toMatchObject({ item_id: a1.id, project_id: alpha.id, file_name: 'Rapport final.pdf', size: bytes.length });
    expect(row.relative_path).toBe(`files/cards/${a1.id}/${row.id}-Rapport final.pdf`);
    expect(readFileSync(join(dir, ...String(row.relative_path).split('/')))).toEqual(bytes);
    expect(f.absolutePath).toBe(join(dir, ...String(row.relative_path).split('/')));
    expect(contents(dir)).toBe(1);
    expect(await app.call('cardfile.list', { itemId: a1.id })).toEqual(list);
  });
});

describe('bornes (b)', () => {
  it('la borne exacte est acceptée ; la borne + 1 octet est refusée avant toute copie ; la 21ᵉ pièce est refusée', async () => {
    const { app, dir, a1, a2 } = await setup();
    const exact = src('exacte.bin', '');
    truncateSync(exact, CARD_FILE_MAX_BYTES);
    await app.call('cardfile.add', { itemId: a2.id, sourcePath: exact });
    expect((await app.call('cardfile.list', { itemId: a2.id })).files[0]!.size).toBe(CARD_FILE_MAX_BYTES);
    const before = contents(dir);
    const big = src('trop.bin', '');
    truncateSync(big, CARD_FILE_MAX_BYTES + 1);
    const e = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: big }), 'VALIDATION');
    expect(e.message).toMatch(/128 Mo/);
    expect(contents(dir)).toBe(before);
    expect(rows(app).filter((r) => r.item_id === a1.id)).toHaveLength(0);
    for (let i = 0; i < CARD_FILE_MAX_PER_ITEM; i++) await app.call('cardfile.add', { itemId: a1.id, sourcePath: src(`p${i}.txt`, `pièce ${i}`) });
    const full = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src('vingt-et-un.txt', 'de trop') }), 'VALIDATION');
    expect(full.message).toMatch(/20/);
    expect((await app.call('cardfile.list', { itemId: a1.id })).files).toHaveLength(CARD_FILE_MAX_PER_ITEM);
  }, 120_000);
  it('fichier absent, dossier, lien symbolique : refusés en français', async () => {
    const { app, a1 } = await setup();
    await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: join(env.root, 'absent.pdf') }), 'NOT_FOUND');
    mkdirSync(join(env.root, 'un-dossier'));
    const d = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: join(env.root, 'un-dossier') }), 'VALIDATION');
    expect(d.message).toMatch(/pas un fichier/);
    const target = src('cible.txt');
    symlinkSync(target, join(env.root, 'lien.txt'));
    const l = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: join(env.root, 'lien.txt') }), 'VALIDATION');
    expect(l.message).toMatch(/lien/);
    expect(rows(app)).toHaveLength(0);
  });
  it('nom que le contrat de référence refuse (espace de bord, nom réservé, point final) : renommé en nom portable, jamais une erreur interne ; nom de 200 caractères : extension gardée', async () => {
    const { app, a1 } = await setup();
    const names = ['  espace .pdf', 'CON.pdf', 'point-final.pdf.', `${'x'.repeat(196)}.pdf`];
    // Windows : « CON.pdf » est un nom de périphérique (le fichier ne peut pas exister : l'écriture va à la console), il n'y a donc
    // pas de source à ajouter ; le renommage d'un nom réservé reste éprouvé par la branche Linux et par les essais unitaires du nom (tests/unit/corr-audit-47-nom-piece.test.ts).
    const created = process.platform === 'win32' ? names.filter((n) => n !== 'CON.pdf') : names;
    for (const n of created) {
      const path = join(env.root, 'sources', n);
      mkdirSync(join(env.root, 'sources'), { recursive: true });
      writeFileSync(path, `contenu ${n.length}`);
      await app.call('cardfile.add', { itemId: a1.id, sourcePath: path });
    }
    const got = (await app.call('cardfile.list', { itemId: a1.id })).files.map((f) => f.fileName);
    expect(got).toHaveLength(created.length);
    for (const n of got) {
      expect(Array.from(n).length).toBeLessThanOrEqual(80);
      expect(n).not.toMatch(/^[\s.]|[\s.]$/);
      expect(n.toLowerCase()).not.toBe('con.pdf');
    }
    expect(got.some((n) => n.startsWith('xxx') && n.endsWith('.pdf'))).toBe(true);
  });
});

describe('programmes (c)', () => {
  it('refusés dès l’ajout avec la phrase de la liste unique ; rien posé ni déposé', async () => {
    const { app, dir, a1 } = await setup();
    const before = contents(dir);
    for (const n of ['outil.exe', 'script.bat', 'RAPPORT.PDF.EXE', 'facture.pdf.exe', 'x.exe:Zone.Identifier', 'rapport.exe.']) {
      const e = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src(n, 'MZ') }), 'VALIDATION');
      expect(e.message, n).toBe(PROGRAM_IMPORT_REFUSAL);
    }
    expect(rows(app)).toHaveLength(0);
    expect(contents(dir)).toBe(before);
    expect(existsSync(join(dir, 'files', 'cards'))).toBe(false);
  });
  it('une ligne à nom de programme arrivée par le rejeu d’une opération reçue du point : listée « programme », sans chemin à ouvrir', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const id = '01990000-0000-7000-8000-0000000000aa';
    const rel = `files/cards/${a1.id}/${id}-outil.exe`;
    mkdirSync(join(dir, 'files', 'cards', a1.id), { recursive: true });
    writeFileSync(join(dir, ...rel.split('/')), 'MZ');
    app.requireSession().db.run(
      `INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, 'outil.exe', ?, 2, 'x', 'now', 'Autre')`,
      id, a1.id, alpha.id, rel,
    );
    const f = (await app.call('cardfile.list', { itemId: a1.id })).files[0]!;
    expect(f).toMatchObject({ fileName: 'outil.exe', program: true, absolutePath: null });
  });
});

describe('types de carte, carte supprimée, projet clos (d)', () => {
  it('réunion et document : refusés avec la phrase du bon endroit ; carte supprimée : IMMUTABLE ; projet clos : rien posé', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const meeting = await app.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'Copil', fields: { date_reunion: '2026-10-12' } });
    const doc = await app.call('items.create', { projectId: alpha.id, typeKey: 'document', title: 'Note' });
    const m = await rejected(app.call('cardfile.add', { itemId: meeting.id, sourcePath: src('a.txt') }), 'VALIDATION');
    expect(m.message).toBe('Les fichiers d’une réunion se joignent dans l’onglet « Tenue » de la réunion.');
    const d = await rejected(app.call('cardfile.add', { itemId: doc.id, sourcePath: src('b.txt') }), 'VALIDATION');
    expect(d.message).toBe('Un document garde ses fichiers dans l’onglet « Documents ».');
    const cur = await app.call('items.get', { id: a1.id });
    const deleted = await app.call('items.delete', { id: a1.id, rev: cur.rev });
    const e = await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src('c.txt') }), 'IMMUTABLE');
    expect(e.message).toMatch(/restaurez/);
    await app.call('items.restore', { id: a1.id, rev: deleted.rev });
    const before = contents(dir);
    const p = (await app.call('projects.get', { id: alpha.id })).project;
    await app.call('projects.close', { id: alpha.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src('d.txt') }), 'FORBIDDEN');
    expect(contents(dir)).toBe(before);
    expect(rows(app)).toHaveLength(0);
  });
});

describe('retrait (e)', () => {
  it('ligne retirée, fichier supprimé, événement avec le nom, contenu resté au magasin, retrait répété : NOT_FOUND clair', async () => {
    const { app, dir, a1 } = await setup();
    const f = (await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('retire.txt', 'à retirer') })).files[0]!;
    const path = f.absolutePath!;
    expect(existsSync(path)).toBe(true);
    const after = await app.call('cardfile.remove', { id: f.id });
    expect(after.files).toEqual([]);
    expect(existsSync(path)).toBe(false);
    expect(contents(dir)).toBe(1);
    const ev = (await eventsOf(app, a1.id)).map((e) => e.action).sort();
    expect(ev).toEqual(['cardfile.added', 'cardfile.removed']);
    const removed = (await eventsOf(app, a1.id)).find((e) => e.action === 'cardfile.removed')!;
    expect(JSON.stringify(removed.data)).toContain('retire.txt');
    const e = await rejected(app.call('cardfile.remove', { id: f.id }), 'NOT_FOUND');
    expect(e.message).toMatch(/introuvable|n’existe plus/);
  });
  it('fichier verrouillé toléré : la ligne est retirée, le fichier reste', async () => {
    if (process.platform === 'win32') return; // le verrou se simule par les droits du dossier (Linux)
    const { app, dir, a1 } = await setup();
    const f = (await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('verrou.txt') })).files[0]!;
    const folder = join(dir, 'files', 'cards', a1.id);
    chmodSync(folder, 0o555);
    try {
      if (process.getuid?.() === 0) return; // en superutilisateur, les droits ne bloquent rien
      await app.call('cardfile.remove', { id: f.id });
      expect(rows(app)).toHaveLength(0);
      expect(existsSync(f.absolutePath!)).toBe(true);
    } finally {
      chmodSync(folder, 0o755);
    }
  });
  it('ligne d’un autre poste portant un chemin hostile : rien n’est supprimé hors du dossier de la carte, refus en français', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const victim = join(dir, 'files', 'victime.txt');
    mkdirSync(join(dir, 'files'), { recursive: true });
    writeFileSync(victim, 'fichier étranger');
    const id = '01990000-0000-7000-8000-0000000000bb';
    app.requireSession().db.run(
      `INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, 'victime.txt', '../victime.txt', 16, 'x', 'now', 'Autre')`,
      id, a1.id, alpha.id,
    );
    const e = await rejected(app.call('cardfile.remove', { id }), 'VALIDATION');
    expect(e.message).not.toMatch(INTERNAL);
    expect(existsSync(victim)).toBe(true);
    expect(rows(app)).toHaveLength(1); // rien n'a été appliqué
  });
});

describe('lecture : états du fichier (f)', () => {
  it('available, modified (taille changée), missing, inaccessible (lien jamais suivi) ; contenu présent ou non ; detail jamais transporté', async () => {
    const { app, a1 } = await setup();
    const add = async (n: string, c: string) => (await app.call('cardfile.add', { itemId: a1.id, sourcePath: src(n, c) })).files.find((f) => f.fileName === n)!;
    const ok = await add('ok.txt', 'aaaa');
    const mod = await add('modifie.txt', 'bbbb');
    const gone = await add('perdu.txt', 'cccc');
    const link = await add('lien.txt', 'dddd');
    writeFileSync(mod.absolutePath!, 'bbbb plus long');
    const { rmSync, renameSync } = await import('node:fs');
    rmSync(gone.absolutePath!);
    const target = src('ailleurs.txt', 'dddd');
    rmSync(link.absolutePath!);
    symlinkSync(target, link.absolutePath!);
    void renameSync;
    const files = (await app.call('cardfile.list', { itemId: a1.id })).files;
    const by = (n: string) => files.find((f) => f.fileName === n)!;
    expect(by('ok.txt').state).toBe('available');
    expect(by('modifie.txt').state).toBe('modified');
    expect(by('perdu.txt')).toMatchObject({ state: 'missing', contentHere: true });
    expect(by('lien.txt').state).toBe('inaccessible');
    expect(ok.state).toBe('available');
    expect(JSON.stringify(files)).not.toMatch(INTERNAL);
    expect(Object.keys(by('ok.txt')).sort()).toEqual(['absolutePath', 'addedAt', 'addedBy', 'contentHere', 'fileName', 'id', 'itemId', 'program', 'size', 'state']);
  });
  it('ligne reçue portant un chemin hostile : état « inaccessible », ni état ni chemin absolu rendus, phrase pour la personne', async () => {
    const { app, alpha, a1 } = await setup();
    const id = '01990000-0000-7000-8000-0000000000cc';
    app.requireSession().db.run(
      `INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, 'x.txt', '../../etc/passwd', 4, 'x', 'now', 'Autre')`,
      id, a1.id, alpha.id,
    );
    const f = (await app.call('cardfile.list', { itemId: a1.id })).files[0]!;
    expect(f).toMatchObject({ state: 'inaccessible', absolutePath: null });
    expect(JSON.stringify(f)).not.toContain('passwd');
  });
});

describe('droits en équipe (g)', () => {
  it('Contributeur et Responsable joignent et retirent ; Valideur et Observateur lisent ; lecture limitée : compteurs refusés ; compte sans écriture : aucun dépôt', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: p.key === 'administrateur' ? WS : { kind: 'project', projectId: alpha.id } });
      accounts[p.key] = acc.id;
    }
    const as = (k: string) => app.call('access.selectAccount', { accountId: accounts[k]! });
    await as('contributeur');
    const f = (await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('contrib.txt') })).files[0]!;
    await as('responsable-projet');
    await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('chef.txt') });
    await app.call('cardfile.remove', { id: f.id });
    for (const k of ['valideur', 'observateur']) {
      await as(k);
      expect((await app.call('cardfile.list', { itemId: a1.id })).files.length).toBe(1);
      expect((await app.call('cardfile.counts', { projectId: alpha.id })).counts[a1.id]).toBe(1);
      const before = contents(dir);
      await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src(`${k}.txt`, k) }), 'FORBIDDEN');
      expect(contents(dir)).toBe(before);
      await rejected(app.call('cardfile.remove', { id: (await app.call('cardfile.list', { itemId: a1.id })).files[0]!.id }), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const acc = await app.call('access.createAccount', { name: 'Limité' });
    const role = await app.call('access.createRole', { name: 'Lecture par type', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    await rejected(app.call('cardfile.counts', { projectId: alpha.id }), 'FORBIDDEN');
    await rejected(app.call('cardfile.add', { itemId: a1.id, sourcePath: src('limite.txt') }), 'FORBIDDEN');
  });
});

describe('trace (h), compteurs (i)', () => {
  it('libellés français, résumé avec le nom du fichier, aucun chemin du poste ni champ technique ; carte ou pièce invalide : aucun « identifiant »', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const f = (await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('plan.pdf', '%PDF-') })).files[0]!;
    await app.call('cardfile.remove', { id: f.id });
    const evs = await eventsOf(app, a1.id);
    expect(evs.map((e) => (e.data as { summary: string }).summary).sort()).toEqual([`Pièce jointe ajoutée sur ${a1.ref} : plan.pdf`, `Pièce jointe retirée de ${a1.ref} : plan.pdf`]);
    for (const e of evs) {
      expect(e.changes).toEqual([]);
      const text = JSON.stringify(e);
      expect(text).not.toContain(dir);
      expect(text).not.toContain(env.root);
      expect(Object.keys(e.data as object).sort()).toEqual(['cardFileId', 'fileName', 'ref', 'summary', 'title']);
      expect(journalActionText(e.action, e.entityKind), e.action).not.toMatch(/cardfile\./);
    }
    expect(journalActionText('cardfile.added', 'card_file')).toBe('Pièce jointe ajoutée');
    expect(journalActionText('cardfile.removed', 'card_file')).toBe('Pièce jointe retirée');
    const row = (await app.call('portfolio.overview', { today: new Date().toISOString().slice(0, 10) })).rows.find((r) => r.projectId === alpha.id)!;
    expect(row.lastActivity?.summary).toBe(`Pièce jointe retirée de ${a1.ref} : plan.pdf`);
  });
  it('cardfile.counts : nombre par carte, cartes sans pièce absentes', async () => {
    const { app, alpha, a1, a2 } = await setup();
    expect((await app.call('cardfile.counts', { projectId: alpha.id })).counts).toEqual({});
    await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('un.txt', '1') });
    await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('deux.txt', '2') });
    await app.call('cardfile.add', { itemId: a2.id, sourcePath: src('trois.txt', '3') });
    expect((await app.call('cardfile.counts', { projectId: alpha.id })).counts).toEqual({ [a1.id]: 2, [a2.id]: 1 });
  });
  it('le genre « card_file » s’écrit « Pièce jointe » dans l’historique et le Journal', () => {
    const history = readFileSync(new URL('../../src/renderer/features/projects/history-text.ts', import.meta.url), 'utf8');
    expect(history).toMatch(/MODULE_KIND_LABELS[^=]*=\s*\{[\s\S]*?\bcard_file:\s*'Pièce jointe'/);
    const page = readFileSync(new URL('../../src/renderer/features/history/JournalPage.tsx', import.meta.url), 'utf8');
    expect(page).toMatch(/KIND_LABELS[^=]*=\s*\{[\s\S]*?\bcard_file:\s*'Pièce jointe'/);
  });
});

describe('export, sauvegarde (j)', () => {
  const PW = 'mot-de-passe-de-test';
  it('la table et les fichiers sont présents ; added_by pseudonymisé dans l’export anonymisé ; sauvegarde restaurée : mêmes pièces, mêmes octets', async () => {
    const { app, a1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const bytes = Buffer.from('octets de la pièce de Bernard');
    await app.call('cardfile.add', { itemId: a1.id, sourcePath: src('bernard.txt', bytes) });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8')) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
    expect(doc.tables.find((t) => t.name === 'card_files')!.rows[0]).toMatchObject({ file_name: 'bernard.txt', added_by: 'Bernard' });
    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    expect((JSON.parse(raw) as typeof doc).tables.find((t) => t.name === 'card_files')!.rows[0]!.added_by).toMatch(/^Personne \d+$/);
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    const f = (await again.call('cardfile.list', { itemId: a1.id })).files[0]!;
    expect(f).toMatchObject({ fileName: 'bernard.txt', state: 'available' });
    expect(readFileSync(f.absolutePath!)).toEqual(bytes);
  });
});
