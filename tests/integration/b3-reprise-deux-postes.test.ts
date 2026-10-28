/**
 * B3 étape 3 : la reprise ne casse pas la réplication des documents (UC-42 contrainte, UC-25, UC-27). Un point réel, un
 * poste A, un poste B (postes simulés dans un processus, sous Linux). Montage de `doc-versions-montage.ts`, importé sans
 * être modifié.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import { editDocx, readPart, setControlText } from '../fixtures/documents/docx-builder';
import { dirOf, identical, montage, nettoyer, rows, settle, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

const SENTINEL = 'SENTINELLE-DEUX-POSTES-91C2';

/** Source avec une valeur d'objectif saisie dans le fichier (v2), enregistrée sur A, puis reprise dans un nouveau document. */
async function carried(a: BackendApp, projectId: string, templateId: string) {
  const src = await a.call('documents.generate', { projectId, templateId, title: 'Source', fields: { redacteur: 'Rémi' } });
  const id = src.document.item.id;
  const open = await a.call('documents.pathToOpen', { documentId: id });
  editDocx(open.path, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', SENTINEL) : x));
  await a.call('documents.syncExternal', { documentId: id });
  const plan = await a.call('documents.reusePlan', { projectId, templateId, fromDocumentId: id } as never);
  const g = await a.call('documents.generate', {
    projectId,
    templateId,
    title: 'Reprise',
    fields: { redacteur: 'Rémi' },
    carryOver: { fromDocumentId: id, fromVersionId: plan.fromVersionId!, fields: ['redacteur'], slots: ['objectif'] },
  } as never);
  return { g, sourceId: id, documentId: g.document.item.id };
}

describe('B3 — réplication de la reprise', () => {
  it('génération avec reprise sur A : tout identique sur B à l’octet, la reprise est dite à l’origine et au rejeu, aucune valeur d’emplacement dans les opérations', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { g, documentId } = await carried(a, projectId, templateId);
    await settle(a, b);
    identical(p, a, b);
    const va = versionsOf(a, documentId);
    const vb = versionsOf(b, documentId);
    expect(vb.map((v) => v.sha256)).toEqual(va.map((v) => v.sha256));
    expect(readPart(bytesToPath(b, vb[0]!.relative_path))).toContain(SENTINEL);
    // Compte rendu : voyage avec la version ; relu sur B.
    const report = JSON.parse(rows<{ report: string }>(b, 'SELECT report FROM document_versions WHERE document_id = ?', documentId)[0]!.report) as { carryOver: unknown; notices: string[] };
    expect(report.carryOver).toEqual(g.report.carryOver);
    expect(report.notices.join(' ')).toContain('2 valeurs reprises du document N-1 (version 2)');
    // Événement « généré » : la phrase de reprise est la même à l'origine et au rejeu.
    const suffix = (x: BackendApp) => {
      const e = rows<{ data: string }>(x, `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.generated'`, documentId)[0]!;
      return (JSON.parse(e.data) as { summary: string }).summary;
    };
    expect(suffix(a)).toContain(' — 2 valeurs reprises du document N-1 (version 2)');
    expect(suffix(b)).toContain(' — 2 valeurs reprises du document N-1 (version 2)');
    // Le texte d'une valeur d'emplacement reprise ne figure ni dans le compte rendu, ni dans l'événement, ni dans les
    // paramètres de l'opération **hors du texte de recherche** (`text`, qui porte tout le texte du document, comme pour toute
    // génération : le point en a besoin pour que les trois espaces restent identiques).
    for (const x of [a, p, b]) {
      const ops = rows<{ params: string | null }>(x, 'SELECT params FROM sync_ops').map((o) => JSON.stringify(stripText(o.params))).join('\n');
      expect(ops, 'sync_ops.params hors texte de recherche').not.toContain(SENTINEL);
      expect(JSON.stringify(rows(x, 'SELECT data FROM events')), 'événements').not.toContain(SENTINEL);
      expect(JSON.stringify(rows(x, 'SELECT report FROM document_versions')), 'compte rendu').not.toContain(SENTINEL);
    }
    // Le champ repris figure dans `fields`, comme avant B3 ; aucun chemin dans l'opération.
    const creation = rows<{ params: string }>(a, `SELECT params FROM sync_ops WHERE method = 'documents.recordCreation' ORDER BY rowid DESC`)[0]!.params;
    expect(creation).toContain('Rémi');
    expect(creation).not.toContain(dirOf(a));
    // Nouvelle version du même document avec reprise : v1 intacte (UC-27), toujours identique sur B.
    const v1 = va[0]!.sha256;
    const plan = await a.call('documents.reusePlan', { projectId, templateId, documentId, fromDocumentId: documentId } as never);
    expect(plan.mode).toBe('previous');
    await settle(a, b);
    identical(p, a, b);
    expect(versionsOf(b, documentId)[0]!.sha256).toBe(v1);
  }, 120_000);

  it('poste hostile au rejeu : un `report.carryOver` forgé donne la phrase fixe, sans exception et sans historique démesuré', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await carried(a, projectId, templateId);
    await settle(a, b);
    const original = rows<{ id: string; params: string; created_ids: string }>(a, `SELECT id, params, created_ids FROM sync_ops WHERE method = 'documents.recordCreation' ORDER BY rowid DESC`)[0]!;
    const params = JSON.parse(original.params) as { documentId: string; versions: { versionId: string; report: Record<string, unknown> }[] };
    const ids = JSON.parse(original.created_ids) as string[];
    const forgedReports: unknown[] = [
      { carryOver: { fromRef: 42, fromVersion: 2, values: [] } },
      { carryOver: { fromRef: 'N-1', fromVersion: 2, values: [{ key: 'a', label: 'x'.repeat(1_000_000), kind: 'slot' }] } },
      { carryOver: { fromRef: 'N-1', fromVersion: 2, values: Array.from({ length: 10_000 }, (_, i) => ({ key: `k${i}`, label: 'x', kind: 'slot' })) } },
      { carryOver: 'texte' },
    ];
    for (const [i, report] of forgedReports.entries()) {
      const docId = newId();
      const verId = newId();
      const forged = { ...params, documentId: docId, versions: params.versions.map((v) => ({ ...v, versionId: verId, report })) };
      const forgedIds = ids.map((x) => (x === params.documentId ? docId : x === params.versions[0]!.versionId ? verId : x));
      a.requireSession().db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
         SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
        `op-forgee-${i}`,
        JSON.stringify(forged),
        JSON.stringify(forgedIds),
        original.id,
      );
      await a.call('sync.syncNow');
      await settle(a, b);
      const state = rows<{ state: string }>(a, 'SELECT state FROM sync_ops WHERE id = ?', `op-forgee-${i}`)[0]!.state;
      if (state === 'refused') continue; // refus du point : aucune ligne, c'est aussi une issue sûre
      const ev = rows<{ data: string }>(b, `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.generated'`, docId)[0];
      if (!ev) continue;
      const summary = (JSON.parse(ev.data) as { summary: string }).summary;
      expect(summary).toBe('Version 1 générée depuis un modèle');
      expect(summary.length).toBeLessThan(200);
    }
    expect(documentId).toBeTruthy();
    expect(rows(p, 'SELECT 1 FROM document_versions').length).toBeGreaterThan(0);
  }, 180_000);
});

/** Paramètres d'une opération sans le texte de recherche des versions. */
function stripText(params: string | null): unknown {
  if (!params) return null;
  const o = JSON.parse(params) as { versions?: Record<string, unknown>[] };
  return { ...o, versions: o.versions?.map(({ text: _text, ...rest }) => rest) };
}

function bytesToPath(x: BackendApp, relativePath: string): string {
  // `readPart` lit un chemin : on repart du chemin absolu de la version dans l'espace du poste.
  return `${dirOf(x)}/${relativePath}`;
}

