/**
 * Mandat D-288, tranche X-S, ligne S32-a — retrouver depuis la recherche globale une pièce visée à partir d'une phrase qui ne figure
 * que dans le texte d'une **ancienne** version. API réelle (base temporaire), mode individuel (V1 = un poste, D-289).
 *
 * Monde : un procès-verbal importé (version 1) porte la phrase ; un visa reçu est inscrit sur la version 1 ; la version 2 est écrite
 * par l'éditeur natif de Project OS et ne porte plus la phrase. La recherche globale rend « Version 1 · 1 visa sur 1 », jamais la
 * version 2 ; `documents.search` (onglet Documents) reste sur la dernière version, inchangé. Aussi : le titre aide mais ne fait
 * jamais trouver seul ; archivé seulement avec la case ; corbeille seulement avec la case ; plafond ; aucune écriture (tables,
 * Journal) ; aucune ligne « Documents » dans un espace d'équipe ; texte long lu en entier.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SearchService } from '../../src/backend/modules/search/service';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { SearchHit, SearchResult } from '../../src/core/contracts/api/search';
import { SEARCH_RAW_MAX } from '../../src/core/domain/search-rank';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PHRASE = 'Le bordereau trimestriel des cotisations est transmis sans écart.';
const REPLACED = 'Le prestataire livre le correctif attendu.';
const TITLE = 'PV de recette paie';

function pvDocx(path: string): string {
  return writeDocx(path, [p('Procès-verbal', '<w:b/><w:sz w:val="32"/>'), p(PHRASE), p('Paragraphe sans objet.'), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join(''), 'En-tête');
}

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Refonte paie', code: 'PAI', methodKey: 'builtin.simple' });
  const imported = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pvDocx(join(env.root, 'pv.docx')), title: TITLE });
  const documentId = imported.item.id;
  const v1 = imported.versions[0]!;
  // Visa reçu sur la version 1 (relecteur sans compte, inscrit avec sa source).
  const opened = await app.call('docReview.open', { documentId, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }] });
  await app.call('docReview.inscribeVisa', { reviewerId: opened.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 10 octobre' });
  // Version 2 par l'éditeur natif : le paragraphe de la phrase est remplacé.
  const native = await app.call('documents.readNative', { documentId });
  const at = native.blocks.findIndex((b) => b.kind === 'text' && b.text.includes('bordereau'));
  expect(at, 'paragraphe de la phrase lu en blocs').toBeGreaterThanOrEqual(0);
  const edits: NativeEditBlock[] = native.blocks.map((_, i) => ({ kind: 'keep', from: i }));
  edits[at] = { kind: 'text', text: REPLACED, from: at };
  const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
  expect(saved.currentVersion).toBe(2);
  return { app, project, documentId, v1Id: v1.id, v2Id: saved.versions[1]!.id };
}

const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const docs = (r: SearchResult): SearchHit[] => r.hits.filter((h) => h.kind === 'document');

describe('S32-a — une phrase d’une ancienne version visée', () => {
  it('la phrase de la version 1 rend « Version 1 · 1 visa sur 1 », jamais la version 2 ; l’onglet Documents reste sur la dernière version', async () => {
    const { app, project, documentId, v1Id, v2Id } = await monde();
    const r = await run(app, 'bordereau trimestriel cotisations');
    const found = docs(r);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: 'document',
      id: v1Id,
      itemId: documentId,
      projectId: project.id,
      projectName: 'Refonte paie',
      title: TITLE,
      typeLabel: 'Version 1 · 1 visa sur 1',
      state: null,
      snippetField: 'content',
    });
    expect(found[0]!.snippet).toContain('bordereau trimestriel des cotisations');
    expect(found[0]!.typeLabel).not.toMatch(/valid/i);
    expect(r.hits.some((h) => h.id === v2Id)).toBe(false);
    // Le texte de la version 2 est trouvé sur la version 2, sans circuit.
    const v2 = docs(await run(app, 'correctif attendu'));
    expect(v2.map((h) => [h.id, h.typeLabel])).toEqual([[v2Id, 'Version 2 · aucun circuit de visa']]);
    // `documents.search` (onglet Documents) : dernière version seulement, comportement inchangé.
    expect(await app.call('documents.search', { projectId: project.id, query: 'bordereau trimestriel' })).toEqual([]);
    expect((await app.call('documents.search', { projectId: project.id, query: 'correctif attendu' })).length).toBe(1);
    // Famille seule demandée : acceptée.
    expect(docs(await run(app, 'bordereau', { kinds: ['document'] })).map((h) => h.id)).toEqual([v1Id]);
  });

  it('le titre aide à couvrir les mots mais ne fait jamais trouver une version seul', async () => {
    const { app, v1Id } = await monde();
    // « recette paie » n'est que dans le titre (le document reste trouvable comme carte par son titre, comme avant).
    expect(docs(await run(app, 'recette paie'))).toEqual([]);
    // « paie » (titre) + « bordereau » (texte de la version 1) : la version 1 est trouvée, l'extrait reste celui du texte.
    const both = docs(await run(app, 'paie bordereau'));
    expect(both.map((h) => h.id)).toEqual([v1Id]);
    expect(both[0]!.snippet).toContain('bordereau');
    // Un mot absent du texte et du titre : rien.
    expect(docs(await run(app, 'bordereau zorglub'))).toEqual([]);
  });

  it('archivé : seulement avec la case « archivées » ; supprimé : seulement avec la case « corbeille » ; l’ouverture ne change rien', async () => {
    const { app, documentId, v1Id } = await monde();
    await app.call('documents.setArchived', { documentId, archived: true });
    expect(docs(await run(app, 'bordereau'))).toEqual([]);
    const archived = docs(await run(app, 'bordereau', { includeArchived: true }));
    expect(archived.map((h) => [h.id, h.state])).toEqual([[v1Id, 'archived']]);
    await app.call('documents.setArchived', { documentId, archived: false });
    const item = await app.call('items.get', { id: documentId });
    await app.call('items.delete', { id: documentId, rev: item.rev });
    expect(docs(await run(app, 'bordereau'))).toEqual([]);
    expect(docs(await run(app, 'bordereau', { includeArchived: true }))).toEqual([]);
    const trashed = docs(await run(app, 'bordereau', { includeTrash: true }));
    expect(trashed.map((h) => [h.id, h.state])).toEqual([[v1Id, 'trash']]);
    // La recherche n'a rien restauré.
    expect((await app.call('items.get', { id: documentId })).deletedAt).not.toBeNull();
  });

  it('aucune écriture : tables, Journal et versions identiques avant et après toutes les recherches', async () => {
    const { app, project, documentId } = await monde();
    const db = app.requireSession().db;
    const snapshot = () => {
      const out: Record<string, string> = {};
      for (const t of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")) {
        out[t.name] = createHash('sha256').update(JSON.stringify(db.all(`SELECT * FROM "${t.name}" ORDER BY rowid`))).digest('hex');
      }
      return out;
    };
    const observe = async () => ({
      tables: snapshot(),
      history: await app.call('history.list', { projectId: project.id, limit: 500 }),
      document: await app.call('documents.get', { documentId }),
    });
    const before = await observe();
    for (const q of ['bordereau', 'bordereau trimestriel', 'paie bordereau', 'correctif', 'absentqwerty']) {
      for (const flags of [{}, { includeArchived: true }, { includeTrash: true }, { kinds: ['document'] }]) await run(app, q, flags);
    }
    expect(await observe()).toEqual(before);
  });

  it('panne : `kinds` inconnu refusé ; plafond de lignes atteint, la recherche le dit', async () => {
    const { app, project, documentId } = await monde();
    await expect(run(app, 'bordereau', { kinds: ['piece'] })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Versions fabriquées en nombre (essai d'échelle seulement : l'application n'écrit jamais ainsi).
    const db = app.requireSession().db;
    for (let n = 0; n < SEARCH_RAW_MAX + 5; n++) {
      db.run(
        "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES (?, ?, ?, 'imported', 'x.docx', ?, 1, 'x', ?, '2026-01-01T00:00:00.000Z', 'essai', ?)",
        `ffffffff-0000-7000-8000-${String(n).padStart(12, '0')}`,
        documentId,
        100 + n,
        `essai/${n}.docx`,
        `Copie ${n} : bordereau à classer`,
        project.id,
      );
    }
    const r = await run(app, 'bordereau', { kinds: ['document'] });
    expect(r.capped).toBe(true);
    expect(r.hits).toHaveLength(50);
    expect(r.more).toBe(true);
  });

  it('texte long : une phrase au-delà des 20 000 premiers signes est trouvée', async () => {
    const { app, project, documentId } = await monde();
    const long = `${'mot '.repeat(12_000)}clause pénale oubliée en annexe`;
    app.requireSession().db.run(
      "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES ('ffffffff-0000-7000-8000-000000000001', ?, 9, 'imported', 'x.docx', 'essai/long.docx', 1, 'x', ?, '2026-01-01T00:00:00.000Z', 'essai', ?)",
      documentId,
      long,
      project.id,
    );
    const found = docs(await run(app, 'clause pénale'));
    expect(found.map((h) => h.typeLabel)).toEqual(['Version 9 · aucun circuit de visa']);
    expect(found[0]!.snippet).toContain('clause pénale');
  });
});

describe('S32-a — espace d’équipe : aucune ligne « Documents » (Q4, choix de la session)', () => {
  it('après le passage en équipe, même l’administratrice n’obtient aucune ligne Documents ; les autres familles restent', async () => {
    const { app } = await monde();
    expect(docs(await run(app, 'bordereau'))).toHaveLength(1);
    // Résultat brut du module (avant le filtre de droits) : la famille est lue en mode individuel…
    const raw = () => new SearchService(app.requireSession()).run({ query: 'bordereau', includeTrash: true });
    expect((await raw()).rows.filter((r) => r.kind === 'document')).toHaveLength(1);
    await app.call('access.enableTeam', { confirm: true });
    // … et jamais lue dans un espace d'équipe : aucune ligne à filtrer, pour aucun compte (garde du module, pas seulement du filtre).
    expect((await raw()).rows.filter((r) => r.kind === 'document')).toEqual([]);
    const r = await run(app, 'bordereau');
    expect(docs(r)).toEqual([]);
    expect(docs(await run(app, 'bordereau', { kinds: ['document'], includeArchived: true, includeTrash: true }))).toEqual([]);
    // Le document reste trouvable comme carte par son titre (comportement d'avant, filtré par les droits).
    expect((await run(app, 'recette paie')).hits.some((h) => h.kind === 'card' && h.title === TITLE)).toBe(true);
  });
});

/**
 * Relecture indépendante (reprise de X-S) : règles que les essais ci-dessus ne tenaient pas (mutations MC, ME, MF de la relecture).
 */
describe('S32-a — reprise : circuit le plus récent, projet à la corbeille, même règle « document géré » que l’onglet Documents', () => {
  it('deux circuits sur la version 1 (le premier retiré, le second rouvert) : la ligne dit l’état du second', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Refonte paie', methodKey: 'builtin.simple' });
    const imported = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pvDocx(join(env.root, 'pv.docx')), title: TITLE });
    const documentId = imported.item.id;
    const v1 = imported.versions[0]!;
    const first = await app.call('docReview.open', { documentId, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }, { accountId: null, name: 'Mme Leroy' }] });
    await app.call('docReview.withdraw', { circuitId: first.circuits[0]!.id });
    // Identifiants triables dans le temps : le second circuit est ouvert à une milliseconde distincte.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await app.call('docReview.open', { documentId, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }] });
    const reopened = second.circuits.find((c) => c.id !== first.circuits[0]!.id)!;
    await app.call('docReview.inscribeVisa', { reviewerId: reopened.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 12 octobre' });
    const found = docs(await run(app, 'bordereau'));
    expect(found.map((h) => [h.id, h.typeLabel])).toEqual([[v1.id, 'Version 1 · 1 visa sur 1']]);
  });

  it('projet mis à la corbeille, case « corbeille » cochée : la version porte l’état « trash » ; sans la case, rien', async () => {
    const { app, project, v1Id } = await monde();
    const current = await app.call('projects.get', { id: project.id });
    await app.call('projects.delete', { id: project.id, rev: current.project.rev });
    expect(docs(await run(app, 'bordereau'))).toEqual([]);
    const trashed = docs(await run(app, 'bordereau', { includeTrash: true }));
    expect(trashed.map((h) => [h.id, h.state])).toEqual([[v1Id, 'trash']]);
  });

  it('allègement : une version au texte identique à la précédente n’est pas relue mais garde sa ligne et son propre état de visas', async () => {
    const { app, project, documentId, v1Id } = await monde();
    const db = app.requireSession().db;
    const v1Text = db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE id = ?', v1Id)!.content_text;
    // Version 3 forgée avec le texte exact de la version 2, puis version 4 avec le texte exact de la version 1 (non contiguë : relue).
    const v2Text = db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ? AND version = 2', documentId)!.content_text;
    for (const [n, text] of [[3, v2Text], [4, v1Text]] as const) {
      db.run(
        "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES (?, ?, ?, 'imported', 'x.docx', ?, 1, 'x', ?, '2026-01-01T00:00:00.000Z', 'essai', ?)",
        `ffffffff-0000-7000-8000-00000000000${n}`, documentId, n, `essai/v${n}.docx`, text, project.id,
      );
    }
    expect(docs(await run(app, 'correctif attendu')).map((h) => h.typeLabel).sort()).toEqual(['Version 2 · aucun circuit de visa', 'Version 3 · aucun circuit de visa']);
    expect(docs(await run(app, 'bordereau')).map((h) => h.typeLabel).sort()).toEqual(['Version 1 · 1 visa sur 1', 'Version 4 · aucun circuit de visa']);
  });

  it('même règle que le module Documents (`docContext`) : type de la méthode ET (trait « document » OU fiche de document) ; une version portée par une carte ou une réunion sans fiche jamais', async () => {
    const { app, project } = await monde();
    const db = app.requireSession().db;
    const now = '2026-01-01T00:00:00.000Z';
    const forge = (projectId: string, typeKey: string, ref: string, seq: number, title: string, text: string, details: boolean): string => {
      const id = `eeeeeeee-0000-7000-8000-${String(seq).padStart(12, '0')}`;
      db.run(
        'INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)',
        id, projectId, typeKey, ref, seq, title, '{}', '{"kind":"manual"}', now, 'essai', now, 'essai',
      );
      if (details) {
        db.run('INSERT INTO document_details (document_id, project_id, template_id, working_path, created_at, created_by) VALUES (?, ?, NULL, ?, ?, ?)', id, projectId, `essai/${ref}.docx`, now, 'essai');
      }
      db.run(
        "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'x.docx', ?, 1, 'x', ?, ?, 'essai', ?)",
        `dddddddd-0000-7000-8000-${String(seq).padStart(12, '0')}`, id, `essai/v-${ref}.docx`, text, now, projectId,
      );
      return id;
    };
    // Conservation du module Documents : un document déjà géré (fiche présente) dont le type n'a plus le trait « document » reste
    // un document (ici une « action » avec sa fiche) : listé par l'onglet et trouvé.
    const kept = forge(project.id, 'action', 'A-900', 900, 'Ancien cahier', 'Clause de réversibilité des données', true);
    // Carte « action » et réunion qui portent une version forgée, sans fiche de document : ni listées ni trouvées.
    forge(project.id, 'action', 'A-901', 901, 'Carte forgée', 'Clause de réversibilité de la carte', false);
    forge(project.id, 'reunion', 'R-901', 902, 'Réunion forgée', 'Clause de réversibilité de la réunion', false);
    const listed = (await app.call('documents.list', { projectId: project.id })).map((d) => d.item.id);
    const found = docs(await run(app, 'réversibilité')).map((h) => h.itemId);
    expect(found).toEqual([kept]);
    expect(listed).toContain(kept);
    for (const id of found) expect(listed, 'tout document trouvé est listé par l’onglet Documents').toContain(id);
    // Type absent de la méthode (espace incohérent) : le module Documents refuse l'élément (`documents.get`) et l'onglet du projet
    // (`documents.list`, par `items.list`) ; la recherche
    // ne le rend pas non plus, même avec sa fiche, et ne tombe pas en panne.
    const other = await app.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
    const lost = forge(other.id, 'type_disparu', 'X-903', 903, 'Type disparu', 'Clause de réversibilité orpheline', true);
    await expect(app.call('documents.get', { documentId: lost })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.list', { projectId: other.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(docs(await run(app, 'réversibilité')).map((h) => h.itemId)).toEqual([kept]);
  });
});
