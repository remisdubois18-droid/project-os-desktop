/**
 * CAL-i (D-177) et reprise H1 (ORCH, D-180) : le guide dit ce qui compte avec les jours portés par un prêt, sans clé technique.
 * Chapitre 19 (règles d'échéance du Kanban) : un projet emprunté compte avec les jours portés par le prêt. Chapitre 16 (« Jours de travail portés par un prêt ») :
 * la liste cite le planning et les écarts des références ; aucune clé technique (`projectfile.*`) dans la section.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (nom: string) => readFileSync(new URL(`../../docs/guide/${nom}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const guide19 = lire('19-kanban.md').replace(/\s+/g, ' ');
const guide16 = lire('16-partage-de-projet.md');
/** La section « ## Jours de travail portés par un prêt » du guide 16, jusqu'au titre de même rang suivant ; retours à la ligne et retraits réduits à une espace. */
const sectionPret = (() => {
  const debut = guide16.indexOf('## Jours de travail portés par un prêt');
  const fin = guide16.indexOf('\n## ', debut + 1);
  return debut < 0 ? '' : guide16.slice(debut, fin < 0 ? undefined : fin).replace(/\s+/g, ' ');
})();

describe('chapitre 19 : projet emprunté', () => {
  it('dit qu’un projet emprunté compte avec les jours portés par le prêt, et renvoie au chapitre qui l’explique', () => {
    expect(guide19).toContain('Un projet emprunté compte avec les jours de travail portés par le prêt. Voir [Partage de projet](16-partage-de-projet.md).');
  });
});

describe('guide 16 : « Jours de travail portés par un prêt »', () => {
  it('la section existe', () => {
    expect(sectionPret).not.toBe('');
  });
  it('la liste de ce qui compte avec les jours portés cite le planning (en-tête, colonnes et barres) et les écarts des références', () => {
    expect(sectionPret).toContain('la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références comptent avec **ces jours-là et eux seuls**');
  });
  it('copie illisible : le planning et les écarts des références ne prennent jamais les jours de l’emprunteur', () => {
    expect(sectionPret).toContain('le planning n’est ni grisé ni hachuré, les écarts des références restent en jours du calendrier');
  });
  it('aucune clé technique dans la section (ni `projectfile.*`, ni rien entre accents graves)', () => {
    expect(sectionPret).not.toContain('projectfile');
    expect(sectionPret).not.toContain('`');
  });
});
