/** Textes du champ « Nouveau tableau » de la page Projets (TL1, UC-05 en partie). Un tableau est un projet « Tableau libre » (D-64 (2)). */
export const NEW_BOARD = 'Nouveau tableau';
export const NEW_BOARD_FIELD = 'Nom du tableau';
export const NEW_BOARD_SUBMIT = 'Créer le tableau';
export const NEW_BOARD_CANCEL = 'Annuler';
export const NEW_BOARD_HELP = 'Un tableau est un projet « Tableau libre » : des cartes rangées dans des colonnes que vous créez.';
export const NAME_REQUIRED = 'Donnez un nom au tableau.';
/** Même limite que la création d'un projet. */
export const NAME_MAX = 200;
export const NAME_TOO_LONG = `Ce nom est trop long : ${NAME_MAX} signes au plus.`;

/** Espaces autour retirés ; un nom trop long est refusé, jamais raccourci. */
export function validateBoardName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw.trim();
  if (name === '') return { ok: false, message: NAME_REQUIRED };
  if (name.length > NAME_MAX) return { ok: false, message: NAME_TOO_LONG };
  return { ok: true, name };
}
