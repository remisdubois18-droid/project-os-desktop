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
import { TEAM_RIGHT_LABELS, TEAM_RUBRIC_LABELS, TEAM_RUBRICS, teamProfileRight, teamRightAtLeast, type TeamCellRight, type TeamProfileCells, type TeamRight, type TeamRubric } from '../profiles';
import { ELEMENT_RUBRICS, rubricOfTraits } from './rubrics';
import { FIXED_COLUMNS, PROJECT_TABLE_RULES, TEAM_TABLE_RULES, type ProjectTableRule, type RowPlace } from './tables';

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
  name: string;
  /** Administrateur de l'équipe. Dans un projet, il n'a que l'accès qui lui est donné : il peut se nommer responsable, et cela se voit. */
  admin: boolean;
  /** Noms des autres membres (`memberNameKey`) : une ligne ne se signe pas de l'un d'eux. */
  otherNames: ReadonlySet<string>;
  /** Droit dans chaque projet partagé qui lui est ouvert, par `projectKey`. */
  projects: ReadonlyMap<string, ProjectRight>;
}

export type RowKey = TeamRow['key'];
export interface MethodRef {
  key: string;
  version: string;
}

/**
 * Ce que l'auteur savait en écrivant le lot, **sans compter les lignes de ce lot** : les lignes nées dans les lots de la même portée que son
 * en-tête cite (`seen`), et dans ses propres lots d'avant. Jamais ce que cet ordinateur a reçu d'autre : deux ordinateurs rendraient sinon des
 * verdicts différents. `null` : inconnu de l'auteur. Une même clé née deux fois avec des colonnes fixes différentes est inconnue elle aussi.
 */
export interface RightsFacts {
  /** Une ligne de cette clé a existé, même retirée ou supprimée définitivement depuis. */
  known(table: string, key: RowKey): boolean;
  /** Valeur de naissance d'une colonne de `FACT_COLUMNS`. */
  value(table: string, key: RowKey, column: string): TeamValue;
  /** Type de naissance d'un élément, gardé après sa suppression définitive. */
  itemType(itemId: string): string | null;
  /** Méthode du projet telle que l'auteur du lot l'avait vue, sans les lignes du lot. */
  projectMethod(projectId: string): MethodRef | null;
  /** Traits de chaque type d'élément de cette version de méthode. */
  typeTraits(method: MethodRef): ReadonlyMap<string, readonly string[]> | null;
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
  /** Tenir la liste des personnes. */
  | { code: 'people' }
  /** Ligne signée du nom d'une autre personne, ou commentaire d'une autre personne. */
  | { code: 'notYours' }
  /** Ligne qui affiche le nom d'un autre membre. */
  | { code: 'otherName' }
  /** Valider ses propres temps. */
  | { code: 'ownVisa' }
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
  private traits: ReadonlyMap<string, readonly string[]> | null | undefined;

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
    if (this.purging && !this.purgeHolds()) return { code: 'unexpected', table: 'trash_purges' };
    const missing = new Map<TeamRubric, TeamCellRight>();
    for (const row of this.lot.rows) {
      const wrong = this.structure(row);
      if (wrong) return wrong;
      if (this.right.owner) continue;
      // Partager un projet, ou y reprendre un fichier de projet, envoie des lignes écrites avant l'équipe : le responsable seul signe pour un autre.
      if (!this.signed(row)) return { code: 'notYours' };
      if (this.takesName(row)) return { code: 'otherName' };
      const need = this.need(row);
      if ('code' in need) return need;
      // Plusieurs façons d'avoir le droit : aucune ne suffit, la première est dite.
      if (need.some((all) => !all.some((n) => lacks(this.right, n)))) continue;
      for (const n of need[0] ?? []) if (lacks(this.right, n) && missing.get(n.rubric) !== 'delete') missing.set(n.rubric, n.right);
    }
    if (this.purging && !this.right.owner) for (const n of this.every('delete')) if (lacks(this.right, n)) missing.set(n.rubric, n.right);
    if (missing.size > 0) return { code: 'right', missing: TEAM_RUBRICS.flatMap((rubric) => (missing.has(rubric) ? [{ rubric, right: missing.get(rubric)! }] : [])) };
    // Une trace seule, signée de son auteur, se dépose même en Lecture : exporter ou sauvegarder s'inscrit au Journal sans rien changer au projet.
    return this.right.owner || editsSomething(this.right) || this.lot.rows.every((r) => r.table === 'events') ? null : { code: 'readOnly' };
  }

  /** Une suppression définitive retire vraiment quelque chose, et n'efface pas plus de lignes du Journal qu'elle ne le dit. */
  private purgeHolds(): boolean {
    let said = 0;
    let erased = 0;
    let gone = 0;
    for (const row of this.lot.rows) {
      if (row.table === 'trash_purges' && row.kind === 'insert') said += Number(valueOf(row, 'events') ?? 0);
      else if (isGone(row)) gone += 1;
      else if (row.table === 'events' && row.kind === 'update') erased += 1;
    }
    return gone > 0 && erased <= said;
  }

  /* ---- Ce qui se contrôle pour tout le monde, responsable compris */

  private structure(row: TeamRow): Refusal | null {
    const rule = Object.hasOwn(PROJECT_TABLE_RULES, row.table) ? PROJECT_TABLE_RULES[row.table]! : null;
    const unexpected: Refusal = { code: 'unexpected', table: row.table };
    if (!rule || row.key.length !== rule.key.length) return unexpected;
    if (row.table !== 'events' && (this.scope.kind === 'time') !== (rule.scope === 'time')) return unexpected;
    if (row.kind === 'purge' && !this.purging && this.scope.kind !== 'time') return unexpected;
    const fixed = FIXED_COLUMNS[row.table]!;
    if (row.kind === 'update' && row.cells.some((c) => fixed.includes(c.column) || rule.key.includes(c.column))) return unexpected;
    if (row.kind === 'insert') {
      // La clé écrite deux fois doit dire la même chose, et une ligne déjà connue ne change pas de naissance.
      for (const [i, column] of rule.key.entries()) {
        const cell = valueOf(row, column);
        if (cell !== undefined && cell !== row.key[i]) return unexpected;
      }
      for (const column of fixed) {
        const known = this.facts.value(row.table, row.key, column);
        if (known !== null && known !== (valueOf(row, column) ?? null)) return unexpected;
      }
      const cited = this.cited(row, rule);
      if (cited) return cited;
      // Recréer une ligne connue la changerait sans passer par sa règle (sortir de la corbeille, réécrire une ligne figée). Seul un nouveau
      // partage du projet le fait.
      if (!this.right.owner && (rule.once || rule.hides || rule.frozen || rule.addAnywhere) && this.facts.known(row.table, row.key)) return unexpected;
    }
    if (row.table === 'events' && isGone(row)) return unexpected;
    // Un circuit terminé ou retiré ne se rouvre pas.
    if (row.table === 'doc_review_circuits' && row.kind === 'update' && valueOf(row, 'state') === 'open') return unexpected;
    if (row.kind === 'update' && rule.frozen) {
      if (!this.erasesOnly(row)) return unexpected;
      // Hors d'une suppression définitive : l'effacement de ce qui concerne une personne.
      if (!this.purging && !this.right.owner) return { code: 'owner' };
    }
    // Un lien part toujours d'un élément de son projet ; l'autre bout peut être d'un projet que l'auteur est seul à connaître.
    if (row.table === 'links' && this.lot.itemProject(this.lot.birth('links', rule.key, row.key, 'from_id')) !== this.scope.id) return { code: 'unknown', table: row.table };
    const project = this.lot.projectOf(row.table, row.key);
    if (project === null) return { code: 'unknown', table: row.table };
    return project === this.scope.id ? null : unexpected;
  }

  /** Les lignes citées à la création sont du même projet. Dans la portée des temps, l'élément n'est pas forcément connu : l'application le contrôle. */
  private cited(row: TeamRow, rule: ProjectTableRule): Refusal | null {
    for (const [column, table] of Object.entries(rule.parents ?? {})) {
      const parent = this.lot.birth(row.table, rule.key, row.key, column);
      if (parent === null) continue;
      const project = this.lot.projectOf(table, [parent]);
      if (project !== this.scope.id) return { code: project === null ? 'unknown' : 'unexpected', table: row.table };
    }
    return null;
  }

  /** Les bouts d'un lien qui sont dans ce projet, d'après ce que l'auteur en savait. */
  private linkEnds(row: TeamRow): TeamValue[] {
    return ['from_id', 'to_id'].map((c) => this.lot.birth('links', ['id'], row.key, c)).filter((id) => this.lot.itemProject(id) === this.scope.id);
  }

  /** Une ligne figée ne change que pour effacer ce qui concerne un objet supprimé définitivement. */
  private erasesOnly(row: TeamRow): boolean {
    if (row.table === 'events') {
      return row.cells.every((c) => c.key === undefined && (c.column === 'changes' ? shown(c) === '[]' : c.column === 'data' && isPurgedToken(shown(c))));
    }
    return this.purgedItems.size > 0 && row.table === 'project_baselines' && row.cells.every((c) => c.column === 'snapshot' || (c.column === 'change_id' && shown(c) === null));
  }

  /* ---- Au nom de qui */

  private signed(row: TeamRow): boolean {
    const rule = PROJECT_TABLE_RULES[row.table]!;
    const mine = (value: TeamValue | undefined): boolean => value === undefined || value === null || value === this.author.memberId;
    if (!isGone(row) && rule.actors?.some((c) => !mine(valueOf(row, c)))) return false;
    if (!rule.author) return true;
    // Une suppression définitive efface le Journal de ce qu'elle retire, et emporte les commentaires des éléments retirés.
    if (this.purging && row.table === 'events' && row.kind === 'update') return true;
    if (isGone(row) && this.purgedItems.has(String(this.lot.birth(row.table, rule.key, row.key, 'item_id')))) return true;
    return this.lot.birth(row.table, rule.key, row.key, rule.author) === this.author.memberId;
  }

  /** Le nom affiché s'écrit à côté de l'identifiant : il ne peut pas être celui d'un autre membre. */
  private takesName(row: TeamRow): boolean {
    const column = PROJECT_TABLE_RULES[row.table]!.signer;
    const name = row.kind === 'insert' && column ? valueOf(row, column) : null;
    return typeof name === 'string' && this.author.otherNames.has(memberNameKey(name));
  }

  /* ---- Ce que demande une ligne */

  private need(row: TeamRow): Need | Refusal {
    const rule = PROJECT_TABLE_RULES[row.table]!;
    const gone = isGone(row);
    if (rule.place.at === 'owner') return this.purging && row.kind === 'update' && row.cells.every((c) => c.column === 'snapshot') ? [[]] : { code: 'owner' };
    if (rule.ownerColumns && (row.kind !== 'update' || row.cells.some((c) => rule.ownerColumns!.includes(c.column)))) return { code: 'owner' };
    // Suppression définitive : elle demande déjà la Suppression sur tous les éléments, et emporte tout ce qui s'y rattache.
    if (this.purging && (gone || row.table === 'events' || rule.frozen)) return [[]];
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
      if (mine && row.kind !== 'purge') return [[]];
    }
    if (rule.addAnywhere && row.kind === 'insert') return [[]];
    // Sans la carte suivante créée ici, l'annuler mettrait plus tard à la corbeille une carte quelconque.
    if (row.table === 'automation_due_occurrences' && row.kind === 'insert' && !this.dueArchived.has(String(valueOf(row, 'card')))) {
      return this.ofTypes(row.table, ['card', 'next_card'].map((c) => this.lot.itemType(valueOf(row, c) ?? null)), 'delete');
    }
    return this.place(row, rule, this.wanted(row, rule));
  }

  private wanted(row: TeamRow, rule: ProjectTableRule): TeamCellRight {
    if (rule.isArchive) {
      const id = String(row.key[0]);
      const due = row.table === 'board_archived_cards' && (row.kind === 'insert' ? this.dueArchived.has(id) || this.dueWithdrawn.has(id) : isGone(row) && this.dueReturned.has(id));
      return due ? 'edit' : 'delete';
    }
    // Les temps d'un élément supprimé définitivement partent dans un lot à part, sans la trace de cette suppression.
    if (row.kind === 'purge') return 'delete';
    if (isGone(row)) return rule.remove;
    if (row.table === 'card_comments') return 'edit';
    if (row.table === 'doc_review_circuits' && valueOf(row, 'state') === 'withdrawn') return 'delete';
    // Une avance par statut met à la corbeille la carte suivante quand on l'annule.
    if (row.table === 'items' && row.kind === 'update' && this.dueWithdrawn.has(String(row.key[0])) && valueOf(row, 'deleted_at') !== null) return 'edit';
    const hides = row.cells.some((c) => rule.hides?.includes(c.column) && (row.kind === 'update' || shown(c) !== null));
    return hides ? 'delete' : 'edit';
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
    const known = this.methodTypes();
    if (!types.some((t) => t !== null && rubricOfTraits(known?.get(t) ?? []) === 'reunions')) return this.ofTypes(row.table, types, right);
    const each = types.map((t) => this.ofTypes(row.table, [t], 'edit'));
    return each.find((n): n is Refusal => 'code' in n) ?? (each as Need[]).flat();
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
    const known = this.methodTypes();
    if (!known || types.some((t) => t === null)) return { code: 'unknown', table };
    return [
      types.flatMap((t) => {
        const traits = known.get(t!);
        return traits ? [{ rubric: rubricOfTraits(traits), right }] : this.every(right);
      }),
    ];
  }

  private methodTypes(): ReadonlyMap<string, readonly string[]> | null {
    if (this.traits === undefined) {
      const method = this.facts.projectMethod(this.scope.id);
      this.traits = method ? this.facts.typeTraits(method) : null;
    }
    return this.traits;
  }

  private every(right: TeamCellRight): MissingRight[] {
    return ELEMENT_RUBRICS.map((rubric) => ({ rubric, right }));
  }
}

/** Nom d'un membre, sans ce qui ne se voit pas : casse, espaces, composition des accents. */
export const memberNameKey = (name: string): string => name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr');

/**
 * Effacer un projet efface aussi sa trace dans le Journal des autres projets. Hors du responsable, cet effacement reste sur l'ordinateur : il ne
 * part pas, et le reste du geste se juge sans lui.
 */
export function withoutLocalErasures(lot: JudgedLot, author: LotAuthor): JudgedLot {
  if (lot.scope.kind !== 'project' || author.projects.get(projectKey(lot.scope))?.owner || lot.rows.some((r) => r.table === 'trash_purges')) return lot;
  return { scope: lot.scope, rows: lot.rows.filter((r) => !(r.table === 'events' && r.kind === 'update' && isPurgedToken(valueOf(r, 'data') ?? null))) };
}

/** Jeton laissé à la place du contenu d'un événement effacé (`PurgedEventData`). */
function isPurgedToken(value: TeamValue): boolean {
  if (typeof value !== 'string' || value.length > 200) return false;
  try {
    const data = JSON.parse(value) as Record<string, unknown> | null;
    return typeof data === 'object' && data !== null && Object.keys(data).length === 1 && typeof data.purged === 'string';
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ Portée de l'équipe */

/** Peut tenir la liste des personnes : administrateur, responsable d'un projet, ou Modification sur tous les éléments d'un projet. */
export const keepsPeople = (author: LotAuthor): boolean =>
  author.admin || [...author.projects.values()].some((p) => p.owner || ELEMENT_RUBRICS.every((r) => teamProfileRight(p.cells, r) !== 'read'));

const ownsProject = (author: LotAuthor): boolean => [...author.projects.values()].some((p) => p.owner);

function judgeTeamRow(row: TeamRow, author: LotAuthor, lot: LotReader): Refusal | null {
  const rule = Object.hasOwn(TEAM_TABLE_RULES, row.table) ? TEAM_TABLE_RULES[row.table]! : null;
  if (!rule || row.key.length !== rule.key.length || row.kind === 'purge') return { code: 'unexpected', table: row.table };
  const unexpected: Refusal = { code: 'unexpected', table: row.table };
  if (row.kind === 'update' && row.cells.some((c) => rule.key.includes(c.column) || rule.published?.includes(c.column))) return unexpected;
  if (row.kind === 'insert') {
    if (rule.key.some((column, i) => (valueOf(row, column) ?? row.key[i]) !== row.key[i])) return unexpected;
    // Recréer une ligne connue la réécrirait : une version publiée jamais, un modèle seulement par un administrateur.
    if ((rule.published || (rule.who === 'add' && !author.admin)) && lot.known(row)) return unexpected;
  }
  if (author.admin) return null;
  switch (rule.who) {
    case 'admin':
      return { code: 'admin' };
    case 'add':
      return row.kind === 'insert' && ownsProject(author) ? null : { code: 'admin' };
    case 'people': {
      const own = rule.ownName !== undefined && lot.birth(row.table, rule.key, row.key, rule.ownName) === author.name && !(row.kind === 'update' && valueOf(row, rule.ownName) !== undefined);
      if (own) return null;
      if (isGone(row)) return { code: 'admin' };
      return keepsPeople(author) ? null : { code: 'people' };
    }
  }
}

/** Accepte (`null`) ou refuse un lot de lignes. */
export function judgeLot(lot: JudgedLot, author: LotAuthor, facts: RightsFacts): Refusal | null {
  const reader = new LotReader(lot.rows, facts);
  if (reader.repeated) return { code: 'unexpected', table: reader.repeated.table };
  if (lot.scope.kind === 'team') {
    for (const row of lot.rows) {
      const refusal = judgeTeamRow(row, author, reader);
      if (refusal) return refusal;
    }
    return null;
  }
  // Ce que seuls les administrateurs lisent : rien n'y part tant que le propriétaire du produit ne l'a pas décidé.
  if (lot.scope.kind === 'admins') return lot.rows.length === 0 ? null : { code: 'unexpected', table: lot.rows[0]!.table };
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
export function refusalMessage(refusal: Refusal): string {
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
    case 'people':
      return 'La liste des personnes est tenue par les administrateurs et les responsables de projet.';
    case 'notYours':
      return 'Seule la personne qui a écrit ce texte peut le changer.';
    case 'otherName':
      return 'Le nom de votre profil est celui d’un autre membre de l’équipe. Changez-le dans les Paramètres, puis recommencez.';
    case 'noPerson':
      return 'Pour valider des temps, demandez d’abord à un administrateur de vous relier à votre fiche de personne.';
    case 'ownVisa':
      return 'Une autre personne doit valider vos temps.';
    case 'unexpected':
    case 'unknown':
      return 'Ce geste n’est pas possible dans un projet partagé : rien n’a été enregistré.';
  }
}

/** Droit d'une personne sur une rubrique d'un projet : ce que l'écran montre et grise. */
export const rightOn = (right: ProjectRight, rubric: TeamRubric): TeamRight => (right.owner ? 'delete' : teamProfileRight(right.cells, rubric));
