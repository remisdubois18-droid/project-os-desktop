/**
 * Types de projet proposés à la création (D-990) : la personne dit quel est son projet, l'application en déduit la méthode. Un type ne porte aucune
 * règle : il désigne une méthode fournie, ses copies faites au Studio et les modèles de projet tirés de l'une d'elles. Noyau pur.
 */
import type { MethodVersionSummary } from '../contracts/entities';
import type { MethodLibraryEntry } from '../methods/library';

export interface ProjectType {
  key: string;
  label: string;
  /** Une phrase : à quoi se reconnaît ce projet. */
  hint: string;
  /** Méthode qui convient ; `null` : la méthode proposée d'office (« Autre projet »). */
  methodKey: string | null;
}

export const OTHER_PROJECT: ProjectType = { key: 'autre', label: 'Autre projet', hint: 'Rien de tout cela, ou vous ne savez pas encore : l’essentiel pour suivre un projet, sans étape imposée.', methodKey: null };

/** Dans l'ordre de l'écran. « Autre projet » vient en dernier et reste coché d'avance. */
export const PROJECT_TYPES: readonly ProjectType[] = [
  { key: 'achat', label: 'Achat de matériel', hint: 'Comparer des offres, commander, recevoir, remettre à chacun, payer.', methodKey: 'pret.achat_materiel' },
  { key: 'deploiement', label: 'Déploiement', hint: 'Installer la même chose à plusieurs endroits, un site puis les suivants.', methodKey: 'pret.deploiement' },
  { key: 'travaux', label: 'Travaux', hint: 'Suivre des entreprises, des visites, des réserves, jusqu’à la réception.', methodKey: 'pret.travaux' },
  { key: 'evenement', label: 'Événement', hint: 'Tenir une date : salles, matériel, budget et déroulé du jour.', methodKey: 'pret.evenement' },
  { key: 'accompagnement', label: 'Nouvel outil ou nouvelle organisation', hint: 'Prévenir, former et accompagner les personnes concernées.', methodKey: 'pret.accompagnement' },
  { key: 'logiciel', label: 'Logiciel ou application', hint: 'Construire par étapes courtes, montrer, corriger, livrer des versions.', methodKey: 'pret.agile' },
  { key: 'service', label: 'Service à mettre en place', hint: 'Mettre un service en route, puis le faire évoluer.', methodKey: 'pret.services' },
  OTHER_PROJECT,
];

/** Une façon de commencer un projet de ce type. */
export type ProjectStart =
  | { kind: 'method'; key: string; name: string; /** Copie faite au Studio, à partir de la méthode du type. */ own: boolean }
  | { kind: 'library'; key: string; name: string; own: false }
  | { kind: 'template'; id: string; title: string; methodName: string; items: number };

export interface OfferedType {
  type: ProjectType;
  /** La première est proposée d'office. Jamais vide. */
  starts: ProjectStart[];
}

type Method = Pick<MethodVersionSummary, 'key' | 'name' | 'derivedFromKey'>;

/** Type d'une méthode : le sien, ou celui de la méthode copiée. */
export function typeOfMethod(method: Pick<Method, 'key' | 'derivedFromKey'>): ProjectType {
  return PROJECT_TYPES.find((t) => t.methodKey !== null && (t.methodKey === method.key || t.methodKey === method.derivedFromKey)) ?? OTHER_PROJECT;
}

export interface TypeSources {
  /** Dernière version publiée de chaque méthode de l'Espace de travail, sans les copies faites pour un seul projet. */
  methods: readonly Method[];
  /** Méthodes fournies que l'Espace de travail n'a pas encore. */
  library: readonly Pick<MethodLibraryEntry, 'definition'>[];
  /** Méthode proposée d'office. */
  defaultKey: string | null;
  /** Modèles dont la méthode a encore une version publiée. */
  templates: readonly { id: string; title: string; methodKey: string; methodName: string; items: number }[];
  /** D'où vient chaque méthode citée par un modèle. */
  derivedFrom: ReadonlyMap<string, string | undefined>;
}

/** Types utilisables ici. Une méthode archivée par l'équipe retire son type, sauf si une copie, ou un modèle tiré d'une copie, le sert encore. */
export function offeredTypes({ methods, library, defaultKey, templates, derivedFrom }: TypeSources): OfferedType[] {
  return PROJECT_TYPES.flatMap((type): OfferedType[] => {
    const starts: ProjectStart[] = [];
    if (type.methodKey === null) {
      const m = methods.find((x) => x.key === defaultKey);
      if (m) starts.push({ kind: 'method', key: m.key, name: m.name, own: false });
    } else {
      const own = methods.filter((m) => m.key === type.methodKey || m.derivedFromKey === type.methodKey).sort((a, b) => Number(b.key === type.methodKey) - Number(a.key === type.methodKey));
      starts.push(...own.map((m): ProjectStart => ({ kind: 'method', key: m.key, name: m.name, own: m.key !== type.methodKey })));
      const entry = library.find((e) => e.definition.key === type.methodKey);
      if (entry) starts.unshift({ kind: 'library', key: entry.definition.key, name: entry.definition.name, own: false });
    }
    starts.push(
      ...templates
        .filter((t) => typeOfMethod({ key: t.methodKey, ...(derivedFrom.get(t.methodKey) ? { derivedFromKey: derivedFrom.get(t.methodKey)! } : {}) }).key === type.key)
        .map((t): ProjectStart => ({ kind: 'template', id: t.id, title: t.title, methodName: t.methodName, items: t.items })),
    );
    return starts.length > 0 ? [{ type, starts }] : [];
  });
}
