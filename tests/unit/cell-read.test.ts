/**
 * CH-31 (C-J-4) : lecture d'une cellule par cible, règle unique de l'import et des connecteurs (titre borné, statut et
 * phase par leurs correspondances, champ par les conversions de l'import) ; mêmes valeurs et mêmes motifs des deux côtés.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readTarget } from '../../src/core/connectors/values';
import { importTargets, readTargetCell, TITLE_MAX_LENGTH } from '../../src/core/imports';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = simpleMethod;
const type = def.objectTypes.find((t) => t.key === 'action')!;
const targets = new Map(importTargets(def, type).map((t) => [t.key, t]));
const field = (key: string) => type.fields.find((f) => f.key === key);

describe('lecture de cellule par cible (CH-31)', () => {
  it('titre : espaces retirés, vide = null, borné à 500 caractères', () => {
    const t = targets.get('title')!;
    expect(readTargetCell(t, undefined, '  Recenser  ')).toEqual({ value: 'Recenser', display: 'Recenser', error: null });
    expect(readTargetCell(t, undefined, '   ')).toMatchObject({ value: null, error: null });
    expect(readTargetCell(t, undefined, 'x'.repeat(TITLE_MAX_LENGTH + 1))).toMatchObject({ value: null, error: 'Le titre dépasse 500 caractères.' });
    expect(readTargetCell(t, undefined, 'x'.repeat(TITLE_MAX_LENGTH)).error).toBeNull();
  });

  it('statut : libellé ou clé, correspondance choisie, « laisser vide », valeur inconnue expliquée', () => {
    const t = targets.get('state')!;
    const first = t.values[0]!;
    expect(readTargetCell(t, undefined, first.label.toUpperCase())).toEqual({ value: first.key, display: first.label, error: null });
    expect(readTargetCell(t, undefined, 'En pause', { valueMap: { 'En pause': first.key } })).toMatchObject({ value: first.key, error: null });
    expect(readTargetCell(t, undefined, 'En pause', { valueMap: { 'En pause': '' } })).toMatchObject({ value: null, error: null });
    expect(readTargetCell(t, undefined, 'En pause').error).toBe(`Statut : valeur inconnue « En pause » (valeurs : ${t.values.map((v) => v.label).join(', ')}).`);
  });

  it('phase et champ : mêmes règles que l’import', () => {
    const phases = phasesMethod;
    const ptype = phases.objectTypes[0]!;
    const phase = importTargets(phases, ptype).find((t) => t.kind === 'phase')!;
    expect(readTargetCell(phase, undefined, phases.phases[0]!.label)).toMatchObject({ value: phases.phases[0]!.key, error: null });
    const echeance = targets.get('field:echeance')!;
    expect(readTargetCell(echeance, field('echeance'), '15/10/2026')).toMatchObject({ value: '2026-10-15', error: null });
    expect(readTargetCell(echeance, field('echeance'), '31/02/2026').error).toContain('Échéance');
    expect(readTargetCell(echeance, undefined, 'x').error).toBe('Champ inconnu : Échéance.');
  });

  it('connecteurs : même valeur et même motif que la règle commune, pour chaque cible', () => {
    const ctx = { def, type, items: [] };
    for (const [key, raw] of [
      ['title', 'x'.repeat(501)],
      ['title', ' Recenser '],
      ['state', 'En pause'],
      ['field:echeance', '31/02/2026'],
      ['field:echeance', '15/10/2026'],
    ] as const) {
      const shared = readTargetCell(targets.get(key)!, field(key.slice(6)), raw);
      const read = readTarget(ctx, key, raw);
      expect(read).toEqual(shared.error ? { ok: false, error: shared.error } : { ok: true, value: shared.value });
    }
    expect(readTarget(ctx, 'field:inconnu', 'x')).toEqual({ ok: false, error: 'Champ inconnu : field:inconnu.' });
  });
});
