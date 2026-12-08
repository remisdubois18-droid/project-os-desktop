/**
 * MANDAT-AUTONOMIE, tranche l3-5b (D-288 ; D-291 Q26 : « Si c'est un document prévu par la méthodologie il compte » ; L3.8-e) — porteurs
 * d'un document attendu proposés pour recevoir l'édition diffusée d'un point.
 *
 * - Règle unique `expectedDocumentCarriers` (`core/reports/edition-progress.ts`) : celle d'`editionsOutOfProgress` (même critère
 *   `isCarrier`, un seul calcul) ; supprimé, autre type ou sans document attendu : jamais porteur.
 * - Porteurs proposés (`diffuse-steps.ts`) : listés par `documents.list` (donc lus), ni archivés ni supprimés, avec le droit d'importer
 *   une version ; puis, par format, seulement ceux qui ont déjà un fichier de la même extension (lue par `documents.get`).
 */
import { describe, expect, it } from 'vitest';
import type { DocumentSummary } from '../../src/core/contracts/api/documents';
import type { Item } from '../../src/core/contracts/entities';
import { etapes_2_2_0 as def } from '../../src/core/methods/library/etapes-2.2.0';
import { editionsOutOfProgress, expectedDocumentCarriers } from '../../src/core/reports/edition-progress';
import { carrierDocuments, carriersFor, documentExtension, type CarrierOption } from '../../src/renderer/features/reports/diffuse-steps';

const item = (id: string, typeKey: string, state: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Titre ${id}`, state, fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 'Claire', updatedAt: '', updatedBy: 'Claire', rev: 1, deletedAt: null, ...extra }) as Item;

/** Plan de projet (porteur), lettre de mission (porteur), cahier ordinaire, porteur supprimé, porteur annoncé sur un autre type. */
const items = (): Item[] => [
  item('plan', 'document', 'valide', { methodElement: 'doc_plan_projet' }),
  item('lettre', 'document', 'en_redaction', { methodElement: 'doc_lettre_mission' }),
  item('cahier', 'document', 'en_redaction'),
  item('supprime', 'document', 'en_redaction', { methodElement: 'doc_plan_projet', deletedAt: '2027-01-02T10:00:00Z' }),
  item('mauvais', 'action', 'a_faire', { methodElement: 'doc_plan_projet' }),
  item('inconnu', 'document', 'en_redaction', { methodElement: 'doc_qui_n_existe_pas' }),
];

const summary = (i: Item, archived = false): DocumentSummary =>
  ({ item: i, typeLabel: 'Document', stateLabel: null, category: null, templateId: null, templateName: null, currentVersion: 1, archived, workingCopy: 'unchanged', awaitingReview: false, updatedAt: '' }) as DocumentSummary;

const option = (documentId: string, extension: string | null): CarrierOption => ({ documentId, ref: documentId.toUpperCase(), title: `Titre ${documentId}`, deliverableLabel: 'Plan de projet', extension });

describe('mandat-l3-5b — porteurs d’un document attendu (règle unique, noyau)', () => {
  it('porteurs : éléments vivants dont le document attendu existe dans la méthode, au même type ; libellé du document attendu', () => {
    const carriers = expectedDocumentCarriers(def, items());
    expect([...carriers.keys()].sort()).toEqual(['lettre', 'plan']);
    expect(carriers.get('plan')).toBe(def.deliverables!.find((d) => d.id === 'doc_plan_projet')!.label);
    expect(expectedDocumentCarriers(def, []).size).toBe(0);
  });

  it('même règle qu’`editionsOutOfProgress` : un élément vivant est retiré de l’avancement si et seulement s’il n’est pas porteur', () => {
    const all = items();
    const carriers = expectedDocumentCarriers(def, all);
    for (const i of all.filter((x) => !x.deletedAt)) {
      expect(editionsOutOfProgress(def, all, [i.id]).has(i.id), i.id).toBe(!carriers.has(i.id));
    }
    // Document attendu ajouté par une règle du projet (ne s'applique pas d'office) : son porteur reste porteur (relecture l3-5).
    const regle = { ...def, deliverables: def.deliverables!.map((d) => (d.id === 'doc_lettre_mission' ? { ...d, appliesByDefault: false } : d)) };
    expect(expectedDocumentCarriers(regle, all).has('lettre')).toBe(true);
  });
});

describe('mandat-l3-5b — porteurs proposés (fenêtre « Diffuser… »)', () => {
  it('filtrés par archivage, suppression, porteur et droit d’importer une version', () => {
    const all = items();
    const docs = [summary(all[0]!), summary(all[1]!, true), summary(all[2]!), summary(all[3]!), summary(all[5]!)];
    expect(carrierDocuments(def, docs, true).map((d) => d.item.id)).toEqual(['plan']);
    // Sans le droit `documents.importVersion` : aucun porteur proposé.
    expect(carrierDocuments(def, docs, false)).toEqual([]);
    // Un porteur que le compte ne lit pas n'est pas dans `documents.list` : seul ce qui est listé peut être proposé (essai d'intégration).
    expect(carrierDocuments(def, [summary(all[1]!), summary(all[2]!)], true).map((d) => d.item.id)).toEqual(['lettre']);
  });

  it('extension lue du document : copie de travail, sinon dernière version ; aucun fichier : aucune', () => {
    expect(documentExtension({ workingPath: '/ws/docs/Plan.DOCX', versions: [] })).toBe('docx');
    expect(documentExtension({ workingPath: null, versions: [{ version: 1, fileName: 'a.pdf' }, { version: 2, fileName: 'b.pptx' }] as never })).toBe('pptx');
    expect(documentExtension({ workingPath: null, versions: [] })).toBeNull();
    expect(documentExtension({ workingPath: '/ws/docs/sans-extension', versions: [] })).toBeNull();
    // Relance 1 : lecture du noyau (`normalizedExtension`) — chemin Windows, point final, dossier pointé.
    expect(documentExtension({ workingPath: 'C:\\Espace\\Docs\\Rapport.DOCX', versions: [] })).toBe('docx');
    expect(documentExtension({ workingPath: '/ws/docs/Rapport.docx. ', versions: [] })).toBe('docx');
    expect(documentExtension({ workingPath: '/ws/v1.2/Rapport', versions: [] })).toBeNull();
  });

  it('par format : seuls les porteurs qui ont un fichier de la même extension sont proposés ; les autres sont « non proposés »', () => {
    const options = [option('plan', 'docx'), option('lettre', 'pdf'), option('vide', null)];
    expect(carriersFor(options, 'word').proposed.map((o) => o.documentId)).toEqual(['plan']);
    expect(carriersFor(options, 'word').other.map((o) => o.documentId)).toEqual(['lettre', 'vide']);
    expect(carriersFor(options, 'pdf').proposed.map((o) => o.documentId)).toEqual(['lettre']);
    expect(carriersFor(options, 'deck').proposed).toEqual([]);
  });
});
