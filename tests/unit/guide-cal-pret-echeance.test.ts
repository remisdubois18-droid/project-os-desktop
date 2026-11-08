/**
 * CAL-j (D-136 Q1, Q4 (a), Q5 (a), D-181) — le guide 16 dit comment l'échéance et le retard d'un prêt se comptent : en jours de travail, avec les jours de l'équipe
 * chez celui qui prête et les jours portés par le prêt chez celui qui le tient ; « en retard » sans nombre avant le premier jour travaillé ; « tombe un jour non
 * travaillé » ; la date n'est jamais déplacée. Trois passages : le bandeau de « Donner un projet », une phrase à part dans « Jours de travail portés par un prêt »,
 * « Limites connues ». Aucune clé technique dans la section, aucune apostrophe droite dans les phrases d'écran citées. L'essai lit le guide tel quel.
 * Rouge attendu avant la rédaction : le guide dit « En retard de 3 jours » sans « de travail ».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const brut = readFileSync(new URL('../../docs/guide/16-partage-de-projet.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** Guide entier, retours à la ligne et retraits réduits à une espace. */
const guide = brut.replace(/\s+/g, ' ');
const section = (titre: string, suite = '\n## '): string => {
  const debut = brut.indexOf(titre);
  const fin = brut.indexOf(suite, debut + 1);
  return debut < 0 ? '' : brut.slice(debut, fin < 0 ? undefined : fin).replace(/\s+/g, ' ');
};
const sectionPret = section('## Jours de travail portés par un prêt');
const limites = section('## Limites connues');

describe('guide 16 : l’échéance d’un prêt en jours de travail (CAL-j)', () => {
  it('le bandeau et la liste citent « En retard de 3 jours de travail (jours de l’équipe) » [rouge attendu : « En retard de 3 jours »]', () => {
    expect(guide).toContain('« En retard de 3 jours de travail (jours de l’équipe) »');
    expect(guide).not.toContain('« En retard de 3 jours »');
  });
  it('dit « En retard » sans nombre tant qu’aucun jour de travail n’est passé depuis la date de fin [rouge attendu]', () => {
    expect(guide).toContain('« En retard » sans nombre tant qu’aucun jour de travail n’est passé depuis la date de fin');
  });
  it('dit « tombe un jour non travaillé » et que la date n’est jamais déplacée [rouge attendu]', () => {
    expect(guide).toContain('« tombe un jour non travaillé »');
    expect(guide).toContain('la date n’est jamais déplacée');
  });
  it('la section « Jours de travail portés par un prêt » cite l’échéance du prêt dans une phrase à part, sans toucher les phrases gardées [rouge attendu]', () => {
    expect(sectionPret).toContain('L’échéance d’un prêt et son retard se comptent aussi en jours de travail : avec les jours de l’équipe de son poste chez celui qui prête, avec les jours portés par le prêt chez celui qui le tient, et jamais avec les jours d’une personne.');
    // Phrases gardées par `guide-cal-pret-jours.test.ts`.
    expect(sectionPret).toContain('la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références comptent avec **ces jours-là et eux seuls**');
    expect(sectionPret).toContain('le planning n’est ni grisé ni hachuré, les écarts des références restent en jours du calendrier');
  });
  it('la copie illisible garde l’échéance du prêt en jours du calendrier, avec la phrase [rouge attendu]', () => {
    // D-182 : seul le retard se compte en jours du calendrier, et la ligne le dit ; « tombe un jour non travaillé » n’y est pas dit.
    expect(sectionPret).toContain('le retard d’un prêt se compte alors en jours du calendrier, et la ligne le dit (« En retard de 4 jours (jours du calendrier) ») ; « tombe un jour non travaillé » n’y est pas dit');
    expect(sectionPret).not.toContain('l’échéance du prêt reste en jours du calendrier, et la ligne le dit');
  });
  it('« Limites connues » : deux nombres possibles (instantané), prêt d’avant la mise à jour compté avec l’équipe de l’emprunteur [rouge attendu]', () => {
    expect(limites).toContain('Échéance d’un prêt (CAL-j).');
    expect(limites).toContain('les deux postes peuvent dire deux nombres différents');
    expect(limites).toContain('avec les jours de l’équipe du poste de l’emprunteur');
  });
  it('aucune clé technique dans la section (ni `projectfile.*`, ni rien entre accents graves)', () => {
    expect(sectionPret).not.toContain('projectfile');
    expect(sectionPret).not.toContain('`');
  });
  it('aucune apostrophe droite dans les phrases d’écran citées (« … » portant un mot d’échéance) [témoin : vert avant et après]', () => {
    const cites = [...guide.matchAll(/« ([^»]+) »/g)].map((m) => m[1]!).filter((t) => /En retard|À rendre|non travaillé|jours de l.équipe|jours du projet|jours de départ/.test(t));
    expect(cites.length).toBeGreaterThan(0);
    for (const phrase of cites) expect(phrase, phrase).not.toContain("'");
  });
});
