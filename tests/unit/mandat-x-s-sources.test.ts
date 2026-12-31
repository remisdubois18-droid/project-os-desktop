/**
 * Mandat D-288, tranche X-S (S32-a) — sources lues par la famille « Documents » de la recherche globale : tables et colonnes
 * présentes dans un espace neuf, chaque requête nouvelle se prépare et s'exécute ; règle du titre (il aide, il ne fait jamais trouver
 * seul) ; poids du texte d'une version ; découpe d'un texte long ; libellé « Version n · décompte des visas » tiré du noyau.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { contentChunks, SearchService, versionLabel } from '../../src/backend/modules/search/service';
import { SEARCH_SOURCES, SQL } from '../../src/backend/modules/search/sources';
import { SEARCH_KINDS } from '../../src/core/contracts/api/search';
import { circuitSummary } from '../../src/core/doc-reviews';
import { FIELD_WEIGHT } from '../../src/core/domain/search-rank';
import { matchText, SEARCH_FIELD_TEXT_MAX } from '../../src/core/domain/search-text';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const NEW_SOURCES: Record<string, string[]> = {
  document_versions: ['id', 'document_id', 'project_id', 'version', 'file_name', 'relative_path', 'sha256', 'content_text', 'created_at'],
  document_details: ['document_id', 'project_id', 'archived_at'],
  doc_review_circuits: ['id', 'project_id', 'document_id', 'version_id', 'state'],
  doc_review_reviewers: ['circuit_id', 'project_id', 'verdict'],
};

describe('X-S — sources de la famille « Documents »', () => {
  it('chaque table et colonne nouvelles sont déclarées avec leur propriétaire et existent dans un espace neuf ; chaque requête s’exécute', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const db = app.requireSession().db;
    for (const [table, columns] of Object.entries(NEW_SOURCES)) {
      const declared = SEARCH_SOURCES.find((s) => s.table === table);
      expect(declared, table).toBeDefined();
      expect(declared!.owner).not.toBe('search');
      expect([...declared!.columns].sort(), table).toEqual([...columns].sort());
      const present = db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name);
      for (const c of columns) expect(present, `${table}.${c}`).toContain(c);
    }
    expect(db.all(SQL.documentVersionsPage, 'x', '', 0, 10)).toEqual([]);
    expect(db.all(SQL.reviewCircuits, 'x')).toEqual([]);
    expect(db.all(SQL.reviewVerdicts, 'x')).toEqual([]);
    // Aucune version n'est lue par une autre requête : le module n'écrit rien (aucune requête d'écriture déclarée).
    for (const q of Object.values(SQL)) expect(q).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i);
  });

  it('famille ajoutée en fin, poids du texte d’une version égal à celui d’une note', () => {
    // D-322 : les pièces jointes (`file`) sont ajoutées après, en fin elles aussi.
    expect(SEARCH_KINDS).toEqual(['project', 'card', 'meeting', 'comment', 'case', 'document', 'file', 'supplier', 'thing', 'runsheet', 'spoken', 'booking', 'form', 'reminder', 'model', 'survey']);
    expect(FIELD_WEIGHT.content).toBe(10);
    expect(FIELD_WEIGHT.content).toBe(FIELD_WEIGHT.note);
  });

  it('règle du titre : un mot du titre seul ne fait jamais trouver une version ; avec un mot du texte, il aide', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const item = await app.call('items.create', { projectId: project.id, typeKey: 'document', title: 'Note pomme' });
    const db = app.requireSession().db;
    db.run(
      "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by, project_id) VALUES ('ffffffff-0000-7000-8000-000000000001', ?, 1, 'imported', 'x.docx', 'essai/1.docx', 1, 'x', 'texte de la poire', '2026-01-01T00:00:00.000Z', 'essai', ?)",
      item.id,
      project.id,
    );
    const rows = async (query: string) => (await new SearchService(app.requireSession()).run({ query, kinds: ['document'], includeTrash: false })).rows;
    expect(await rows('pomme')).toEqual([]);
    expect((await rows('poire')).map((r) => r.typeLabel)).toEqual(['Version 1 · aucun circuit de visa']);
    const both = await rows('pomme poire');
    expect(both).toHaveLength(1);
    expect(both[0]!.fields.every((f) => f.field === 'content' && f.snippet === 'texte de la poire')).toBe(true);
  });

  it('texte long : découpé en morceaux qui se chevauchent ; un mot à la frontière est entier dans un morceau', () => {
    expect(contentChunks('court')).toEqual(['court']);
    const word = 'frontiere';
    const at = SEARCH_FIELD_TEXT_MAX - 4; // le mot chevauche la fin du premier morceau
    const text = `${'a'.repeat(at)} ${word} ${'b'.repeat(30_000)}`;
    const chunks = contentChunks(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= SEARCH_FIELD_TEXT_MAX)).toBe(true);
    expect(chunks.join('').length).toBeGreaterThanOrEqual(text.length);
    expect(chunks.some((c) => matchText(c, [word]).hits.some((h) => h.kind === 'word'))).toBe(true);
    expect(chunks[chunks.length - 1]!.endsWith('b')).toBe(true);
  });

  it('libellé : le décompte du noyau, jamais « validé »', () => {
    expect(versionLabel(1, { state: 'open', verdicts: [{ verdict: 'favorable' }] })).toBe(`Version 1 · ${circuitSummary('open', [{ verdict: 'favorable' }]).text}`);
    expect(versionLabel(1, { state: 'open', verdicts: [{ verdict: 'favorable' }] })).toBe('Version 1 · 1 visa sur 1');
    expect(versionLabel(3, { state: 'closed', verdicts: [{ verdict: 'favorable_with_reserves' }, { verdict: null }] })).toBe('Version 3 · Circuit clos : 1 visa sur 2, 1 réserve');
    expect(versionLabel(2, null)).toBe('Version 2 · aucun circuit de visa');
    for (const l of [versionLabel(1, { state: 'closed', verdicts: [{ verdict: 'favorable' }] }), versionLabel(2, null)]) expect(l).not.toMatch(/valid/i);
  });
});
