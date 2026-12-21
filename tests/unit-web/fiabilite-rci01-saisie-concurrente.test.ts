/**
 * RCI-01 (audit du 21/12/2026, chantier Fiabilité des données) — règles de la fiche face à une modification faite ailleurs pendant la
 * saisie (`features/projects/item-merge.ts`) : seuls les champs changés par la personne comptent, comparés à la version lue au premier
 * changement ; les champs non touchés suivent la version à jour ; un champ changé des deux côtés est nommé (conflit) avec les deux
 * valeurs. Le parcours dans l'application assemblée est `tests/e2e/fiabilite-rci01-fiche-modifiee-ailleurs.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValue, Item } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { baseOf, changedElsewhere, conflictConfirmMessage, conflictLine, editConflicts } from '../../src/renderer/features/projects/item-merge';

const defs: FieldDef[] = [
  { key: 'priorite', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }, { key: 'moyenne', label: 'Moyenne' }] },
  { key: 'echeance', label: 'Échéance', type: 'date' },
  { key: 'note', label: 'Note', type: 'text' },
  { key: 'total', label: 'Total', type: 'number', formula: 'charge * 2' },
] as unknown as FieldDef[];

const item = (rev: number, fields: Record<string, FieldValue>, title = 'Action', phase: string | null = null) =>
  ({ id: 'i1', rev, title, phase, fields }) as unknown as Item;

describe('RCI-01 — saisie de la fiche et version à jour', () => {
  it('saisie revenue à la valeur de départ alors que le champ a changé ailleurs : conflit (jamais un retour silencieux)', () => {
    const base = baseOf(item(1, { note: 'abc' }));
    const fresh = item(2, { note: 'abcZ' });
    const conflicts = editConflicts({ base, fresh, defs, fields: { note: 'abc' }, title: null, phase: undefined, titleLabel: 'Titre', phaseLabel: () => '' });
    expect(conflicts.map(conflictLine)).toEqual(['Note : version à jour « abcZ », votre saisie « abc »']);
  });

  it('valeur longue coupée à 80 signes ; étape absente dite « aucune étape »', () => {
    const base = baseOf(item(1, { note: 'a' }, 'Action', 'cadrage'));
    const fresh = item(2, { note: 'x'.repeat(200) }, 'Action', null);
    const [phase, note] = editConflicts({ base, fresh, defs, fields: { note: 'b' }, title: null, phase: 'realisation', titleLabel: 'Titre', phaseLabel: (k) => (k === 'realisation' ? 'Réalisation' : '') });
    expect(phase!.theirs).toBe('aucune étape');
    expect(note!.theirs).toBe(`« ${'x'.repeat(79)}… »`);
  });

  it('sonde de l’audit : priorité changée dans la fiche, échéance changée ailleurs → aucun conflit (l’échéance à jour est gardée)', () => {
    const base = baseOf(item(1, { priorite: 'basse', echeance: '2027-01-10' }));
    const fresh = item(2, { priorite: 'basse', echeance: '2027-02-28' });
    expect(changedElsewhere(base, fresh)).toBe(true);
    // La fiche ne retient que le champ touché (la priorité) ; l'échéance non touchée suit la version à jour.
    const fields = { priorite: 'haute' };
    expect(editConflicts({ base, fresh, defs, fields, title: null, phase: undefined, titleLabel: 'Titre', phaseLabel: () => '' })).toEqual([]);
  });

  it('même champ changé des deux côtés, valeurs différentes : conflit nommé avec les deux valeurs lisibles', () => {
    const base = baseOf(item(1, { priorite: 'basse', echeance: '2027-01-10' }));
    const fresh = item(3, { priorite: 'basse', echeance: '2027-02-28' }, 'Titre changé ailleurs');
    const fields = { echeance: '2027-03-15' };
    const conflicts = editConflicts({ base, fresh, defs, fields, title: 'Mon titre', phase: undefined, titleLabel: 'Intitulé', phaseLabel: () => '' });
    expect(conflicts.map((c) => c.key)).toEqual(['title', 'echeance']);
    expect(conflictLine(conflicts[1]!)).toBe('Échéance : version à jour « 28/02/2027 », votre saisie « 15/03/2027 »');
    expect(conflictLine(conflicts[0]!)).toBe('Intitulé : version à jour « Titre changé ailleurs », votre saisie « Mon titre »');
    const message = conflictConfirmMessage(conflicts);
    expect(message).toContain('Ces champs ont aussi été modifiés ailleurs');
    expect(message).toContain('• Échéance : version à jour « 28/02/2027 », votre saisie « 15/03/2027 »');
  });

  it('même champ changé des deux côtés avec la même valeur, ou version inchangée : aucun conflit ; un champ calculé n’en est jamais un', () => {
    const base = baseOf(item(1, { priorite: 'basse', total: 2 }));
    const same = item(2, { priorite: 'haute', total: 8 });
    expect(editConflicts({ base, fresh: same, defs, fields: { priorite: 'haute', total: 4 }, title: null, phase: undefined, titleLabel: 'Titre', phaseLabel: () => '' })).toEqual([]);
    const unchanged = item(1, { priorite: 'basse' });
    expect(changedElsewhere(base, unchanged)).toBe(false);
    expect(editConflicts({ base, fresh: unchanged, defs, fields: { priorite: 'haute' }, title: null, phase: undefined, titleLabel: 'Titre', phaseLabel: () => '' })).toEqual([]);
  });

  it('étape changée des deux côtés : conflit avec les libellés d’étape ; valeur vidée ailleurs : « vide »', () => {
    const base = baseOf(item(1, { note: 'avant' }, 'Action', 'cadrage'));
    const fresh = item(2, { note: null }, 'Action', 'realisation');
    const labels: Record<string, string> = { cadrage: 'Cadrage', realisation: 'Réalisation', cloture: 'Clôture' };
    const conflicts = editConflicts({ base, fresh, defs, fields: { note: 'après' }, title: null, phase: 'cloture', titleLabel: 'Titre', phaseLabel: (k) => (k ? labels[k]! : '') });
    expect(conflicts.map(conflictLine)).toEqual(['Étape : version à jour « Réalisation », votre saisie « Clôture »', 'Note : version à jour vide, votre saisie « après »']);
    expect(conflictConfirmMessage(conflicts.slice(0, 1))).toContain('Ce champ a aussi été modifié ailleurs');
  });
});
