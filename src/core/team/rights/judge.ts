/**
 * Jugement d'un lot de changements (D-535) : l'auteur avait-il le droit de chaque ligne ? Même fonction chez l'auteur, avant la validation de sa
 * transaction, et chez chaque poste qui reçoit, avant l'écriture. Un lot est accepté ou refusé en entier ; un geste en plusieurs morceaux se
 * juge morceaux réunis.
 *
 * Le verdict ne lit que le lot, le droit de l'auteur au moment du lot et des faits qui ne dépendent pas de l'ordre d'arrivée (`RightsFacts`).
 * Un fait inconnu refuse. Le nom de la méthode d'API écrit par l'auteur n'est jamais cru.
 */
import type { TeamCell, TeamProjectScope, TeamRow, TeamScope, TeamValue } from '../../contracts/team';
import { teamScopeKey } from '../../contracts/team';
import { UUID_PATTERN } from '../../domain/ids';
import { PROJECT_DAYS_UNREADABLE } from '../../domain/workcal-project';
import { addedBoardId } from '../../domain/project-boards';
import { memberNameKey } from '../names';
import { TEAM_RIGHT_LABELS, TEAM_RUBRIC_LABELS, TEAM_RUBRICS, teamProfileRight, teamRightAtLeast, type TeamCellRight, type TeamProfileCells, type TeamRight, type TeamRubric } from '../profiles';
import { journalPlace, type JournalPlace } from './journal-lines';
import { ELEMENT_RUBRICS, rubricOfTraits } from './rubrics';
import { isErased } from './marks';
import { hasSoundValues } from './values';
import { ACTING_TABLES, ADMIN_TABLE_RULES, FIXED_COLUMNS, PLAIN_COLUMNS, PROJECT_TABLE_RULES, TEAM_TABLE_RULES, type ProjectTableRule, type RowPlace, authoredColumns, hasOwnId, readersWrite, writtenWith } from './tables';

/** Origine d'une proposition tirée d'une réunion (`proposals.source_kind`) : la rubrique Réunions suffit pour la créer ou y répondre. */
const FROM_MEETING = 'meeting';

/** Un projet partagé et ses temps ont les mêmes droits : une seule clé pour les deux portées. */
export const projectKey = (scope: { id: string; by: string }): string => teamScopeKey({ kind: 'project', id: scope.id, by: scope.by });

/** Droit d'une personne dans un projet partagé. */
export interface ProjectRight {
  /** Responsable du projet : tous les droits, partage compris. */
  owner: boolean;
  cells: TeamProfileCells;
}
export const projectRight = (access: 'owner' | TeamProfileCells): ProjectRight => (access === 'owner' ? { owner: true, cells: {} } : { owner: false, cells: access });

/** L'auteur d'un lot, tel que l'équipe le connaît au moment du lot. */
export interface LotAuthor {
  memberId: string;
  personId: string | null;
  /** Son nom tel qu'il le connaissait. */
  name: string;
  /** Tous ses noms, d'hier et d'aujourd'hui (`memberNameKey`) : ce qui lui a été demandé sous un ancien nom reste à lui. */
  names: ReadonlySet<string>;
  /** Administrateur de l'équipe. Dans un projet, il n'a que l'accès qui lui est donné : il peut se nommer responsable, et cela se voit. */
  admin: boolean;
  /** Noms des autres membres, d'hier et d'aujourd'hui (`memberNameKey`) : une ligne ne se signe pas de l'un d'eux. */
  otherNames: ReadonlySet<string>;
  /** Droit dans chaque projet partagé qui lui est ouvert, par `projectKey`. */
  projects: ReadonlyMap<string, ProjectRight>;
  /** Édition des règles qui vaut pour ce lot (D-1206) : une règle durcie ne juge que ce qui suit son départ. */
  edition: number;
  /** Membres que l'auteur connaissait. */
  members: ReadonlySet<string>;
  /** Un administrateur lui a donné le droit « Fournisseurs » (D-1207). */
  suppliers: boolean;
}

export type RowKey = TeamRow['key'];
export type SeenRow = Readonly<Record<string, TeamValue>>;
export interface MethodFacts {
  /** Traits de chaque type d'élément. */
  traits: ReadonlyMap<string, readonly string[]>;
  /** Types des cartes de chaque tableau. */
  boards: ReadonlyMap<string, readonly string[]>;
}

/**
 * Ce que l'auteur savait en écrivant le lot, **sans compter les lignes de ce lot** : ce que disent les lots de la même portée que son en-tête
 * cite (`seen`), et les siens d'avant. Jamais ce que cet ordinateur a reçu d'autre : deux ordinateurs rendraient sinon des verdicts différents.
 * `null` : inconnu de l'auteur.
 */
export interface RightsFacts {
  /** Une ligne de cette clé a existé, même retirée ou supprimée définitivement depuis. */
  known(table: string, key: RowKey): boolean;
  /** L'équipe n'a retenu aucune création de cette ligne. */
  onlyRefused(table: string, key: RowKey): boolean;
  /** Identifiant fait par l'ordinateur de l'auteur, ou lot de celui qui a partagé le projet avec ce qu'il contenait déjà. */
  made(id: string): boolean;
  /** Identifiant fait par l'ordinateur d'un autre membre, que l'auteur connaissait. */
  madeByOther(id: string): boolean;
  /** Ordinateur de l'auteur, ou un autre ordinateur de la même personne que l'auteur connaissait. */
  ownDevice(id: string): boolean;
  /** Membre dont un lot a créé la ligne. */
  writer(table: string, key: RowKey): string | null;
  /** Valeur de naissance d'une colonne de `FACT_COLUMNS`. */
  value(table: string, key: RowKey, column: string): TeamValue;
  /** La ligne que l'auteur voyait juste avant ce lot, vidée par une suppression définitive venue depuis. « gone » : retirée. `null` : jamais acceptée. */
  seen(table: string, key: RowKey): SeenRow | 'gone' | null;
  /** Noms de l'équipe pour l'auteur, avec aussi ce qu'en savait le lot qui a créé cette ligne. */
  namesAt(table: string, key: RowKey): Pick<LotAuthor, 'names' | 'otherNames'>;
  /** Identifiant des jours de travail d'une personne, tiré de son nom. */
  workdaysId(name: string): string;
  /** Type de naissance d'un élément, gardé après sa suppression définitive. */
  itemType(itemId: string): string | null;
  /**
   * Méthode du projet que l'auteur du lot avait vue, sans les lignes du lot. Son contenu est celui qu'avait la personne responsable en la
   * choisissant : une version envoyée par un autre n'y change rien.
   */
  projectMethod(projectId: string): MethodFacts | null;
}

export interface JudgedLot {
  scope: TeamScope;
  rows: readonly TeamRow[];
}

export interface MissingRight {
  rubric: TeamRubric;
  right: TeamCellRight;
}
export type Refusal =
  /** Un droit de rubrique manque : tous ceux qui manquent, dans l'ordre d'affichage. */
  | { code: 'right'; missing: readonly MissingRight[] }
  /** Aucune rubrique en Modification : la personne ne fait que lire. */
  | { code: 'readOnly' }
  | { code: 'noAccess' }
  /** Réservé au responsable du projet. */
  | { code: 'owner' }
  | { code: 'admin' }
  /** Ajouter une méthode ou un modèle à l'équipe, ou régler lequel sert : administrateur, ou qui modifie un projet partagé. */
  | { code: 'adds' }
  /** Tenir l'annuaire des fournisseurs : un administrateur, ou qui a reçu ce droit de l'un d'eux. */
  | { code: 'procurement' }
  /** Tenir la liste des personnes. */
  | { code: 'people' }
  /** Jours de travail d'une autre personne. */
  | { code: 'days' }
  /** Fiche ou capacité d'un autre membre. */
  | { code: 'card' }
  /** Nom d'une fiche de membre : un administrateur le change. */
  | { code: 'cardName' }
  /** Valeur qu'aucun écran n'écrit. */
  | { code: 'value'; table: string }
  /** Commentaire d'une autre personne. */
  | { code: 'notYours' }
  /** Avis d'un relecteur qui est un autre membre. */
  | { code: 'notReviewer' }
  /** Ligne qui affiche le nom d'un autre membre. */
  | { code: 'otherName' }
  /** Valider ses propres temps. */
  | { code: 'ownVisa' }
  /** Retirer un visa posé sur ses propres temps. */
  | { code: 'keptVisa' }
  /** Valider des temps sans être relié à une personne de la liste : rien ne dirait que ce ne sont pas les siens. */
  | { code: 'noPerson' }
  /** Écriture qu'aucun écran ne produit dans un projet partagé : autre projet, colonne qui ne change jamais, table non échangée. */
  | { code: 'unexpected'; table: string }
  /** Un fait nécessaire est inconnu ici. */
  | { code: 'unknown'; table: string };

/* ------------------------------------------------------------------ Lecture d'un lot */

/** Valeur mise pour un texte long, qui voyage à part : jamais nulle, jamais égale à une valeur attendue par une règle. */
const LARGE = '\u0000texte long';
const shown = (cell: TeamCell): TeamValue => ('large' in cell ? LARGE : cell.value);
/** `undefined` : la colonne n'est pas écrite entière par cette ligne. */
function valueOf(row: TeamRow, column: string): TeamValue | undefined {
  const cell = row.cells.find((c) => c.column === column && c.key === undefined);
  return cell && shown(cell);
}
const rowId = (table: string, key: RowKey): string => JSON.stringify([table, key]);
const isGone = (row: TeamRow): boolean => row.kind === 'delete' || row.kind === 'purge';

/** Lignes du lot par identité, et valeurs de naissance lues dans le lot d'abord, puis dans le relevé. */
class LotReader {
  private readonly byId = new Map<string, TeamRow>();
  readonly repeated: TeamRow | null = null;

  constructor(
    readonly rows: readonly TeamRow[],
    private readonly facts: RightsFacts,
  ) {
    for (const row of rows) {
      const id = rowId(row.table, row.key);
      if (this.byId.has(id)) this.repeated ??= row;
      this.byId.set(id, row);
    }
  }

  find(table: string, key: RowKey): TeamRow | undefined {
    return this.byId.get(rowId(table, key));
  }

  known(row: TeamRow): boolean {
    return this.facts.known(row.table, row.key);
  }

  /** Valeur de naissance : celle de la clé, sinon celle de la création dans ce lot, sinon celle du relevé. */
  birth(table: string, keyColumns: readonly string[], key: RowKey, column: string): TeamValue {
    const inKey = keyColumns.indexOf(column);
    if (inKey >= 0) return key[inKey] ?? null;
    const row = this.find(table, key);
    return row?.kind === 'insert' ? (valueOf(row, column) ?? null) : this.facts.value(table, key, column);
  }

  /** Projet de naissance d'une ligne, lu à travers la ligne qu'elle cite quand elle n'a pas de colonne pour lui. */
  projectOf(table: string, key: RowKey): TeamValue {
    const rule = PROJECT_TABLE_RULES[table]!;
    if (rule.project === 'self') return key[0] ?? null;
    if (!rule.project) return this.birth(table, rule.key, key, 'project_id');
    const parent = this.birth(table, rule.key, key, rule.project.column);
    return typeof parent === 'string' ? this.projectOf(rule.project.table, [parent]) : null;
  }

  itemProject(itemId: TeamValue): TeamValue {
    return typeof itemId === 'string' ? this.birth('items', ['id'], [itemId], 'project_id') : null;
  }

  itemType(itemId: TeamValue): string | null {
    if (typeof itemId !== 'string') return null;
    const row = this.find('items', [itemId]);
    if (row?.kind !== 'insert') return this.facts.itemType(itemId);
    const type = valueOf(row, 'type_key');
    return typeof type === 'string' ? type : null;
  }
}

/* ------------------------------------------------------------------ Portée d'un projet */

/** Ce qu'une ligne demande : l'une des façons suffit, chacune réunit plusieurs droits. */
type Need = readonly (readonly MissingRight[])[];

const lacks = (right: ProjectRight, n: MissingRight): boolean => !teamRightAtLeast(teamProfileRight(right.cells, n.rubric), n.right);
const editsSomething = (right: ProjectRight): boolean => TEAM_RUBRICS.some((r) => teamProfileRight(right.cells, r) !== 'read');

class ProjectJudge {
  private readonly purging: boolean;
  private readonly dueArchived = new Set<string>();
  private readonly dueReturned = new Set<string>();
  private readonly dueWithdrawn = new Set<string>();
  /** Éléments que ce lot supprime définitivement. */
  private readonly purgedItems = new Set<string>();
  private known: MethodFacts | null | undefined;
  private readonly views = new Map<TeamRow, SeenRow | 'gone' | null>();

  constructor(
    private readonly scope: TeamProjectScope | (Omit<TeamProjectScope, 'kind'> & { kind: 'time' }),
    private readonly author: LotAuthor,
    private readonly right: ProjectRight,
    private readonly lot: LotReader,
    private readonly facts: RightsFacts,
  ) {
    this.purging = lot.rows.some((r) => r.table === 'trash_purges' && r.kind === 'insert');
    for (const row of lot.rows) {
      if (row.table === 'automation_due_occurrences') this.readOccurrence(row);
      if (this.purging && row.table === 'items' && isGone(row)) this.purgedItems.add(String(row.key[0]));
    }
  }

  /**
   * Avancer une tâche répétée, ou annuler cette avance, est une Modification (D-279) : reconnu par le lot lui-même. L'avance range une carte et
   * en crée une autre du même type dans le même lot ; l'annulation fait l'inverse.
   */
  private readOccurrence(row: TeamRow): void {
    const card = this.lot.birth(row.table, ['id'], row.key, 'card');
    const next = this.lot.birth(row.table, ['id'], row.key, 'next_card');
    if (typeof card !== 'string' || typeof next !== 'string' || this.lot.itemType(card) !== this.lot.itemType(next)) return;
    if (row.kind === 'insert' && this.lot.find('items', [next])?.kind === 'insert') this.dueArchived.add(card);
    if (row.kind === 'update' && valueOf(row, 'undone') === 1) {
      this.dueReturned.add(card);
      this.dueWithdrawn.add(next);
    }
  }

  judge(): Refusal | null {
    // La trace d'une suppression définitive n'ouvre pas le Journal sans ce qu'elle supprime. Seule, elle date d'avant le partage : elle part avec le projet, ou avec la copie d'un membre.
    if (this.purging && this.lot.rows.some((r) => r.kind === 'purge') && !this.lot.rows.some((r) => r.kind === 'purge' && r.table !== 'events')) return { code: 'unexpected', table: 'trash_purges' };
    const missing = new Map<TeamRubric, TeamCellRight>();
    for (const row of this.lot.rows) {
      const wrong = this.structure(row);
      if (wrong) return wrong;
      if (this.right.owner) continue;
      // Partager un projet, ou y reprendre un fichier de projet, envoie des lignes écrites avant l'équipe : le responsable seul signe pour un autre.
      if (!this.signed(row)) return { code: 'notYours' };
      const need = this.need(row);
      if ('code' in need) return need;
      // Plusieurs façons d'avoir le droit : aucune ne suffit, la première est dite. Sans le droit sur la rubrique, c'est le refus dit, avant tout
      // contrôle du nom : une personne qui ne peut pas toucher la rubrique l'apprend d'abord, le nom d'auteur ne se regarde que sur ce qu'elle pourrait écrire.
      if (need.some((all) => !all.some((n) => lacks(this.right, n)))) {
        if (this.takesName(row)) return { code: 'otherName' };
        if (this.speaksForReviewer(row)) return { code: 'notReviewer' };
        continue;
      }
      for (const n of need[0] ?? []) if (lacks(this.right, n) && missing.get(n.rubric) !== 'delete') missing.set(n.rubric, n.right);
    }
    if (this.purging && !this.right.owner) for (const n of this.every('delete')) if (lacks(this.right, n)) missing.set(n.rubric, n.right);
    if (missing.size > 0) return { code: 'right', missing: TEAM_RUBRICS.flatMap((rubric) => (missing.has(rubric) ? [{ rubric, right: missing.get(rubric)! }] : [])) };
    return this.right.owner || editsSomething(this.right) || this.onlyReads() ? null : { code: 'readOnly' };
  }

  /**
   * Un lot qui se dépose même en Lecture : des lignes ouvertes aux lecteurs (ses commentaires) et leur trace au Journal, rien d'autre ; ou une trace
   * seule, sans commentaire : exporter ou sauvegarder s'inscrit au Journal sans rien dire de ce que contient le projet.
   */
  private onlyReads(): boolean {
    const spoken = new Set(this.lot.rows.filter((r) => readersWrite(r.table)).map((r) => this.lot.birth(r.table, ['id'], r.key, 'item_id')));
    return this.lot.rows.every((r) => {
      if (r.table !== 'events') return readersWrite(r.table);
      if (this.toldPlace(r) !== 'trace') return false;
      const told = valueOf(r, 'entity_kind') === 'comment';
      return spoken.size > 0 ? told && spoken.has(valueOf(r, 'entity_id') ?? null) : !told;
    });
  }

  /** Un commentaire ne demande que la Lecture, sur un élément que l'équipe a retenu : sur une fiche refusée, il attend avec elle dans « À vérifier ». */
  private isOpenToReaders(row: TeamRow, rule: ProjectTableRule): boolean {
    if (!rule.readers || isGone(row)) return false;
    const item = this.lot.birth(row.table, rule.key, row.key, 'item_id');
    const seen = typeof item === 'string' ? this.facts.seen('items', [item]) : null;
    return seen !== null && seen !== 'gone';
  }

  /* ---- Ce qui se contrôle pour tout le monde, responsable compris */

  private structure(row: TeamRow): Refusal | null {
    const rule = Object.hasOwn(PROJECT_TABLE_RULES, row.table) ? PROJECT_TABLE_RULES[row.table]! : null;
    const unexpected: Refusal = { code: 'unexpected', table: row.table };
    if (!rule || row.key.length !== rule.key.length) return unexpected;
    if (row.table !== 'events' && (this.scope.kind === 'time') !== (rule.scope === 'time')) return unexpected;
    // Sans sa trace, une suppression définitive est celle du projet entier, ou d'un lien vers un élément effacé dans un autre projet.
    if (row.kind === 'purge' && !this.purging && row.table !== 'projects' && row.table !== 'links') return unexpected;
    // Les temps se retirent, puis suivent leur élément : effacée pour de bon, une case de temps ne pourrait plus jamais se remplir.
    if (row.kind === 'purge' && this.scope.kind === 'time') return unexpected;
    if (!hasSoundValues(row, rule.key, this.author.edition)) return { code: 'value', table: row.table };
    const fixed = FIXED_COLUMNS[row.table]!;
    if (row.kind === 'update' && row.cells.some((c) => fixed.includes(c.column) || rule.settled?.includes(c.column) || rule.key.includes(c.column))) return unexpected;
    if (row.cells.some((c) => ('large' in c || c.key !== undefined) && PLAIN_COLUMNS[row.table]!.has(c.column))) return unexpected;
    // Le nom affiché se fixe à la création.
    if (row.kind === 'update' && rule.signer && row.cells.some((c) => c.column === rule.signer)) return unexpected;
    if (row.kind === 'insert') {
      // Depuis l'édition 3 des règles (D-1206), l'identifiant se contrôle à chaque création, tant que l'équipe n'en a retenu aucune.
      const isFirst = !this.facts.known(row.table, row.key) || (this.author.edition >= 3 && this.facts.onlyRefused(row.table, row.key));
      if (!this.right.owner && isFirst && !this.isMade(row, rule)) return unexpected;
      // La clé écrite deux fois doit dire la même chose, et une ligne déjà connue ne change pas de naissance.
      for (const [i, column] of rule.key.entries()) {
        const cell = valueOf(row, column);
        // Vidée : la ligne a été supprimée définitivement depuis.
        if (cell !== undefined && cell !== null && cell !== row.key[i]) return unexpected;
      }
      const wasBorn = this.wasBorn(row, rule);
      for (const column of wasBorn ? fixed : []) {
        const known = this.facts.value(row.table, row.key, column);
        if (known !== null && known !== (valueOf(row, column) ?? null)) return unexpected;
      }
      const cited = this.cited(row, rule);
      if (cited) return cited;
      // Recréer une ligne connue la changerait sans passer par sa règle (sortir de la corbeille, réécrire une ligne figée). Seul un nouveau
      // partage du projet le fait.
      if (!this.right.owner && (rule.once || rule.hides || rule.frozen || rule.addAnywhere) && wasBorn) return unexpected;
    }
    if (row.kind === 'update' && !this.right.owner) {
      // Changer une ligne retirée la ferait revenir : aucun écran ne le permet. Une ligne dont la création a été refusée ne se montre pas, elle
      // n'emporte donc pas le reste du lot ; mais rien ne dirait ce que fait un automatisme, ni qui est le relecteur.
      const seen = this.seen(row);
      if (seen === 'gone' || (seen === null && (row.table in ACTING_TABLES || row.table === 'doc_review_reviewers'))) return { code: 'unknown', table: row.table };
      if (row.cells.some((c) => writtenWith(row.table, c.column).some((x) => valueOf(row, x) === undefined))) return unexpected;
      // La carte d'une série change à chaque avance, pour une autre du même type : la série reste dans sa rubrique.
      const card = row.table === 'automation_due_repeats' ? valueOf(row, 'target_card') : null;
      const before = card && this.shownTo(row)?.target_card;
      if (card && before && this.lot.itemType(card) !== this.lot.itemType(before)) return unexpected;
    }
    if (row.cells.some((c) => (c.column === 'enabled' || c.column === 'paused') && ![0, 1, null].includes(shown(c) as number | null))) return unexpected;
    // La clé d'un tableau ajouté est tirée de son identifiant, et un relecteur ne se désigne que par son nom.
    if (row.table === 'board_extra' && row.kind === 'insert' && (valueOf(row, 'view_key') ?? null) !== null && addedBoardId(String(valueOf(row, 'view_key'))) !== row.key[0]) return unexpected;
    if (row.table === 'doc_review_reviewers' && row.kind === 'insert' && !this.right.owner && (valueOf(row, 'reviewer_account_id') ?? null) !== null) return unexpected;
    // Une clé se remet en son nom, et ne se change pas : les autres savent ainsi de qui elle vient.
    if (row.table === 'sealed_keys' && !isGone(row) && !this.facts.ownDevice(String(row.key[4]))) return unexpected;
    // Le Journal ne perd jamais une ligne : `purge` y efface un contenu.
    if (row.table === 'events' && row.kind === 'delete') return unexpected;
    // Les temps n'ont pas de ligne qui parle d'autre chose qu'eux : les faits qu'elle demande ne sont pas forcément connus ici.
    if (row.table === 'events' && this.scope.kind === 'time' && this.author.edition >= 2 && !isGone(row) && this.toldPlace(row) !== 'trace') return unexpected;
    // Un circuit terminé ou retiré ne se rouvre pas.
    if (row.table === 'doc_review_circuits' && row.kind === 'update' && valueOf(row, 'state') === 'open') return unexpected;
    if (row.kind === 'update' && rule.frozen) return unexpected;
    // Un lien part toujours d'un élément de son projet ; l'autre bout peut être d'un projet que l'auteur est seul à connaître.
    if (row.table === 'links' && this.lot.itemProject(this.lot.birth('links', rule.key, row.key, 'from_id')) !== this.scope.id) return { code: 'unknown', table: row.table };
    const project = this.lot.projectOf(row.table, row.key);
    if (project === null) return { code: 'unknown', table: row.table };
    return project === this.scope.id ? null : unexpected;
  }

  /** Déjà créée. */
  private wasBorn(row: TeamRow, rule: ProjectTableRule): boolean {
    return this.facts.known(row.table, row.key) && !(rule.retried && this.facts.onlyRefused(row.table, row.key));
  }

  /** Une ligne que l'auteur dit nouvelle a un identifiant de son ordinateur : sinon il recréerait, à sa façon, celle d'un autre. */
  private isMade(row: TeamRow, rule: ProjectTableRule): boolean {
    if (!hasOwnId(row.table) || rule.derived === true) return true;
    const id = String(row.key[0]);
    if (this.facts.made(id)) return true;
    if (!rule.derived) return false;
    const from = rule.derived.from.map((c) => valueOf(row, c));
    // Vidées par une suppression définitive venue depuis : l'identifiant a été vérifié avant.
    return from.includes(null) || (from.every((v) => typeof v === 'string') && rule.derived.id(...(from as string[])) === id);
  }

  /** Les lignes citées à la création sont du même projet, et disent la même chose que la nôtre. Dans la portée des temps, l'élément n'est pas forcément connu : l'application le contrôle. */
  private cited(row: TeamRow, rule: ProjectTableRule): Refusal | null {
    for (const [column, table] of Object.entries(rule.parents ?? {})) {
      const parent = this.lot.birth(row.table, rule.key, row.key, column);
      if (parent === null) continue;
      const project = this.lot.projectOf(table, [parent]);
      if (project !== this.scope.id) return { code: project === null ? 'unknown' : 'unexpected', table: row.table };
      const same = rule.repeats?.[column];
      if (same && this.lot.birth(table, PROJECT_TABLE_RULES[table]!.key, [parent], same) !== this.lot.birth(row.table, rule.key, row.key, same)) return { code: 'unexpected', table: row.table };
    }
    return null;
  }

  /** Les bouts d'un lien qui sont dans ce projet, d'après ce que l'auteur en savait. */
  private linkEnds(row: TeamRow): TeamValue[] {
    return ['from_id', 'to_id'].map((c) => this.lot.birth('links', ['id'], row.key, c)).filter((id) => this.lot.itemProject(id) === this.scope.id);
  }

  /* ---- Au nom de qui */

  /** Un commentaire ne se change et ne se retire que par la personne qui l'a écrit : celle du lot où il est né, pas celle que dit la ligne. */
  private signed(row: TeamRow): boolean {
    const rule = PROJECT_TABLE_RULES[row.table]!;
    if (!rule.own || row.kind === 'insert') return true;
    // Une suppression définitive emporte les commentaires des éléments retirés.
    if (isGone(row) && this.purgedItems.has(String(this.lot.birth(row.table, rule.key, row.key, 'item_id')))) return true;
    return this.facts.writer(row.table, row.key) === this.author.memberId;
  }

  /** Le nom affiché ne peut pas être celui d'un autre membre. */
  private takesName(row: TeamRow): boolean {
    const rule = PROJECT_TABLE_RULES[row.table]!;
    const { signer, signs } = rule;
    const column = row.kind === 'insert' ? (signer ?? signs) : row.kind === 'update' ? signs : undefined;
    const name = column ? valueOf(row, column) : null;
    // Une décision posée ou changée sans dire par qui resterait signée de son auteur d'avant.
    if (signs && !isGone(row) && typeof name !== 'string') return true;
    const takes = (value: TeamValue | undefined, names: ReadonlySet<string>) => typeof value === 'string' && !isErased(value) && names.has(memberNameKey(value));
    if (takes(name, (row.kind === 'insert' ? this.author : this.facts.namesAt(row.table, row.key)).otherNames)) return true;
    // Toute colonne qui nomme une personne, quand elle est écrite, ne porte jamais le nom d'un autre membre (EQ-5, EQ-9). Un lot reporte toute la ligne :
    // une mise à jour qui laisse la colonne sur le nom déjà en place ne la pose pas (modifier l'élément d'un autre reste permis), seul un nom d'un autre
    // réellement posé est refusé.
    if (!isGone(row)) for (const col of authoredColumns(row.table, this.author.edition)) {
      const value = valueOf(row, col);
      if (!takes(value, this.author.otherNames)) continue;
      if (row.kind === 'update' && (this.shownTo(row)?.[col] ?? null) === (value ?? null)) continue;
      return true;
    }
    return false;
  }

  /**
   * Chaque relecteur donne son avis lui-même. L'avis reçu d'une personne qui n'est pas dans l'équipe s'inscrit, et se dit inscrit par un autre ; la
   * personne responsable peut le faire pour tous.
   */
  private speaksForReviewer(row: TeamRow): boolean {
    if (row.table !== 'doc_review_reviewers' || isGone(row)) return false;
    const given = row.kind === 'insert' ? (valueOf(row, 'verdict') ?? null) !== null : row.cells.some((c) => VERDICT.has(c.column));
    const name = row.kind === 'insert' ? valueOf(row, 'reviewer_name') : this.shownTo(row)?.reviewer_name;
    if (!given || typeof name !== 'string') return false;
    // Effacé depuis : ce n'était le nom d'aucun membre.
    if (isErased(name)) return valueOf(row, 'inscribed') !== 1;
    const key = memberNameKey(name);
    const { names, otherNames } = row.kind === 'insert' ? this.author : this.facts.namesAt(row.table, row.key);
    return !names.has(key) && (otherNames.has(key) || valueOf(row, 'inscribed') !== 1);
  }

  /* ---- Ce que demande une ligne */

  private need(row: TeamRow): Need | Refusal {
    const rule = PROJECT_TABLE_RULES[row.table]!;
    const gone = isGone(row);
    // L'application relit son Journal : la ligne demande le droit du geste qu'elle raconte.
    if (row.table === 'events' && !gone) return this.toldNeed(row);
    if (rule.place.at === 'owner' && !(this.purging && gone)) return { code: 'owner' };
    if (rule.ownerColumns && (row.kind !== 'update' || row.cells.some((c) => rule.ownerColumns!.includes(c.column)))) return { code: 'owner' };
    // Suppression définitive : elle demande déjà la Suppression sur tous les éléments, et emporte tout ce qui s'y rattache.
    if (this.purging && gone) return [[]];
    // Sans personne, c'est la clé des taux du projet.
    if (row.table === 'sealed_keys' && row.key[1] === '') return { code: 'owner' };
    if (rule.goesWith && gone) {
      const parent = this.lot.birth(row.table, rule.key, row.key, rule.goesWith.column);
      const parentRow = typeof parent === 'string' ? this.lot.find(rule.goesWith.table, [parent]) : undefined;
      if (parentRow && isGone(parentRow)) return [[]];
    }
    if (row.table === 'timesheets_visas' || rule.person) {
      const mine = this.author.personId !== null && this.lot.birth(row.table, rule.key, row.key, 'person_id') === this.author.personId;
      if (row.table === 'timesheets_visas' && !gone) {
        if (mine) return { code: 'ownVisa' };
        if (this.author.personId === null) return { code: 'noPerson' };
      }
      // Chacun lève un refus en corrigeant ses temps, jamais un visa.
      if (row.table === 'timesheets_visas' && mine && gone && this.shownTo(row)?.state !== 'refused') return { code: 'keptVisa' };
      if (mine) return [[]];
    }
    if (rule.addAnywhere && row.kind === 'insert') return [[]];
    if (this.isOpenToReaders(row, rule)) return [[]];
    // Sans la carte suivante créée ici, l'annuler mettrait plus tard à la corbeille une carte quelconque.
    if (row.table === 'automation_due_occurrences' && row.kind === 'insert' && !this.dueArchived.has(String(valueOf(row, 'card')))) {
      return this.ofTypes(row.table, ['card', 'next_card'].map((c) => this.lot.itemType(valueOf(row, c) ?? null)), 'delete');
    }
    // La marque « échéance déjà traitée » ou « heure déjà passée » d'un automatisme (EQ-10, D-893) : elle vaut autant que de déclencher
    // l'automatisme, puisque sa présence empêche l'action ou le rappel de se produire chez les autres. On la juge donc sur les droits de qui
    // le déclenche légitimement (service `inCharge`) : la Modification de tout ce qu'il écrit, et le Pilotage s'il envoie un message. Sinon un
    // membre sans la rubrique de l'automatisme ferait taire un rappel ou une action de cette rubrique chez toute l'équipe.
    if ((row.table === 'flow_due' || row.table === 'flow_times') && !gone) return this.firesNeed(row, rule);
    const claimed = gone ? null : this.claimNeed(row, rule);
    if (claimed) return claimed;
    const need = this.place(row, rule, this.wanted(row, rule));
    const work = this.workNeed(row);
    if ('code' in work) return work;
    return 'code' in need ? need : need.map((all) => [...all, ...work]);
  }

  private toldNeed(row: TeamRow): Need | Refusal {
    const cited = valueOf(row, 'entity_id');
    const id = typeof cited === 'string' ? cited : null;
    const place = this.toldPlace(row);
    switch (place) {
      case 'trace':
        return [[]];
      case 'owner':
        return { code: 'owner' };
      case 'station':
        return { code: 'unexpected', table: 'events' };
      case 'emptied':
        return [this.every('delete')];
      case 'item':
        return this.ofTypes('events', [this.lot.itemType(id)], 'edit');
      case 'link': {
        const link: TeamRow = { ...row, table: 'links', key: [id ?? ''] };
        return this.linkEnds(link).length === 0 ? { code: 'unknown', table: 'events' } : this.linkNeed(link, 'edit');
      }
      default:
        return [[{ rubric: place, right: 'edit' }]];
    }
  }

  private toldPlace(row: TeamRow): JournalPlace {
    return journalPlace(String(valueOf(row, 'entity_kind') ?? ''), String(valueOf(row, 'action') ?? ''), this.author.edition);
  }

  private wanted(row: TeamRow, rule: ProjectTableRule): TeamCellRight {
    if (rule.isArchive) {
      const id = String(row.key[0]);
      const due = row.table === 'board_archived_cards' && (row.kind === 'insert' ? this.dueArchived.has(id) || this.dueWithdrawn.has(id) : isGone(row) && this.dueReturned.has(id));
      return due ? 'edit' : 'delete';
    }
    if (isGone(row)) return rule.remove;
    if (row.table === 'card_comments') return 'edit';
    if (row.table === 'doc_review_circuits' && valueOf(row, 'state') === 'withdrawn') return 'delete';
    // Une avance par statut met à la corbeille la carte suivante quand on l'annule.
    if (row.table === 'items' && this.dueWithdrawn.has(String(row.key[0]))) return 'edit';
    // Remettre ce qui a été supprimé, c'est le faire revenir.
    if (row.kind === 'insert' && rule.remove === 'delete' && this.wasBorn(row, rule)) return 'delete';
    return row.kind === 'update' && row.cells.some((c) => rule.hides?.includes(c.column)) ? 'delete' : 'edit';
  }

  /**
   * Droits de qui déclenche légitimement l'automatisme cité par la marque « déjà traitée » : la Modification de tout ce qu'il écrit, et le
   * Pilotage s'il envoie un message. Illisible (automatisme inconnu ou mal formé) : refus, jamais un passage silencieux (D-893).
   */
  private firesNeed(row: TeamRow, rule: ProjectTableRule): Need | Refusal {
    const flowId = this.lot.birth(row.table, rule.key, row.key, 'flow');
    const seen = typeof flowId === 'string' ? this.facts.seen('flows', [flowId]) : null;
    const spec = seen && seen !== 'gone' ? seen.spec : null;
    const steps = typeof spec === 'string' ? workOf(spec, 'spec') : null;
    if (!steps) return { code: 'unknown', table: row.table };
    const base = this.ofTypes(row.table, steps.types, 'edit');
    if ('code' in base) return base;
    return steps.message ? base.map((all) => [...all, { rubric: 'pilotage', right: 'edit' }]) : base;
  }

  /**
   * De même pour les règles et les répétitions d'un tableau (D-1040) : la marque ou l'exécution posée empêche la même chose de se refaire ailleurs.
   * Elle demande donc de pouvoir faire ce qu'elle dit fait. `null` : rien de plus que la règle de la table.
   */
  private claimNeed(row: TeamRow, rule: ProjectTableRule): Need | Refusal | null {
    const read = (column: string): TeamValue => this.lot.birth(row.table, rule.key, row.key, column);
    const before = (table: string, column: string): SeenRow | null => {
      const id = read(column);
      const seen = typeof id === 'string' ? this.facts.seen(table, [id]) : null;
      return seen === 'gone' ? null : seen;
    };
    const unknown: Refusal = { code: 'unknown', table: row.table };
    if (row.table === 'rule_fired') {
      const spec = before('automation_rules', 'rule')?.spec;
      const steps = typeof spec === 'string' ? workOf(spec, 'spec') : null;
      // Tous les gestes d'une règle portent sur la carte citée.
      return steps ? this.ofTypes(row.table, [this.lot.itemType(read('card'))], steps.archives ? 'delete' : 'edit') : unknown;
    }
    if (row.table === 'rule_runs') {
      // Une règle qui n'a pas agi se note sans rien retenir ; toute autre exécution compte dans le plafond de l'heure du projet.
      return row.kind === 'insert' && valueOf(row, 'status') === 'skipped' ? null : this.ofTypes(row.table, [this.lot.itemType(read('card'))], 'edit');
    }
    if (row.table !== 'automation_runs' || row.kind !== 'insert') return null;
    const kind = valueOf(row, 'source_kind');
    if (kind === 'repeat') {
      const template = before('automation_card_repeats', 'source_id')?.template_id;
      return typeof template === 'string' ? this.ofTypes(row.table, [this.templateType(template)], 'edit') : unknown;
    }
    if (kind !== 'due') return null;
    // La carte de la série, pas celle que dit l'exécution.
    const card = before('automation_due_repeats', 'source_id')?.target_card;
    return typeof card === 'string' ? this.ofTypes(row.table, [this.lot.itemType(card)], 'edit') : unknown;
  }

  private place(row: TeamRow, rule: ProjectTableRule, right: TeamCellRight): Need | Refusal {
    const place = rule.place;
    switch (place.at) {
      case 'rubric':
        return [[{ rubric: place.rubric, right }]];
      case 'some':
        // Une Modification quelque part se contrôle une fois pour tout le lot ; une Suppression se cherche ici.
        return right === 'edit' ? [[]] : TEAM_RUBRICS.map((rubric) => [{ rubric, right }]);
      case 'every':
        return [this.every(right)];
      case 'owner':
        return { code: 'owner' };
      case 'item': {
        if (row.table === 'links') return this.linkNeed(row, right);
        const ids = place.columns.map((c) => this.lot.birth(row.table, rule.key, row.key, c));
        return this.ofTypes(row.table, ids.map((id) => this.lot.itemType(id)), right);
      }
      case 'type':
        return this.ofType(row, rule, place, right);
    }
  }

  /** Les deux bouts, sauf avec une réunion : un point de l'ordre du jour ou une suite de réunion est un détail de l'un ou de l'autre. */
  private linkNeed(row: TeamRow, right: TeamCellRight): Need | Refusal {
    const types = this.linkEnds(row).map((id) => this.lot.itemType(id));
    const known = this.method()?.traits;
    if (!types.some((t) => t !== null && rubricOfTraits(known?.get(t) ?? []) === 'reunions')) return this.ofTypes(row.table, types, right);
    const each = types.map((t) => this.ofTypes(row.table, [t], 'edit'));
    return each.find((n): n is Refusal => 'code' in n) ?? (each as Need[]).flat();
  }

  /**
   * Un automatisme agit chez la personne dont le geste le réveille, avec ses droits à elle : le régler, ou le remettre en service, demande aussi le
   * droit de tout ce qu'il écrit. Sinon, il ferait faire à un collègue ce que son auteur ne peut pas faire. `[]` : rien de plus.
   */
  private workNeed(row: TeamRow): readonly MissingRight[] | Refusal {
    const work = ACTING_TABLES[row.table]?.does;
    if (!work || isGone(row)) return [];
    const before = row.kind === 'update' ? this.shownTo(row) : null;
    if (before && row.cells.every((c) => isIdle(c, before))) return [];
    const first = valueOf(row, work) ?? before?.[work];
    const view = valueOf(row, 'view_key') ?? before?.view_key;
    // Une ligne vidée après une suppression définitive : elle n'agit plus.
    if (typeof first !== 'string') return [];
    const need = (types: readonly (string | null)[], right: TeamCellRight): readonly MissingRight[] | Refusal => {
      const n = this.ofTypes(row.table, types, right);
      return 'code' in n ? n : n[0]!;
    };
    if (row.table === 'automation_due_repeats') return need([this.lot.itemType(first)], 'edit');
    if (row.table === 'automation_card_repeats') return need([this.templateType(first)], 'edit');
    const steps = workOf(first, work);
    if (!steps) return { code: 'unexpected', table: row.table };
    if (row.table === 'flows') return need(steps.types, 'edit');
    const right = steps.archives ? 'delete' : 'edit';
    const cards = typeof view === 'string' ? this.boardTypes(view) : null;
    if (cards === null) return this.every(right);
    return need([...cards, ...(steps.template === null ? [] : [this.templateType(steps.template)])], right);
  }

  private shownTo(row: TeamRow): SeenRow | null {
    const seen = this.seen(row);
    return seen === 'gone' ? null : seen;
  }
  private seen(row: TeamRow): SeenRow | 'gone' | null {
    if (!this.views.has(row)) this.views.set(row, this.facts.seen(row.table, row.key));
    return this.views.get(row)!;
  }

  private templateType(id: string): string | null {
    const type = this.lot.birth('board_card_templates', ['id'], [id], 'type_key');
    return typeof type === 'string' ? type : null;
  }

  /** Types des cartes d'un tableau : ceux de la méthode, ou d'un tableau ajouté au projet. `null` : tableau inconnu. */
  private boardTypes(view: string): readonly string[] | null {
    const known = this.method()?.boards.get(view);
    if (known) return known;
    const id = addedBoardId(view);
    if (id === null) return null;
    const row = this.lot.find('board_extra', [id]);
    const keys = row?.kind === 'insert' ? valueOf(row, 'type_keys') : this.facts.seen('board_extra', [id]);
    try {
      const types: unknown = JSON.parse(String(typeof keys === 'object' ? keys?.type_keys : keys));
      return Array.isArray(types) && types.every((t) => typeof t === 'string') ? types : null;
    } catch {
      return null;
    }
  }

  private ofType(row: TeamRow, rule: ProjectTableRule, place: Extract<RowPlace, { at: 'type' }>, right: TeamCellRight): Need | Refusal {
    let type: TeamValue;
    if (place.via) {
      const parent = this.lot.birth(row.table, rule.key, row.key, place.via.column);
      type = typeof parent === 'string' ? this.lot.birth(place.via.table, ['id'], [parent], place.column) : null;
    } else type = row.table === 'items' ? this.lot.itemType(row.key[0] ?? null) : this.lot.birth(row.table, rule.key, row.key, place.column);
    const need = this.ofTypes(row.table, [typeof type === 'string' ? type : null], right);
    const fromMeeting = row.table === 'proposals' && !isGone(row) && this.lot.birth(row.table, rule.key, row.key, 'source_kind') === FROM_MEETING;
    return 'code' in need || !fromMeeting ? need : [...need, [{ rubric: 'reunions', right: 'edit' }]];
  }

  /** Un type que la méthode ne connaît plus demande toutes les rubriques d'éléments : rien ne dit laquelle est la sienne. */
  private ofTypes(table: string, types: readonly (string | null)[], right: TeamCellRight): Need | Refusal {
    const known = this.method()?.traits;
    if (!known || types.some((t) => t === null)) return { code: 'unknown', table };
    return [
      types.flatMap((t) => {
        const traits = known.get(t!);
        return traits ? [{ rubric: rubricOfTraits(traits), right }] : this.every(right);
      }),
    ];
  }

  private method(): MethodFacts | null {
    if (this.known === undefined) this.known = this.facts.projectMethod(this.scope.id);
    return this.known;
  }

  private every(right: TeamCellRight): MissingRight[] {
    return ELEMENT_RUBRICS.map((rubric) => ({ rubric, right }));
  }
}

/** Ce que dit un avis de relecture. */
const VERDICT: ReadonlySet<string> = new Set(['verdict', 'reason', 'change_cause', 'source', 'inscribed', 'given_by_actor_id', 'given_at', 'given_as', 'received_on']);

/** Colonnes d'un automatisme qui ne changent rien à ce qu'il fait. Toute autre se juge, sauf pour l'arrêter. */
export const LABELS: ReadonlySet<string> = new Set(['name', 'title', 'position', 'archived_by', 'updated_at', 'updated_by']);

/** Cette écriture nomme, range ou arrête l'automatisme, ou suit le nouveau nom d'une personne : elle ne lui fait rien faire de plus. */
function isIdle(cell: TeamCell, before: SeenRow): boolean {
  const value = shown(cell);
  if (LABELS.has(cell.column) || value === (before[cell.column] ?? null)) return true;
  if (cell.column === 'enabled') return value === 0;
  if (cell.column === 'paused') return value === 1;
  if (cell.column === 'archived_at' || cell.column === 'removed_at') return value !== null;
  if (cell.column !== 'spec' && cell.column !== 'steps') return false;
  const text = withoutPeople(value);
  return text !== null && text === withoutPeople(before[cell.column] ?? null);
}

/** Les gestes sans le nom des personnes qu'ils citent. */
export function withoutPeople(text: TeamValue): string | null {
  try {
    const read = (_: string, v: unknown): unknown => {
      const { kind, name } = (v ?? {}) as { kind?: unknown; name?: unknown };
      return (kind === 'person' || kind === 'assignee') && typeof name === 'string' ? { ...(v as object), name: '' } : v;
    };
    return typeof text === 'string' ? JSON.stringify(JSON.parse(text, read)) : null;
  } catch {
    return null;
  }
}

/** Gestes d'un automatisme, d'une règle ou d'un bouton. `types` : ce que change ou crée un automatisme ; un rappel n'écrit rien. `message` : il envoie un message (D-706). `null` : illisible. */
export function workOf(text: string, column: string): { types: string[]; archives: boolean; template: string | null; message: boolean } | null {
  try {
    const { typeKey, target, ...more } = JSON.parse(text) as { typeKey?: string; then?: unknown; otherwise?: unknown; steps?: unknown; target?: { template?: unknown } };
    const first = column === 'steps' ? more.steps : more.then;
    const other = more.otherwise ?? [];
    if (!Array.isArray(first) || !Array.isArray(other)) return null;
    const steps: unknown[] = [...first, ...other];
    const acts = steps as { kind: string; typeKey?: string }[];
    if (!acts.every((a) => typeof a.kind === 'string')) return null;
    const types = acts.flatMap((a) => (a.kind === 'remind' || a.kind === 'message' ? [] : [a.typeKey ?? typeKey ?? '']));
    if (!types.every((t) => typeof t === 'string')) return null;
    return { types: [...new Set(types)], archives: acts.some((a) => a.kind === 'archive'), template: typeof target?.template === 'string' ? target.template : null, message: acts.some((a) => a.kind === 'message') };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ Portée de l'équipe */

/** Peut tenir la liste des personnes : administrateur, responsable d'un projet, ou Modification sur tous les éléments d'un projet. */
const keepsPeople = (author: LotAuthor): boolean =>
  author.admin || [...author.projects.values()].some((p) => p.owner || ELEMENT_RUBRICS.every((r) => teamProfileRight(p.cells, r) !== 'read'));

/** Note les jours de travail d'une autre personne (D-136, D-1482) : un administrateur. Avant l'édition 4, qui tient la liste des personnes. */
export const writesOthersDays = (author: LotAuthor): boolean => (author.edition < 4 ? keepsPeople(author) : author.admin);

/**
 * Les jours de l'auteur lui-même. Leurs identifiants se tirent du nom de la personne : aucun ne se donne à une ligne d'un autre. Ce nom est l'un des siens dans
 * l'équipe, ou celui de sa fiche.
 */
function areOwnDays(row: TeamRow, author: LotAuthor, lot: LotReader, facts: RightsFacts): boolean {
  // Aucun écran n'écrit plus de compte ; il ferait compter ces jours pour quelqu'un d'autre.
  if ((valueOf(row, 'account') ?? null) !== null) return false;
  const id = String(row.key[0]);
  const person = id.split('|')[0]!;
  if (row.table !== 'workcal_people' && lot.birth(row.table, ['id'], row.key, 'person') !== person) return false;
  const name = lot.birth('workcal_people', ['id'], [person], 'name');
  if (typeof name !== 'string' || facts.workdaysId(name) !== person) return false;
  const card = author.personId === null ? null : facts.value('people', [author.personId], 'name');
  return author.names.has(memberNameKey(name)) || (typeof card === 'string' && memberNameKey(card) === memberNameKey(name));
}

/** Fait entrer dans l'équipe une méthode ou un modèle dont un de ses projets se sert. */
export const contributes = (author: LotAuthor): boolean => [...author.projects.values()].some((p) => p.owner || editsSomething(p));

/**
 * Tient l'annuaire des fournisseurs (D-1207) : un administrateur, ou qui a reçu ce droit de l'un d'eux. Un droit sur un projet n'y suffit pas, puisque chacun
 * partage les siens. Édition 1 (D-855) : la Modification sur le Budget d'un projet partagé, ou sa responsabilité.
 */
export const handlesProcurement = (author: LotAuthor): boolean => (author.edition < 2 ? followsProcurement(author) : author.admin || author.suppliers);
/** Suit des achats : la Modification sur le Budget d'un projet partagé, sa responsabilité, le droit « Fournisseurs », ou administrateur. */
export const followsProcurement = (author: LotAuthor): boolean =>
  author.admin || author.suppliers || [...author.projects.values()].some((p) => p.owner || teamProfileRight(p.cells, 'budget') !== 'read');

/**
 * Un avis se range par la personne à qui il s'adresse. Qui a annulé sa réservation ne l'efface qu'en la lui remettant, du même geste ; administrateur compris.
 * Adressé à un membre inconnu (le profil d'avant l'équipe), il est à qui le lit.
 */
function takesNotice(row: TeamRow, keys: readonly string[], column: string, author: LotAuthor, lot: LotReader): boolean {
  if (row.kind === 'insert') return false;
  const to = lot.birth(row.table, keys, row.key, column);
  // Que l'auteur dit ne pas connaître : rien ne prouve que l'avis était pour lui.
  if (typeof to !== 'string') return true;
  if (to === author.memberId || !author.members.has(to)) return false;
  if (!isGone(row)) return row.cells.some((c) => c.column === column && shown(c) !== to);
  return !lot.rows.some((r) => r.table === 'bookings_slots' && r.kind === 'insert' && valueOf(r, 'created_by_member') === to);
}

function judgeTeamRow(row: TeamRow, author: LotAuthor, lot: LotReader, facts: RightsFacts): Refusal | null {
  const rule = Object.hasOwn(TEAM_TABLE_RULES, row.table) ? TEAM_TABLE_RULES[row.table]! : null;
  if (!rule || row.key.length !== rule.key.length || row.kind === 'purge') return { code: 'unexpected', table: row.table };
  const unexpected: Refusal = { code: 'unexpected', table: row.table };
  if (row.cells.some((c) => ('large' in c || c.key !== undefined) && PLAIN_COLUMNS[row.table]!.has(c.column))) return unexpected;
  if (row.kind === 'update' && row.cells.some((c) => rule.key.includes(c.column) || rule.published?.includes(c.column))) return unexpected;
  if (row.kind === 'insert') {
    if (rule.key.some((column, i) => (valueOf(row, column) ?? row.key[i]) !== row.key[i])) return unexpected;
    // Recréer une ligne connue la réécrirait : une version publiée jamais, un modèle seulement par un administrateur.
    if ((rule.published || (rule.who === 'add' && !author.admin)) && lot.known(row)) return unexpected;
  }
  // Une salle se retire de la liste ; effacée, elle emporterait ses réservations chez les uns et pas chez les autres.
  if ((row.table === 'people' || row.table === 'bookings_things') && isGone(row)) return unexpected;
  if (!hasSoundValues(row, rule.key, author.edition)) return { code: 'value', table: row.table };
  if (rule.addressee && author.edition >= 2 && takesNotice(row, rule.key, rule.addressee, author, lot)) return unexpected;
  if (author.admin) return null;
  switch (rule.who) {
    case 'card': {
      if (author.personId === null || row.key[rule.key.indexOf(rule.ownPerson!)] !== author.personId) return { code: 'card' };
      // Ce nom désigne la personne dans tous les projets : pris à un autre membre, même antidaté, il lui prendrait son travail.
      const name = row.table === 'people' ? valueOf(row, 'name') : undefined;
      return name === undefined || (typeof name === 'string' && memberNameKey(name) === memberNameKey(author.name)) ? null : { code: 'cardName' };
    }
    case 'admin':
      return { code: 'admin' };
    case 'add':
      if (isGone(row) || row.cells.some((c) => row.kind === 'update' && !rule.shared?.includes(c.column))) return { code: 'admin' };
      return contributes(author) ? null : { code: 'adds' };
    case 'choice':
      return contributes(author) ? null : { code: 'adds' };
    case 'procurement':
      return handlesProcurement(author) ? null : { code: 'procurement' };
    case 'people': {
      // Le nom ou la personne d'une ligne se fixe à sa création.
      const moved = row.kind === 'update' && valueOf(row, rule.ownName!) !== undefined;
      if (author.edition >= 4) return !moved && areOwnDays(row, author, lot, facts) ? null : { code: 'days' };
      if (!moved && author.names.has(memberNameKey(String(lot.birth(row.table, rule.key, row.key, rule.ownName!))))) return null;
      if (isGone(row)) return { code: 'admin' };
      return writesOthersDays(author) ? null : { code: 'people' };
    }
  }
}

/* ------------------------------------------------------------------ Portée des administrateurs */

/** Demandes, programmes, essais et arbitrages du portefeuille (D-543) : l'auteur est administrateur, `lotAuthor` l'a vérifié. */
function judgeAdminRow(row: TeamRow, author: LotAuthor, lot: LotReader, facts: RightsFacts): Refusal | null {
  const unexpected: Refusal = { code: 'unexpected', table: row.table };
  if (!author.admin) return { code: 'admin' };
  // Un projet effacé pour de bon, sans rien d'autre : chacun le retire de ses arbitrages.
  if (row.table === 'projects') return row.kind === 'purge' && row.key.length === 1 && UUID_PATTERN.test(String(row.key[0])) && row.cells.length === 0 ? null : unexpected;
  const rule = Object.hasOwn(ADMIN_TABLE_RULES, row.table) ? ADMIN_TABLE_RULES[row.table]! : null;
  if (!rule || row.key.length !== rule.key.length || row.kind === 'purge' || (row.kind === 'delete' && !rule.remove)) return unexpected;
  if (row.cells.some((c) => c.key !== undefined || ('large' in c && PLAIN_COLUMNS[row.table]!.has(c.column)))) return unexpected;
  if (!hasSoundValues(row, rule.key)) return { code: 'value', table: row.table };
  if (row.kind === 'update') {
    const fixed = [...rule.key, ...(rule.signer ? [rule.signer] : []), ...(rule.settled ?? [])];
    return rule.frozen || row.cells.some((c) => fixed.includes(c.column)) ? unexpected : null;
  }
  if (row.kind !== 'insert') return null;
  if (rule.key.some((column, i) => (valueOf(row, column) ?? row.key[i]) !== row.key[i])) return unexpected;
  // Recréée, la décision d'un autre dirait autre chose sous le même identifiant.
  if (!rule.remove && lot.known(row)) return unexpected;
  if (rule.key.length === 1 && facts.madeByOther(String(row.key[0]))) return unexpected;
  if (rule.within && lot.find(rule.within.table, [row.key[rule.key.indexOf(rule.within.column)]!])?.kind !== 'insert') return unexpected;
  // Une ligne d'avant l'équipe garde le nom de qui l'a écrite ; une ligne faite ici se signe de son auteur.
  const name = rule.signer ? valueOf(row, rule.signer) : null;
  if (typeof name !== 'string' || !author.otherNames.has(memberNameKey(name))) return null;
  // Et une demande née dans l'équipe n'a pas de décision d'avant.
  const about = String(valueOf(row, 'request_id') ?? '');
  return [String(row.key[0]), about].some((id) => facts.made(id) || facts.madeByOther(id)) ? { code: 'otherName' } : null;
}

/** Accepte (`null`) ou refuse un lot de lignes. */
export function judgeLot(lot: JudgedLot, author: LotAuthor, facts: RightsFacts): Refusal | null {
  const reader = new LotReader(lot.rows, facts);
  if (reader.repeated) return { code: 'unexpected', table: reader.repeated.table };
  if (lot.scope.kind === 'team') {
    for (const row of lot.rows) {
      const refusal = judgeTeamRow(row, author, reader, facts);
      if (refusal) return refusal;
    }
    return null;
  }
  if (lot.scope.kind === 'admins') {
    for (const row of lot.rows) {
      const refusal = judgeAdminRow(row, author, reader, facts);
      if (refusal) return refusal;
    }
    return null;
  }
  const right = author.projects.get(projectKey(lot.scope));
  return right ? new ProjectJudge(lot.scope, author, right, reader, facts).judge() : { code: 'noAccess' };
}

/* ------------------------------------------------------------------ Dire le refus */

const listed = (parts: readonly string[]): string => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)!}`);

/** « la Suppression sur « Tâches » et « Risques » » : ce qui manque, par droit. */
export function missingRightsText(missing: readonly MissingRight[]): string {
  const by = (right: TeamCellRight): string => {
    const rubrics = missing.filter((m) => m.right === right).map((m) => `« ${TEAM_RUBRIC_LABELS[m.rubric]} »`);
    return rubrics.length === 0 ? '' : `la ${TEAM_RIGHT_LABELS[right]} sur ${rubrics.length >= ELEMENT_RUBRICS.length ? 'toutes les rubriques' : listed(rubrics)}`;
  };
  return [by('delete'), by('edit')].filter(Boolean).join(', et ');
}

const ASK = 'Demandez à la personne responsable du projet.';

/** Phrase montrée à la personne dont le geste est refusé, avant l'écriture. */
export function refusalMessage(refusal: Refusal, scope: TeamScope['kind'] = 'project'): string {
  if (scope === 'admins' && (refusal.code === 'unexpected' || refusal.code === 'unknown')) return 'Ce geste n’est pas possible dans le portefeuille partagé entre administrateurs : rien n’a été enregistré.';
  switch (refusal.code) {
    case 'right':
      return `Ce geste demande ${missingRightsText(refusal.missing)}. ${ASK}`;
    case 'readOnly':
      return `Ce projet vous est ouvert en Lecture. ${ASK}`;
    case 'noAccess':
      return `Ce projet partagé ne vous est pas ouvert. ${ASK}`;
    case 'owner':
      return 'Ce geste est réservé à la personne responsable du projet.';
    case 'admin':
      return 'Ce geste est réservé aux administrateurs de l’équipe.';
    case 'adds':
      return 'Ce geste vaut pour toute l’équipe : il faut pouvoir modifier un projet partagé, ou être administrateur.';
    case 'procurement':
      return 'L’annuaire des fournisseurs se change par les administrateurs de l’équipe et les personnes à qui ils ont donné ce droit. Demandez-leur le droit « Fournisseurs ».';
    case 'people':
      return 'La liste des personnes est tenue par les administrateurs et les responsables de projet.';
    case 'days':
      return 'Les jours de travail d’une personne se notent par elle-même, sous son nom dans l’équipe, ou par un administrateur de l’équipe.';
    case 'card':
      return 'La fiche d’un membre de l’équipe se change par cette personne, ou par un administrateur.';
    case 'cardName':
      return 'Votre nom dans l’équipe se change par un administrateur : demandez-lui.';
    case 'value':
      if (refusal.table === 'workcal_project_days') return PROJECT_DAYS_UNREADABLE;
      if (refusal.table.startsWith('workcal_')) return 'Des jours de travail ne se lisent pas, ou finissent avant de commencer : rien n’a été enregistré. Réglez-les de nouveau dans Paramètres, « Mes jours de travail ».';
      return 'Une valeur de cette saisie ne convient pas : un nom, une date ou une quantité. Rien n’a été enregistré.';
    case 'notYours':
      return 'Seule la personne qui a écrit ce texte peut le changer.';
    case 'notReviewer':
      return 'Chaque relecteur donne son visa lui-même. La personne responsable du projet peut inscrire celui qu’elle a reçu.';
    case 'otherName':
      return 'Le nom de votre profil est celui d’un autre membre de l’équipe. Changez-le dans les Paramètres, puis recommencez.';
    case 'noPerson':
      return 'Pour valider des temps, demandez d’abord à un administrateur de vous relier à votre fiche de personne.';
    case 'ownVisa':
      return 'Une autre personne doit valider vos temps.';
    case 'keptVisa':
      return 'Une autre personne doit retirer le visa posé sur vos temps.';
    case 'unexpected':
    case 'unknown':
      return 'Ce geste n’est pas possible dans un projet partagé : rien n’a été enregistré.';
  }
}

/** Droit d'une personne sur une rubrique d'un projet : ce que l'écran montre et grise. */
export const rightOn = (right: ProjectRight, rubric: TeamRubric): TeamRight => (right.owner ? 'delete' : teamProfileRight(right.cells, rubric));
