/**
 * Modèle de document d'un projet passé à une copie de sa méthode (SM-19, STU-5 b, ARB-E-06). Logique pure : le serveur lit la
 * filiation (`derived_from_key`) et la passe ici ; aucun module serveur, aucun écran.
 */

/** Un modèle sert le projet par sa propre méthode, ou, hérité, par une méthode d'origine du projet. */
export type Serving = { kind: 'own' } | { kind: 'inherited'; originKey: string };

/**
 * Un modèle associé à la méthode K sert la méthode du projet, et tout projet dont la méthode descend de K par `derived_from_key`
 * (`ancestors` : parent direct puis ancêtres). Jamais dans l'autre sens : une copie fille ne sert pas son parent. Sans filiation :
 * `null`, c'est-à-dire le refus d'avant.
 */
export function templateServes(input: { templateMethodKey: string; projectMethodKey: string; ancestors: readonly string[] }): Serving | null {
  const { templateMethodKey: key } = input;
  if (!key) return null;
  if (key === input.projectMethodKey) return { kind: 'own' };
  return input.ancestors.includes(key) ? { kind: 'inherited', originKey: key } : null;
}

/** « Modèle de la méthode d’origine « ‹nom› » » ; sans nom connu, la phrase sans nom (jamais une clé). */
export function originSentence(name: string | null): string {
  return name ? `Modèle de la méthode d’origine « ${name} »` : 'Modèle de la méthode d’origine';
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
  inheritedFrom?: { key: string; name: string | null } | undefined;
}

/** Modèles publiés, non archivés, de cette méthode et de cette sorte : le choix d'un document attendu. */
export function templateChoices(templates: readonly TemplateChoice[], of: { methodKey: string; typeKey: string }): TemplateChoice[] {
  return templates.filter((t) => !t.archived && t.publishedVersion !== null && t.methodKey === of.methodKey && t.typeKey === of.typeKey);
}

/** Modèle rattaché à ce document attendu, s'il y en a un. */
export function linkedTemplate(templates: readonly TemplateChoice[], deliverableId: string): TemplateChoice | undefined {
  return templates.find((t) => t.deliverables?.includes(deliverableId));
}

/** Phrase d'origine d'un modèle hérité ; `null` pour un modèle de la méthode du projet. */
export function originLine(template: Pick<TemplateChoice, 'inheritedFrom'>): string | null {
  return template.inheritedFrom ? originSentence(template.inheritedFrom.name) : null;
}

/**
 * Projets que sert un modèle de cette méthode, d'après la filiation lue dans la liste des méthodes (D-672) : même règle que le service,
 * pour ne proposer à l'aperçu que des projets qu'il accepte.
 */
export function servedProjects<P extends { methodKey: string }>(templateMethodKey: string, projects: readonly P[], methods: readonly { key: string; derivedFromKey?: string | undefined }[]): P[] {
  const parent = new Map<string, string>();
  for (const m of methods) if (m.derivedFromKey) parent.set(m.key, m.derivedFromKey);
  const ancestorsOf = (key: string): string[] => {
    const out: string[] = [];
    for (let current = parent.get(key); current && current !== key && !out.includes(current); current = parent.get(current)) out.push(current);
    return out;
  };
  return projects.filter((p) => templateServes({ templateMethodKey, projectMethodKey: p.methodKey, ancestors: ancestorsOf(p.methodKey) }) !== null);
}
