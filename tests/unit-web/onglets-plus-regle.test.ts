/**
 * ONGLETS-PLUS, étape 2 (D-260) — règle de place de la barre du projet (`tab-bar/regle.ts`), sans DOM.
 * Réponses du propriétaire : ordre de priorité (Q3), trait à la place des intitulés (Q2) ; la règle s'arrête au premier
 * onglet qui ne tient pas (fiche, « Règle et composant »).
 */
import { describe, expect, it } from 'vitest';
import { ordrePriorite, rangerBarre, sansMesure, type FamilleRegle, type MesuresBarre, type RangementBarre } from '../../src/renderer/features/projects/tab-bar/regle';

const t = (key: string, label = key) => ({ key, label });

/** Méthode simple avec ses modules, rangée comme `projectNavGroups` la rend (clés réelles). */
const GROUPES: FamilleRegle[] = [
  { key: 'synthese', label: 'Synthèse', tabs: [t('cockpit', 'Tableau de bord')] },
  { key: 'travail', label: 'Travail', tabs: [t('view:actions', 'Actions'), t('view:kanban', 'Kanban'), t('view:planning', 'Planning')] },
  { key: 'pilotage', label: 'Pilotage', tabs: [t('phases', 'Étapes et jalons'), t('tab:raid', 'RAID'), t('tab:analyses', 'Analyses')] },
  { key: 'reunions', label: 'Réunions', tabs: [t('tab:meetings', 'Réunions'), t('view:meetings', 'Registre des réunions')] },
  { key: 'documents', label: 'Documents', tabs: [t('tab:documents', 'Documents'), t('tab:diagrams', 'Schémas')] },
  { key: 'projet', label: 'Projet', tabs: [t('sheet', 'Fiche projet'), t('history', 'Historique'), t('tab:imports', 'Imports')] },
  { key: 'groupe:suivi', label: 'Suivi', tabs: [t('tab:communications', 'Communications')] },
];
const CLES = GROUPES.flatMap((g) => g.tabs.map((x) => x.key));

/** Chaque onglet coûte 100, chaque intitulé 50, séparateur 10, trait 4, « Plus » 60. */
const mesures = (place: number, autres: Partial<MesuresBarre> = {}): MesuresBarre => ({
  onglets: Object.fromEntries(CLES.map((k) => [k, 100])),
  intitules: Object.fromEntries(GROUPES.map((g) => [g.key, 50])),
  separateur: 10,
  trait: 4,
  plus: 60,
  place,
  ...autres,
});

const visibles = (r: RangementBarre) => r.barre.flatMap((g) => g.tabs.map((x) => x.key));
const ranges = (r: RangementBarre) => r.plus.map((p) => p.tab.key);
const coutBarre = (r: RangementBarre, m: MesuresBarre) =>
  r.barre.reduce((s, g, i) => s + g.tabs.reduce((a, x) => a + m.onglets[x.key]!, 0) + (r.entete === 'intitule' ? m.intitules[g.key]! + (i > 0 ? m.separateur : 0) : i > 0 ? m.trait : 0), 0) +
  (r.plus.length > 0 ? m.plus : 0);

describe('ONGLETS-PLUS — règle de place de la barre du projet', () => {
  it('ordre de priorité Q3 : ouvert, Tableau de bord, vues de travail, Réunions, Documents, Fiche, Étapes, Historique, puis le reste', () => {
    expect(ordrePriorite(GROUPES, 'tab:imports')).toEqual([
      'tab:imports',
      'cockpit',
      'view:actions',
      'view:kanban',
      'view:planning',
      'tab:meetings',
      'tab:documents',
      'sheet',
      'phases',
      'history',
      'tab:raid',
      'tab:analyses',
      'view:meetings',
      'tab:diagrams',
      'tab:communications',
    ]);
  });

  it('« Réunions » et « Documents » : les modules de ce nom, par leur clé ; une vue homonyme suit l’ordre d’affichage', () => {
    const avecVue: FamilleRegle[] = GROUPES.map((g) => (g.key === 'documents' ? { ...g, tabs: [t('view:documents', 'Documents'), ...g.tabs] } : g));
    const ordre = ordrePriorite(avecVue, 'cockpit');
    expect(ordre.slice(4, 7)).toEqual(['tab:meetings', 'tab:documents', 'sheet']);
    expect(ordre.indexOf('view:documents')).toBeGreaterThan(ordre.indexOf('history'));
  });

  it('pas de « Plus » quand tout tient, intitulés gardés', () => {
    // 15 onglets × 100 + 7 intitulés × 50 + 6 séparateurs × 10 = 1910.
    const r = rangerBarre(GROUPES, 'cockpit', mesures(1910));
    expect(r.plus).toEqual([]);
    expect(r.entete).toBe('intitule');
    expect(visibles(r)).toEqual(CLES);
  });

  it('trait choisi quand les intitulés ne laissent pas tout tenir ; tout tient alors avec le trait', () => {
    // Avec trait : 15 × 100 + 6 × 4 = 1524.
    const r = rangerBarre(GROUPES, 'cockpit', mesures(1600));
    expect(r.entete).toBe('trait');
    expect(r.plus).toEqual([]);
    expect(r.barre.every((g) => g.entete === 'trait')).toBe(true);
  });

  it('place étroite : l’ordre de priorité décide, l’affichage garde l’ordre des familles, rien n’est perdu', () => {
    const m = mesures(720);
    const r = rangerBarre(GROUPES, 'cockpit', m);
    expect(r.entete).toBe('trait');
    // 6 onglets × 100 + 3 traits × 4 + Plus 60 = 672 ; « Fiche projet » ensuite : 700 + 4 × 4 + 60 = 776 > 720.
    expect(visibles(r)).toEqual(['cockpit', 'view:actions', 'view:kanban', 'view:planning', 'tab:meetings', 'tab:documents']);
    expect(r.barre.map((g) => g.key)).toEqual(['synthese', 'travail', 'reunions', 'documents']);
    expect(coutBarre(r, m)).toBeLessThanOrEqual(720);
    // Barre + Plus = groupes reçus, chaque clé une fois ; Plus dans l'ordre des familles.
    expect([...visibles(r), ...ranges(r)].sort()).toEqual([...CLES].sort());
    expect(ranges(r)).toEqual(CLES.filter((k) => !visibles(r).includes(k)));
    expect(r.plus.map((p) => p.familleLabel)).toEqual(['Pilotage', 'Pilotage', 'Pilotage', 'Réunions', 'Documents', 'Projet', 'Projet', 'Projet', 'Suivi']);
  });

  it('l’onglet ouvert est toujours visible, même rangé d’ordinaire et même si rien d’autre ne tient', () => {
    const r = rangerBarre(GROUPES, 'tab:communications', mesures(720));
    expect(visibles(r)).toContain('tab:communications');
    expect(visibles(r)).not.toContain('tab:documents'); // il a poussé le dernier gardé dans « Plus »
    expect(ranges(r)).toContain('tab:documents');
    const etroit = rangerBarre(GROUPES, 'history', mesures(10));
    expect(visibles(etroit)).toEqual(['history']);
    expect(ranges(etroit)).toHaveLength(CLES.length - 1);
  });

  it('s’arrête au premier onglet qui ne tient pas : un onglet moins prioritaire et plus étroit n’est pas repris', () => {
    const m = mesures(720, { onglets: { ...mesures(0).onglets, 'tab:documents': 300 } });
    const r = rangerBarre(GROUPES, 'cockpit', m);
    expect(visibles(r)).toEqual(['cockpit', 'view:actions', 'view:kanban', 'view:planning', 'tab:meetings']);
    // « Fiche projet » (100) tiendrait encore à la place de « Documents », mais vient après lui.
    expect(ranges(r)).toContain('sheet');
  });

  it('intitulé et séparateur comptés dès le premier onglet visible d’une famille ; trait compté entre deux familles', () => {
    const deux = [GROUPES[0]!, { ...GROUPES[1]!, tabs: [GROUPES[1]!.tabs[0]!] }];
    // Intitulés : 100 + 50 (Synthèse) + 100 + 50 + 10 (Travail, séparateur) = 310 : tient tout juste.
    expect(rangerBarre(deux, 'cockpit', mesures(310))).toMatchObject({ entete: 'intitule', plus: [] });
    // Un point de moins : les intitulés ne tiennent plus ; avec le trait, 100 + 4 + 100 = 204 tient.
    const r = rangerBarre(deux, 'cockpit', mesures(309));
    expect(r.entete).toBe('trait');
    expect(r.plus).toEqual([]);
    // 203 : le trait est compté (200 sans lui) ; « Actions » va dans « Plus » (100 + 4 + 100 + 60 > 203).
    const t2 = rangerBarre(deux, 'cockpit', mesures(203));
    expect(visibles(t2)).toEqual(['cockpit']);
    expect(ranges(t2)).toEqual(['view:actions']);
  });

  it('famille sans onglet visible : ni intitulé, ni trait, ni séparateur', () => {
    const r = rangerBarre(GROUPES, 'cockpit', mesures(720));
    for (const g of r.barre) expect(g.tabs.length).toBeGreaterThan(0);
    expect(r.barre.map((g) => g.key)).not.toContain('pilotage');
  });

  it('sans mesure : tous les onglets dans la barre, intitulés, aucun « Plus »', () => {
    const r = sansMesure(GROUPES);
    expect(visibles(r)).toEqual(CLES);
    expect(r.plus).toEqual([]);
    expect(r.entete).toBe('intitule');
  });
});
