/**
 * CAL-l (D-183 (1), D-184 QL-1 à QL-4) — le guide dit la cadence « tous les N jours de travail » : la personne dont on compte les jours, la suite qui part de
 * la date précédente, le changement de façon de compter, et ce qui reste en jours du calendrier. Chapitre 19 (Kanban), chapitre 13 (jours de travail),
 * chapitre 16 (projet emprunté). Les phrases de l'écran (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`) sont lues dans le texte source des modules d'écran.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const RACINE = new URL('../../', import.meta.url);
const lire = (chemin: string) => readFileSync(new URL(chemin, RACINE), 'utf8').replace(/\r\n/g, '\n');
const guide13 = lire('docs/guide/13-jours-de-travail.md');
const guide19 = lire('docs/guide/19-kanban.md');
/** Un passage d'un guide, retours à la ligne réduits à une espace. */
const plat = (t: string) => t.replace(/\s+/g, ' ');
/** Une section du guide, de son titre au titre suivant de même rang ; titre absent : passage vide. */
const section = (guide: string, titre: string) => {
  const d = guide.indexOf(`\n${titre}\n`);
  if (d < 0) return '';
  const f = guide.indexOf('\n## ', d + 1);
  return plat(guide.slice(d, f < 0 ? undefined : f));
};
const echeance = section(guide19, '## Échéance qui se répète');
const cartes = section(guide19, '## Cartes qui se répètent');
const comptent = section(guide13, '## Où ces jours comptent');

const TEAM_PHRASE =
  'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.';
const ONLY_RECORDED_NOTE =
  'Pour l’instant, seules les règles d’échéance du tableau comptent ces jours, avec les rappels du projet, les rappels du tableau, les messages, les boutons d’échéance et les répétitions « tous les N jours de travail » (pour les cartes et les éléments dont vous êtes le responsable), la charge (dont vous êtes la ressource) et le planning (les barres dont vous êtes le responsable) : les autres alertes ne les utilisent pas, et les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois » restent comptées en jours du calendrier.';

describe('CAL-l 7.1 — chapitre 19 : échéance qui se répète et cartes qui se répètent', () => {
  it('échéance qui se répète : la cadence en jours de travail, la personne comptée, le départ depuis l’ancienne échéance', () => {
    expect(echeance).toContain('| **jours de travail** | Les jours non travaillés ne comptent pas |');
    expect(echeance).toContain('Les jours de travail sont ceux de la personne responsable de la carte, sinon ceux de l’équipe.');
    expect(echeance).toContain('Le calcul part de l’ancienne échéance');
  });
  it('cartes qui se répètent : les cinq cadences, la suite depuis la dernière carte, la première date gardée', () => {
    expect(cartes).toContain('un nombre, puis jours, jours de travail, semaines, mois ou ans');
    expect(cartes).toContain('En jours de travail, chaque date se compte depuis la dernière carte créée.');
    expect(cartes).toContain('La première date est gardée, même si c’est un jour non travaillé.');
    expect(cartes).toContain('Une absence saisie après coup ne déplace aucune carte déjà créée.');
  });
  it('« Changer la façon de compter… » est dit aux deux endroits, avec ce qui ne bouge pas', () => {
    for (const passage of [echeance, cartes]) expect(passage).toContain('Changer la façon de compter…');
    expect(echeance).toContain('L’échéance de la carte ne bouge pas : seule la suivante est comptée autrement.');
    expect(cartes).toContain('les anciennes dates qui ne seront plus proposées');
  });
  it('jours de la personne illisibles : la carte n’est pas créée, l’écran le dit', () => {
    expect(cartes).toContain('Si les jours de travail de la personne ne peuvent pas être lus, la carte n’est pas créée. Le bandeau le dit.');
  });
});

describe('CAL-l 7.2 — ce qui compte les jours de travail, et ce qui reste en jours du calendrier', () => {
  it('chapitre 13 : les répétitions « tous les N jours de travail » comptent ces jours, les autres comptent tous les jours du calendrier', () => {
    expect(comptent).toContain('qui se répètent « tous les N jours de travail »');
    expect(comptent).toContain('Les autres répétitions comptent tous les jours du calendrier : « tous les N jours », « toutes les N semaines »');
  });
  it('7.2e TEAM_PHRASE (écran de l’équipe) est la phrase de la fiche, mot pour mot ; son commentaire est d’accord [rouge attendu]', () => {
    const t = lire('src/renderer/features/workdays/workdays-messages.ts');
    expect(t).toContain(`'${TEAM_PHRASE}'`);
    expect(t).not.toContain('en attendant une décision');
    // Le commentaire de TEAM_PHRASE : à jour (transition close), plus de trace de la Demande F2 ouverte.
    expect(t).toContain('La transition est close.');
    expect(t).not.toContain('Demande F2 ouverte');
    expect(t).not.toContain("la transition n'est pas close");
  });
  it('7.2f ONLY_RECORDED_NOTE (écran des jours d’une personne) est la phrase de la fiche, mot pour mot [rouge attendu]', () => {
    const t = lire('src/renderer/features/workdays/people-workdays-messages.ts');
    expect(t).toContain(`'${ONLY_RECORDED_NOTE}'`);
    expect(t).not.toContain('en attendant une décision');
  });
  it('7.2g le commentaire de tête de WorkDaysPage ne dit plus « en attendant une décision » [rouge attendu]', () => {
    const entete = lire('src/renderer/features/workdays/WorkDaysPage.tsx').split('\n').slice(0, 8).join('\n');
    expect(entete).not.toContain('en attendant une décision');
    expect(entete).toContain('« tous les N jours de travail »');
    expect(entete).toContain('la transition est close');
  });
});

// CAL-l 7.3 (phrase « Mettez tous les postes et le point de synchronisation à jour… ») : retiré avec la synchronisation (D-313).

describe('CAL-l 7.4 — aucune clé technique dans les passages écrits', () => {
  it('ni accent grave, ni nom de méthode, ni clé dans les passages de la cadence', () => {
    for (const p of [echeance, cartes, comptent]) {
      expect(p).not.toBe('');
      expect(p).not.toContain('`');
      expect(p).not.toMatch(/automation\.|saveRepeat|setDueRepeat|modeChange|workday\b|beginRun|workcal\./);
    }
  });
});

describe('CAL-l relance 1, R7, R10 — promesses corrigées et balayage de tous les guides', () => {
  const guides = readdirSync(new URL('docs/guide/', RACINE)).filter((f) => f.endsWith('.md'));
  const tous = guides.map((f) => [f, lire(`docs/guide/${f}`)] as const);
  const guide16 = lire('docs/guide/16-partage-de-projet.md');
  it('R10 chapitre 16 : dans un projet emprunté, seules les répétitions « tous les N jours de travail » suivent les jours du prêt', () => {
    expect(plat(guide16)).toContain('les répétitions « tous les N jours de travail » suivent aussi ces jours.');
    expect(plat(guide16)).toContain('Les répétitions en jours, en semaines ou en mois restent en jours du calendrier.');
  });
  it('R10 balayage de tout docs/guide : aucune phrase devenue fausse ne reste', () => {
    const fausses = [
      'La cadence des cartes qui se répètent et celle de l’échéance qui se répète restent en jours du calendrier',
      'seule la cadence des cartes qui se répètent reste en jours du calendrier',
      'en attendant une décision',
      'ne les comptent pas encore',
      'au bas du tableau',
      'un prêt fait avant cette mise à jour ne porte aucun jour',
      'avec une phrase qui dit de la rouvrir.',
      'qui restent alors sur le poste qui les a faits',
    ];
    for (const [f, texte] of tous) for (const fausse of fausses) expect(plat(texte), `${f} : « ${fausse} »`).not.toContain(fausse);
  });
});
