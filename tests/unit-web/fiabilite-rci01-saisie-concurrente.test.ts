/**
 * RCI-01 (audit du 21/12/2026) et D-478 — règles de la fiche face à une modification faite ailleurs pendant la saisie
 * (`features/projects/item-merge.ts`) : chaque champ touché est comparé à la valeur lue à son premier changement ; un champ changé des
 * deux côtés est nommé (conflit) avec les deux valeurs. Le parcours dans l'application assemblée est
 * `tests/e2e/fiabilite-rci01-fiche-modifiee-ailleurs.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValue, Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { conflictLine, conflictOf, inConflict, normalValue, sameValue } from '../../src/renderer/features/projects/item-merge';

const type = {
  key: 'action',
  label: 'Action',
  titleLabel: 'Intitulé',
  fields: [
    { key: 'priorite', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }] },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'note', label: 'Note', type: 'text' },
    { key: 'zones', label: 'Zones', type: 'multienum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
  ],
} as unknown as ObjectTypeDef;

const item = (fields: Record<string, FieldValue>, title = 'Action', phase: string | null = null) => ({ rev: 2, title, phase, fields }) as unknown as Item;
const labels: Record<string, string> = { cadrage: 'Cadrage', realisation: 'Réalisation' };
const phaseLabel = (k: string | null) => (k ? labels[k]! : '');
const line = (fresh: Item, key: string, mine: FieldValue) => conflictLine(conflictOf(type, fresh, key, mine, phaseLabel));

describe('RCI-01 — saisie de la fiche et version à jour', () => {
  it('même champ changé des deux côtés, valeurs différentes : conflit nommé avec les deux valeurs lisibles', () => {
    const fresh = item({ echeance: '2027-02-28' }, 'Titre changé ailleurs');
    expect(inConflict(type, fresh, 'fields.echeance', '2027-01-10', '2027-03-15')).toBe(true);
    expect(line(fresh, 'fields.echeance', '2027-03-15')).toBe('Échéance : version à jour « 28/02/2027 », votre saisie « 15/03/2027 »');
    expect(inConflict(type, fresh, 'title', 'Action', 'Mon titre')).toBe(true);
    expect(line(fresh, 'title', 'Mon titre')).toBe('Intitulé : version à jour « Titre changé ailleurs », votre saisie « Mon titre »');
  });

  it('saisie revenue à la valeur de départ alors que le champ a changé ailleurs : conflit (jamais un retour silencieux)', () => {
    const fresh = item({ note: 'abcZ' });
    expect(inConflict(type, fresh, 'fields.note', 'abc', 'abc')).toBe(true);
    expect(line(fresh, 'fields.note', 'abc')).toBe('Note : version à jour « abcZ », votre saisie « abc »');
  });

  it('champ non changé ailleurs, ou changé avec la même valeur : aucun conflit', () => {
    expect(inConflict(type, item({ priorite: 'basse' }), 'fields.priorite', 'basse', 'haute')).toBe(false);
    expect(inConflict(type, item({ priorite: 'haute' }), 'fields.priorite', 'basse', 'haute')).toBe(false);
  });

  it('étape et valeur vidée ailleurs : « aucune étape », libellé d’étape, « vide » ; valeur longue coupée à 80 signes', () => {
    expect(line(item({}, 'Action', null), 'phase', 'realisation')).toBe('Étape : version à jour aucune étape, votre saisie « Réalisation »');
    expect(line(item({}), 'fields.note', 'après')).toBe('Note : version à jour vide, votre saisie « après »');
    expect(conflictOf(type, item({ note: 'x'.repeat(200) }), 'fields.note', 'b', phaseLabel).theirs).toBe(`« ${'x'.repeat(79)}… »`);
  });

  it('deux longs textes qui commencent pareil : chacun se montre autour de leur différence', () => {
    const debut = 'Contacter chaque fournisseur du portail, puis réunir leurs réponses dans un seul tableau partagé avec ';
    const c = conflictOf(type, item({ note: `${debut}la direction.` }), 'fields.note', `${debut}les services.`, phaseLabel);
    expect(c.theirs).toBe('« …tableau partagé avec la direction. »');
    expect(c.mine).toBe('« …tableau partagé avec les services. »');
  });

  it('même valeur une fois enregistrée : espaces de bord, vide et ordre des cases ne comptent pas', () => {
    expect(sameValue(type, 'title', ' Action ', 'Action')).toBe(true);
    expect(sameValue(type, 'fields.note', '', null)).toBe(true);
    expect(sameValue(type, 'fields.zones', ['b', 'a'], ['a', 'b'])).toBe(true);
    expect(sameValue(type, 'fields.note', 'a', 'b')).toBe(false);
    expect(normalValue(type, 'phase', '')).toBeNull();
  });
});
