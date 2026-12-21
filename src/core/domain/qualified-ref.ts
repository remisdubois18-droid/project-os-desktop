/**
 * Référence qualifiée d'un élément (RCD-19, audit du 21/12/2026 ; choix du propriétaire du 21/12/2026) : la référence d'un élément
 * (« A-3 ») n'est unique que dans son projet. Dans une vue qui mélange plusieurs projets (Mon travail, Rappels, recherche,
 * portefeuille), elle est précédée du code du projet : « SIRH · A-3 ». Projet sans code : son nom, coupé au-delà de 20 signes.
 * Les espaces autour du point sont insécables : la référence ne se coupe jamais en fin de ligne. Fonction pure, seule règle de
 * mise en forme ; son emploi dans les écrans est confié à un lot suivant (coordination de l'audit).
 */
export const QUALIFIED_REF_SEPARATOR = '\u00a0·\u00a0';
const NAME_MAX = 20;

export function qualifiedRef(project: { code?: string | null; name?: string | null }, ref: string): string {
  const code = project.code?.trim() ?? '';
  const name = project.name?.replace(/\s+/g, ' ').trim() ?? '';
  const prefix = code || (name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name);
  return prefix ? `${prefix}${QUALIFIED_REF_SEPARATOR}${ref}` : ref;
}
