/**
 * Textes des écrans des sondages (chantier SONDAGES, D-258). Les limites de l'anonymat sont dites à l'écran, sans détour, à la
 * création d'un sondage anonyme et en tête de l'urne (« Limites à dire » de la fiche ; question 7 au propriétaire).
 */

/** Ce que l'anonymat garantit. */
export const ANONYMITY_GUARANTEES: readonly string[] = [
  'Aucun nom, aucune heure et aucun ordre d’arrivée ne sont enregistrés avec une réponse.',
  'Les réponses d’une même personne ne sont pas reliées entre elles : un commentaire ne peut pas être rapproché d’une note.',
  'Les bulletins restent sur ce poste : ils ne partent ni vers l’équipe, ni dans le fichier du projet, ni dans l’historique.',
  'La synthèse n’apparaît qu’après la clôture, et seulement à partir du seuil de réponses ; les bulletins sont alors supprimés.',
  'Un sondage anonyme clos ne se rouvre pas.',
];

/** Ce que l'anonymat ne garantit pas. */
export const ANONYMITY_LIMITS: readonly string[] = [
  'L’organisateur présent à l’urne voit qui passe, et voit le compteur monter.',
  'L’organisateur peut ajouter des bulletins par la recopie.',
  'L’organisateur a pu lire les bulletins papier qu’il recopie.',
  'Si tout le monde répond la même chose, chacun sait ce que chacun a répondu.',
  'Un commentaire peut révéler son auteur (un nom, un style, un fait connu).',
  'Tant que le sondage est ouvert, une sauvegarde complète de l’espace contient les bulletins, sans nom ni date, et les garde après la clôture ; une personne qui lit directement le fichier de la base, ou qui compare deux sauvegardes faites entre deux bulletins, peut retrouver une réponse.',
  'En équipe : si ce poste est perdu avant la clôture, ses bulletins sont perdus ; restauré depuis une sauvegarde, il perd les bulletins déposés après elle.',
  'En équipe : si deux postes ouvrent le même sondage en même temps, un seul devient le poste de l’urne ; les bulletins déposés sur l’autre ne sont pas comptés, et cet autre poste le dit.',
];

export const ANONYMITY_TITLE = 'Sondage anonyme : ce qui est garanti, et ce qui ne l’est pas';
export const ANONYMITY_GUARANTEES_TITLE = 'Ce que l’anonymat garantit';
export const ANONYMITY_LIMITS_TITLE = 'Ce que l’anonymat ne garantit pas';

/** Version courte, en tête de l'urne, pour la personne qui répond. */
export const URN_NOTICE =
  'Votre réponse est anonyme : ni votre nom, ni l’heure, ni l’ordre des réponses ne sont enregistrés, et vos réponses ne sont pas reliées entre elles. ' +
  'Attention : la personne qui tient l’urne voit qui répond ; un commentaire peut révéler son auteur ; si tout le monde répond la même chose, la réponse de chacun est connue.';

export const URN_RECORDED = 'Réponse enregistrée. Merci. La page est vide pour la personne suivante.';
/** Bulletin refusé parce que le sondage a été retiré ou un droit changé pendant l'urne : phrase neutre, qui n'en dit pas la raison. */
export const URN_REFUSED = 'Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne.';
export const URN_CODE_HINT = 'Ce code ferme l’urne. Il n’est gardé nulle part : notez-le. Sans lui, l’urne ne se ferme qu’en arrêtant l’application.';
export const URN_CODE_WRONG = 'Ce n’est pas le code de l’urne.';
/** Délai après un code faux : aucun code n'est accepté avant. */
export const urnRetryNotice = (seconds: number) => `Nouvel essai possible dans ${Math.max(1, seconds)} s.`;
export const URN_WINDOW_CLOSE = 'L’urne est ouverte : fermez-la avec son code avant de fermer l’application.';
export const URN_ELSEWHERE_NOTE = 'Les bulletins de ce sondage sont tenus sur le poste qui l’a ouvert : l’urne, la recopie et la clôture se font sur ce poste-là.';
export const OTHER_STATION_NOTE = 'Répondre depuis un autre poste : par fichier de réponse (sondage nominatif).';
export const VOTE_NOT_DECISION = 'Un résultat de sondage est une information. Une décision reste à saisir par une personne, dans le registre des décisions.';
export const COPY_BALLOT_NOTE = 'Recopiez un bulletin reçu sur papier ou à l’oral. Aucun nom n’est demandé ni enregistré.';
export const NAMED_ENTRY_NOTE = 'Saisissez la réponse d’une personne, sous son nom. Une réponse est posée en entier : elle remplace, elle ne complète pas.';
export const DUPLICATE_TITLE = 'Une réponse existe déjà sous ce nom';
export const DUPLICATE_MESSAGE = 'Une réponse est déjà enregistrée sous ce nom. Voulez-vous la remplacer par celle-ci, ou garder les deux (deux personnes portent ce nom) ? Fermer cette fenêtre annule l’envoi : rien n’est enregistré.';
export const THRESHOLD_HINT = 'Nombre de réponses à partir duquel la synthèse est montrée, pour le sondage et pour chaque question. Jamais moins de 5.';
export const NO_WRITE_NOTE = 'Vous pouvez lire les sondages et leur synthèse ; créer, ouvrir, saisir et clore demandent le droit de modifier le projet.';
export const SEND_CANCELLED = 'Envoi annulé : rien n’a été enregistré.';
const ballots = (n: number) => `${n} bulletin${n > 1 ? 's' : ''}`;
/** Bulletins tenus sur ce poste et non comptés (`Survey.uncounted`) : dit tant qu'ils existent, et après leur suppression. */
export const uncountedOpenNote = (n: number) =>
  `Ce poste tient ${ballots(n)} de ce sondage, mais le sondage désigne un autre poste comme poste de l’urne (deux postes l’ont ouvert en même temps, ou ce poste a été réinscrit). ` +
  `Ces bulletins ne peuvent pas être comptés ; ils seront supprimés quand le poste de l’urne clora le sondage. Faites répondre de nouveau ces personnes sur le poste de l’urne.`;
export const uncountedClosedNote = (n: number) =>
  `${ballots(n)} déposé${n > 1 ? 's' : ''} sur ce poste n’${n > 1 ? 'ont' : 'a'} pas été compté${n > 1 ? 's' : ''} : le sondage a été clos depuis un autre poste, qui était le poste de l’urne. ` +
  `Ces bulletins ont été supprimés de ce poste à la clôture ; la synthèse ne les contient pas.`;
export const uncountedDraftNote = (n: number) =>
  `Ce poste tient encore ${ballots(n)} d’une ouverture de ce sondage qui n’a pas été retenue (l’équipe a gardé une autre version du sondage, ou un autre poste l’a ouvert le premier). Ils ne peuvent pas être comptés : ouvrir de nouveau le sondage les supprime.`;
/**
 * Clôture faite sur ce poste alors qu'un autre était le poste de l'urne, puis défaite à la synchronisation (`Survey.closingUndone`).
 * `n` : bulletins que la synthèse locale comptait, `null` si elle ne disait aucun nombre (clôture sous le seuil). `state` : état
 * du sondage aujourd'hui — `draft` quand l'équipe avait gardé une autre version, encore en brouillon (relance 3).
 */
const lostByClosing = (n: number | null) => {
  const lost = n === null ? 'Les bulletins déposés sur ce poste (moins que le seuil) ont été supprimés' : n > 1 ? `Les ${ballots(n)} déposés sur ce poste ont été supprimés` : 'Le bulletin déposé sur ce poste a été supprimé';
  return { lost, notCounted: `par cette clôture et ne ${n === 1 ? 'sera pas compté' : 'seront pas comptés'}` };
};
export const closingUndoneNote = (n: number | null, state: 'draft' | 'open' | 'closed') => {
  const { lost, notCounted } = lostByClosing(n);
  if (state === 'draft') {
    return (
      'Ce poste avait ouvert puis clos ce sondage de son côté, sur une version que l’équipe n’a pas gardée. ' +
      'À la synchronisation, cette clôture a été annulée et sa synthèse effacée : le sondage est revenu au brouillon de l’équipe. ' +
      `${lost} ${notCounted}.`
    );
  }
  return (
    'Ce poste avait clos ce sondage de son côté, mais un autre poste en est le poste de l’urne (deux postes l’avaient ouvert en même temps). ' +
    (state === 'closed'
      ? `À la synchronisation, cette clôture a été annulée et sa synthèse effacée. La synthèse affichée est celle du poste de l’urne : elle ne contient pas les ${n === null ? 'bulletins déposés sur ce poste (moins que le seuil)' : `${ballots(n)} déposé${n > 1 ? 's' : ''} sur ce poste`}.`
      : 'À la synchronisation, cette clôture a été annulée et sa synthèse effacée : seule la synthèse du poste de l’urne vaudra. ' + `${lost} ${notCounted} : faites répondre de nouveau ces personnes sur le poste de l’urne.`)
  );
};
/**
 * Relance 4 — l'équipe a passé le sondage en **nominatif** alors que ce poste avait ouvert l'ancienne version anonyme et tient
 * des bulletins : dits dans les trois états. Ils restent ici jusqu'à la clôture nominative (ou le retrait), qui les supprime.
 *
 * Relance 5 — `raw` (`Survey.uncountedRaw`) : des bulletins bruts sont-ils encore sur ce poste ? Le nombre, lui, est gardé après
 * leur suppression. Sondage clos puis **rouvert** : il n'y a plus rien de brut ici ; la phrase ne dit alors ni « ce poste tient »
 * ni « jusqu'à la clôture », mais ce qui est vrai — ils ont déjà été supprimés.
 */
export const uncountedNamedNote = (n: number, state: 'draft' | 'open' | 'closed', raw: boolean) =>
  state === 'closed' || !raw
    ? `${ballots(n).replace(/(bulletins?)/, n > 1 ? '$1 anonymes' : '$1 anonyme')} déposé${n > 1 ? 's' : ''} sur ce poste n’${n > 1 ? 'ont' : 'a'} pas été compté${n > 1 ? 's' : ''} : ce poste avait ouvert ce sondage en anonyme de son côté, et l’équipe a gardé une version nominative. ` +
      (state === 'closed'
        ? 'Ces bulletins ont été supprimés de ce poste à la clôture ; la synthèse ne les contient pas.'
        : 'Ces bulletins ont été supprimés de ce poste à une clôture précédente du sondage : il n’en reste que le nombre. La synthèse ne les contient pas.')
    : `Ce poste tient ${ballots(n)} déposé${n > 1 ? 's' : ''} quand il avait ouvert ce sondage en anonyme, de son côté. L’équipe a gardé une version nominative : ces bulletins ne peuvent pas être comptés. ` +
      'Ils restent sur ce poste, sans nom ni date, jusqu’à la clôture du sondage ou son retrait, qui les supprime. Faites répondre de nouveau ces personnes, sous leur nom.';
/** Clôture anonyme faite ici puis défaite, sur un sondage que l'équipe a passé en nominatif. */
export const closingUndoneNamedNote = (n: number | null) => {
  const { lost, notCounted } = lostByClosing(n);
  return (
    'Ce poste avait ouvert puis clos ce sondage en anonyme, de son côté, sur une version que l’équipe n’a pas gardée : l’équipe en a fait un sondage nominatif. ' +
    'À la synchronisation, cette clôture a été annulée et sa synthèse effacée. ' +
    `${lost} ${notCounted} : faites répondre de nouveau ces personnes, sous leur nom.`
  );
};
/** Dit avant une clôture nominative ou un retrait faits sur un poste qui tient encore des bulletins anonymes non comptés. */
export const heldBallotsRemovedNote = (n: number) => (n > 1 ? `Les ${ballots(n)} anonymes tenus sur ce poste seront supprimés sans être comptés.` : 'Le bulletin anonyme tenu sur ce poste sera supprimé sans être compté.');
/** Sondage nominatif, poste inscrit à un point : une écriture refusée par le point reste sur le poste qui l'a faite. */
export const TEAM_REFUSED_ANSWER_NOTE =
  'En équipe : une réponse saisie sur ce poste et refusée par le point de synchronisation reste sur ce poste seulement. La liste et la synthèse de ce poste peuvent alors différer de celles des autres postes ; le compte rendu de la synchronisation signale l’opération refusée. Saisissez-la de nouveau après la synchronisation.';
/** Sondage anonyme ouvert, sur le poste de l'urne (réponse du propriétaire du 2026-11-19, D-260 : « Garder et prévenir »). */
export const BACKUP_OPEN_NOTE =
  'Tant que ce sondage est ouvert, une sauvegarde complète de l’espace faite sur ce poste contient ses bulletins, sans nom ni date ; elle les garde même après la clôture. L’export des données de l’espace ne les contient pas.';
/** Retrait d'un sondage anonyme ouvert (D-326) : ses bulletins le suivent en corbeille, effacés seulement par la suppression définitive. */
export const REMOVE_OPEN_ANONYMOUS = 'Les bulletins déjà déposés le suivent dans la corbeille ; ils ne sont effacés qu’à sa suppression définitive.';
