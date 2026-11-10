/**
 * CAL-l, étape 1, partie 1 et phrases de transition (D-183 (1), D-184 QL-1 à QL-4) — les guides disent la cadence « tous les N jours de travail »,
 * la personne dont on compte les jours, la suite qui part de la date précédente, le choix de la façon de compter et son changement, la mise à jour des
 * postes ; les phrases de transition (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, guide 13) sont celles de la fiche, mot pour mot. Les modules d'écran ne sont
 * pas importés : leurs phrases sont lues dans le texte source. L'essai lit les guides tels quels. Apostrophe ’ (U+2019) pour les phrases de l'application.
 * Chaque essai neuf est marqué [rouge attendu] ou [témoin : vert avant et après].
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const RACINE = new URL('../../', import.meta.url);
const lire = (chemin: string) => readFileSync(new URL(chemin, RACINE), 'utf8').replace(/\r\n/g, '\n');
const guide04 = lire('docs/guide/04-projets-vues.md');
const guide13 = lire('docs/guide/13-comptes-equipe.md');
/** Un passage d'un guide, retours à la ligne réduits à une espace. */
const plat = (t: string) => t.replace(/\s+/g, ' ');
/** De l'ancre au titre suivant de même rang (`### `), jamais à longueur fixe (relance 1, R12, mots-guides-5) ; ancre absente : passage vide. */
const section04 = (ancre: string) => {
  const d = guide04.indexOf(ancre);
  if (d < 0) return '';
  const f = guide04.indexOf('\n### ', d + 1);
  return plat(guide04.slice(d, f < 0 ? undefined : f));
};
const echeance04 = section04('section « Échéance qui se répète »');
const cartes04 = section04('Une **carte qui se répète** est une carte faite');

const TEAM_PHRASE =
  'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.';
const ONLY_RECORDED_NOTE =
  'Pour l’instant, seules les règles d’échéance du tableau comptent ces jours, avec les rappels du projet, les rappels du tableau, les messages, les boutons d’échéance et les répétitions « tous les N jours de travail » (pour les cartes et les éléments dont vous êtes le responsable), la charge (dont vous êtes la ressource) et le planning (les barres dont vous êtes le responsable) : les autres alertes ne les utilisent pas, et les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois » restent comptées en jours du calendrier.';
const MISE_A_JOUR =
  'Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter d’une répétition : un poste resté sur une version ancienne refuse les fichiers de projet des postes à jour et ne rejoint pas l’équipe ; déjà membre, il ne voit ni cette répétition ni ce changement ; s’il modifie ou met en pause cette répétition, ou change le réglage de l’échéance qui se répète de la même carte, le point refuse ce réglage quand il porte l’autre façon de compter que celle enregistrée au point ; si un geste suivant a ramené la répétition dans la façon de compter de l’auteur, sa modification est acceptée et réécrit la répétition avec ses valeurs ; une carte qu’il crée à une date de l’ancienne façon de compter est gardée, une échéance qu’il fait avancer compte encore à l’ancienne façon, et s’il décoche puis recoche « Répéter l’échéance », l’échéance compte de nouveau à l’ancienne façon ; un point resté ancien refuse la répétition et le changement : la répétition « tous les N jours de travail » reste sur le poste qui l’a faite jusqu’au prochain réalignement de ce poste ; un changement de la façon de compter refusé par ce point déclenche ce réalignement à la même synchronisation : s’il aboutit, la copie reprend l’état du point, et le changement, la répétition neuve et toute autre écriture refusée de ce poste sont gardés dans le dossier de récupération ; s’il n’aboutit pas, le poste garde le changement refusé jusqu’au prochain réalignement réussi, essayé à chaque synchronisation. Dans les deux cas, un réglage de la même répétition encore à envoyer n’est pas appliqué à la copie réalignée : il reste à envoyer, puis le point le refuse en disant que la façon de compter a été changée sur un autre poste.';
const RESTENT_CALENDRIER =
  'Les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.';

describe('CAL-l 7.1 — guide 04 : échéance qui se répète et cartes qui se répètent', () => {
  it('7.1a échéance qui se répète : « tous les N jours de travail », la personne de la carte suivante, la suite depuis l’échéance précédente [rouge attendu]', () => {
    expect(echeance04).toContain('tous les N jours de travail');
    expect(echeance04).toContain('responsable de la carte suivante');
    expect(echeance04).toContain('N jours de travail après l\'échéance précédente');
    expect(echeance04).toContain('choisissez « tous les N jours, jours de travail, semaines ou mois »');
  });
  it('7.1b cartes qui se répètent : la personne, la suite qui part de la date précédente, la première date gardée [rouge attendu]', () => {
    expect(cartes04).toContain('tous les N jours de travail');
    // QL-1 pour la cadence : responsable de la carte créée, sinon l'équipe, et pour un projet emprunté les jours portés par le prêt.
    expect(cartes04).toMatch(/tous les N jours de travail[^.]*personne responsable de la carte créée[^.]*sinon ceux de l'équipe[^.]*jours portés par le prêt/);
    expect(cartes04).toContain('N jours de travail après la précédente');
    expect(cartes04).toContain('dernière carte faite');
    expect(cartes04).toContain('première date choisie est gardée telle quelle, même un jour non travaillé');
    expect(cartes04).toContain('« tombe un jour non travaillé »');
  });
  it('7.1c le choix de la façon de compter à la création et « Changer la façon de compter » [rouge attendu]', () => {
    for (const passage of [echeance04, cartes04]) {
      expect(passage).toContain('se choisit à la création');
      expect(passage).toContain('Changer la façon de compter');
      expect(passage).toContain('à partir d\'aujourd\'hui');
      // Relance 2, Q7 (essais-6) : « sans date » dans les DEUX passages (le Journal ne note jamais une date).
      expect(passage).toContain('Le Journal note chaque changement, sans date');
    }
    expect(cartes04).toContain('rien de ce qui est fait ne bouge');
    expect(cartes04).toContain('ne sont plus proposées');
    expect(cartes04).toContain('Journal');
    expect(echeance04).toContain('l\'échéance de la carte ne bouge pas');
  });
  it('7.1c bis [relance 2, Q3 et Q6] le refus d’un changement par le point : le réalignement est conditionnel et ses effets sont dits (guides 04 et 13)', () => {
    const c = plat(cartes04);
    expect(c).toContain('Si ce réalignement aboutit');
    expect(c).toContain('S\'il n\'aboutit pas, votre copie garde le changement jusqu\'au prochain réalignement, essayé à chaque synchronisation');
    expect(c).toContain('conflits de valeur encore ouverts sur ce poste sont tranchés en faveur du point');
    expect(c).not.toContain('votre copie reprend l\'état du point, l\'écran le dit');
    const g = plat(guide13);
    expect(g).toContain('reste sur le poste qui l’a faite jusqu’au prochain réalignement de ce poste');
    expect(g).toContain('la répétition neuve et toute autre écriture refusée de ce poste sont gardés dans le dossier de récupération');
    expect(g).not.toContain('reste sur le poste qui l’a faite, et le changement revient');
    // Intégration g30 (textes-essais-5) : le guide 13 ne promet plus sans condition ce que le produit ne fait que si le réalignement aboutit.
    expect(g).not.toContain('déclenche ce réalignement à la même synchronisation : la copie reprend l’état du point');
    expect(g).toContain('s’il n’aboutit pas, le poste garde le changement refusé jusqu’au prochain réalignement réussi, essayé à chaque synchronisation');
    expect(g).toContain('un réglage de la même répétition encore à envoyer n’est pas appliqué à la copie réalignée : il reste à envoyer, puis le point le refuse');
  });
  it('7.1d compte qui ne lit pas les jours de la personne : la carte n’est pas créée, l’écran le dit [rouge attendu]', () => {
    expect(cartes04).toContain('un compte qui lit ces jours la crée');
    expect(cartes04).toMatch(/ne lit pas les jours de la personne[^.]*ne crée pas/);
    // Côté échéance qui se répète (QL-4) : le changement de façon de compter reste permis, l'échéance n'avance pas, le message le dit ; le Journal note sans date.
    expect(echeance04).toMatch(/ne lit pas les jours de la personne de la carte[^.]*l'échéance n'avance pas/);
    expect(echeance04).toContain('Le Journal note chaque changement, sans date');
  });
  it('7.1e mise à jour des postes et du point avant de régler ou de changer [rouge attendu]', () => {
    expect(cartes04).toContain('tous les postes et le point de synchronisation');
  });
  it('7.1f la dernière phrase de l’ancien guide a disparu (R2-3) [rouge attendu]', () => {
    expect(guide04).not.toContain('pour les répétitions déjà créées comme pour les nouvelles');
    expect(guide04).not.toContain('restent comptées en jours du calendrier, pour les répétitions');
  });
});

describe('CAL-l 7.2 — « Limites actuelles » et phrases de transition', () => {
  it('7.2a guide 04 et guide 13 : plus de « en attendant une décision », plus de « ne les comptent pas encore » (R1-4) [rouge attendu]', () => {
    expect(guide04).not.toContain('en attendant une décision');
    expect(guide04).not.toContain('ne les comptent pas encore');
    expect(guide13).not.toContain('en attendant une décision');
    expect(guide13).not.toContain('ne les comptent pas encore');
  });
  it('7.2b guide 04 « Limites actuelles » : les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; le reste en jours du calendrier [rouge attendu]', () => {
    const g = plat(guide04);
    expect(g).toContain(
      '; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier.',
    );
    expect(g).toContain('la charge, le planning et les écarts des références comptent aussi ces jours');
  });
  it('7.2c guide 13 « Limite actuelle » : les répétitions « tous les N jours de travail » comptent, le reste reste en jours du calendrier [rouge attendu]', () => {
    const g = plat(guide13);
    expect(g).toContain('les **répétitions « tous les N jours de travail »**');
    expect(g).toContain(RESTENT_CALENDRIER);
  });
  it('7.2d guide 13 : la phrase de l’équipe, en gras, est TEAM_PHRASE mot pour mot [rouge attendu]', () => {
    expect(guide13).toContain(`**${TEAM_PHRASE}**`);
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

describe('CAL-l 7.3 — guide 13 : mise à jour des postes et du point (R2-7)', () => {
  it('7.3 la phrase « Mettez tous les postes et le point de synchronisation à jour… » est présente, mot pour mot [rouge attendu]', () => {
    expect(plat(guide13)).toContain(MISE_A_JOUR);
  });
});

describe('CAL-l 7.4 — aucune clé technique dans les passages écrits', () => {
  it('7.4 ni accent grave, ni nom de méthode, ni clé dans les passages de la cadence [témoin : vert avant et après]', () => {
    const passages = [echeance04, cartes04, plat(guide13.slice(guide13.indexOf('**Limite actuelle.**'), guide13.indexOf('**Limite actuelle.**') + 4000))];
    for (const p of passages) {
      expect(p).not.toContain('`');
      expect(p).not.toMatch(/automation\.|saveRepeat|setDueRepeat|modeChange|workday\b|beginRun|workcal\./);
    }
  });
});

describe('CAL-l relance 1, R7, R10 — promesses corrigées et balayage de tous les guides', () => {
  const guides = readdirSync(new URL('docs/guide/', RACINE)).filter((f) => f.endsWith('.md'));
  const tous = guides.map((f) => [f, lire(`docs/guide/${f}`)] as const);
  const guide16 = lire('docs/guide/16-partage-de-projet.md');
  it('R7 le refus du point est promis pour l’autre façon de compter seulement ; deux gestes de retard : la modification est acceptée et réécrit la répétition [rouge attendu]', () => {
    expect(plat(guide13)).toContain(MISE_A_JOUR);
    expect(cartes04).toContain('le point refuse ce réglage quand il porte l’autre façon de compter que celle enregistrée au point');
    expect(cartes04).toContain('sa modification est acceptée et réécrit la répétition avec ses valeurs');
    expect(cartes04).not.toContain('Un poste qui n\'a pas reçu le changement et modifie la répétition est refusé au point, avec une phrase qui dit de la rouvrir.');
  });
  it('R10 guide 16 : la puce de l’échéance d’un prêt ne dit plus que la cadence des répétitions reste en jours du calendrier [rouge attendu]', () => {
    expect(plat(guide16)).toContain('Les répétitions « tous les N jours de travail » d’un projet emprunté comptent avec les jours portés par le prêt ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier.');
  });
  it('R10 guide 04 : la liste des réglages de la fenêtre nomme les quatre cadences [rouge attendu]', () => {
    expect(cartes04).toContain('« tous les N jours, jours de travail, semaines ou mois », la **première date**');
    expect(cartes04).toContain('« Tous les N jours, semaines ou mois » compte en jours du calendrier');
  });
  it('R10 balayage de tout docs/guide : aucune phrase devenue fausse ne reste [rouge attendu]', () => {
    const fausses = [
      'La cadence des cartes qui se répètent et celle de l’échéance qui se répète restent en jours du calendrier',
      'seule la cadence des cartes qui se répètent reste en jours du calendrier',
      '« tous les N jours, semaines ou mois », la **première date**',
      'au bas du tableau',
      'un prêt fait avant cette mise à jour ne porte aucun jour',
      'avec une phrase qui dit de la rouvrir.',
      'qui restent alors sur le poste qui les a faits',
    ];
    for (const [f, texte] of tous) for (const fausse of fausses) expect(plat(texte), `${f} : « ${fausse} »`).not.toContain(fausse);
  });
});
