/**
 * Portées des tables du module Documents (R-48, LIV-20261006-1610-L) contrôlées contre le schéma réel de l'espace par
 * `checkTableScopes` (K) : toutes les tables `document_*` couvertes, chemins valides ; la capture reste non activée ;
 * le chemin d'une version mène bien au projet de son document.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('portées des tables du module Documents', () => {
  it('toutes les tables document_* déclarées, aucun problème ; module non capté ; une version mène au projet de son document', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const db = app.requireSession().db;
    const columnsOf = (t: string) => {
      const rows = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t);
      return rows.length ? rows.map((r) => r.name) : null;
    };
    const report = checkTableScopes(BACKEND_MODULES, columnsOf);
    expect(report.problems.filter((p) => p.module === 'documents')).toEqual([]);
    // `report.unscoped` ne liste que les modules qui déclarent une réplication (MC88-L-5) : la couverture des tables
    // `document_*` est vérifiée ci-dessous, contre le schéma réel.
    const documents = BACKEND_MODULES.find((m) => m.id === 'documents')!;
    // DOC-1a : `document_working_copies` (base de la copie de travail) est propre au poste (`stationTables`) : jamais servie,
    // donc sans portée ; toutes les autres tables `document_*` en ont une.
    expect(documents.replication?.stationTables).toEqual(['document_working_copies', 'document_template_links']);
    expect(Object.keys(documents.tableScopes ?? {}).sort()).toEqual(
      db
        .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'document\\_%' ESCAPE '\\'`)
        .map((r) => r.name)
        .filter((n) => !documents.replication?.stationTables?.includes(n))
        .sort(),
    );
    expect(documents.tableScopes!['document_templates']).toEqual({ kind: 'workspace' });
    // Réplication déclarée par DOC-1a : documents et versions ; modèles et packs encore locaux (DOC-2, DOC-3).
    // Depuis DOC-2, les modèles et leurs versions sont répliqués avec les documents.
    expect(documents.replication?.replicatedTables).toEqual(['document_details', 'document_versions', 'document_templates', 'document_template_versions']);

    // Le chemin déclaré pour `document_versions` mène au projet du document (le même que `document_details`).
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
    await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.docx'), title: 'Note' });
    const scope = documents.tableScopes!['document_versions']!;
    expect(scope.kind).toBe('project');
    if (scope.kind !== 'project') return;
    const step = scope.project.via![0]!;
    const rows = db.all<{ project: string; detail: string }>(
      `SELECT i.${step.column} AS project, d.project_id AS detail FROM document_versions v JOIN ${step.table} i ON i.${step.key} = v.${scope.project.column} JOIN document_details d ON d.document_id = v.document_id`,
    );
    expect(rows.length).toBe(1);
    expect(rows[0]).toEqual({ project: projectId, detail: projectId });
  });
});
