/**
 * stu-C1 — Contrat des éléments de départ (bloc `modules.starter`, décision Q-STU-4) : schéma strict à l'écriture, ouvert
 * à la lecture ; contrôle aligné sur la création d'un élément ; identifiant `starter` réservé.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod, phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { starterBlockIssues, starterFieldsToAsk, starterItems } from '../../src/core/studio/starter-items';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const withStarter = (block: unknown, def: MethodDefinition = phasesMethod_1_0_0): MethodDefinition => ({
  ...structuredClone(def),
  modules: { ...(def.modules ?? {}), [STARTER_MODULE_ID]: block },
});
const issues = (block: unknown, def?: MethodDefinition) => starterBlockIssues(withStarter(block, def));
const messages = (block: unknown, def?: MethodDefinition) => issues(block, def).map((i) => i.message).join(' | ');
const one = (item: Record<string, unknown>, def?: MethodDefinition) => messages({ items: [{ key: 'x', title: 'X', ...item }] }, def);

const ok = {
  items: [
    { key: 'note_cadrage', typeKey: 'livrable', title: 'Rédiger la note de cadrage', phase: 'cadrage', fields: { description: 'Objectifs, périmètre, organisation.' } },
    { key: 'parties_prenantes', typeKey: 'action', title: 'Recenser les parties prenantes', fields: { priorite: 'haute' }, checked: false },
    { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'cadrage', meetingType: 'generique' },
    { key: 'transverse', typeKey: 'decision', title: 'Choisir le mode de pilotage', phase: null },
  ],
};

describe('stu-C1 : contrat des éléments de départ', () => {
  it('identifiant `starter` réservé : aucun module (noyau ou interface) ni espace d’API ne le porte (garde par essai)', () => {
    expect(STARTER_MODULE_ID).toBe('starter');
    expect(BACKEND_MODULES.map((m) => m.id)).not.toContain(STARTER_MODULE_ID);
    // Modules d'interface : lus comme texte (les essais typés pour Node n'importent pas l'interface).
    const dir = join('src', 'renderer', 'features');
    const ids = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^index\.tsx?$/.test(f)).map((f) => readFileSync(join(dir, d.name, f), 'utf8')))
      .flatMap((text) => [...text.matchAll(/^\s*id: '([^']+)'/gm)].map((m) => m[1]));
    expect(ids.length).toBeGreaterThan(10);
    expect(ids).not.toContain(STARTER_MODULE_ID);
    expect(Object.keys(API_MODULE_PARAMS)).not.toContain(STARTER_MODULE_ID);
  });

  it('un bloc correct est sans problème et se lit dans l’ordre, avec « coché » par défaut et l’élément transverse', () => {
    expect(issues(ok)).toEqual([]);
    expect(starterItems(withStarter(ok)).map((i) => [i.key, i.checked ?? true, i.phase])).toEqual([
      ['note_cadrage', true, 'cadrage'],
      ['parties_prenantes', false, undefined],
      ['lancement', true, 'cadrage'],
      ['transverse', true, null],
    ]);
  });

  it('écriture stricte : faute de frappe signalée (bloc et élément), message français', () => {
    expect(messages({ items: [{ ...ok.items[1], cheked: false }] })).toBe('Propriété inconnue : cheked (faute de frappe ?).');
    expect(messages({ itmes: [] })).toContain('Propriété inconnue : itmes');
    expect(issues({ items: [{ key: 'x', typeKey: 'action' }] }).map((i) => [i.path, i.message])).toEqual([['modules.starter.items[0].title', 'Valeur attendue : un texte.']]);
    expect(messages({ items: 'non' })).toBe('Valeur attendue : une liste.');
    expect(messages('bloc')).toBe('Valeur attendue : un objet.');
    expect(messages(null)).toBe('Valeur attendue : un objet.');
    expect(messages({ items: [] })).toBe('Au moins un élément de départ.');
    expect(messages({ items: [{ key: 'x', typeKey: 'action', title: 'X', fields: { 'a.b': 1 } }] })).toContain('Nom court invalide');
  });

  it('lecture ouverte, élément par élément : propriété future conservée ; un élément illisible n’emporte pas les autres', () => {
    const future = { items: [{ ...ok.items[0], relatif: { jours: 10 } }, { key: 'abime', typeKey: 'action', title: 42 }, ok.items[1]], affichage: 'liste' };
    expect(starterItems(withStarter(future)).map((i) => i.key)).toEqual(['note_cadrage', 'parties_prenantes']);
    expect((starterItems(withStarter(future))[0] as Record<string, unknown>).relatif).toEqual({ jours: 10 });
    expect(starterItems(phasesMethod_1_0_0)).toEqual([]);
    expect(starterItems(withStarter('abime'))).toEqual([]);
  });

  it('clés et éléments en double ; cohérence avec la méthode : type, phase, type de réunion', () => {
    expect(messages({ items: [ok.items[1], { ...ok.items[1], title: 'Autre' }] })).toContain('Nom court d’élément de départ en double : parties_prenantes');
    expect(messages({ items: [ok.items[1], { ...ok.items[1], key: 'autre', title: ' recenser les parties prenantes ' }] })).toContain('Élément de départ en double');
    expect(one({ typeKey: 'inconnu' })).toBe('L’élément de départ « X » cite un type inconnu : inconnu.');
    expect(one({ typeKey: 'action', phase: 'nulle_part' })).toContain('étape inconnue');
    expect(one({ typeKey: 'action', phase: 'cadrage' }, blankMethod)).toContain('étape inconnue');
    expect(one({ typeKey: 'action', phase: null }, blankMethod)).toBe('');
    expect(one({ typeKey: 'action', meetingType: 'generique' })).toContain('n’est pas une réunion');
    expect(one({ typeKey: 'reunion', meetingType: 'comite' })).toContain('type de réunion inconnu');
    // Bloc de réunions invalide : même repli que `meetings.schedule` (type par défaut seulement).
    const invalidMeetings = { ...structuredClone(phasesMethod_1_0_0), modules: { meetings: { meetingTypes: [] } } };
    expect(one({ typeKey: 'reunion', meetingType: 'comite' }, invalidMeetings)).toContain('type de réunion inconnu');
    expect(one({ typeKey: 'reunion', meetingType: 'generique' }, invalidMeetings)).toBe('');
  });

  it('interdits : personne (champ personne, responsable texte, propriétaire de risque, ressource de charge, mailto), date, référence, calculé, inconnu ; une valeur vide est permise', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields.push(
      { key: 'lie', label: 'Lié à', type: 'reference', refType: 'livrable' },
      { key: 'duree', label: 'Durée', type: 'number', formula: { value: 1 } },
      { key: 'pilote', label: 'Pilote', type: 'text' },
      { key: 'contact', label: 'Contact', type: 'url' },
    );
    def.modules = { finance: { workload: { types: [{ typeKey: 'action', loadField: 'duree', resourceField: 'pilote' }], period: 'week', unit: 'j' } } };
    const f = (fields: Record<string, unknown>) => one({ typeKey: 'action', fields }, def);
    expect(f({ responsable: 'Alex' })).toContain('désigne une personne');
    expect(f({ pilote: 'Alex' })).toContain('désigne une personne');
    expect(f({ contact: 'mailto:alex@exemple.fr' })).toContain('adresse de messagerie');
    expect(f({ contact: 'https://exemple.fr' })).toBe('');
    expect(f({ echeance: '2026-11-01' })).toContain('ne fixe pas de date');
    expect(f({ lie: 'abc' })).toContain('désigne un autre élément');
    expect(f({ duree: 3 })).toContain('est calculé');
    expect(f({ absent: 1 })).toContain('n’a pas de champ « absent »');
    expect(f({ responsable: null, echeance: null, lie: '' })).toBe('');
    // Responsable de type texte : refusé aussi (sinon un nom passerait).
    const text = structuredClone(phasesMethod_1_0_0);
    const a2 = text.objectTypes.find((t) => t.key === 'action')!;
    a2.fields = a2.fields.map((x) => (x.key === 'responsable' ? { ...x, type: 'text' as const } : x));
    expect(one({ typeKey: 'action', fields: { responsable: 'Alex' } }, text)).toContain('désigne une personne');
    // Propriétaire d'un risque (champ texte désigné par le module Risques).
    const risk = structuredClone(phasesMethod_1_0_0);
    risk.objectTypes.push({ key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'RQ', traits: ['risk'], fields: [{ key: 'qui', label: 'Qui', type: 'text' }] });
    risk.modules = { risks: { types: [{ typeKey: 'risque', ownerField: 'qui' }] } };
    expect(one({ typeKey: 'risque', fields: { qui: 'Alex' } }, risk)).toContain('désigne une personne');
  });

  it('mêmes étapes que la création : option hors liste, liste à choix multiples, obligatoire manquant, contrôle bloquant (seulement sans autre problème)', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields.push({ key: 'lieu', label: 'Lieu', type: 'text', required: true }, { key: 'tags', label: 'Étiquettes', type: 'multienum', options: [{ key: 'a', label: 'A' }] });
    action.rules = [...(action.rules ?? []), { key: 'pas_basse', severity: 'error', message: 'Priorité basse interdite', condition: { op: 'neq', field: 'priorite', value: 'basse' } }];
    const f = (fields: Record<string, unknown>) => issues({ items: [{ key: 'x', typeKey: 'action', title: 'X', fields }] }, def);
    expect(f({ lieu: 'Salle', priorite: 'urgente' }).map((i) => i.path)).toEqual(['modules.starter.items[0].fields.priorite']);
    expect(f({ lieu: 'Salle', tags: ['a', 'z'] }).map((i) => i.path)).toEqual(['modules.starter.items[0].fields.tags']);
    expect(f({ lieu: 'Salle', tags: ['a'] })).toEqual([]);
    expect(f({ priorite: 'basse' }).map((i) => i.message)).toEqual(['« X » : Le champ « Lieu » est obligatoire. Donnez une valeur d’exemple, ou retirez l’élément.']);
    expect(f({ lieu: 'Salle', priorite: 'basse' }).map((i) => [i.path, i.message])).toEqual([
      ['modules.starter.items[0].rules.pas_basse', '« X » ne pourrait pas être créé : contrôle bloquant « Priorité basse interdite ».'],
    ]);
  });

  it('contrôle sur le statut : évalué avec l’état initial ; type sans workflow : statut vide', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    def.objectTypes.find((t) => t.key === 'action')!.rules = [{ key: 'pas_initial', severity: 'error', message: 'Jamais à faire', condition: { op: 'neq', field: 'state', value: 'a_faire' } }];
    expect(one({ typeKey: 'action' }, def)).toContain('contrôle bloquant « Jamais à faire »');
    const noWf = structuredClone(phasesMethod_1_0_0);
    noWf.objectTypes.push({ key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], fields: [], rules: [{ key: 'etat', severity: 'error', message: 'Statut exigé', condition: { op: 'filled', field: 'state' } }] });
    expect(one({ typeKey: 'note' }, noWf)).toContain('« Statut exigé »');
    // Vrai champ « category » vide : comme `items.create`, la catégorie d'état n'est pas substituée (constat 1 de la revue).
    const cat = structuredClone(phasesMethod_1_0_0);
    const action = cat.objectTypes.find((t) => t.key === 'action')!;
    action.fields.push({ key: 'category', label: 'Catégorie', type: 'text' });
    action.rules = [{ key: 'cat', severity: 'error', message: 'Catégorie requise', condition: { op: 'filled', field: 'category' } }];
    expect(one({ typeKey: 'action' }, cat)).toContain('« Catégorie requise »');
    expect(one({ typeKey: 'action', fields: { category: 'bug' } }, cat)).toBe('');
  });

  it('personne ou date obligatoire : demandée à la création (jamais une impasse) ; contrôles qui en dépendent vérifiés alors ; référence obligatoire : type refusé', () => {
    const def = structuredClone(phasesMethod_1_0_0);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.map((f) => (['responsable', 'debut', 'echeance'].includes(f.key) ? { ...f, required: true } : f));
    expect(one({ typeKey: 'action' }, def)).toBe('');
    // Contrôle bloquant qui dépend d'une date demandée à la création : vérifié à la création, pas ici (constat 2).
    action.rules = [...(action.rules ?? []), { key: 'echeance_saisie', severity: 'error', message: 'Échéance exigée', condition: { op: 'filled', field: 'echeance' } }];
    expect(one({ typeKey: 'action' }, def)).toBe('');
    const item = { key: 'x', typeKey: 'action', title: 'X' };
    expect(starterFieldsToAsk(def, item).map((f) => f.key)).toEqual(['responsable', 'debut', 'echeance']);
    // La réunion de la méthode par phases a une date obligatoire : demandée à la création.
    expect(starterFieldsToAsk(phasesMethod_1_0_0, { key: 'r', typeKey: 'reunion', title: 'Lancement' }).map((f) => f.key)).toEqual(['date_reunion']);
    expect(one({ typeKey: 'reunion' })).toBe('');
    const ref = structuredClone(phasesMethod_1_0_0);
    ref.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'lie', label: 'Lié à', type: 'reference', refType: 'livrable', required: true });
    expect(one({ typeKey: 'action' }, ref)).toContain('exige une référence');
  });
});
