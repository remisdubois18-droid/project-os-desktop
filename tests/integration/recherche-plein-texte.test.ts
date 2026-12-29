/**
 * Recherche plein texte (audit du 2026-12-11, FUN-09 / US-038) : index FTS5 en mémoire et texte des PDF importés.
 *
 * - Un mot d'un PDF importé est trouvé par la recherche globale (version du document) ; un PDF illisible est gardé sans texte,
 *   la note de sa version le dit.
 * - **Équivalence** : avec et sans index, la recherche rend exactement les mêmes lignes brutes, pour des requêtes de toutes formes
 *   (mot entier, début, morceau de mot, accents, « œ », apostrophes, mots de deux lettres, plusieurs mots, aucun résultat).
 * - **Fraîcheur** : après une modification (titre, description, note et point de réunion, commentaire, case et titre de liste,
 *   titre d'un document, suppression), la recherche suivante voit l'état nouveau, jamais l'ancien.
 * - Rien n'est écrit dans l'espace : aucun objet de schéma ajouté au fichier, pages temporaires en mémoire.
 * - Écriture par une autre connexion : vue à la recherche suivante.
 */
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { SearchService } from '../../src/backend/modules/search/service';
import { readKeyFile } from '../../src/backend/workspace/keys';
import { PDF_TEXT_NOTES, readPdfText } from '../../src/backend/util/pdf-text';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { makePdf, makeTruncatedPdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
afterEach(() => env?.cleanup());

const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });

async function espace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}

/** PDF d'une page portant `lines` (police standard, texte latin-1). */
function pdfWith(lines: string[]): Buffer {
  const body = lines.map((l, i) => `BT /F1 12 Tf 40 ${500 - i * 20} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>',
    `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

describe('texte des PDF', () => {
  it('lecteur séparé : lignes de chaque page ; PDF abîmé ou absent : texte vide et note', async () => {
    env = testEnv();
    const ok = join(env.root, 'trois.pdf');
    writeFileSync(ok, makePdf(3));
    const read = await readPdfText(ok);
    expect(read.note).toBeNull();
    expect(read.text.split('\n\n')).toHaveLength(3);
    expect(read.text).toContain('Page 2 sur 3 - ligne de test');
    const bad = join(env.root, 'abime.pdf');
    writeFileSync(bad, makeTruncatedPdf(3));
    const broken = await readPdfText(bad);
    expect(broken.text === '' || broken.text.includes('Page 1')).toBe(true);
    const garbage = join(env.root, 'faux.pdf');
    writeFileSync(garbage, '%PDF-1.4 rien de lisible');
    expect(await readPdfText(garbage)).toEqual({ text: '', note: PDF_TEXT_NOTES.unreadable });
    expect(await readPdfText(join(env.root, 'absent.pdf'))).toEqual({ text: '', note: PDF_TEXT_NOTES.unreadable });
  }, 60_000);

  it.skipIf(!existsSync('dist/pdf-text-worker.js'))('fichier regroupé de l’application : lancé hors du dépôt (copie dans un dossier privé, comme dans l’application), il lit le texte', () => {
    env = testEnv();
    const dir = mkdtempSync(join(tmpdir(), 'pos-pdf-bundle-'));
    copyFileSync('dist/pdf-text-worker.js', join(dir, 'pdf-text-worker.cjs'));
    writeFileSync(join(dir, 'input.pdf'), makePdf(2));
    const out = execFileSync(process.execPath, ['--no-warnings', join(dir, 'pdf-text-worker.cjs'), join(dir, 'input.pdf')], { cwd: dir, encoding: 'utf8' });
    expect(JSON.parse(out.trim().split('\n').pop()!)).toEqual({ ok: true, pages: [['1', 'Page 1 sur 2 - ligne de test'], ['2', 'Page 2 sur 2 - ligne de test']], cut: false });
  });

  it('un mot d’un PDF importé est trouvé ; une nouvelle version importée l’est aussi ; un PDF illisible est gardé, sa note le dit', async () => {
    const app = await espace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const first = join(env.root, 'cctp.pdf');
    writeFileSync(first, pdfWith(['Cahier des clauses techniques', 'Le revetement sera en linoleum antistatique.']));
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: first, title: 'CCTP lot 3' });
    expect(doc.versions[0]!.note ?? null).toBeNull();
    const found = (await run(app, 'linoléum antistat')).hits.filter((h) => h.kind === 'document');
    expect(found.map((h) => [h.itemId, h.typeLabel])).toEqual([[doc.item.id, 'Version 1 · aucun circuit de visa']]);
    expect(found[0]!.snippet).toContain('linoleum antistatique');

    const second = join(env.root, 'cctp-v2.pdf');
    writeFileSync(second, pdfWith(['Le revetement sera en parquet chene massif.']));
    const v2 = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: second });
    expect(v2.currentVersion).toBe(2);
    expect((await run(app, 'parquet chêne')).hits.filter((h) => h.kind === 'document').map((h) => h.typeLabel)).toEqual(['Version 2 · aucun circuit de visa']);
    // L'ancienne version reste trouvée par son texte à elle.
    expect((await run(app, 'linoleum')).hits.filter((h) => h.kind === 'document').map((h) => h.typeLabel)).toEqual(['Version 1 · aucun circuit de visa']);

    const unreadable = join(env.root, 'scan.pdf');
    writeFileSync(unreadable, '%PDF-1.4 rien de lisible');
    const kept = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: unreadable, title: 'Scan illisible' });
    expect(kept.versions[0]!.note).toBe(PDF_TEXT_NOTES.unreadable);
  }, 120_000);
});

/** Espace varié : toutes les familles, des textes qui éprouvent la règle de mots. */
async function monde() {
  const app = await espace();
  const alpha = await app.call('projects.create', { name: 'Œuvre de réunification', code: 'OEU', description: 'Projet d’aménagement de l’hôtel du parc', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta numérique', methodKey: 'builtin.board' });
  const plan = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Plan de déménagement', fields: { description: 'Étapes : cartons, transporteur, clés', responsable: 'Marie Curie' } });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Commander l’ascenseur' });
  const carte = await app.call('items.create', { projectId: beta.id, typeKey: 'carte', title: 'Migration du serveur de fichiers' });
  const reunion = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Comité de pilotage', date: '2026-10-10' })).meeting;
  await app.call('meetings.updateNotes', { meetingId: reunion.id, generalNotes: 'Arbitrage budgétaire reporté au trimestre suivant' });
  await app.call('meetings.addAgendaPoint', { meetingId: reunion.id, title: 'Point sécurité incendie' });
  await app.call('comment.add', { itemId: plan.id, text: 'Relancer le transporteur pour le devis œnologique' });
  const list = (await app.call('checklist.addList', { itemId: carte.id, title: 'Sauvegardes' })).lists[0]!;
  await app.call('checklist.add', { itemId: carte.id, text: 'Vérifier les copies nocturnes', listId: list.id });
  await app.call('checklist.add', { itemId: carte.id, text: 'Tester une restauration' });
  const pdf = join(env.root, 'rapport.pdf');
  writeFileSync(pdf, pdfWith(['Rapport de diagnostic amiante', 'Aucune trace detectee dans les cloisons.']));
  const doc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: pdf, title: 'Diagnostic amiante' });
  return { app, alpha, beta, plan, carte, reunion, list, doc };
}

const QUERIES = [
  'déménagement', 'demenag', 'nagement', 'oeuvre', 'œuvre', 'réuni', 'unification', 'l’hôtel', "l'hotel", 'aménagement hôtel', 'curie', 'cartons clés',
  'ascenseur', 'serveur', 'budgétaire', 'trimestre', 'incendie', 'sécurité point', 'transporteur', 'œnologique', 'oenolo', 'nocturnes', 'sauvegardes copies',
  'restauration', 'amiante', 'cloisons', 'diagnostic amiante', 'de', 'de la', 'pl', 'plan de', 'mi', 'comité pilotage', 'introuvable', 'numérique', 'OEU', 'xyzw',
];

describe('index : équivalence avec la lecture directe', () => {
  it('mêmes lignes brutes, dans le même ordre, avec et sans index, pour chaque requête et chaque case', async () => {
    const { app, alpha } = await monde();
    const session = app.requireSession();
    const indexed = new SearchService(session);
    const direct = new SearchService(session, { index: false });
    for (const query of QUERIES) {
      const variants: { includeTrash?: boolean; projectId?: string; kinds?: ('document' | 'case')[] }[] = [{}, { includeTrash: true }, { projectId: alpha.id }, { kinds: ['document', 'case'] }];
      for (const extra of variants) {
        const params = { query, includeTrash: false, ...extra };
        expect(await indexed.run(params), `${query} ${JSON.stringify(extra)}`).toEqual(await direct.run(params));
      }
    }
  }, 120_000);
});

describe('index : fraîcheur après chaque écriture', () => {
  it('titre, description, notes, points, commentaires, cases, listes, titre de document, corbeille', async () => {
    const { app, plan, carte, reunion, list, doc } = await monde();
    const found = async (q: string) => (await run(app, q, { includeTrash: true })).hits.map((h) => h.kind).sort();
    expect(await found('déménagement')).toEqual(['card']);
    await app.call('items.update', { id: plan.id, rev: plan.rev, title: 'Plan de relogement' });
    expect(await found('déménagement')).toEqual([]);
    expect(await found('relogement')).toEqual(['card']);

    await app.call('meetings.updateNotes', { meetingId: reunion.id, generalNotes: 'Arbitrage reporté' });
    expect(await found('budgétaire')).toEqual([]);
    await app.call('meetings.addAgendaPoint', { meetingId: reunion.id, title: 'Accessibilité des locaux' });
    expect(await found('accessibilite')).toEqual(['meeting']);

    await app.call('comment.add', { itemId: carte.id, text: 'Prévoir une coupure électrique' });
    expect(await found('coupure')).toEqual(['comment']);

    await app.call('checklist.renameList', { id: list.id, title: 'Archivage' });
    expect(await found('nocturnes archivage')).toEqual(['case']);
    expect(await found('nocturnes sauvegardes')).toEqual([]);

    const item = await app.call('items.get', { id: doc.item.id });
    await app.call('items.update', { id: doc.item.id, rev: item.rev, title: 'Repérage plomb' });
    expect(await found('amiante plomb')).toEqual(['document']);

    const fresh = await app.call('items.get', { id: plan.id });
    await app.call('items.delete', { id: plan.id, rev: fresh.rev });
    expect((await run(app, 'relogement')).total).toBe(0);
    expect(await found('relogement')).toEqual(['card']);
  }, 120_000);

  it('aucun objet ajouté au schéma de l’espace ; pages temporaires en mémoire ; écriture d’une autre connexion vue ensuite', async () => {
    const { app, alpha } = await monde();
    const session = app.requireSession();
    const before = session.db.all('SELECT type, name, sql FROM main.sqlite_master ORDER BY name');
    expect((await run(app, 'déménagement')).total).toBe(1);
    expect(session.db.all('SELECT type, name, sql FROM main.sqlite_master ORDER BY name')).toEqual(before);
    expect(session.db.get<{ temp_store: number }>('PRAGMA temp_store')?.temp_store).toBe(2);
    // `search_scans` (D-1084) garde le texte des scans, long à relire ; l'index, lui, n'est pas écrit.
    expect(session.db.all("SELECT name FROM main.sqlite_master WHERE name LIKE '%search%' AND tbl_name <> 'search_scans'")).toEqual([]);
    // L'index existe bien (base temporaire) et couvre chaque famille : l'équivalence ci-dessus ne passe pas par un repli muet.
    expect(session.db.all<{ kind: string }>('SELECT DISTINCT kind FROM temp.search_docs ORDER BY kind').map((r) => r.kind)).toEqual(['case', 'comment', 'item', 'project', 'version']);

    // Base chiffrée (D-315) : l'autre connexion ouvre la base avec la clé de l'espace ouvert.
    const other = new SqliteDb(session.db.path, { key: app.keys.get(readKeyFile(session.info.directory)!.keyId)!.key });
    try {
      other.run('UPDATE projects SET description = ? WHERE id = ?', 'Restauration du clocher', alpha.id);
    } finally {
      other.close();
    }
    expect((await run(app, 'clocher')).hits.map((h) => h.id)).toEqual([alpha.id]);
  }, 120_000);
});

describe('pièces jointes des cartes et des réunions (D-322)', () => {
  it('trouvées par leur nom tout de suite, par leur texte une fois lu (PDF, texte) ; suppression et carte à la corbeille suivies ; même résultat sans index', async () => {
    const app = await espace();
    const project = await app.call('projects.create', { name: 'Chantier', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Réception des travaux' });
    const reunion = (await app.call('meetings.schedule', { projectId: project.id, title: 'Réunion de chantier', date: '2026-10-10' })).meeting;
    const pdf = join(env.root, 'pv-reception.pdf');
    writeFileSync(pdf, pdfWith(['Proces-verbal de reception', 'Reserve : fissure sur la facade nord.']));
    const note = join(env.root, 'consignes.txt');
    writeFileSync(note, 'Accès au chantier par le portail ouest, casque obligatoire.');
    await app.call('cardfile.add', { itemId: carte.id, sourcePath: pdf });
    const piece = await app.call('meetings.addAttachment', { meetingId: reunion.id, sourcePath: note });
    const service = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
    // Nom du fichier : trouvé dès la première recherche ; le texte est lu ensuite, en tâche de fond.
    const parNom = (await run(app, 'reception')).hits.filter((h) => h.kind === 'file');
    expect(parNom).toMatchObject([{ kind: 'file', itemId: carte.id, title: 'pv-reception.pdf', typeLabel: 'sur l’élément « Réception des travaux »', parent: 'card' }]);
    await service.filesSettled();
    const facade = (await run(app, 'façade fissure')).hits;
    expect(facade).toMatchObject([{ kind: 'file', itemId: carte.id, parent: 'card', snippetField: 'content' }]);
    expect(facade[0]!.snippet).toContain('fissure sur la facade nord');
    const portail = (await run(app, 'portail casque')).hits;
    expect(portail).toMatchObject([{ kind: 'file', id: piece.id, itemId: reunion.id, parent: 'meeting', typeLabel: 'sur la réunion « Réunion de chantier »' }]);
    // Même résultat sans index, avec les textes déjà lus.
    const direct = new SearchService(app.requireSession(), { index: false, files: service.files });
    for (const q of ['reception', 'façade fissure', 'portail casque', 'chantier', 'nord']) {
      expect(await service.run({ query: q, includeTrash: true }), q).toEqual(await direct.run({ query: q, includeTrash: true }));
    }
    await app.call('meetings.removeAttachment', { id: piece.id });
    expect((await run(app, 'portail casque')).total).toBe(0);
    const fresh = await app.call('items.get', { id: carte.id });
    await app.call('items.delete', { id: carte.id, rev: fresh.rev });
    expect((await run(app, 'façade')).total).toBe(0);
    expect((await run(app, 'façade', { includeTrash: true })).hits.map((h) => [h.kind, h.state])).toEqual([['file', 'trash']]);
  }, 120_000);

  it('pièce Word : texte lu par le lecteur du module Documents ; lecture ratée (fichier absent) retentée quand le fichier revient', async () => {
    const app = await espace();
    const project = await app.call('projects.create', { name: 'Chantier', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
    const docx = writeDocx(join(env.root, 'compte-rendu.docx'), para('Le géomètre passera jeudi pour le bornage.'));
    await app.call('cardfile.add', { itemId: carte.id, sourcePath: docx });
    const service = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
    expect((await run(app, 'compte')).total).toBe(1);
    await service.filesSettled();
    expect((await run(app, 'géomètre bornage')).hits.map((h) => h.kind)).toEqual(['file']);

    const txt = join(env.root, 'absent.txt');
    writeFileSync(txt, 'arpenteur attendu');
    await app.call('cardfile.add', { itemId: carte.id, sourcePath: txt });
    const row = app.requireSession().db.get<{ id: string; relative_path: string }>("SELECT id, relative_path FROM card_files WHERE file_name = 'absent.txt'")!;
    const abs = join(app.requireSession().info.directory, ...row.relative_path.split('/'));
    const keep = join(env.root, 'garde.txt');
    copyFileSync(abs, keep);
    chmodSync(abs, 0o644);
    rmSync(abs);
    expect((await run(app, 'absent')).total).toBe(1);
    await service.filesSettled();
    expect((await run(app, 'arpenteur')).total).toBe(0);
    copyFileSync(keep, abs);
    // La pièce est relue à sa prochaine écriture (ou à la prochaine ouverture) : ici, la ligne est touchée sans changer.
    app.requireSession().db.run('UPDATE card_files SET file_name = file_name WHERE id = ?', row.id);
    await run(app, 'absent');
    await service.filesSettled();
    expect((await run(app, 'arpenteur')).total).toBe(1);
  }, 60_000);

  it('un fichier remplacé sur le disque (empreinte différente) n’est pas lu : nom seulement', async () => {
    const app = await espace();
    const project = await app.call('projects.create', { name: 'Chantier', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
    const src = join(env.root, 'note.txt');
    writeFileSync(src, 'contenu original');
    await app.call('cardfile.add', { itemId: carte.id, sourcePath: src });
    const row = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM card_files WHERE item_id = ?', carte.id)!;
    const abs = join(app.requireSession().info.directory, ...row.relative_path.split('/'));
    chmodSync(abs, 0o644);
    writeFileSync(abs, 'contenu substitué');
    const service = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
    expect((await run(app, 'note')).total).toBe(1);
    await service.filesSettled();
    expect((await run(app, 'substitué')).total).toBe(0);
    expect((await run(app, 'original')).total).toBe(0);
  }, 60_000);
});
