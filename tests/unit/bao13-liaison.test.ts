/** BAO-13 R8 — liaison par le nom sur une méthode fournie réelle (cycle hybride 1.0.0). */
import { describe, expect, it } from 'vitest';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { autoBind } from '../../src/core/documents/auto-bindings';
import { sourceCatalog } from '../../src/core/documents/sources';
import { hybride_1_0_0 } from '../../src/core/methods/library';

const def = hybride_1_0_0;
const docType = def.objectTypes.find((t) => t.key === 'document')!;
const { scalars } = sourceCatalog(def, docType);

// Valeurs attendues écrites à la main : emplacement simple → source reliée seule.
const ATTENDU: Record<string, Record<string, string>> = {
  'generique.note_cadrage': { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date', objectifs: 'project.fields.objectifs', perimetre: 'project.fields.perimetre', enveloppe_budgetaire: 'project.fields.enveloppe_budgetaire' },
  'generique.fiche_projet': { nom: 'project.name', code: 'project.code', methode: 'project.method', chef_projet: 'project.fields.chef_projet', date: 'generation.date', date_debut: 'project.fields.date_debut', date_fin: 'project.fields.date_fin', objectifs: 'project.fields.objectifs', enveloppe_budgetaire: 'project.fields.enveloppe_budgetaire' },
  'generique.pv_recette': { nom: 'project.name' },
  // Version 2 (BAO-13 étape 2) : étapes, nombres et totaux du budget se relient seuls par leur libellé.
  'generique.bilan_projet': {
    nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date', objectifs: 'project.fields.objectifs',
    etape_actuelle: 'phases.current', jalon_a_franchir: 'phases.milestone', en_retard: 'stats.overdue', termines: 'stats.done', ouverts: 'stats.open', totaux_du_budget: 'budget.totals',
  },
  // MANDAT-AUTONOMIE Doc-B1 (D-288) : valeurs calculées sur hybride 1.0.0 par la tranche, passage de la coordination.
  'generique.releve_decisions': { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date' },
  'generique.pv_mep': { nom: 'project.name' },
  // Mandat D-288, x-e : valeurs calculées sur hybride 1.0.0 par la tranche (essai recalé, dit dans la note x-e).
  'generique.dossier_exploitation': { nom: 'project.name', code: 'project.code', chef_projet: 'project.fields.chef_projet', date: 'generation.date' },
};

describe('BAO-13 R8 — liaison par le nom (méthode fournie : cycle hybride 1.0.0)', () => {
  it('les valeurs attendues couvrent exactement les sept modèles de livrables', () => {
    expect(Object.keys(ATTENDU)).toEqual(LIBRARY.slice(3).map((t) => t.key));
  });
  for (const key of Object.keys(ATTENDU)) {
    it(`${key} : liaisons attendues, aucun emplacement ambigu`, () => {
      const t = LIBRARY.find((x) => x.key === key);
      if (!t) throw new Error(`modèle absent du catalogue : ${key}`);
      const r = autoBind(previewLibrary(t).slots, [], scalars);
      expect(r.ambiguous).toEqual([]);
      expect(r.notComparable).toEqual([]);
      const linked = Object.fromEntries(r.linked.map((l) => [l.slot, l.source]));
      expect(linked).toEqual(ATTENDU[key]);
    });
  }
});
