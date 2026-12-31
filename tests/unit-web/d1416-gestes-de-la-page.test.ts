/** D-1416 : « Rechercher ou demander » propose les gestes de la page ouverte ; le bouton lui-même se vérifie dans l'application. */
import { describe, expect, it } from 'vitest';
import { ACT_ZONES, findPageActs, PAGE_ACT_WHERE } from '../../src/renderer/features/search/page-acts';

const NAMES = ['Nouvelle tâche', 'Exporter…', 'Affichage…', 'Couleurs', 'Conditions…', 'Importer', 'Tout montrer', '+ Risque'];
const find = (q: string, names: readonly string[] = NAMES) => findPageActs(q, names, { kind: 'projects' }).map((g) => g.label);

describe('D-1416 : gestes de la page', () => {
  it.each([
    ['exporter', 'Exporter…'],
    ['imprimer', 'Exporter…'],
    ['excel', 'Exporter…'],
    ['filtrer', 'Conditions…'],
    ['trier', 'Affichage…'],
    ['colonnes', 'Affichage…'],
    ['ajouter', 'Nouvelle tâche'],
    ['ajouter', '+ Risque'],
    ['risque', '+ Risque'],
  ])('« %s » propose « %s »', (words, name) => expect(find(words)).toContain(name));

  it('le nom passe avant les mots voisins, trois lignes au plus', () => {
    expect(find('exporter', ['Imprimer', 'Exporter…'])[0]).toBe('Exporter…');
    expect(find('ajouter', ['Ajouter un jalon', 'Ajouter une étape', 'Nouvelle tâche', 'Nouveau sprint'])).toHaveLength(3);
  });

  it('rien pour une demande vide, une seule lettre ou un geste que la page n’a pas', () => {
    for (const q of ['', ' ', 'e']) expect(find(q)).toEqual([]);
    expect(find('exporter', ['Nouvelle tâche'])).toEqual([]);
  });

  it('dit où est le geste, et lit les barres d’outils des modèles d’écran', () => {
    expect(findPageActs('exporter', NAMES, { kind: 'projects' })[0]).toMatchObject({ where: PAGE_ACT_WHERE, action: { kind: 'page', name: 'Exporter…' } });
    for (const zone of ['.page-actions', '.page-export', '-toolbar', '-filters']) expect(ACT_ZONES).toContain(zone);
  });
});
