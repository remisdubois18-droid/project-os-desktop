/**
 * Mandat D-288, tranche l4-5 (S12-a, S12-b) — règle unique de la relève (`src/core/resources/handover.ts`) : actions à reprendre, autre champ
 * « personne » à revoir dans la fiche, élément supprimé, terminé ou annulé, projet clos, archivé ou copie, parts d'affectation dites sans être
 * changées, champ réécrit, raisons de refus et textes. Données fictives (Paul, Marie Martin, Claire).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const MODULE = '../../src/core/resources/handover';
const h = (await import(MODULE).catch(() => ({}))) as typeof import('../../src/core/resources/handover');

/** Méthode simple + un second champ « personne » (« Suppléant ») sur le type « action ». */
const def: MethodDefinition = {
  ...simpleMethod,
  key: 'test.l4-5',
  version: '1.0.0',
  objectTypes: simpleMethod.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'suppleant', label: 'Suppléant', type: 'person' as const }] } : t)),
};

let n = 0;
const item = (projectId: string, title: string, fields: FieldValues, over: Partial<Item> = {}): Item =>
  ({ id: `i${++n}`, projectId, typeKey: 'action', ref: `A-${n}`, title, state: 'a_faire', fields, rev: 3, deletedAt: null, ...over }) as unknown as Item;
const project = (id: string, name: string, over: Partial<Project> = {}) => ({ id, name, status: 'active' as const, ...over });

describe('mandat-l4-5 — actions à reprendre (règle unique)', () => {
  it('le module existe', () => {
    expect(typeof h.handoverPlan).toBe('function');
  });

  it('responsable exact : à reprendre ; autre champ « personne » : à revoir dans la fiche ; supprimé, terminé, annulé, autre type : rien', () => {
    const baies = item('pf', 'Baies', { responsable: 'Paul', echeance: '2026-12-11' });
    const encours = item('pf', 'Câblage', { responsable: 'Paul' }, { state: 'en_cours' });
    const bloquee = item('pf', 'Recette', { responsable: 'Paul' }, { state: 'bloquee' });
    const suppleant = item('pf', 'Plan de prévention', { responsable: 'Claire', suppleant: 'Paul' });
    const supprime = item('pf', 'Ancien plan', { responsable: 'Paul' }, { deletedAt: '2026-12-01T10:00:00.000Z' });
    const terminee = item('pf', 'Relevé', { responsable: 'Paul' }, { state: 'terminee' });
    const annulee = item('pf', 'Devis', { responsable: 'Paul' }, { state: 'annulee' });
    const decision = item('pf', 'Choix du câble', { decideur: 'Paul' }, { typeKey: 'decision', state: 'a_instruire' });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def, items: [baies, encours, bloquee, suppleant, supprime, terminee, annulee, decision] }]);
    expect(plan.candidates.map((c) => c.ref)).toEqual([baies.ref, encours.ref, bloquee.ref]);
    expect(plan.candidates[0]).toMatchObject({ projectId: 'pf', projectName: 'École Ferry', itemId: baies.id, rev: 3, field: 'responsable', title: 'Baies', due: '2026-12-11' });
    expect(plan.review.map((r) => [r.ref, r.fields])).toEqual([[suppleant.ref, ['Suppléant']]]);
    expect(h.reviewText(plan.review[0]!, 'Paul')).toBe(`${suppleant.ref} Plan de prévention (École Ferry) : Paul est cité dans « Suppléant » — à revoir dans la fiche, non réaffectée.`);
  });

  it('égalité stricte, sans normalisation : « paul » ou « Paul » suivi d’une espace ne désigne pas Paul', () => {
    const a = item('pf', 'Casse', { responsable: 'paul' });
    const b = item('pf', 'Espace', { responsable: 'Paul ' });
    const c = item('pf', 'Exact', { responsable: 'Paul' });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def, items: [a, b, c] }]);
    expect(plan.candidates.map((x) => x.ref)).toEqual([c.ref]);
    expect(plan.review).toEqual([]);
    // « Paul » suivi d'une espace : regroupé avec Paul par la charge (espaces de bord), donc dit « nom approchant », jamais coché.
    expect(plan.close.map((x) => [x.ref, x.name])).toEqual([[b.ref, 'Paul ']]);
    expect(h.handoverPlan('', [{ project: project('pf', 'École Ferry'), def, items: [a, b, c] }]).candidates).toEqual([]);
  });

  it('projets clos, archivés ou copies : non proposés, comptés et dits ; projet supprimé : ignoré', () => {
    const ouverte = item('pj', 'Fibre', { responsable: 'Paul' });
    const close = item('pc', 'Réception', { responsable: 'Paul' });
    const archive = item('pa', 'Vieux relevé', { responsable: 'Paul' });
    const copie = item('pk', 'Copie', { responsable: 'Paul' });
    const rendue = item('pr', 'Rendue', { responsable: 'Paul' });
    const efface = item('pd', 'Effacé', { responsable: 'Paul' });
    const plan = h.handoverPlan('Paul', [
      { project: project('pj', 'École Jaurès'), def, items: [ouverte] },
      { project: project('pc', 'Ancien site', { status: 'closed' }), def, items: [close] },
      { project: project('pa', 'Archives', { status: 'archived' }), def, items: [archive] },
      { project: project('pk', 'Copie reçue', { copy: true }), def, items: [copie] },
      { project: project('pr', 'Copie rendue', { handedBack: { to: 'Claire', at: '2026-12-01T10:00:00.000Z' } }), def, items: [rendue] },
      { project: project('pd', 'Supprimé', { deletedAt: '2026-12-01T10:00:00.000Z' }), def, items: [efface] },
    ]);
    expect(plan.candidates.map((x) => x.ref)).toEqual([ouverte.ref]);
    expect(plan.skipped.map((s) => [s.projectName, s.why, s.refs])).toEqual([
      ['Ancien site', 'closed', [close.ref]],
      ['Archives', 'archived', [archive.ref]],
      ['Copie reçue', 'copy', [copie.ref]],
      ['Copie rendue', 'copy', [rendue.ref]],
    ]);
    expect(h.skippedText(plan.skipped)).toBe(
      `Non proposées : 4 actions dans des projets clos, archivés ou des copies (Ancien site : ${close.ref} ; Archives : ${archive.ref} ; Copie reçue : ${copie.ref} ; Copie rendue : ${rendue.ref}).`,
    );
    expect(h.skippedText([])).toBeNull();
  });

  it('parts d’affectation de la personne : dites, jamais réécrites (Q17)', () => {
    const baies = item('pf', 'Baies', { responsable: 'Paul' });
    const serveurs = item('pf', 'Serveurs', { responsable: 'Claire' });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def, items: [baies, serveurs], parts: [{ itemId: serveurs.id, percent: 50 }] }]);
    expect(plan.candidates.map((x) => x.ref)).toEqual([baies.ref]);
    expect(plan.parts).toEqual([{ projectName: 'École Ferry', ref: serveurs.ref, title: 'Serveurs', percent: 50 }]);
    expect(h.partsText('Paul', plan.parts)).toBe(`Parts d’affectation de Paul, gardées telles quelles (la relève ne les change pas) : ${serveurs.ref} Serveurs (École Ferry) 50 %.`);
    expect(h.partsText('Paul', [])).toBeNull();
  });

  it('champ réécrit : le seul champ « responsable » de la méthode, avec le nouveau nom ; rien d’autre', () => {
    const baies = item('pf', 'Baies', { responsable: 'Paul', suppleant: 'Paul' });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def, items: [baies] }]);
    expect(h.handoverFields(plan.candidates[0]!, 'Marie Martin')).toEqual({ responsable: 'Marie Martin' });
    expect(h.handoverBefore(plan.candidates[0]!, 'Paul')).toEqual({ responsable: 'Paul' });
    // L'élément cité aussi en suppléant reste à reprendre par son responsable ; le suppléant n'est jamais réécrit.
    expect(plan.review).toEqual([]);
  });

  it('C1 : un responsable de type texte n’est jamais coché, il est à revoir dans la fiche (« Ce qui me concerne » ne le lit pas)', () => {
    const texte: MethodDefinition = {
      ...def,
      objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: t.fields.map((f) => (f.key === 'responsable' ? { ...f, type: 'text' as const } : f)) } : t)),
    };
    const a = item('pf', 'Baies', { responsable: 'Paul' });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def: texte, items: [a] }]);
    expect(plan.candidates).toEqual([]);
    expect(plan.review.map((r) => [r.ref, r.fields])).toEqual([[a.ref, ['Responsable']]]);
  });

  it('responsable à plusieurs noms (liste qui contient Paul) : jamais écrasé, à revoir dans la fiche', () => {
    const a = item('pf', 'Baies', { responsable: ['Paul', 'Nina'] as unknown as string });
    const plan = h.handoverPlan('Paul', [{ project: project('pf', 'École Ferry'), def, items: [a] }]);
    expect(plan.candidates).toEqual([]);
    expect(plan.review.map((r) => [r.ref, r.fields])).toEqual([[a.ref, ['Responsable']]]);
  });

  it('noms approchants (autre écriture confirmée de la liste des personnes) : comptés et dits, jamais cochés ni réécrits', () => {
    const a = item('pf', 'Baies', { responsable: 'P. Durand' });
    const b = item('pj', 'Fibre', { responsable: 'P. Durand' });
    const c = item('pj', 'Câble', { responsable: 'Paul Durand' });
    const directory = { people: [{ id: 'p', name: 'Paul Durand', accountId: null, aliases: ['P. Durand'] }] };
    const input = [
      { project: project('pf', 'École Ferry'), def, items: [a] },
      { project: project('pj', 'École Jaurès'), def, items: [b, c] },
    ];
    const plan = h.handoverPlan('Paul Durand', input, directory);
    expect(plan.candidates.map((x) => x.ref)).toEqual([c.ref]);
    expect(plan.close.map((x) => [x.ref, x.name])).toEqual([
      [a.ref, 'P. Durand'],
      [b.ref, 'P. Durand'],
    ]);
    expect(h.closeText(plan.close)).toEqual([`2 actions au nom approchant « P. Durand » : ${a.ref} (École Ferry), ${b.ref} (École Jaurès) — à revoir dans la fiche, non réaffectées.`]);
    // Sans la liste, l'autre écriture n'est pas reconnue (rien n'est inventé).
    expect(h.handoverPlan('Paul Durand', input).close).toEqual([]);
  });

  it('accords par `plural()` : légende, ligne de la personne qui reprend, « reprise par »', () => {
    expect(h.candidatesLegend('Paul', 1)).toBe('1 action de Paul à réaffecter');
    expect(h.candidatesLegend('Paul', 2)).toBe('2 actions de Paul à réaffecter');
    expect(h.takenOverLine('Paul', 'Marie Martin', 1)).toBe('1 action de Paul reprise par Marie Martin');
    expect(h.takenOverLine('Paul', 'Marie Martin', 2)).toBe('2 actions de Paul reprises par Marie Martin');
    expect(h.takenOverText('Marie Martin', 1)).toBe('reprise par Marie Martin');
  });

  it('raisons de refus : révision dépassée, élément supprimé, droit, projet devenu non modifiable, autre', () => {
    // Messages réels du contrôle des droits (`core/access/decision.ts`, `backend/modules/access/service.ts`).
    expect(
      h.refusalWhy({ deleted: false, stale: false, message: 'Opération refusée : le compte « Basile » n’a pas la permission « Modifier un élément » sur le projet « École Ferry » — aucun rôle. Demandez-la à une personne qui gère les droits de l’espace.' }),
    ).toBe(h.REFUSED_RIGHT);
    expect(h.refusalWhy({ deleted: false, stale: false, message: 'Modification refusée : votre compte ne lit pas cet élément.' })).toBe(h.REFUSED_RIGHT);
    expect(h.refusalWhy({ deleted: true, stale: true, message: 'x' })).toBe(h.REFUSED_DELETED);
    expect(h.refusalWhy({ deleted: false, stale: true, message: 'x' })).toBe(h.REFUSED_STALE);
    expect(h.refusalWhy({ deleted: false, stale: false, message: 'Accès refusé : « Modifier un élément » n’est pas accordé à votre compte.' })).toBe(h.REFUSED_RIGHT);
    expect(h.refusalWhy({ deleted: false, stale: false, message: 'Ce projet est archivé : il ne se modifie plus.', closed: true })).toBe(h.REFUSED_CLOSED);
    expect(h.refusalWhy({ deleted: false, stale: false, message: 'coupure du serveur' })).toBe('coupure du serveur');
  });

  it('compte rendu : « N réaffectées, M refusées » et pourquoi, sans « (s) »', () => {
    const t = h.resultText({
      to: 'Marie Martin',
      written: [{ ref: 'A-3', projectName: 'École Ferry' }, { ref: 'A-4', projectName: 'École Ferry' }],
      refused: [{ ref: 'A-7', projectName: 'École Jaurès', why: h.REFUSED_STALE }],
    });
    expect(t).toBe(`2 réaffectées à Marie Martin, 1 refusée : A-7 (École Jaurès) — ${h.REFUSED_STALE}. Un seul « Annuler » défait la relève.`);
    expect(h.resultText({ to: 'Marie Martin', written: [{ ref: 'A-3', projectName: 'École Ferry' }], refused: [] })).toBe('1 réaffectée à Marie Martin, aucune refusée. Un seul « Annuler » défait la relève.');
    expect(t).not.toContain('(s)');
    expect(h.takenOverText('Marie Martin')).toBe('reprise par Marie Martin');
  });
});
