/**
 * Modèle de document d'un projet passé à une copie de sa méthode (SM-19, STU-5 b, ARB-E-06). Logique pure : le serveur lit la
 * filiation (`derived_from_key`) et la passe ici ; aucun module serveur, aucun écran.
 */

/** Un modèle sert le projet par sa propre méthode, ou, hérité, par une méthode d'origine du projet. */
export type Serving = { kind: 'own' } | { kind: 'inherited'; originKey: string };

/** SM-19 : non implémenté (essais rouges). */
export function templateServes(_input: { templateMethodKey: string; projectMethodKey: string; ancestors: readonly string[] }): Serving | null {
  throw new Error('SM-19 : non implémenté');
}

/** SM-19 : non implémenté (essais rouges). */
export function originSentence(_name: string | null): string {
  throw new Error('SM-19 : non implémenté');
}

/** Ce que les écrans lisent d'un modèle de la liste (structurel : aucun import de contrat d'API). */
export interface TemplateChoice {
  id: string;
  name: string;
  methodKey: string | null;
  typeKey: string | null;
  publishedVersion: number | null;
  archived: boolean;
  deliverables?: readonly string[] | undefined;
  inheritedFrom?: { key: string; name: string } | undefined;
}

/** SM-19 : non implémenté (essais rouges). Modèles publiés, non archivés, de cette méthode et de cette sorte : le choix d'un document attendu. */
export function templateChoices(_templates: readonly TemplateChoice[], _of: { methodKey: string; typeKey: string }): TemplateChoice[] {
  throw new Error('SM-19 : non implémenté');
}

/** SM-19 : non implémenté (essais rouges). Modèle rattaché à ce document attendu, s'il y en a un. */
export function linkedTemplate(_templates: readonly TemplateChoice[], _deliverableId: string): TemplateChoice | undefined {
  throw new Error('SM-19 : non implémenté');
}

/** SM-19 : non implémenté (essais rouges). Phrase d'origine d'un modèle hérité, `null` pour un modèle de la méthode du projet. */
export function originLine(_template: Pick<TemplateChoice, 'inheritedFrom'>): string | null {
  throw new Error('SM-19 : non implémenté');
}
