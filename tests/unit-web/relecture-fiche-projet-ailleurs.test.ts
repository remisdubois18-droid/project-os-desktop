/** coupuv-8 (relecture d'ensemble) — fiche projet : le projet change ailleurs pendant la frappe ; rien de tapé n'est perdu, le reste est repris. */
import { describe, expect, it } from 'vitest';
import { rebaseSheet, type SheetValues } from '../../src/renderer/features/projects/sheet-rebase';

const values = (more: Partial<SheetValues> = {}): SheetValues => ({ name: 'Site', code: 'SIT', description: 'Avant', fields: { objectif: 'Ouvrir', budget: 10 }, ...more });

describe('fiche projet modifiée ailleurs', () => {
  it('garde la frappe et prend les autres champs', () => {
    const r = rebaseSheet(values({ description: 'Avant, et la suite' }), values(), values({ name: 'Site neuf', fields: { objectif: 'Ouvrir en mai', budget: 10 } }), null);
    expect(r).toEqual({ values: values({ name: 'Site neuf', description: 'Avant, et la suite', fields: { objectif: 'Ouvrir en mai', budget: 10 } }), clash: [] });
  });
  it('même champ changé des deux côtés : la frappe reste, et le champ est nommé', () => {
    const r = rebaseSheet(values({ fields: { objectif: 'Le mien', budget: 10 } }), values(), values({ fields: { objectif: 'Le sien', budget: 12 } }), null);
    expect([r.values.fields, r.clash]).toEqual([{ objectif: 'Le mien', budget: 12 }, ['fields.objectif']]);
  });
  it('après son propre enregistrement, la valeur enregistrée remplace la frappe (espaces retirés)', () => {
    const typed = values({ name: 'Site B ' });
    expect(rebaseSheet(typed, values(), values({ name: 'Site B' }), { typed, saved: values({ name: 'Site B' }) })).toEqual({ values: values({ name: 'Site B' }), clash: [] });
  });
});
