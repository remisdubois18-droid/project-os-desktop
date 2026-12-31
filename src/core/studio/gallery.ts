/**
 * Galerie des méthodes (SM-12, UC-13, UC-07 ; écrans E01, E01b, E12) — logique pure, sans écran : classement en rubriques,
 * cartes et leurs lignes, noms accessibles (avec la version, uniques), actions et chemins de création,
 * méthodes de référence (D-139, D-145), méthode proposée à « Utiliser », liste « Versions » de la page d'une version.
 *
 * Une carte par méthode, jamais deux. Aucun texte rendu ici ne porte le nom court d'une méthode ; le message du noyau d'une
 * lecture en échec n'est jamais repris (phrase fixe). Les méthodes de référence viennent de la bibliothèque, lue et jamais
 * modifiée ; ce module n'installe rien (le mécanisme d'office appartient au lot SM-31, D-148).
 */
import type { MethodVersionSummary } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { compareSemver } from '../domain/semver';
import { normalizeLabel, plural } from '../domain/text';
import { pushTo } from '../domain/grouping';
import type { MethodLibraryEntry } from '../methods/library';
import { isLibraryKey, latestLibraryEntry, libraryEntry, libraryEntryState, matchesLibrary, type LibraryEntryState } from './library';

/* ------------------------------------------------------------------ Textes */

export const GALLERY = {
  title: 'Méthodes',
  lead: 'Une méthode décrit les étapes, les points de validation, les documents et les réunions de vos projets. Une version publiée ne change plus : chaque projet garde la sienne.',
  pathsTitle: 'Créer une méthode',
  /**
   * Audit de simplicité (S4, D-448) : un seul bouton de création, qui propose ensuite les quatre façons. ERG-22 (audit du 21/12/2026) :
   * il déplie la page (pas de fenêtre) : plus de points de suspension, une flèche de dépliage comme « Plus ».
   */
  newMethod: 'Nouvelle méthode',
  otherActions: 'Autres gestes',
  referenceNote: 'Les méthodes de référence sont montrées d’office, dans leur ordre de priorité. Aucune n’est imposée : la « Méthode simple » reste proposée par défaut à chaque nouveau projet.',
  readyTitle: 'Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez',
  readyButton: 'Méthodes prêtes à l’emploi…',
  moreOptions: 'Plus d’options',
  allVersions: 'Toutes les versions',
  noSpaceMethod: 'Aucune méthode de l’Espace de travail pour l’instant.',
  noArchived: 'Aucune méthode archivée.',
  /** Carte dont le contenu n'a pas pu être lu : phrase fixe, sans la raison. */
  unreadable: 'Le contenu de cette méthode n’a pas pu être lu.',
  noSteps: 'Sans étapes.',
  /** Avertissement d'avant l'ajout d'une méthode de référence : la phrase de la fenêtre « Méthodes prêtes à l’emploi », mot pour mot. */
  addNote: 'L’ajout est définitif (une version ajoutée peut ensuite être archivée).',
  /** Phrase d'ARB-R-08, écrite une fois par rubrique et une fois par page d'une version. */
  restoreNote: 'La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.',
  notInSpace: 'Pas encore dans l’Espace de travail',
  nameTaken: 'Une méthode de l’Espace de travail porte déjà ce nom court avec un autre contenu : cette méthode ne peut pas être ajoutée.',
  readyOrigin: 'Prête à l’emploi',
  more: 'Plus',
  versionsTitle: 'Versions',
  shownVersion: 'version affichée',
  chooseSource: 'Choisissez d’abord la méthode de départ.',
  /** STU-10 : pastille d'une méthode publiée dont un brouillon est en cours. */
  draftBadge: 'Brouillon en cours',
  /** D-598 : recherche dans les cartes. */
  search: 'Rechercher une méthode',
  searchHint: 'Nom, étape ou mot de la description',
  noMatch: 'Aucune méthode ne correspond à cette recherche.',
  /** ERG-09, STU-13 : « Partir de » ne propose d'abord que la dernière version de chaque méthode. */
  showOldVersions: 'Afficher les anciennes versions',
} as const;

const SECTION_TITLES: Record<SectionId, string> = {
  provided: 'Fournies avec Project OS',
  space: 'Méthodes de l’Espace de travail',
  imported: 'Importées',
  archived: 'Archivées',
};
/** Complément d'un nom accessible quand deux cartes portent le même nom : la rubrique, jamais le nom court. */
const SECTION_COMPLEMENTS: Record<SectionId, string> = {
  provided: 'méthode fournie',
  space: 'méthode de l’Espace de travail',
  imported: 'méthode importée',
  archived: 'méthode archivée',
};

/** STU-06 : ligne d'origine d'une carte qui porte le même nom qu'une autre. */
const SAME_NAME_ORIGIN: Record<SectionId, string> = {
  provided: 'Même nom qu’une autre méthode : celle-ci est fournie avec Project OS.',
  space: 'Même nom qu’une autre méthode : celle-ci a été créée dans l’Espace de travail.',
  imported: 'Même nom qu’une autre méthode : celle-ci a été importée d’un fichier.',
  archived: 'Même nom qu’une autre méthode : celle-ci est archivée.',
};

/** STU-06 : origine d'une méthode en mots simples, pour distinguer deux méthodes de même nom dans une liste. */
export function originWord(m: Pick<MethodVersionSummary, 'origin' | 'key'>): string {
  if (m.origin === 'builtin') return 'fournie';
  if (isLibraryKey(m.key)) return 'prête à l’emploi';
  return m.origin === 'imported' ? 'importée' : 'de l’Espace de travail';
}

/**
 * Origine montrée à côté du nom d'une méthode dans « Nouveau projet » (V-17) : toujours pour une méthode qui n'est pas fournie, et aussi
 * pour une méthode fournie quand une autre de la liste porte le même nom ; `null` : rien à dire.
 */
export function choiceOrigin(m: Pick<MethodVersionSummary, 'origin' | 'key' | 'name'>, all: readonly Pick<MethodVersionSummary, 'key' | 'name'>[]): string | null {
  const norm = (n: string) => n.trim().toLocaleLowerCase('fr');
  if (m.origin === 'builtin') return all.some((o) => o.key !== m.key && norm(o.name) === norm(m.name)) ? 'fournie avec Project OS' : null;
  if (isLibraryKey(m.key)) return 'prête à l’emploi';
  return m.origin === 'imported' ? 'importée d’un fichier' : 'méthode de l’Espace de travail';
}

/* ----------------------------------------------- « Partir de » (ERG-09, STU-13) */

export interface SourceChoice {
  summary: MethodVersionSummary;
  /** Intitulé de l'option : le nom seul pour la dernière version ; « — version x.y.z (ancienne) » pour une autre. */
  label: string;
  latest: boolean;
}

/**
 * Méthodes de départ de « Adapter une méthode existante » : versions publiées ; la dernière de chaque méthode d'abord, sous son seul nom
 * (fournies d'abord, dans l'ordre de la galerie, puis par nom) ; les anciennes seulement si `showOld`, après la dernière de leur méthode, marquées « (ancienne) ».
 * Deux méthodes de même nom reçoivent leur origine entre parenthèses (STU-06). `keep` : version à garder dans la liste même ancienne
 * (méthode de départ déjà choisie par « Copier »).
 */
export function sourceChoices(methods: readonly MethodVersionSummary[], showOld: boolean, keep?: Pick<MethodVersionSummary, 'key' | 'version'>): SourceChoice[] {
  const groups = byKey(methods.filter((m) => m.status === 'published'));
  const heads = [...groups.values()].map((v) => latest(v)!);
  // Fournies d'abord, dans l'ordre de la galerie (Méthode simple, par phases, vierge, tableau libre), puis les autres par nom.
  const rank = (m: MethodVersionSummary) => (m.origin !== 'builtin' ? BUILTIN_ORDER.length + 1 : BUILTIN_ORDER.includes(m.key) ? BUILTIN_ORDER.indexOf(m.key) : BUILTIN_ORDER.length);
  heads.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr') || a.key.localeCompare(b.key));
  const names = new Map<string, number>();
  for (const h of heads) names.set(h.name, (names.get(h.name) ?? 0) + 1);
  const base = (m: MethodVersionSummary) => ((names.get(m.name) ?? 0) > 1 ? `${m.name} (${originWord(m)})` : m.name);
  const out: SourceChoice[] = [];
  for (const head of heads) {
    out.push({ summary: head, label: base(head), latest: true });
    const older = [...groups.get(head.key)!].filter((v) => v.version !== head.version).sort((a, b) => compareSemver(b.version, a.version));
    for (const v of older) if (showOld || (keep && keep.key === v.key && keep.version === v.version)) out.push({ summary: v, label: `${base(v)} — version ${v.version} (ancienne)`, latest: false });
  }
  return out;
}

/**
 * STU-06 : nom déjà porté par une autre méthode de l'espace (comparaison sans casse ni blancs de bord) ; `null` sinon. `suggestion` :
 * « Nom (copie) », puis « Nom (copie 2) »… jusqu'à un nom libre. `ownKey` : la méthode elle-même (nouvelle version) n'est pas un homonyme.
 */
export function sameNameWarning(name: string, methods: readonly Pick<MethodVersionSummary, 'key' | 'name' | 'origin'>[], ownKey?: string): { taken: string; suggestion: string; origin: string } | null {
  const norm = (n: string) => n.trim().toLocaleLowerCase('fr');
  const wanted = norm(name);
  if (!wanted) return null;
  const other = methods.find((m) => m.key !== ownKey && norm(m.name) === wanted);
  if (!other) return null;
  const taken = new Set(methods.map((m) => norm(m.name)));
  const root = name.trim().replace(/\s*\(copie(?: \d+)?\)$/, '');
  let suggestion = `${root} (copie)`;
  for (let i = 2; taken.has(norm(suggestion)); i++) suggestion = `${root} (copie ${i})`;
  return { taken: other.name, suggestion: suggestion.slice(0, 120), origin: originWord(other) };
}

/* ----------------------------------------------------------------- Chemins */

export type PathId = 'adapt' | 'project' | 'assistant' | 'describe' | 'import' | 'blank';
export interface GalleryPath {
  id: PathId;
  title: string;
  text: string;
}

/** Les chemins de création, dans leur ordre (quatre d'E01b, plus « Partir d’un projet », D-598) ; le titre est le nom accessible du bouton, la phrase sa description. */
export const GALLERY_PATHS: readonly GalleryPath[] = [
  { id: 'adapt', title: 'Adapter une méthode existante (recommandé)', text: 'Partez d’une méthode proche de la vôtre ; l’originale ne change pas.' },
  { id: 'project', title: 'Partir d’un projet', text: 'La méthode d’un projet, avec ses éléments proposés d’office aux suivants.' },
  { id: 'assistant', title: 'Créer avec un assistant', text: 'Quelques questions simples, puis un brouillon à essayer.' },
  { id: 'describe', title: 'Décrire et laisser l’IA proposer', text: 'Quelques phrases sur vos projets, puis un brouillon à relire.' },
  { id: 'import', title: 'Importer un fichier', text: 'Une méthode exportée depuis Project OS.' },
  { id: 'blank', title: 'Créer une méthode vide', text: 'Pour les personnes habituées.' },
];

/* ------------------------------------------------------------------ Cartes */

/** Contenu de la version décrite par une carte, lu par `methods.get` (une lecture par carte, indépendantes). */
export type CardContent = { state: 'loading' } | { state: 'failed' } | { state: 'read'; definition: MethodDefinition };
export const contentKey = (key: string, version: string): string => `${key}@${version}`;

export type SectionId = 'provided' | 'space' | 'imported' | 'archived';
export type CardActionKind = 'use' | 'open' | 'openDraft' | 'copy' | 'newVersion' | 'export' | 'archive' | 'restore' | 'add';
export interface CardAction {
  kind: CardActionKind;
  /** Version visée quand ce n'est pas celle de la carte (STU-10 : « Reprendre le brouillon 1.1.0 » d'une méthode publiée). */
  version?: string;
  /** Texte du bouton. */
  label: string;
  /** Nom accessible : avec la version et le nom de la méthode. */
  name: string;
  /** Rangée sous « Plus ». */
  menu: boolean;
}
export interface GalleryCard {
  /** Nom court de la méthode : sert aux appels, jamais rendu. */
  key: string;
  name: string;
  section: SectionId;
  /** Version décrite : la dernière publiée, sinon la dernière archivée, sinon le brouillon ; celle de la bibliothèque sinon. */
  version: string;
  /** État d'une méthode de référence dans l'espace ; `null` pour toute autre méthode. */
  reference: LibraryEntryState | null;
  /** `none` : rien à lire dans l'espace (méthode de référence pas encore ajoutée, ou nom court déjà pris). */
  content: 'read' | 'failed' | 'loading' | 'none';
  badge: string | null;
  /** Lignes de la carte, la première dit l'état et la version. */
  lines: string[];
  /** Nombre d'étapes, dessiné en frise sur la carte (D-518) ; 0 : méthode sans étape, ou pas encore lue. */
  steps: number;
  actions: CardAction[];
  /** Nom accessible de « Plus ». */
  moreName: string;
}
export interface GallerySection {
  id: SectionId;
  title: string;
  cards: GalleryCard[];
  /** La rubrique montre au moins un « Restaurer » : elle écrit la phrase d'ARB-R-08, une fois. */
  restoreNote: boolean;
  /** La rubrique offre au moins un « Ajouter … à l’espace » : elle écrit l'avertissement, une fois. */
  addNote: boolean;
}
export interface GalleryModel {
  sections: GallerySection[];
}
export interface GalleryInput {
  /** `methods.list({ includeDrafts: true })`. */
  methods: readonly MethodVersionSummary[];
  contents?: ReadonlyMap<string, CardContent>;
  /** Mention d'origine d'une extension, telle que l'écran la rend déjà (`useExtensionOrigins`). */
  extensionOrigin?: (key: string, version: string) => string | null;
}

/** Méthodes de référence présentes dans la bibliothèque, dans l'ordre de priorité de D-139 (PRINCE2, PMBOK, Scrum, Kanban, Cycle en V, ITIL). */
export const REFERENCE_METHOD_KEYS: readonly string[] = ['pret.etapes', 'pret.cinq_temps', 'pret.iterations_courtes', 'pret.flux', 'pret.cycle_v', 'pret.services'];
/** Méthodes fournies, dans l'ordre du croquis d'E01. */
const BUILTIN_ORDER: readonly string[] = ['builtin.simple', 'builtin.phases', 'builtin.blank', 'builtin.board'];

const latest = (list: readonly MethodVersionSummary[]): MethodVersionSummary | undefined => [...list].sort((a, b) => compareSemver(b.version, a.version))[0];

/** Version que la carte décrit : la dernière publiée, sinon la dernière archivée, sinon le dernier brouillon. */
function describedVersion(versions: readonly MethodVersionSummary[]): MethodVersionSummary {
  return latest(versions.filter((v) => v.status === 'published')) ?? latest(versions.filter((v) => v.status === 'deprecated')) ?? latest(versions)!;
}

function byKey(methods: readonly MethodVersionSummary[]): Map<string, MethodVersionSummary[]> {
  const out = new Map<string, MethodVersionSummary[]>();
  for (const m of methods) pushTo(out, m.key, m);
  return out;
}

/** Lectures `methods.get` à lancer : la version décrite de chaque méthode présente dans l'espace. */
export function cardReads(methods: readonly MethodVersionSummary[]): { key: string; version: string }[] {
  return [...byKey(methods).values()].map((versions) => {
    const d = describedVersion(versions);
    return { key: d.key, version: d.version };
  });
}

/** Première ligne : état et version ; « jamais publiée » seulement pour un brouillon sans aucune autre version. */
function stateLine(versions: readonly MethodVersionSummary[], described: MethodVersionSummary): string {
  const draft = latest(versions.filter((v) => v.status === 'draft'));
  if (described.status === 'draft') return `Brouillon ${described.version} · jamais publiée`;
  const state = described.status === 'published' ? 'Publiée' : 'Archivée';
  return `${state} · version ${described.version}${draft ? ` · Brouillon ${draft.version} en cours` : ''}`;
}

/** Première phrase d'un texte (jusqu'au premier point suivi d'un blanc) ; le texte entier s'il n'a qu'une phrase. */
export function firstSentence(text: string): string {
  const m = /^(.+?[.!?…])(\s|$)/s.exec(text);
  return (m ? m[1]! : text).trim();
}

/** Étapes et points de validation d'une définition ; méthode sans étape : sa description, sinon « Sans étapes. ». */
function stepLines(definition: MethodDefinition): string[] {
  const phases = definition.phases;
  // Audit de simplicité (S4, D-448) : une ligne par carte, la première phrase de la description ; le reste est sur la page de la version.
  if (phases.length === 0) return [firstSentence(definition.description?.trim() ?? '') || GALLERY.noSteps];
  const exits = phases.reduce((n, p) => n + (p.exit ? 1 : 0) + (p.points?.length ?? 0), 0);
  return [`${plural(phases.length, 'étape', 'étapes')} : ${phases.map((p) => p.label).join(' → ')}`, plural(exits, 'point de validation', 'points de validation', 'Aucun point de validation')];
}

function usedByLine(versions: readonly MethodVersionSummary[]): string {
  const n = versions.reduce((sum, v) => sum + v.projectCount, 0);
  return `Utilisée par ${plural(n, 'projet', 'projets', 'aucun projet')}`;
}

const NAMES: Record<CardActionKind, (version: string, who: string) => string> = {
  use: (v, who) => `Utiliser la version ${v} de ${who}`,
  open: (v, who) => `Ouvrir la version ${v} de ${who}`,
  openDraft: (v, who) => `Ouvrir le brouillon ${v} de ${who}`,
  copy: (v, who) => `Copier la version ${v} de ${who}`,
  newVersion: (v, who) => `Nouvelle version depuis la version ${v} de ${who}`,
  export: (v, who) => `Exporter la version ${v} de ${who}`,
  archive: (v, who) => `Archiver la version ${v} de ${who}`,
  restore: (v, who) => `Restaurer la version ${v} de ${who}`,
  add: (_v, who) => `Ajouter à l’Espace de travail la méthode ${who}`, // D-336 : le nom lu commence par le texte du bouton (WCAG 2.5.3)
};
const LABELS: Record<CardActionKind, string> = {
  use: 'Utiliser',
  open: 'Ouvrir',
  openDraft: 'Ouvrir',
  copy: 'Copier',
  newVersion: 'Nouvelle version',
  export: 'Exporter la version…',
  archive: 'Archiver…',
  restore: 'Restaurer',
  add: 'Ajouter à l’Espace de travail',
};
const MENU_KINDS: ReadonlySet<CardActionKind> = new Set(['newVersion', 'export', 'archive']);

const action = (kind: CardActionKind, version: string, who: string): CardAction => ({ kind, label: LABELS[kind], name: NAMES[kind](version, who), menu: MENU_KINDS.has(kind) });

/**
 * STU-10 (audit du 21/12/2026) : une méthode publiée (ou archivée) dont un brouillon est en cours offre « Reprendre le brouillon x.y.z »
 * sur sa carte, en premier, avec la pastille « Brouillon en cours » ; avant, il fallait passer par la page de la version.
 */
function resumeDraft(versions: readonly MethodVersionSummary[], described: MethodVersionSummary, who: string): CardAction | null {
  if (described.status === 'draft') return null;
  const draft = latest(versions.filter((v) => v.status === 'draft'));
  if (!draft) return null;
  return { kind: 'openDraft', version: draft.version, label: `Reprendre le brouillon ${draft.version}`, name: `Reprendre le brouillon ${draft.version} de ${who}`, menu: false };
}

/** Actions offertes sur une version présente dans l'espace, selon son état. */
function actionKinds(described: MethodVersionSummary): CardActionKind[] {
  if (described.status === 'draft') return ['openDraft'];
  if (described.status === 'deprecated') return ['open', 'restore'];
  // « Nouvelle version » : jamais pour une méthode fournie ni pour une méthode de la bibliothèque (règle du tableau).
  const ownVersions = described.origin !== 'builtin' && !isLibraryKey(described.key);
  return ['use', 'open', 'copy', ...(ownVersions ? (['newVersion'] as const) : []), 'export', 'archive'];
}

/** Carte en construction : les noms accessibles sont posés à la fin, quand les homonymes sont connus. */
interface Draft {
  card: Omit<GalleryCard, 'actions' | 'moreName'>;
  kinds: CardActionKind[];
  /** Versions de la méthode dans l'espace (reprise d'un brouillon en cours, STU-10). */
  versions?: readonly MethodVersionSummary[];
}

/** Carte d'une méthode présente dans l'espace. */
function spaceCard(versions: readonly MethodVersionSummary[], section: SectionId, input: GalleryInput, reference: LibraryEntryState | null): Draft {
  const described = describedVersion(versions);
  const content: CardContent = input.contents?.get(contentKey(described.key, described.version)) ?? { state: 'loading' };
  const origin = input.extensionOrigin?.(described.key, described.version) ?? null;
  const lines = [
    stateLine(versions, described),
    ...(content.state === 'read' ? stepLines(content.definition) : content.state === 'failed' ? [GALLERY.unreadable] : []),
    usedByLine(versions),
    ...(described.appliesTo?.trim() ? [`À quels projets : ${described.appliesTo.trim()}`] : []),
    ...(isLibraryKey(described.key) && described.origin === 'imported' && !REFERENCE_METHOD_KEYS.includes(described.key) ? [GALLERY.readyOrigin] : []),
    ...(origin ? [origin] : []),
  ];
  const hasDraft = described.status !== 'draft' && versions.some((v) => v.status === 'draft');
  return {
    card: { key: described.key, name: described.name, section, version: described.version, reference, content: content.state, badge: hasDraft ? GALLERY.draftBadge : null, lines, steps: content.state === 'read' ? content.definition.phases.length : 0 },
    kinds: actionKinds(described),
    versions,
  };
}

/** Carte d'une méthode de référence qui n'est pas (ou ne peut pas être) dans l'espace : contenu de la bibliothèque. */
function libraryCard(entry: MethodLibraryEntry, state: 'absent' | 'key_taken'): Draft {
  const def = entry.definition;
  const lines = state === 'absent' ? [`version ${def.version}`, entry.idea, ...stepLines(def)] : [`version ${def.version}`, GALLERY.nameTaken];
  return {
    card: { key: def.key, name: def.name, section: 'provided', version: def.version, reference: state, content: 'none', badge: state === 'absent' ? GALLERY.notInSpace : null, lines, steps: state === 'absent' ? def.phases.length : 0 },
    kinds: state === 'absent' ? ['add'] : [],
  };
}

/**
 * Version de la bibliothèque que la carte d'une méthode de référence compare à l'espace : celle que l'espace emploie, quelle
 * qu'elle soit ; méthode absente de l'espace : la plus récente, que « Ajouter à l'espace » ajoute (comme « Nouveau projet »).
 */
function referenceEntry(key: string, versions: readonly MethodVersionSummary[] | undefined): MethodLibraryEntry | undefined {
  return (versions && libraryEntry(key, describedVersion(versions).version)) ?? latestLibraryEntry(key);
}

/** Méthode de référence : état d'après l'espace et, quand le même nom court et la même version y sont, d'après le contenu lu. */
function referenceCard(entry: MethodLibraryEntry, versions: readonly MethodVersionSummary[] | undefined, input: GalleryInput): Draft {
  const def = entry.definition;
  const content = input.contents?.get(contentKey(def.key, def.version));
  const sameContent = content?.state === 'read' ? matchesLibrary(content.definition) : null;
  const state = libraryEntryState(entry, [...(versions ?? [])], sameContent);
  if (state === 'absent' || state === 'key_taken') return libraryCard(entry, state);
  return spaceCard(versions!, 'provided', input, state);
}

/**
 * Classe et décrit les méthodes. La première règle qui s'applique l'emporte : (1) méthode fournie ou méthode de référence →
 * « Fournies », quel que soit l'état de ses versions ; (2) autre méthode sans version publiée ni brouillon → « Archivées » ;
 * (3) sinon, selon l'origine de la version décrite : importée → « Importées », sinon « Méthodes de l’espace » (y compris une
 * méthode prête à l'emploi hors référence, une fois ajoutée).
 */
export function buildGallery(input: GalleryInput): GalleryModel {
  const groups = byKey(input.methods);
  const drafts: Record<SectionId, Draft[]> = { provided: [], space: [], imported: [], archived: [] };

  const builtins = [...groups.entries()].filter(([, versions]) => versions.some((v) => v.origin === 'builtin'));
  const rank = (key: string) => (BUILTIN_ORDER.includes(key) ? BUILTIN_ORDER.indexOf(key) : BUILTIN_ORDER.length);
  builtins.sort(([a, va], [b, vb]) => rank(a) - rank(b) || va[0]!.name.localeCompare(vb[0]!.name, 'fr'));
  for (const [, versions] of builtins) drafts.provided.push(spaceCard(versions, 'provided', input, null));
  for (const key of REFERENCE_METHOD_KEYS) {
    const versions = groups.get(key);
    const entry = referenceEntry(key, versions);
    if (entry) drafts.provided.push(referenceCard(entry, versions, input));
  }

  const others: Draft[] = [];
  for (const [key, versions] of groups) {
    if (versions.some((v) => v.origin === 'builtin') || REFERENCE_METHOD_KEYS.includes(key)) continue;
    const live = versions.some((v) => v.status !== 'deprecated');
    const described = describedVersion(versions);
    const section: SectionId = !live ? 'archived' : described.origin === 'imported' && !isLibraryKey(key) ? 'imported' : 'space';
    others.push(spaceCard(versions, section, input, null));
  }
  others.sort((a, b) => a.card.name.localeCompare(b.card.name, 'fr') || a.card.key.localeCompare(b.card.key));
  for (const d of others) drafts[d.card.section].push(d);

  // Noms accessibles : deux cartes de même nom reçoivent leur rubrique, puis un rang ; jamais le nom court.
  const ordered = (Object.keys(SECTION_TITLES) as SectionId[]).flatMap((id) => drafts[id]);
  const sameName = new Map<string, number>();
  for (const d of ordered) sameName.set(d.card.name, (sameName.get(d.card.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  const finish = (d: Draft): GalleryCard => {
    let who = `« ${d.card.name} »`;
    let lines = d.card.lines;
    if ((sameName.get(d.card.name) ?? 0) > 1) {
      const slot = `${d.card.name}\u0000${d.card.section}`;
      const n = (seen.get(slot) ?? 0) + 1;
      seen.set(slot, n);
      who += `, ${SECTION_COMPLEMENTS[d.card.section]}${n > 1 ? `, n° ${n}` : ''}`;
      // STU-06 : deux cartes de même nom disent leur origine à l'écran, pas seulement dans leur nom accessible.
      lines = [...lines, SAME_NAME_ORIGIN[d.card.section]];
    }
    const resume = d.versions ? resumeDraft(d.versions, describedVersion(d.versions), who) : null;
    return { ...d.card, lines, actions: [...(resume ? [resume] : []), ...d.kinds.map((k) => action(k, d.card.version, who))], moreName: `Plus d’actions pour ${who}` };
  };

  const sections = (Object.keys(SECTION_TITLES) as SectionId[]).map((id) => {
    const cards = drafts[id].map(finish);
    return {
      id,
      title: `${SECTION_TITLES[id]} (${cards.length})`,
      cards,
      restoreNote: cards.some((c) => c.actions.some((a) => a.kind === 'restore')),
      addNote: cards.some((c) => c.actions.some((a) => a.kind === 'add')),
    };
  });
  return { sections };
}

/* ------------------------------------------------------- « Utiliser » (E13) */

/**
 * Méthode déjà choisie à l'ouverture de « Nouveau projet » : la version demandée si elle est toujours publiée, sinon aucune
 * (la création s'ouvre alors au choix de la méthode, comme sans demande).
 */
export function methodToUse(methods: readonly MethodVersionSummary[], wanted: { key: string; version: string } | null | undefined): { key: string; version: string } | null {
  if (!wanted) return null;
  const found = methods.find((m) => m.key === wanted.key && m.version === wanted.version && m.status === 'published');
  return found ? { key: found.key, version: found.version } : null;
}

/* ------------------------------------------------- Liste « Versions » (E12) */

export interface VersionRow {
  version: string;
  status: MethodVersionSummary['status'];
  /** « 2.2.0 · Brouillon », « 2.1.0 · Publiée », « 1.0.0 · Archivée le … par … : … ». */
  label: string;
  /** La version que la page affiche : elle garde ses boutons d'en-tête, la liste ne les double pas. */
  shown: boolean;
  actions: CardAction[];
}

/**
 * Lignes de la liste « Versions » : d'abord les brouillons de la méthode, puis ses versions, la plus récente d'abord.
 * `formatDate` rend la date d'archivage comme l'écran l'écrit (« le 3 mars 2026 à 10:00 »).
 */
export function versionRows(input: { methods: readonly MethodVersionSummary[]; key: string; shown: string; formatDate: (iso: string) => string }): VersionRow[] {
  const versions = input.methods.filter((m) => m.key === input.key).sort((a, b) => compareSemver(b.version, a.version));
  const row = (m: MethodVersionSummary): VersionRow => {
    const who = `« ${m.name} »`;
    const shown = m.version === input.shown;
    const state =
      m.status === 'draft'
        ? 'Brouillon'
        : m.status === 'published'
          ? 'Publiée'
          : m.deprecation
            ? `Archivée ${input.formatDate(m.deprecation.at)} par ${m.deprecation.by} : ${m.deprecation.reason}`
            : 'Archivée';
    const kinds: CardActionKind[] = shown ? [] : m.status === 'draft' ? ['openDraft'] : ['open', ...(m.status === 'deprecated' ? (['restore'] as const) : [])];
    return { version: m.version, status: m.status, label: `${m.version} · ${state}`, shown, actions: kinds.map((k) => action(k, m.version, who)) };
  };
  return [...versions.filter((m) => m.status === 'draft'), ...versions.filter((m) => m.status !== 'draft')].map(row);
}

/* --------------------------------------------------------- Recherche (D-598) */

/**
 * Cartes qui portent tous les mots cherchés, sans tenir compte des accents ni de la casse ni de l'apostrophe : nom, description,
 * étapes et types d'éléments. Une recherche vide rend la galerie telle quelle.
 */
export function filterGallery(gallery: GalleryModel, query: string, contents?: ReadonlyMap<string, CardContent>): GalleryModel {
  const words = normalizeLabel(query).split(' ').filter(Boolean);
  if (words.length === 0) return gallery;
  const textOf = (c: GalleryCard): string => {
    const content = contents?.get(contentKey(c.key, c.version));
    const def = content?.state === 'read' ? content.definition : libraryEntry(c.key, c.version)?.definition;
    return normalizeLabel([c.name, ...(def ? [def.description ?? '', ...def.phases.map((p) => p.label), ...def.objectTypes.flatMap((t) => [t.label, t.pluralLabel])] : [])].join(' '));
  };
  return {
    sections: gallery.sections.map((s) => {
      const cards = s.cards.filter((c) => {
        const text = textOf(c);
        return words.every((w) => text.includes(w));
      });
      return { ...s, cards, title: `${SECTION_TITLES[s.id]} (${cards.length})` };
    }),
  };
}
