/**
 * Noms relevés dans le résumé d'un événement du Journal, pour l'anonymisation avant envoi (D-1201).
 *
 * La phrase « … reprise par <qui> (avant : <avant>) » est lue par deux repères plutôt que par une expression à deux
 * groupes gloutons : le relevé est le même, et il reste rapide quelle que soit la longueur du résumé (un Journal
 * volumineux ne ralentit pas l'export anonymisé).
 */
import { describe, expect, it } from 'vitest';
import { eventPersonNames } from '../../src/backend/modules/backup/anonymize-columns';

const resumed = (summary: string) => eventPersonNames({ action: 'resources.taken_over', changes: [], data: { summary } });

describe('noms dans le résumé d’un événement « ressource reprise »', () => {
  it('relève le nouveau et l’ancien responsable', () => {
    const names = resumed('La ressource « Salle A » reprise par Alice Martin (avant : Bob Durand)');
    expect(names).toContain('Alice Martin');
    expect(names).toContain('Bob Durand');
  });

  it('relève du premier « reprise par » jusqu’au dernier « (avant : » (relevé glouton d’avant conservé)', () => {
    const names = resumed('Tâche reprise par A (avant : préparée) puis reprise par Claire (avant : Marc)');
    // Comme l'expression d'avant : le nom va du premier « reprise par » au dernier « (avant : », l'ancien jusqu'à la parenthèse finale.
    expect(names).toContain('A (avant : préparée) puis reprise par Claire');
    expect(names).toContain('Marc');
  });

  it('dernier « (avant : » vide : recule sur le précédent, comme le retour arrière de l’expression gloutonne', () => {
    // « (avant : ) » final collé à la parenthèse : l'ancien y était vide, donc l'ancienne expression reculait sur le
    // « (avant : B) » précédent. Le relevé rend exactement le même couple que l'expression d'avant.
    const names = resumed('Affectation de la ressource reprise par A (avant : B) (avant : )');
    expect(names).toContain('A');
    expect(names).toContain('B) (avant : ');
  });

  it('ne relève aucun nom si la phrase est incomplète', () => {
    // Nom vide, ancien vide, ou pas de parenthèse finale : rien n'est pris dans la phrase.
    expect(resumed('Ressource « X » reprise par  (avant : Bob Durand)')).not.toContain('Bob Durand');
    expect(resumed('Ressource « X » reprise par Alice Martin (avant : )')).not.toContain('Alice Martin');
    const sansFin = resumed('Ressource « X » reprise par Alice Martin (avant : Bob Durand) et la suite');
    expect(sansFin).not.toContain('Alice Martin');
    expect(sansFin).not.toContain('Bob Durand');
  });

  it('reste rapide sur un résumé très long (aucun ralentissement selon la longueur)', () => {
    // Finit par « ) » pour emprunter vraiment le chemin de relevé (pas le court-circuit sur l'absence de parenthèse finale).
    const summary = 'Ressource reprise par ' + 'a '.repeat(60_000) + '(avant : b '.repeat(60_000) + 'fin)';
    const start = performance.now();
    resumed(summary);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
