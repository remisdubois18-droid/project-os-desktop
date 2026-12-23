/**
 * CAL-i (D-177) et reprise H1 (ORCH, D-180) : les guides disent ce qui compte avec les jours portés par un prêt, sans clé technique.
 * Guide 04 (« Limites actuelles » des règles « dans N jours ») : un projet emprunté n'est plus compté avec les jours de l'emprunteur ; il compte avec les jours portés
 * (règles d'échéance, rappels, messages, boutons, échéance et cartes qui se répètent, charge du projet, planning, écarts des références) ; la charge partagée du
 * portefeuille garde les jours de l'espace (Demande I5). Guide 16 (« Jours de travail portés par un prêt ») : la liste cite le planning et les écarts des références ;
 * aucune clé technique (`projectfile.*`) dans la section.
 * L'essai lit les deux guides tels quels ; il échoue si une mention manque ou si l'ancienne formulation revient.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (nom: string) => readFileSync(new URL(`../../docs/guide/${nom}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const guide04 = lire('04-projets-vues.md');
const guide16 = lire('16-partage-de-projet.md');
/** La section « ## Jours de travail portés par un prêt » du guide 16, jusqu'au titre de même rang suivant ; retours à la ligne et retraits réduits à une espace. */
const sectionPret = (() => {
  const debut = guide16.indexOf('## Jours de travail portés par un prêt');
  const fin = guide16.indexOf('\n## ', debut + 1);
  return debut < 0 ? '' : guide16.slice(debut, fin < 0 ? undefined : fin).replace(/\s+/g, ' ');
})();

describe('guide 04 : projet emprunté, après CAL-i et la reprise H1', () => {
  it('ne dit plus qu’un projet emprunté est compté avec les jours de l’équipe qui l’emprunte', () => {
    expect(guide04).not.toContain('un projet emprunté est encore compté avec les jours de l\'équipe qui l\'emprunte');
  });
  it('dit qu’un projet prêté compte avec les jours portés par le prêt, et avec eux seuls, et nomme ce qui compte ainsi', () => {
    expect(guide04).toContain(
      '**Projet emprunté** : un projet que l\'on vous a prêté compte avec les jours de travail portés par le prêt (ceux de l\'équipe qui prête et des personnes nommées dans le projet), et avec eux seuls : aucun jour noté sur votre poste n\'y sert, pas même les vôtres (un prêt fait avant cette mise à jour n\'en porte aucun : voir le chapitre 16). Cela vaut pour les règles d\'échéance, les rappels, les messages, les boutons, l\'échéance qui se répète, l\'échéance des cartes qui se répètent, la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références',
    );
  });
  it('dit que la charge partagée du portefeuille compte un projet emprunté avec les jours portés, la capacité restant celle de l’espace (CAL-l)', () => {
    expect(guide04).toContain('la charge partagée du portefeuille compte un projet emprunté avec les jours portés par le prêt');
    expect(guide04).toContain('la capacité de chaque personne et les jours dits sous chaque nom restent ceux de votre Espace de travail');
  });
  it('garde la phrase de transition de CAL-h', () => {
    expect(guide04).toContain('la charge, le planning et les écarts des références comptent aussi ces jours ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours');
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
