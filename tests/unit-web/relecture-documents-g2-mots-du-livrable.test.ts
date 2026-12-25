/**
 * G-documents-2, 5 et 6 (relecture de la version 2) : ce que « Créer ce livrable » fait en plus du document se dit avec les mots de la
 * méthode (« Produit », « Exigence »…, « Validé », « Fourni »…), et rien n'est créé pour un document dans un carnet de produit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { documentDeliverableType, isBacklogType, planDeliverableItem } from '../../src/core/documents/deliverable-item';
import { findType } from '../../src/core/domain/method-model';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { ToastProvider } from '../../src/renderer/components/toast';
import { CreateDeliverableDialog } from '../../src/renderer/features/documents/CreateDeliverableDialog';
import { attachDeliverable, attachSentence, deliverablePromise, type AttachCall } from '../../src/renderer/features/documents/deliverable-attach';

const latest = (key: string): MethodDefinition => METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === key).at(-1)!;
const item = (o: Partial<Item>) => ({ id: 'd1', ref: 'DOC-1', title: 'Note', typeKey: 'document', state: null, phase: null, deletedAt: null, ...o }) as Item;

/** Projet qui contient un document, et ce que le geste y crée. */
function project(def: MethodDefinition, items: Item[] = [item({})]) {
  const created: { typeKey: string }[] = [];
  const call = ((method: string, params: { typeKey: string; title: string }) => {
    if (method === 'items.list') return Promise.resolve(items);
    if (method === 'links.list') return Promise.resolve([] as Link[]);
    if (method === 'links.create') return Promise.resolve({});
    created.push(params);
    return Promise.resolve(item({ id: 'x', ref: 'X-1', title: params.title, typeKey: params.typeKey }));
  }) as unknown as AttachCall;
  return { created, attach: () => attachDeliverable(call, undefined, { def, projectId: 'p', documentId: 'd1', title: 'Note de cadrage' }) };
}

describe('G-documents-2 : message après avoir joint un document', () => {
  it.each([
    ['pret.etapes', 'Produits', 'Approuvé'],
    ['pret.cycle_v', 'Exigences', 'Validée'],
    ['pret.cinq_temps', 'Livrables', 'Accepté'],
  ])('%s : rubrique « %s », statut « %s »', async (key, plural, done) => {
    const text = attachSentence(await project(latest(key)).attach(), 'Validé');
    expect(text).toBe(`L’élément X-1 « Note de cadrage » est créé dans la rubrique « ${plural} » et relié à ce document. Passer ce document à « Validé » fait aussi passer cet élément à « ${done} » pour le jalon, sans autre saisie.`);
  });

  it('un échec nomme aussi la bonne rubrique', async () => {
    const def = latest('pret.etapes');
    const broken = (() => Promise.reject(new Error('panne'))) as unknown as AttachCall;
    const text = attachSentence(await attachDeliverable(broken, undefined, { def, projectId: 'p', documentId: 'd1', title: 'Note' }), 'Validé');
    expect(text).toContain('dans la rubrique « Produits »');
    expect(text).not.toContain('Livrables');
  });
});

describe('G-documents-5 : un document n’est pas un élément du carnet', () => {
  it.each(['pret.iterations_courtes', 'pret.agile', 'pret.hybride'])('%s : rien n’est créé dans le carnet, et c’est dit', async (key) => {
    const def = latest(key);
    const { created, attach } = project(def);
    const text = attachSentence(await attach(), 'Validé');
    expect(created).toEqual([]);
    expect(text).toBe('Aucun élément n’est créé dans « Carnet de produit » pour ce document : cette rubrique sert au travail à planifier, pas aux documents.');
    expect(deliverablePromise(def, 'document')).toBe(text);
  });

  it('un élément du carnet ouvert et du même nom, créé par la personne, est encore relié', async () => {
    const { created, attach } = project(latest('pret.agile'), [item({}), item({ id: 'h1', ref: 'H-1', title: 'note de cadrage', typeKey: 'histoire', state: 'a_affiner' })]);
    expect(await attach()).toMatchObject({ kind: 'link', item: { id: 'h1' } });
    expect(created).toEqual([]);
  });

  it('un livrable rangé dans un lot de travaux n’est pas un carnet ; un type de livrable passe avant le carnet', () => {
    const lots = latest('pret.cinq_temps');
    expect(isBacklogType(lots, findType(lots, 'livrable')!)).toBe(false);
    const agile = latest('pret.agile');
    const both = { ...agile, objectTypes: [...agile.objectTypes, { ...findType(lots, 'livrable')!, key: 'produit_livre' }] };
    expect(documentDeliverableType(both)?.key).toBe('produit_livre');
    expect(planDeliverableItem(both, [item({})], [], 'd1', 'Note')).toMatchObject({ kind: 'create', type: { key: 'produit_livre' } });
  });
});

describe('G-documents-6 : la fenêtre dit le vrai nom des statuts', () => {
  const dialog = (key: string) => {
    const definition = latest(key);
    const ctx = { project: { id: 'p', fields: {} }, method: { definition }, showTab: () => undefined } as never;
    return renderToStaticMarkup(createElement(ToastProvider, null, createElement(CreateDeliverableDialog, { ctx, onClose: () => undefined, onReady: () => undefined, onGenerated: () => undefined })));
  };
  it('« Fourni » ou « Validé », jamais « terminé »', () => {
    expect(deliverablePromise(latest('pret.etapes'), 'document')).toContain('Passer le document à « Validé » fait aussi passer cet élément à « Approuvé »');
    const html = dialog('pret.etapes');
    expect(html).toContain('Passer le document à « Validé »');
    expect(html).not.toContain('« terminé »');
    expect(dialog('pret.flux')).not.toContain('dans la rubrique');
  });
});
