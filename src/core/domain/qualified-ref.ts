/**
 * Référence qualifiée d'un élément (RCD-19, audit du 21/12/2026 ; choix du propriétaire du 21/12/2026) : la référence d'un élément
 * (« A-3 ») n'est unique que dans son projet. Dans une vue qui mélange plusieurs projets (Mon travail, Rappels, recherche,
 * portefeuille), elle est précédée du code du projet : « SIRH · A-3 ». Projet sans code : son nom, coupé au-delà de 20 signes.
 * Les espaces autour du point sont insécables : la référence ne se coupe jamais en fin de ligne. Fonction pure, seule règle de
 * mise en forme. Les lignes qui portent déjà `projectName` portent en plus `projectCode` (`withProjectCode`) ; l'écran écrit la
 * référence par `lineRef`, ou par `codedRef` quand le nom du projet est déjà écrit juste à côté. La référence enregistrée ne change pas.
 */
export const QUALIFIED_REF_SEPARATOR = '\u00a0·\u00a0';
const NAME_MAX = 20;

export function qualifiedRef(project: { code?: string | null; name?: string | null }, ref: string): string {
  const code = project.code?.trim() ?? '';
  const name = project.name?.replace(/\s+/g, ' ').trim() ?? '';
  const prefix = code || (name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name);
  return prefix ? `${prefix}${QUALIFIED_REF_SEPARATOR}${ref}` : ref;
}

/** Saisie « SIRH · A-3 », recopiée d'un écran, ou « SIRH A-3 », tapée au clavier : préfixe du projet et reste ; `null` si ce n'est ni l'une ni l'autre.
 * `loose` : sans le point, « Budget COVID-19 » a la même forme ; à l'appelant de vérifier que l'élément existe. */
export function splitQualified(text: string): { prefix: string; rest: string; loose?: true } | null {
  const m = /^\s*(\S.*?)\s+·\s+(\S.*?)\s*$/s.exec(text);
  if (m) return { prefix: m[1]!, rest: m[2]! };
  const typed = /^\s*(\S.*?)\s+(\p{L}+-\d+)\s*$/su.exec(text);
  return typed ? { prefix: typed[1]!, rest: typed[2]!, loose: true } : null;
}

/** Préfixe écrit devant les références d'un projet (code, sinon nom coupé). */
export function projectPrefix(project: { code?: string | null; name?: string | null }): string {
  return qualifiedRef(project, '').replace(QUALIFIED_REF_SEPARATOR, '');
}

/** Code du projet à joindre à une ligne qui porte déjà `projectName` ; rien sans code (la ligne garde sa forme d'avant). */
export function withProjectCode(project: { code?: string | null | undefined }): { projectCode?: string } {
  const code = project.code?.trim();
  return code ? { projectCode: code } : {};
}

/** Référence d'une ligne qui mélange les projets : code du projet, sinon son nom. */
export function lineRef(line: { projectCode?: string | undefined; projectName: string | null }, ref: string): string {
  return qualifiedRef({ code: line.projectCode ?? null, name: line.projectName }, ref);
}

/** Même référence quand le nom du projet est déjà écrit à côté (« Projet Paie · PAIE · A-3 ») : sans code, le nom n'est pas répété. */
export function codedRef(line: { projectCode?: string | undefined }, ref: string): string {
  return qualifiedRef({ code: line.projectCode ?? null }, ref);
}
