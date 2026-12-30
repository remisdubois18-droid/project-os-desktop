/**
 * Changements d'une équipe sur ce poste (D-532) : ce que chaque geste écrit devient un lot, dans la même transaction que le geste ; ce qui arrive des autres
 * est rangé au registre, jugé à son tour, puis montré. Ne connaît ni le transport, ni les clés, ni les droits : `TeamLaw` les représente.
 */
import { PosError } from '../../../../core/contracts/errors';
import { TEAM_LIMITS, teamOpProblem, teamScopeKey, type TeamAct, type TeamCell, type TeamHeader, type TeamHeads, type TeamOp, type TeamRow, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import type { FieldValues } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { applyFormulas } from '../../../../core/domain/expressions';
import { applyFieldPatch } from '../../../../core/domain/fields';
import { findType } from '../../../../core/domain/method-model';
import { toolFields } from '../../../../core/domain/tool-fields';
import { newId, setIdMaker } from '../../../../core/domain/ids';
import { hasTeamRight } from '../../../../core/domain/project-writable';
import { foldText } from '../../../../core/domain/text';
import type { TeamActOp } from '../../../../core/team/acts';
import { SEALED_TABLES } from '../../../../core/team/sealed';
import { formatHlc, initialHlc, isAhead, parseHlc, receive, tick } from '../../../../core/team/hlc';
import { extendHeads, forkedDevices, isWellDated, knewOp, sawOp, seqsOf, type OpRef } from '../../../../core/team/merge';
import type { TrashPort } from '../../../../core/trash/port';
import { sha256 } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { fieldIssues } from '../../core/items';
import { teamHere } from '../rights/port';
import { ADMINS, ADMIN_TABLES, PARENT_COLUMNS, erasedProjectRow, erasedProjects, isErasureToTell, projectOwners } from './admin-scope';
import { Arranger, NO_METHOD, type FieldReader, type Place } from './arrange';
import { arrive, isArriving, settleArrival } from './arrival';
import { Capture, openAs, partsOf, type Captured } from './capture';
import { doubtReceived } from '../files/provenance';
import type { Catalog, ExchangedTable, Row } from './catalog';
import { hasHugeNumber, isLargeFit, rowsProblem } from './check';
import { cellId, foldRow } from './fold';
import { homeOf } from './ownership';
import { cardIdOf, cite, isTeamCard, peopleAt, peopleIn, settleCard, type Citation } from './people-cards';
import { TRASHED } from './purged';
import { idMark, keyText, keyValues, Register, type Head, type OpHeader, type WaitingOp } from './register';
import { tidyScope, type ScopeReports } from './tidy';
import { timesOf } from './time-rows';
import { timeScopeOf } from './time-scope';
import { keepTwinMethods, mendTwinMethods, type TwinPort } from './twin-methods';

/** Un geste à juger, tous ses morceaux ensemble. `refs` : ses lots ; rien de ce qu'ils disent ne doit servir à les juger. */
export interface JudgedLot {
  scope: TeamScope;
  refs: OpRef[];
  deviceId: string;
  memberId: string;
  /** Listes entières du premier morceau. `teamSeen` comprend les lots de l'auteur ; vide dans la portée « équipe », où `seen` suffit. */
  seen: TeamSeen;
  teamSeen: TeamSeen;
  /** Date du premier morceau. */
  stamp: string;
  rows: TeamRow[];
  acts: TeamAct[];
}
type Viewed = Pick<JudgedLot, 'scope' | 'refs' | 'seen' | 'teamSeen' | 'stamp'>;

/** Règles de l'équipe, tenues par les lots « membres » et « droits ». */
/** Lots déjà jugés d'un ordinateur, à juger de nouveau à partir de `from`. */
export interface Reopened {
  scope: string;
  deviceId: string;
  from: number;
}

export interface TeamLaw {
  /**
   * `null` : accepté ; sinon la raison du refus, en une phrase que la personne lit telle quelle. Ne dépend que des lots que l'auteur avait reçus et des actes connus ici. D'une valeur, seuls comptent les
   * identifiants (`birthFacts`) et ce que garde `erasedCell` : le reste d'une ligne effacée pour de bon arrive vide quand on la juge de nouveau.
   */
  judge(lot: JudgedLot): string | null;
  /** Colonne que ces règles réservent : confirmer une ligne n'en écrit aucune. */
  guards(table: string, column: string): boolean;
  /** Ce lot est déjà écarté : double reconnu, ou coupure. */
  isOut(scope: TeamScope, ref: OpRef): boolean;
  /** Après un lot de l'équipe : lots déjà jugés à juger de nouveau, à partir de `from`. */
  reopened(lot: JudgedLot): Reopened[];
  /** De même, depuis que l'équipe tenait à ces lots-là. */
  between(before: readonly TeamActOp[]): Reopened[];
  /** Ce lot peut-il faire naître une ligne ? Celui qu'on écarte n'est pas tenu partout, ou pas dans la même version : il ne dit rien. */
  mayBear(scope: TeamScope, ref: OpRef): boolean;
}

export type WaitReason = 'before' | 'clock' | 'fork' | 'version' | 'text' | 'part' | 'fault';
export type RefusalKind = 'malformed' | 'dated' | 'rights';

export interface Unsealed {
  scope: TeamScope;
  header: Pick<TeamHeader, 'scope' | 'deviceId' | 'seq' | 'previous' | 'stamp' | 'seen' | 'teamSeen'>;
  op: TeamOp;
}
export interface ReceivedOp {
  header: TeamHeader;
  /** `null` : fermé avec la bonne clé, mais illisible. Il compte comme reçu, sans effet. */
  op: TeamOp | null;
  /** Empreinte de l'enveloppe. */
  sha256: string;
}

/** Geste d'ici mis de côté, à redonner sous une autre identité (`setAside`). */
export interface AsideOp {
  scope: string;
  gestureId: string;
  method: string;
  at: string;
  /** Ce que son auteur avait reçu dans cette portée, ses propres lots d'alors compris. */
  seen: TeamSeen;
  rows: TeamRow[];
  files: TeamOp['files'];
}
/** Ce qu'un lot dit du geste, quand ce n'est pas celui en cours. */
type WrittenAs = Partial<Pick<AsideOp, 'method' | 'at' | 'seen'>> & {
  /** Listes incomplètes, dans un lot vide seulement. */
  upTo?: { seen: TeamSeen; teamSeen: TeamSeen };
  /** Un geste que les droits refusent reste au registre, refusé ; ses lignes s'ajoutent ici, à remettre en accord. */
  refused?: Place[];
};

const TEAM = 'team';
/** Lignes rangées par transaction à la réception : l'écran reste disponible entre deux. */
const CHUNK_ROWS = 2_000;
const NOBODY: Head = { seq: 0, sha256: null, stamp: '', seen: {}, teamSeen: {} };

/** Ferme, dans la transaction du geste, les notes des temps et les taux qu'il a changés (`sealed/vault.ts`). */
export interface Sealer {
  /** Avant de noter qui le projet cite. */
  sealRates(): void;
  /** Juste avant le relevé. */
  sealNotes(touched: readonly { table: ExchangedTable; key: string; isNew: boolean }[]): void;
  /**
   * Le projet se partage ou se suit de nouveau. `fresh` : rien n'en a encore été échangé sous cette portée. `stoppedAt` : partagé de nouveau d'ici, le
   * partage s'étant arrêté à cette date.
   */
  share(projectId: string, how: { fresh: boolean; stoppedAt: string | null }): void;
  /** Note qu'un lot d'ici, refusé, portait fermée ; `null` : illisible, ou vide. */
  noteIn(row: TeamRow, rows: readonly TeamRow[]): string | null;
  /** Le projet se suit maintenant sous une autre portée : rien de fermé sous l'ancienne n'y vaut. */
  moved(projectId: string): void;
  /** Cet ordinateur quitte l'équipe. */
  leave(): void;
}

/** Empreinte des migrations appliquées ici (`TeamOp.schema`). */
export const schemaOf = (db: WorkspaceSession['db']): string => sha256(JSON.stringify(db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY id').map((r) => r.id)));

export class TeamChanges {
  readonly register: Register;
  private readonly capture: Capture;
  private readonly arranger: Arranger;
  private readonly schema: string;
  private law: TeamLaw | null = null;
  /** Cet ordinateur est retiré de l'équipe : ce que l'équipe avait en commun redevient le sien, et ne se relève plus. */
  private isAway: () => boolean = () => false;
  /** Transaction qui range ce qui est reçu : rien de ce qu'elle écrit n'est une saisie d'ici. */
  private receiving = false;
  /** Lignes à remettre en accord après le relevé du geste en cours : un acte écrit ici a changé un verdict. */
  private unsettled: Place[] = [];
  /** Gestes reçus dont l'application a échoué : ils attendent, sans retenir les autres ordinateurs. */
  private readonly faulty = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    readonly catalog: Catalog,
    trash: () => TrashPort,
    private readonly wallClock: () => number = () => Date.parse(s.clockNow()),
  ) {
    this.register = new Register(s.db);
    this.capture = new Capture(s.db, catalog, this.register);
    this.register.owners = () => projectOwners(this.teamOps(), teamHere(s)?.state ?? null);
    this.arranger = new Arranger(s.db, catalog, this.register, this.capture, trash, (n) => s.notify(n), () => this.mine(), (method) => this.readFields(method), (table, row, isMadeHere) => {
      doubtReceived(s.db, table, row);
      catalog.byName.get(table)?.received?.written?.(s.db, row, isMadeHere);
    });
    this.schema = schemaOf(s.db);
    this.afterErasing = () => trash().removeNotedFiles();
    if (this.register.writer()) this.start();
  }
  whenAway(isAway: () => boolean): void {
    this.isAway = isAway;
  }
  /** La personne de cet ordinateur administre-t-elle l'équipe ? */
  forAdmin(isAdmin: () => boolean): void {
    this.isAdmin = isAdmin;
  }
  private isAdmin: () => boolean = () => false;
  /** Peut-elle donner une méthode ou un modèle à l'équipe ? */
  forAdding(adds: () => boolean): void {
    this.adds = adds;
  }
  private adds: () => boolean = () => false;
  /** Ordinateur de retour, pas encore inscrit : ses lots gardent leur verdict jusqu'à `judgeAgain`, pour que rien ne quitte l'écran entre-temps. */
  whenReturning(isReturning: (writer: string) => boolean): void {
    this.isReturning = isReturning;
  }
  private isReturning: (writer: string) => boolean = () => false;
  /** Équipe dont les fiches de personnes prennent l'identifiant ; `mine` : celle du membre de cet ordinateur. */
  forTeam(teamId: () => string, mine: () => string | null): void {
    this.teamId = teamId;
    this.mine = mine;
  }
  private teamId: () => string = () => '';
  private mine: () => string | null = () => null;
  /** Attente sur deux versions d'un lot : ce lot-ci est-il déjà reconnu par l'équipe tel qu'il est ? Voir `TeamBook.isVouched`. */
  whenForked(isVouched: (scope: string, ref: OpRef) => boolean): void {
    this.isVouched = isVouched;
  }
  private isVouched: (scope: string, ref: OpRef) => boolean = () => false;
  /** Premier numéro dont deux versions sont prouvées, par portée et ordinateur (`TeamState.forkedFrom`). */
  forksFrom(read: () => (scope: string, deviceId: string) => number | null): void {
    this.readForks = read;
  }
  private readForks: () => (scope: string, deviceId: string) => number | null = () => () => null;
  /** Lu une fois par lecture de l'équipe : les lots d'un projet n'y changent rien. */
  private forks: ((scope: string, deviceId: string) => number | null) | null = null;
  private forkedFrom(scope: string, deviceId: string): number {
    return (this.forks ??= this.readForks())(scope, deviceId) ?? Infinity;
  }
  private readonly afterErasing: () => void;

  dispose(): void {
    if (this.register.writer()) setIdMaker(null);
    this.arranger.dispose();
  }

  useLaw(law: TeamLaw): void {
    this.faulty.clear();
    this.law = law;
  }

  /** Ce qui part fermé pour ses seuls lecteurs (D-544) ; absent tant que l'équipe n'est pas branchée au coffre. */
  useSealer(sealer: Sealer): void {
    this.sealer = sealer;
  }
  private sealer: Sealer | null = null;

  /* ---------------------------------------------------------------- Portées */

  /** Ce poste écrit sous cette identité. `scope` « équipe » ouverte du même coup. */
  begin(deviceId: string, memberId: string): void {
    this.s.tx(() => {
      const last = this.register.writer();
      this.register.setWriter(deviceId, memberId, last && last.deviceId === deviceId ? last.stamp : formatHlc({ ...parseHlc(last?.stamp ?? formatHlc(initialHlc(deviceId))), node: deviceId }));
      this.openScope({ kind: 'team' });
      this.capture.install();
      this.capture.drain();
    });
    this.start();
  }

  private start(): void {
    this.markIds();
    this.s.setTransactionHooks({
      afterBegin: () => {
        this.markIds();
        this.unsettled = [];
        // Une entrée dans l'équipe annulée avec sa transaction laisse ces crochets en place, sans équipe.
        if (this.register.writer()) this.capture.install();
      },
      beforeCommit: () => {
        if (this.receiving) return;
        this.commit();
        if (this.unsettled.length > 0) this.arranger.settle(this.unsettled.splice(0));
      },
    });
  }

  /** Les identifiants faits ici portent la marque de ce poste. */
  private markIds(): void {
    const writer = this.register.writer();
    setIdMaker(writer && idMark(writer.deviceId));
  }

  /** Quitter l'équipe : ce poste garde ses données, oublie le registre et n'échange plus rien. Revenir demande un nouvel identifiant d'ordinateur. */
  leave(): void {
    this.s.tx(() => {
      this.commit();
      if (this.unsettled.length > 0) this.arranger.settle(this.unsettled.splice(0));
      this.sealer?.leave();
      for (const t of ['team_scopes', 'team_seens', 'team_texts', 'team_writer', 'resources_project_rates', 'team_shown_notes', 'team_drawn_keys', ...SEALED_TABLES]) this.s.db.run(`DELETE FROM ${t}`);
    });
    setIdMaker(null);
    this.capture.uninstall();
  }

  /** Lot d'actes de l'équipe, dans la transaction en cours ou la sienne. */
  act(acts: readonly TeamAct[], method?: string): void {
    this.s.tx(() => this.unsettled.push(...this.write(TEAM, [], [], acts, newId(), method === undefined ? {} : { method })));
  }

  private openScope(scope: TeamScope): void {
    const key = teamScopeKey(scope);
    if (this.s.db.get('SELECT 1 AS x FROM team_scopes WHERE scope = ?', key)) this.s.db.run('UPDATE team_scopes SET closed_at = NULL WHERE scope = ?', key);
    else this.register.addScope(scope, this.s.now());
  }

  /**
   * Retire les lots d'ici après ce numéro, jamais partis, et les rend : la base restaurée d'un ordinateur leur a donné des numéros déjà pris, ou son
   * identité change. L'écran ne montre plus ces saisies jusqu'à `giveAgain`. `kept` : dernier lot gardé.
   */
  setAside(scope: string, kept: number): (AsideOp & { reason: string | null })[] {
    const { deviceId } = this.requireWriter();
    const own = this.s.db.all<{ seq: number }>('SELECT seq FROM team_ops WHERE scope = ? AND device_id = ? AND seq > ? ORDER BY seq', scope, deviceId, kept);
    if (own.length === 0) return [];
    const aside = own.flatMap(({ seq }) => {
      const op = this.register.op(scope, { deviceId, seq })!;
      const rows = this.register.rowsOf(scope, op);
      // Déjà refusée, elle garde sa raison : « À vérifier » la montre encore.
      const reason = op.state === 'refused' ? (op.reason ?? '').replace('rights:', '') : null;
      return rows.length === 0 ? [] : [{ reason, scope, gestureId: op.gestureId, method: op.method, at: op.at, seen: { ...this.register.seensOf(scope, op)?.seen, ...(kept > 0 ? { [deviceId]: kept } : {}) }, rows, files: op.files }];
    });
    this.forgetAfter(scope, deviceId, kept);
    return aside;
  }
  /** De même dans les portées fermées. L'écran garde ses saisies, et un nouveau partage les enverra comme ce qui a changé entre-temps : seules les refusées se rendent. */
  setAsideClosed(kept: (scope: string) => number): (AsideOp & { reason: string | null })[] {
    const { deviceId } = this.requireWriter();
    const closed = this.s.db.all<{ scope: string }>('SELECT s.scope FROM team_scopes s WHERE s.closed_at IS NOT NULL AND EXISTS (SELECT 1 FROM team_ops o WHERE o.scope = s.scope AND o.device_id = ?)', deviceId);
    return closed.flatMap(({ scope }) => this.setAside(scope, kept(scope))).filter((op) => op.reason !== null);
  }
  /** Les lots de cet ordinateur, ou tous, se jugent de nouveau : son identité est remplacée, ou l'application a changé (`catchUp`). `also` : lignes à relire. `only` : dans ces portées. */
  judgeAgain(deviceId: string | null, also: readonly Place[] = [], only?: ReadonlySet<string>): void {
    this.s.tx(() => this.unsettled.push(...also, ...this.rejudge(this.register.scopes().filter(({ key }) => only?.has(key) ?? true).flatMap(({ key }) => (deviceId === null ? [...this.register.heads(key).keys()] : [deviceId]).map((id) => ({ scope: key, deviceId: id, from: 1 }))))));
  }
  /** Récrit un geste mis de côté, sous l'identité d'ici. Lève si les droits de la personne ne le permettent pas. */
  giveAgain({ scope, gestureId, rows, files, ...as }: AsideOp): void {
    this.s.tx(() => {
      this.commit();
      const seen = scope === TEAM ? this.sinceEntry(as.seen, rows) : as.seen;
      this.unsettled.push(...this.write(scope, rows, files, [], gestureId, { ...as, seen }));
      this.unsettled.push(...rows.map((r) => ({ scope, table: r.table, key: keyText(r.key) })));
    });
  }

  /** Saisie commune d'avant l'inscription de cet ordinateur : son lot cite cette inscription, sinon il est refusé. Dans un projet, `teamSeen` la cite déjà. */
  private sinceEntry(seen: TeamSeen, rows: readonly TeamRow[]): TeamSeen {
    const { deviceId } = this.requireWriter();
    const entries = this.teamOps().filter((o) => o.acts.some((a) => a.kind === 'device-add' && a.device.id === deviceId));
    const since = entries.reduce((known, o) => atLeast(atLeast(known, seqsOf(o.seen)), { [o.deviceId]: o.seq }), seen);
    return this.register.requireUntouched(TEAM, rows, deviceId, seen, since);
  }

  /** Partage ce que l'équipe a en commun sur ce poste (méthodes, modèles, jours de travail) : une fois, par celui qui crée l'équipe. */
  shareTeamData(): void {
    this.s.tx(() => {
      this.commit();
      this.writeAll(this.capture.whole({ kind: 'team' }, this.arranger.shown(TEAM), this.teamId));
    });
  }

  /**
   * Partage avec les administrateurs ce que cet ordinateur a de demandes et d'arbitrages, et qu'ils n'ont pas : par qui le devient, une fois lu ce
   * qu'ils ont déjà. Une ligne qui ne peut pas partir (saisie abîmée, ou reçue autrefois d'un autre) reste ici sans retenir les autres.
   */
  shareAdminData(): void {
    this.s.tx(() => {
      this.commit();
      this.joinCriteria();
      const captured = this.capture.whole({ kind: 'admins' });
      const own = captured.find((c) => c.scope === ADMINS);
      const fresh = own?.rows.filter((r) => !this.register.knows(ADMINS, r.table, keyText(r.key))) ?? [];
      if (!own || fresh.length === 0) return;
      const share = (rows: TeamRow[]): boolean => {
        try {
          this.s.tx(() => this.writeAll([{ scope: ADMINS, rows, files: filesOf(rows, own.files) }]));
          return true;
        } catch (e) {
          if (!PosError.is(e)) throw e;
          return false;
        }
      };
      // Les critères que ces notes citent, d'abord.
      this.writeAll(captured.filter((c) => c !== own));
      if (share(fresh)) return;
      // Une demande part avec ses notes et ses décisions, un arbitrage avec ses projets, un objectif avec ses mesures.
      const families = new Map<string, TeamRow[]>();
      for (const table of ADMIN_TABLES) {
        for (const r of fresh.filter((x) => x.table === table)) {
          const parent = r.cells.find((c) => PARENT_COLUMNS.has(c.column));
          const root = String(parent && 'value' in parent ? parent.value : r.key[0]);
          families.set(root, [...(families.get(root) ?? []), r]);
        }
      }
      for (const rows of families.values()) share(rows);
    });
  }

  /** Dit aux administrateurs les projets que cet ordinateur sait effacés pour de bon, et que leurs arbitrages citent encore. */
  tellErasures(): void {
    const { db } = this.s;
    const mark = JSON.stringify([db.get('SELECT count(*) AS n FROM team_purged'), db.get("SELECT count(*) AS n, max(rowid) AS last FROM team_ops WHERE scope = 'admins'")]);
    if (mark === this.erasuresTold) return;
    const due = erasedProjects(db, () => this.register.owners()).filter((id) => isErasureToTell(db, id));
    if (due.length > 0) this.s.tx(() => this.writeAll([{ scope: ADMINS, rows: due.map(erasedProjectRow), files: [] }]));
    this.erasuresTold = mark;
  }
  private erasuresTold = '';

  /**
   * Un critère d'ici que l'équipe a déjà, de même nom et de même sens : ses notes passent au sien. Deux critères « Valeur » laisseraient sans score toutes
   * les demandes, faute d'une note à chacun.
   */
  private joinCriteria(): void {
    const { db } = this.s;
    const all = db.all<{ id: string; name: string; direction: string }>('SELECT id, name, direction FROM portfolio_criteria WHERE archived_at IS NULL ORDER BY created_at, id');
    const of = (c: { name: string; direction: string }): string => `${c.direction} ${foldText(c.name)}`;
    const isTheirs = (id: string): boolean => this.register.knows(TEAM, 'portfolio_criteria', keyText([id]));
    const theirs = new Map(all.filter((c) => isTheirs(c.id)).reverse().map((c) => [of(c), c.id]));
    for (const c of all) {
      const twin = theirs.get(of(c));
      if (twin === undefined || isTheirs(c.id)) continue;
      for (const table of ['portfolio_request_scores', 'portfolio_scores']) {
        db.run(`UPDATE OR IGNORE ${table} SET criterion_id = ? WHERE criterion_id = ?`, twin, c.id);
        db.run(`DELETE FROM ${table} WHERE criterion_id = ?`, c.id);
      }
      db.run('DELETE FROM portfolio_criteria WHERE id = ?', c.id);
    }
  }

  /** Fait entrer ces fiches de la liste d'ici dans celle de l'équipe ; rend leurs identifiants, dans le même ordre. */
  shareCards(people: readonly string[]): string[] {
    return this.s.tx(() => {
      this.commit();
      const ids = people.map((p) => settleCard(this.s.db, this.register, this.teamId(), p));
      this.capture.drain();
      this.writeAll(this.capture.cards(ids));
      return ids;
    });
  }
  /** Identifiant d'une fiche neuve portant ce nom, le même sur chaque ordinateur de l'équipe ; `null` : pas d'équipe, ou déjà pris. */
  newCardId(name: string): string | null {
    const teamId = this.teamId();
    const id = teamId === '' ? null : cardIdOf(teamId, name);
    return id === null || this.isTeamCard(id) || this.s.db.get('SELECT 1 AS x FROM people WHERE id = ?', id) ? null : id;
  }
  /** Donne à cette fiche d'ici l'identifiant que l'équipe lui donnera, sans la partager encore. */
  settleCard(person: string): string {
    return settleCard(this.s.db, this.register, this.teamId(), person);
  }
  isTeamCard(person: string): boolean {
    return isTeamCard(this.register, person);
  }
  /** Fin de l'entrée dans l'équipe d'un Espace de travail déjà rempli. */
  settleArrival(): void {
    settleArrival(this.s, this.register, this.mine());
  }
  /** Date qu'aurait une saisie faite maintenant : après tout ce qui est reçu ici. */
  stampNow(): string {
    return formatHlc(tick(parseHlc(this.requireWriter().stamp), this.wallClock()));
  }
  /** Date de la valeur fermée montrée (D-544) ; `null` : aucune. */
  sealedAt(scope: string, table: string, key: readonly (string | number)[]): string | null {
    return foldRow(this.catalog.byName.get(table)!, this.register.writes(scope, table, keyText([...key])), this.register.text).since.get('sealed') ?? null;
  }
  noteIn(row: TeamRow, rows: readonly TeamRow[]): string | null {
    return this.sealer?.noteIn(row, rows) ?? null;
  }
  /** Rangement propre à ce poste : rien de ce que `fn` écrit ne part. */
  locally(fn: () => void): void {
    this.s.tx(() => {
      this.commit();
      this.asReceiver(fn);
    });
  }

  /** Partage un projet de ce poste avec l'équipe. `acts` : accès, dans le même geste. `sign` : écrit ces actes, avec les remises de clé. */
  shareProject(projectId: string, acts: readonly TeamAct[] = [], sign: (acts: readonly TeamAct[]) => void = (all) => this.act(all)): TeamScope {
    const scope = { kind: 'project' as const, id: projectId, by: this.requireWriter().deviceId };
    const key = teamScopeKey(scope);
    const time = timeScopeOf(scope);
    this.s.tx(() => {
      this.commit();
      this.s.projects.get(projectId);
      if (this.register.scopes().some((x) => x.project === projectId)) throw new PosError('CONFLICT', 'Ce projet est déjà partagé avec l’équipe.');
      const stoppedAt = this.s.db.get<{ at: string | null }>('SELECT closed_at AS at FROM team_scopes WHERE scope = ?', teamScopeKey(time))?.at ?? null;
      this.openScope(scope);
      this.openScope(time);
      sign([{ kind: 'project-share', project: scope }, ...acts]);
      // Partagé une fois déjà : ce qui a changé ici depuis part aussi.
      const whole = this.capture.whole(scope, this.arranger.shown(key));
      if (whole.some((w) => hasHugeNumber(w.rows))) throw new PosError('VALIDATION', 'Un élément de ce projet porte un numéro démesuré : les autres ne pourraient pas recevoir le projet. Supprimez cet élément définitivement, puis partagez.');
      this.writeAll(whole);
      this.settleCards(() => peopleIn(this.s.db, this.catalog.tables, projectId, true));
      this.sealer?.share(projectId, { fresh: !this.s.db.get('SELECT 1 AS x FROM team_ops WHERE scope = ? LIMIT 1', teamScopeKey(time)), stoppedAt });
      this.sealer?.sealRates();
      this.settleCards(() => peopleIn(this.s.db, this.catalog.tables, projectId, true));
      this.sealer?.sealNotes([]);
      this.capture.drain();
      this.writeAll(this.capture.whole(time, this.arranger.shown(teamScopeKey(time))));
    });
    return scope;
  }

  /**
   * Suit un projet partagé par un autre ; ses lots se rangeront ici. `ownCopy` : partagé par cet ordinateur-ci avant que sa base ne soit restaurée ; la
   * copie qu'il en a est donc la même, plus ancienne.
   */
  follow(scope: TeamScope, ownCopy = false): void {
    const key = teamScopeKey(scope);
    this.s.tx(() => {
      if (this.register.isOpen(key)) return;
      if (!ownCopy && scope.kind === 'project' && this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', scope.id)) {
        throw new PosError('CONFLICT', 'Ce projet existe déjà sur cet ordinateur : retirez cette copie avant de recevoir celle de l’équipe.');
      }
      // Suivie une fois déjà, puis retirée d'ici : tout se reprend du début.
      for (const x of scope.kind === 'project' ? [scope, timeScopeOf(scope)] : [scope]) {
        this.s.db.run('DELETE FROM team_scopes WHERE scope = ?', teamScopeKey(x));
        this.register.addScope(x, this.s.now());
      }
    });
  }

  /**
   * Suit de nouveau un projet dont le partage s'était arrêté, sous la même portée ou sous une neuve de la même personne. Faux : la copie d'ici a changé
   * depuis, et ces saisies ne peuvent pas partir ; elle reste telle quelle. `since` : date de l'entrée dans l'équipe ; ce qui a changé ici pendant une
   * absence ne part pas non plus. Reprise avec moins de droits : ce qui dépasse les nouveaux va dans « À vérifier », le reste part.
   */
  resume(scope: TeamScope, before: TeamScope, since: string, apart = false): boolean {
    const [key, old] = [teamScopeKey(scope), teamScopeKey(before)];
    if (scope.kind !== 'project' || before.kind !== 'project') return false;
    const [times, oldTimes] = [timeScopeOf(scope), timeScopeOf(before)];
    const closed = this.register.closedAt(old);
    const away = closed !== null && closed < since;
    try {
      this.s.tx(() => {
        this.commit();
        // Une portée ne se montre qu'ouverte.
        this.openScope(before);
        this.openScope(oldTimes);
        this.settleCards(() => peopleIn(this.s.db, this.catalog.tables, scope.id));
        this.sealer?.share(scope.id, { fresh: false, stoppedAt: null });
        this.sealer?.sealRates();
        this.settleCards(() => peopleIn(this.s.db, this.catalog.tables, scope.id));
        this.sealer?.sealNotes([]);
        this.capture.drain();
        const olds = [old, teamScopeKey(oldTimes)];
        const wholes = (): Captured[] => [before, oldTimes].flatMap((x) => this.capture.whole(x, this.arranger.shown(teamScopeKey(x))));
        // Ses lots ont pu être refusés quand le partage est tombé, et valoir de nouveau : une saisie d'ici s'écarte de ce que l'équipe montrait avant,
        // et de ce qu'elle montre maintenant, valeur par valeur. Le reste vient de ce nouveau jugement.
        const was = new Map(wholes().flatMap((c) => c.rows.map((r) => [`${r.table} ${keyText(r.key)}`, r] as const)));
        // Mis à la corbeille ici pendant l'arrêt, ou repris : ce geste ne valait que pour cette copie. L'état de l'équipe revient.
        const erased: Place[] = [{ scope: old, table: 'projects', key: keyText([scope.id]) }];
        const isTrashing = (r: TeamRow): boolean => {
          const of = (column: string): unknown => r.cells.flatMap((c) => (c.column === column && 'value' in c ? [c.value] : []))[0];
          return of('entity_kind') === 'project' && of('entity_id') === scope.id && ['deleted', 'restored'].includes(String(of('action')));
        };
        const isOwn = (of: string, r: TeamRow): TeamRow[] => {
          const then = was.get(`${r.table} ${keyText(r.key)}`);
          if (!then) return [];
          if (r.table === 'events' && isTrashing(r)) return [];
          // L'équipe la montrait, et l'a retirée depuis : une ligne effacée ne repart pas d'ici.
          if (r.kind === 'insert' && then.kind === 'update') {
            erased.push({ scope: of, table: r.table, key: keyText(r.key) });
            return [];
          }
          if (r.kind !== 'update' || then.kind !== 'update') return [r];
          const touched = new Set(then.cells.map(cellId));
          if (r.table === 'projects' && (touched.delete('deleted_at'), [...touched].every((c) => c === 'updated_at' || c === 'updated_by'))) return [];
          const cells = r.cells.filter((c) => touched.has(cellId(c)));
          return cells.length > 0 ? [{ ...r, cells }] : [];
        };
        const places = this.rejudge(olds.flatMap((x) => [...this.register.heads(x).keys()].map((deviceId) => ({ scope: x, deviceId, from: 1 }))));
        const changed = wholes().flatMap((c) => {
          const rows = c.rows.flatMap((r) => isOwn(c.scope, r));
          return rows.length > 0 ? [{ ...c, rows }] : [];
        });
        // Ce qui a changé ici pendant une absence ne part pas non plus. Rien ne reste de cet essai : la date de la sortie est gardée.
        if (changed.length > 0 && (key !== old || away)) throw new PosError('CONFLICT', 'La copie d’ici a changé depuis l’arrêt du partage.');
        if (key === old) {
          const refused: Place[] = [];
          if (apart) for (const c of changed) for (const rows of tied(c.rows, scope.id)) this.writeAll([{ ...c, rows, files: filesOf(rows, c.files) }], { refused });
          else this.writeAll(changed);
          this.arrangeQuietly(() => this.arranger.settle([...places, ...erased, ...refused]));
        } else {
          for (const x of olds) this.register.closeScope(x, this.s.now());
          this.openScope(scope);
          this.openScope(times);
          this.sealer?.moved(scope.id);
          this.capture.drain();
        }
      });
      this.afterErasing();
      return true;
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return !apart && e.code === 'FORBIDDEN' && this.resume(scope, before, since, true);
    }
  }

  /** Cesse de suivre une portée ; les données restent sur ce poste. */
  unfollow(scope: string): void {
    this.s.tx(() => {
      this.commit();
      const of = this.register.scopes().find((x) => x.key === scope)?.scope;
      this.register.closeScope(scope, this.s.now());
      if (of?.kind === 'project') this.register.closeScope(teamScopeKey(timeScopeOf(of)), this.s.now());
    });
  }

  /* ---------------------------------------------------------------- Écrire */

  private requireWriter(): { deviceId: string; memberId: string; stamp: string } {
    const writer = this.register.writer();
    if (!writer) throw new PosError('CONFLICT', 'Cet Espace de travail ne fait partie d’aucune équipe.');
    return writer;
  }

  /** Juste avant la validation d'un geste. */
  private commit(): void {
    const scopes = this.register.scopes();
    if (scopes.length === 0) return;
    const shared = new Set(scopes.flatMap((x) => x.project ?? []));
    this.sealer?.sealRates();
    this.settleCards(() => peopleAt(this.s.db, this.capture.touched(), shared));
    this.sealer?.sealNotes(this.capture.touched());
    const captured = this.capture.take(new Map(scopes.flatMap((x) => (x.project !== null && x.scope.kind !== 'admins' ? [[openAs(x.scope.kind, x.project), x.key]] : []))), { team: scopes.some((x) => x.key === TEAM) && !this.isAway(), admins: scopes.some((x) => x.key === ADMINS) && this.isAdmin(), isAdmin: this.isAdmin(), adds: this.adds, teamId: this.teamId });
    if (captured.length > 0) this.writeAll(this.followsTwin ? captured : captured.map((c) => this.withFormerlyComputed(c)));
    // Une copie effacée ici : les arbitrages, eux, gardent le projet.
    const kept = this.capture.stillCited.splice(0);
    if (kept.length > 0) this.arrangeQuietly(() => this.arranger.settle(kept));
  }

  /** Le projet ne fait que retrouver sa méthode sous un autre nom court. */
  private followsTwin = false;
  /**
   * Le projet change de méthode, et un champ n'y est plus calculé : la valeur montrée devient une saisie. Elle part, car le registre ne tient que la
   * dernière valeur écrite, pas celle que chaque ordinateur calculait.
   */
  private withFormerlyComputed(c: Captured): Captured {
    const at = c.rows.find((r) => r.table === 'projects' && r.kind === 'update' && r.cells.some((x) => x.column === 'method_key' || x.column === 'method_version'));
    if (!at) return c;
    const id = String(at.key[0]);
    const before = foldRow(this.catalog.byName.get('projects')!, this.register.writes(c.scope, 'projects', keyText(at.key)), this.register.text).values;
    const now = this.s.db.get<Row>('SELECT * FROM projects WHERE id = ?', id)!;
    const [old, next] = [before, now].map((p) => this.readFields({ key: String(p.method_key), version: String(p.method_version) })) as [FieldReader, FieldReader];
    const rows = new Map(c.rows.map((r) => [`${r.table} ${keyText(r.key)}`, r]));
    const lost = (type: string | null): string[] => {
      const still = new Set(next.computed(type, {}, '').names);
      return old.computed(type, {}, '').names.filter((n) => !still.has(n));
    };
    const add = (table: string, row: Row, names: readonly string[]): void => {
      if (names.length === 0) return;
      const place = `${table} ${keyText([String(row.id)])}`;
      const known = rows.get(place);
      if (known && known.kind !== 'update') return;
      const cells = known?.cells ?? [];
      // Toute la colonne part déjà.
      if (cells.some((x) => x.column === 'fields' && x.key === undefined)) return;
      const fields = JSON.parse(String(row.fields)) as Record<string, unknown>;
      const more = names.filter((n) => !cells.some((x) => x.column === 'fields' && x.key === n)).map((key): TeamCell => ({ column: 'fields', key, value: fields[key] === undefined ? null : JSON.stringify(fields[key]) }));
      if (more.length > 0) rows.set(place, { table, key: [String(row.id)], kind: 'update', cells: [...cells, ...more] });
    };
    add('projects', now, lost(null));
    const byType = new Map<string, string[]>();
    for (const row of this.s.db.all<Row>('SELECT id, type_key, fields FROM items WHERE project_id = ? ORDER BY id', id)) {
      const type = String(row.type_key);
      if (!byType.has(type)) byType.set(type, lost(type));
      add('items', row, byType.get(type)!);
    }
    return { ...c, rows: [...rows.values()] };
  }

  /** Une fiche citée pour la première fois dans un projet partagé prend, avant de partir, l'identifiant que l'équipe lui donnerait partout ; son nom part avec le projet. */
  private settleCards(cited: () => Citation[]): void {
    const changed = [...new Set(cited().map((c) => c.person))].filter((p) => settleCard(this.s.db, this.register, this.teamId(), p) !== p);
    cite(this.s.db, this.register, cited(), (id) => hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, id) ?? undefined }, 'temps'));
    if (changed.length > 0) this.s.notify({ entityKind: 'workspace', entityId: this.s.info.id, projectId: null, action: 'updated' });
  }

  private writeAll(captured: readonly Captured[], as: WrittenAs = {}): void {
    const gestureId = newId();
    const places = this.asideTouchedBy(captured);
    for (const { scope, rows, files } of captured) {
      places.push(...this.write(scope, rows, files, [], gestureId, as));
      const known = this.s.db.get('SELECT 1 AS x FROM team_conflicts WHERE scope = ? LIMIT 1', scope) !== undefined;
      for (const r of rows) {
        const key = keyText(r.key);
        if (r.kind === 'delete' || r.kind === 'purge' || (known && this.s.db.get('SELECT 1 AS x FROM team_conflicts WHERE scope = ? AND tbl = ? AND key = ?', scope, r.table, key))) places.push({ scope, table: r.table, key });
      }
    }
    // Rien de retiré ni de mis de côté : la base montre déjà ce que disent les écritures.
    if (places.length > 0) this.arranger.settle(places, false);
  }

  private readFields(method: { key: string; version: string }): FieldReader {
    try {
      return readerOf(this.s.methods.definition(method.key, method.version));
    } catch (e) {
      // Méthode que ce poste ne lit pas encore : le projet le dira, ses fiches n'y sont pour rien.
      if (PosError.is(e)) return NO_METHOD;
      throw e;
    }
  }

  /** Lignes mises de côté que ces changements peuvent rendre à la vue, ou modifier. */
  private asideTouchedBy(captured: readonly Captured[]): Place[] {
    if (!this.s.db.get('SELECT 1 AS x FROM team_aside LIMIT 1')) return [];
    const tables = new Set<string>();
    const places: Place[] = [];
    for (const { scope, rows } of captured) {
      for (const r of rows) {
        const table = this.catalog.byName.get(r.table)!;
        if (r.kind !== 'update') {
          tables.add(r.table);
          for (const { table: child } of this.catalog.childrenOf.get(r.table) ?? []) tables.add(child.name);
          // Une fiche se lit selon la méthode de son projet.
        } else if (r.table === 'projects' && r.cells.some((c) => c.column === 'method_key' || c.column === 'method_version')) tables.add('items').add('projects');
        else if (r.cells.some((c) => c.column === 'parent_id' || c.column === table.trash || table.unique.some((u) => u.columns.includes(c.column)))) tables.add(r.table);
        else if (this.s.db.get('SELECT 1 AS x FROM team_aside WHERE scope = ? AND tbl = ? AND key = ?', scope, r.table, keyText(r.key))) places.push({ scope, table: r.table, key: keyText(r.key) });
      }
    }
    for (const t of tables) for (const a of this.s.db.all<{ scope: string; key: string }>('SELECT scope, key FROM team_aside WHERE tbl = ?', t)) places.push({ scope: a.scope, table: t, key: a.key });
    return places;
  }

  /** Écrit un geste d'ici, déjà jugé ; rend les lignes que ses effacements touchent ailleurs. */
  private write(scope: string, rows: readonly TeamRow[], files: TeamOp['files'], acts: readonly TeamAct[], gestureId: string, as: WrittenAs = {}): Place[] {
    this.forks = null;
    const descriptor = this.register.scopes().find((x) => x.key === scope)!.scope;
    const parts = partsOf(rows);
    // Un premier partage peut dépasser ce que tient un geste : il en fait plusieurs.
    if (parts.length > MAX_PARTS) {
      const places: Place[] = [];
      for (let i = 0; i < parts.length; i += MAX_PARTS) {
        const some = parts.slice(i, i + MAX_PARTS).flat();
        places.push(...this.write(scope, some, filesOf(some, files), i === 0 ? acts : [], i === 0 ? gestureId : newId(), as));
      }
      return places;
    }
    const writer = this.requireWriter();
    const last = this.register.heads(scope).get(writer.deviceId) ?? NOBODY;
    const { [writer.deviceId]: _own, ...received } = this.register.received(scope);
    // Ce que ce poste a dit avoir reçu ne recule jamais, même s'il reprend un lot dans une autre version.
    const seen = as.upTo?.seen ?? atLeast(as.seen ? Object.fromEntries(Object.entries(as.seen).filter(([id]) => id !== writer.deviceId)) : received, last.seen);
    const teamSeen = scope === TEAM ? {} : as.upTo?.teamSeen ?? atLeast(this.register.received(TEAM), last.teamSeen);
    // Un en-tête ne cite qu'un nombre borné d'ordinateurs : quand davantage ont avancé, des lots vides disent d'abord les premiers.
    const [some, someTeam] = [firstNews(last.seen, seen), firstNews(last.teamSeen, teamSeen)];
    if (as.upTo === undefined && (some !== seen || someTeam !== teamSeen)) {
      this.write(scope, [], [], [], newId(), { method: as.method ?? 'team.catchUp', upTo: { seen: some, teamSeen: someTeam } });
      return this.write(scope, rows, files, acts, gestureId, as);
    }
    const before = last.seen;
    const refs: OpRef[] = [];
    let clock = parseHlc(writer.stamp);
    let seq = this.register.received(scope)[writer.deviceId] ?? 0;
    const call = this.s.callInfo();
    let first = '';
    parts.forEach((part, i) => {
      clock = tick(clock, this.wallClock());
      seq += 1;
      const stamp = formatHlc(clock);
      first ||= stamp;
      this.register.addOp(
        {
          scope,
          deviceId: writer.deviceId,
          seq,
          opId: newId(),
          gestureId,
          memberId: writer.memberId,
          method: as.method ?? call.method ?? 'background',
          at: as.at ?? this.s.clockNow(),
          schema: this.schema,
          part: { n: i + 1, of: parts.length },
          stamp,
          files: parts.length === 1 ? files : filesOf(part, files),
          acts: i === 0 ? [...acts] : [],
          sha256: null,
          state: 'accepted',
          reason: null,
        },
        part,
        { seen, teamSeen, ...(scope === TEAM ? { news: { seen: i === 0 ? this.news(TEAM, before, seen) : {}, teamSeen: {} } } : {}) },
      );
      this.register.setHead(scope, writer.deviceId, { seq, sha256: null, stamp, seen, teamSeen });
      refs.push({ deviceId: writer.deviceId, seq });
    });
    this.register.setStamp(formatHlc(clock));
    const lot = { scope: descriptor, refs, deviceId: writer.deviceId, memberId: writer.memberId, seen, teamSeen, stamp: first, rows: [...rows], acts: [...acts] };
    const refusal = this.requireLaw().judge(lot);
    if (refusal !== null) {
      if (!as.refused) throw new PosError('FORBIDDEN', refusal, { reason: 'team_right' });
      for (const r of refs) this.register.setVerdict(scope, r, 'refused', `rights:${refusal}`);
      as.refused.push(...rows.map((r) => ({ scope, table: r.table, key: keyText(r.key) })));
      // Ce que l'effacement d'ici avait emporté ou vidé n'est pas nommé dans le geste : cela revient aussi.
      const gone = rows.filter((r) => (r.kind === 'purge' || r.kind === 'delete') && isOwnId(this.catalog.byName.get(r.table)?.key));
      if (gone.length > 0) as.refused.push(...this.returning(scope, gone.map((r) => ({ id: String(r.key[0]), target: TRASHED.includes(r.table) }))));
      return [];
    }
    const places = this.notePurges(scope, refs, gestureId, first, rows);
    if (scope === TEAM) places.push(...this.afterTeam(lot));
    return places;
  }

  private requireLaw(): TeamLaw {
    if (!this.law) throw new PosError('CONFLICT', 'Les règles de l’équipe ne sont pas encore prêtes sur cet ordinateur : réessayez dans un instant.');
    return this.law;
  }

  /**
   * Confirme des valeurs montrées, sans rien changer : une nouvelle écriture qui a vu toutes les autres clôt le désaccord. `cells` : comme dans
   * `team_conflicts` ; « » confirme que la ligne reste.
   */
  affirm(table: string, key: string, cells: readonly string[]): void {
    const t = this.catalog.byName.get(table);
    this.s.tx(() => {
      this.commit();
      const row = t && this.capture.read(t, key);
      const scope = row ? homeOf(this.s.db, this.register, t, key, row) : null;
      if (!t || !row || scope === null) throw new PosError('NOT_FOUND', 'Cet élément n’existe plus.');
      const out: TeamCell[] = [];
      const loud = t.columns.find((c) => !t.quiet.has(c) && !t.split.has(c) && c !== t.trash && !t.key.includes(c) && !t.frozen.has(c) && c !== 'project_id' && !this.requireLaw().guards(table, c));
      for (const cell of new Set(cells.flatMap((c) => [c, ...(t.together.get(c === '' ? (loud ?? '') : c) ?? [])]))) {
        const at = cell.indexOf('/');
        const column = cell === '' ? loud : at < 0 ? cell : cell.slice(0, at);
        if (column === undefined || !t.columns.includes(column) || t.frozen.has(column)) throw new PosError('VALIDATION', 'Cette valeur ne se confirme pas.');
        const raw = row[column] ?? null;
        if (at < 0) out.push({ column, value: raw });
        else {
          const name = cell.slice(at + 1);
          const held = raw === null ? undefined : (JSON.parse(String(raw)) as Record<string, unknown>)[name];
          out.push({ column, key: name, value: held === undefined ? null : JSON.stringify(held) });
        }
      }
      // La corbeille aussi : la ligne reste telle qu'on la voit.
      if (cells.includes('') && t.trash !== null) for (const c of t.together.get(t.trash) ?? [t.trash]) out.push({ column: c, value: row[c] ?? null });
      this.writeAll([{ scope, rows: [{ table, key: keyValues(key), kind: 'update', cells: [...new Map(out.map((c) => [cellId(c), c])).values()] }], files: [] }]);
    });
  }

  /* ---------------------------------------------------------------- Envoyer */

  /**
   * Prochain lot d'ici à fermer, l'équipe d'abord ; `null` : rien, un geste en plusieurs étapes est ouvert, ou l'horloge de ce poste est en retard sur ses
   * propres dates. `canSeal` : portées dont la clé est là. Sans celle de l'équipe, rien ne se ferme : les autres lots citent les siens.
   */
  nextToSeal(canSeal: (scope: TeamScope) => boolean = () => true): Unsealed | null {
    if (this.s.inBatch) return null;
    for (const { key, scope } of this.scopesInOrder()) {
      const at = this.firstUnsealed(key);
      if (at === null) continue;
      if (canSeal(scope)) return isAhead(parseHlc(this.register.op(key, at)!.stamp), this.wallClock()) ? null : this.unsealed(scope, at);
      if (key === TEAM) return null;
    }
    return null;
  }
  /** De même dans la portée « équipe », même pendant un geste en plusieurs étapes : un lot d'actes se ferme dès qu'il est écrit, et ne part qu'après. */
  nextTeamToSeal(): Unsealed | null {
    const at = this.firstUnsealed(TEAM);
    return at && this.unsealed({ kind: 'team' }, at);
  }
  /** De même dans un projet, avant un acte qui doit citer ce qui y a été écrit. Les lots de l'équipe sont déjà fermés. */
  nextIn(scope: TeamScope): Unsealed | null {
    const at = this.firstUnsealed(teamScopeKey(scope));
    return at && this.unsealed(scope, at);
  }
  private firstUnsealed(scope: string): OpRef | null {
    const deviceId = this.register.writer()?.deviceId ?? '';
    const seq = this.s.db.get<{ seq: number | null }>('SELECT min(seq) AS seq FROM team_ops WHERE scope = ? AND device_id = ? AND sha256 IS NULL', scope, deviceId)?.seq;
    return seq ? { deviceId, seq } : null;
  }
  private unsealed(scope: TeamScope, ref: OpRef): Unsealed {
    const key = teamScopeKey(scope);
    const { deviceId, seq } = ref;
    const op = this.register.op(key, ref)!;
    const now = this.register.seensOf(key, ref)!;
    const before = seq === 1 ? { seen: {}, teamSeen: {} } : this.register.seensOf(key, { deviceId, seq: seq - 1 })!;
    return {
      scope,
      header: { scope, deviceId, seq, previous: seq === 1 ? null : this.register.op(key, { deviceId, seq: seq - 1 })!.sha256, stamp: op.stamp, seen: this.news(key, before.seen, now.seen), teamSeen: this.news(TEAM, before.teamSeen, now.teamSeen) },
      op: this.bodyOf(op),
    };
  }

  /** L'enveloppe est faite ; elle se garde entière jusqu'à ce que le ménage n'en laisse que le scellé. */
  sealed(scope: string, seq: number, sha: string, envelope: string): void {
    const { deviceId } = this.requireWriter();
    this.s.tx(() => {
      this.s.db.run('UPDATE team_ops SET sha256 = ?, envelope = ? WHERE scope = ? AND device_id = ? AND seq = ? AND sha256 IS NULL', sha, envelope, scope, deviceId, seq);
      this.s.db.run('UPDATE team_heads SET sha256 = ? WHERE scope = ? AND device_id = ? AND seq = ?', sha, scope, deviceId, seq);
    });
  }

  /** Numéro, date et lots reçus du prochain lot d'ici dans la portée « équipe ». */
  draft(): { seq: number; stamp: string; seen: TeamHeads } {
    const writer = this.requireWriter();
    const { [writer.deviceId]: own, ...seen } = this.heads(TEAM);
    return { seq: (this.register.received(TEAM)[writer.deviceId] ?? own?.seq ?? 0) + 1, stamp: formatHlc(tick(parseHlc(writer.stamp), this.wallClock())), seen };
  }

  /** Contenu d'un lot tel que le registre le garde ; `null` : pas au registre. */
  contentOf(scope: string, ref: OpRef): TeamOp | null {
    const op = this.register.op(scope, ref);
    return op && this.bodyOf(op);
  }

  /** Une opération en plusieurs étapes, si elle s'annule, emporterait ce qui vient d'être envoyé ou reçu : l'échange attend sa fin. */
  private requireIdle(): void {
    if (this.s.inBatch) throw new Error('Un échange d’équipe ne se fait pas pendant une opération en plusieurs étapes.');
  }

  private bodyOf(op: OpHeader): TeamOp {
    return { id: op.opId, gestureId: op.gestureId, memberId: op.memberId, method: op.method, at: op.at, schema: op.schema, part: op.part, rows: this.register.rowsOf(op.scope, op), files: op.files, acts: op.acts };
  }

  private news(scope: string, before: TeamSeen, now: TeamSeen): TeamHeads {
    return Object.fromEntries(
      Object.entries(now).flatMap(([deviceId, seq]) => {
        if (seq === before[deviceId]) return [];
        const sha = this.register.op(scope, { deviceId, seq })?.sha256;
        if (!sha) throw new Error('Un lot cité n’a pas d’empreinte.');
        return [[deviceId, { seq, sha256: sha }]];
      }),
    );
  }

  /** L'équipe d'abord : les autres lots citent les siens. */
  private scopesInOrder(): { key: string; scope: TeamScope; project: string | null }[] {
    return this.register.scopes().sort((a, b) => Number(b.key === TEAM) - Number(a.key === TEAM) || (a.key < b.key ? -1 : 1));
  }

  /* ---------------------------------------------------------------- Recevoir */

  /**
   * Range un lot reçu, signature et suite des empreintes déjà contrôlées. `known` : déjà là ; `forked` : un autre contenu sous le même numéro ;
   * `closed` : portée qu'on ne suit pas ici.
   */
  receive({ header, op, sha256: sha }: ReceivedOp): 'stored' | 'known' | 'forked' | 'closed' {
    this.requireIdle();
    const scope = teamScopeKey(header.scope);
    if (!this.register.isOpen(scope)) return 'closed';
    const known = this.register.op(scope, header);
    if (known) return known.sha256 === sha ? 'known' : 'forked';
    if (header.seq <= (this.register.received(scope)[header.deviceId] ?? 0)) return 'known';
    // Un contenu fautif n'est pas rangé : son numéro compte, et le refus se dit à son tour.
    const problem = op === null || teamOpProblem(header, op) !== null;
    this.s.tx(() =>
      this.register.addOp(
        {
          scope,
          deviceId: header.deviceId,
          seq: header.seq,
          opId: op?.id ?? '',
          gestureId: op?.gestureId ?? '',
          memberId: op?.memberId ?? '',
          method: op?.method ?? '',
          at: op?.at ?? this.s.clockNow(),
          schema: op?.schema ?? '',
          part: op?.part ?? { n: 1, of: 1 },
          stamp: header.stamp,
          files: op?.files ?? [],
          acts: problem || op === null ? [] : op.acts,
          sha256: sha,
          state: 'waiting',
          reason: problem ? 'malformed' : null,
        },
        problem || op === null ? [] : op.rows,
        { news: { seen: header.seen, teamSeen: header.teamSeen } },
      ),
    );
    this.faulty.clear();
    return 'stored';
  }

  /** Un texte long, reçu à part. */
  putText(text: string): void {
    this.requireIdle();
    this.faulty.clear();
    this.s.tx(() => this.register.keepText(text));
  }
  /** Textes longs que des lots en attente citent et qui ne sont pas encore là. */
  missingTexts(): { scope: string; deviceId: string; seq: number; sha256: string }[] {
    const out = new Map<string, { scope: string; deviceId: string; seq: number; sha256: string }>();
    for (const r of this.s.db.all<{ scope: string; deviceId: string; seq: number; cells: string }>("SELECT r.scope, r.device_id AS deviceId, r.seq, r.cells FROM team_ops o CROSS JOIN team_rows r ON r.scope = o.scope AND r.device_id = o.device_id AND r.seq = o.seq WHERE o.state = 'waiting' AND r.cells LIKE '%\"large\"%'")) {
      for (const c of JSON.parse(r.cells) as TeamCell[]) if ('large' in c && !this.register.hasText(c.large)) out.set(c.large, { scope: r.scope, deviceId: r.deviceId, seq: r.seq, sha256: c.large });
    }
    return [...out.values()];
  }

  /** Textes longs présents ici, cités par des lots déjà jugés, ceux d'ici compris une fois fermés. */
  heldTexts(): { scope: string; deviceId: string; seq: number; sha256: string }[] {
    const out: { scope: string; deviceId: string; seq: number; sha256: string }[] = [];
    for (const r of this.s.db.all<{ scope: string; deviceId: string; seq: number; cells: string }>(
      "SELECT r.scope, r.device_id AS deviceId, r.seq, r.cells FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE o.state <> 'waiting' AND o.sha256 IS NOT NULL AND r.cells LIKE '%\"large\"%'",
    )) {
      for (const c of JSON.parse(r.cells) as TeamCell[]) if ('large' in c && this.register.hasText(c.large)) out.push({ scope: r.scope, deviceId: r.deviceId, seq: r.seq, sha256: c.large });
    }
    return out;
  }

  /** Juge et montre une partie de ce qui attend, en une transaction ; vrai : il en reste peut-être. Sans effet pendant un geste en plusieurs étapes. */
  advance(): boolean {
    if (this.s.inBatch || this.s.isClosed || !this.law || !this.s.db.get("SELECT 1 AS x FROM team_ops WHERE state = 'waiting' LIMIT 1")) return false;
    if (this.isAway()) return this.judgeWaiting();
    keepTwinMethods(this.twins());
    const moved = this.judgeWaiting();
    if (moved) mendTwinMethods(this.twins());
    return moved;
  }
  private judgeWaiting(): boolean {
    try {
      const moved = this.judgeSome(CHUNK_ROWS);
      // Un autre ordinateur a avancé : la cause est peut-être levée.
      if (moved) this.faulty.clear();
      return moved;
    } catch (e) {
      if (!comesFromContent(e)) throw e;
    }
    // Un des gestes ne s'applique pas : un par un, pour ne laisser de côté que lui.
    let moved = false;
    for (const { key } of this.scopesInOrder()) {
      for (const deviceId of this.register.waitingDevices(key)) {
        try {
          while (this.judgeSome(1, { key, deviceId })) moved = true;
        } catch (e) {
          if (!comesFromContent(e)) throw e;
          this.faulty.add(`${key} ${deviceId}`);
          this.s.db.run("UPDATE team_ops SET reason = 'fault' WHERE scope = ? AND device_id = ? AND seq = ?", key, deviceId, (this.register.received(key)[deviceId] ?? 0) + 1);
        }
      }
    }
    if (moved) this.faulty.clear();
    return moved;
  }

  private twins(): TwinPort {
    return {
      s: this.s,
      catalog: this.catalog,
      register: this.register,
      chosenBy: (scope, project, method) => {
        const writes = this.register.writes(scope, 'projects', keyText([project]));
        const at = foldRow(this.catalog.byName.get('projects')!, writes, this.register.text).since.get('method_version');
        const lot = writes.find((w) => w.stamp === at);
        const seens = lot && this.register.seensOf(scope, lot);
        const of = this.register.scopes().find((x) => x.key === scope)?.scope;
        return seens && of ? this.seenBy(TEAM, 'method_versions', keyValues(method), { scope: of, refs: [lot], stamp: lot.stamp, ...seens }) : null;
      },
      locally: (fn) => this.locally(fn),
      share: (fn) => {
        this.followsTwin = true;
        try {
          this.s.tx(fn);
        } catch (e) {
          // Un projet que la personne d'ici ne dirige pas : une autre s'en charge, et ses valeurs restent au registre.
          if (!PosError.is(e)) throw e;
        } finally {
          this.followsTwin = false;
        }
      },
    };
  }

  private examined = false;
  /** Juge et montre au plus `limit` lignes, ou un seul geste de `only`, en une transaction. Vrai : quelque chose a été jugé. */
  private judgeSome(limit: number, only?: { key: string; deviceId: string }): boolean {
    let judged = 0;
    let settled = false;
    this.asReceiver(() => {
      const places: Place[] = [];
      const arriving = isArriving(this.s.db, this.requireWriter().deviceId);
      /** Lots de la version retenue d'un ordinateur, arrivés après d'autres qui les citaient déjà. */
      const late: { scope: string; ref: OpRef }[] = [];
      for (let moved = true; moved && judged < limit; ) {
        moved = false;
        for (const { key, scope } of this.scopesInOrder()) {
          for (const deviceId of this.register.waitingDevices(key)) {
            if (this.faulty.has(`${key} ${deviceId}`) || (only && (only.key !== key || only.deviceId !== deviceId))) continue;
            const before = judged;
            const last = this.register.received(key)[deviceId] ?? 0;
            while (judged < limit) {
              const step = this.judgeNext(key, scope, deviceId);
              if (!step) break;
              moved = true;
              judged += 1 + step.length;
              places.push(...step);
            }
            if (judged > before && this.register.received(key)[deviceId]! >= this.forkedFrom(key, deviceId)) late.push({ scope: key, ref: { deviceId, seq: last + 1 } });
          }
        }
      }
      if (arriving && judged > 0) arrive(this.s);
      places.push(...this.rejudge(late.flatMap((x) => this.leaners(x.scope, x.ref))));
      if (places.length === 0) return;
      // Une fois par ouverture, tout : une version plus récente de l'application lit peut-être ce que l'ancienne avait mis de côté.
      this.arranger.settle(places, !this.examined);
      settled = true;
    });
    this.examined ||= settled;
    return judged > 0;
  }

  private asReceiver(fn: () => void): void {
    this.requireIdle();
    this.forks = null;
    this.s.tx(() => this.arrangeQuietly(fn));
    // Dans une transaction plus large, les fichiers attendent la suivante : rien n'est encore sûr.
    if (!this.s.db.inTransaction) this.afterErasing();
  }

  /** Dans une transaction, le reste déjà relevé : rien de ce que `fn` écrit n'est une saisie d'ici. */
  private arrangeQuietly(fn: () => void): void {
    this.receiving = true;
    try {
      fn();
    } finally {
      this.receiving = false;
    }
    // `beforeCommit` n'a rien à relever : tout ce qui vient d'être écrit est déjà connu.
    this.capture.drain();
  }

  /** Juge le prochain geste de cet ordinateur. `null` : rien, ou il attend (la raison est notée). */
  private judgeNext(key: string, scope: TeamScope, deviceId: string): Place[] | null {
    const head = this.register.heads(key).get(deviceId) ?? NOBODY;
    const first = this.register.waiting(key, { deviceId, seq: head.seq + 1 });
    if (!first) return null;
    const parts: WaitingOp[] = [first];
    let split = first.part.n !== 1;
    for (let n = 2; !split && n <= first.part.of; n++) {
      const next = this.register.waiting(key, { deviceId, seq: head.seq + n });
      if (!next) return this.wait(first, 'part');
      split = next.gestureId !== first.gestureId || next.part.n !== n || next.part.of !== first.part.of || next.memberId !== first.memberId;
      parts.push(next);
    }
    if (split) parts.splice(1);

    // Listes entières de chaque morceau ; une liste qui recule rend tout le geste mal formé.
    const lists: { seen: TeamSeen; teamSeen: TeamSeen }[] = [];
    let last: { seen: TeamSeen; teamSeen: TeamSeen } | null = head;
    for (const p of parts) {
      const seen: TeamSeen | null = last && advanced(last.seen, p.news.seen);
      const teamSeen: TeamSeen | null = last && advanced(last.teamSeen, p.news.teamSeen);
      last = seen && teamSeen ? { seen, teamSeen } : null;
      if (last) lists.push(last);
    }
    if (split || !last) return this.refuse(key, parts, 'malformed');
    const received = this.register.received(key);
    const teamReceived = key === TEAM ? received : this.register.received(TEAM);
    if (this.isMissing(key, received, last.seen) || this.isMissing(TEAM, teamReceived, last.teamSeen)) return this.wait(first, 'before');
    const now = this.wallClock();
    if (parts.some((p) => isAhead(parseHlc(p.stamp), now))) return this.wait(first, 'clock');
    const law = this.requireLaw();
    const forked = (news: TeamHeads, at: string, of: TeamScope): boolean => forkedDevices(news, (r) => this.register.op(at, r)?.sha256 ?? undefined, (r) => r.seq >= this.forkedFrom(at, r.deviceId) || law.isOut(of, r)).length > 0;
    if (parts.some((p) => forked(p.news.seen, key, scope) || forked(p.news.teamSeen, TEAM, { kind: 'team' })) && !this.isVouched(key, parts.at(-1)!)) return this.wait(first, 'fork');

    if (parts.some((p) => p.reason === 'malformed')) return this.refuse(key, parts, 'malformed', lists);
    const rows = parts.flatMap((p) => this.register.rowsOf(key, p));
    const known = Object.entries(last.seen).reduce((n, [id, seq]) => (id === deviceId ? n : n + seq), parts[parts.length - 1]!.seq);
    const problem = rowsProblem(this.catalog, scope, rows, { sameVersion: first.schema === this.schema, known });
    if (problem === 'later') return this.wait(first, 'version');
    if (problem === 'wrong' || new Set(rows.map((r) => `${r.table} ${keyText(r.key)}`)).size < rows.length) return this.refuse(key, parts, 'malformed', lists);
    const large = rows.flatMap((r) => r.cells.filter((c) => 'large' in c));
    if (large.some((c) => !this.register.hasText(c.large))) return this.wait(first, 'text');
    if (large.some((c) => !isLargeFit(c, this.register.text(c.large)))) return this.refuse(key, parts, 'malformed', lists);
    let previous = head.stamp || null;
    for (const p of parts) {
      if (!isWellDated(p.stamp, previous)) return this.refuse(key, parts, 'dated', lists);
      previous = p.stamp;
    }
    const refs = parts.map(({ seq }) => ({ deviceId, seq }));
    const lot: JudgedLot = { scope, refs, deviceId, memberId: first.memberId, ...lists[0]!, stamp: first.stamp, rows, acts: parts.flatMap((p) => p.acts) };
    const refusal = law.judge(lot);
    if (refusal !== null) {
      // Ses lignes sont refusées, mais ses actes, et ce qu'il dit avoir reçu, comptent quand même dans le calcul de l'équipe.
      const none = this.refuse(key, parts, `rights:${refusal}`, lists);
      return key === TEAM ? this.afterTeam(lot) : none;
    }
    this.close(key, parts, lists, 'accepted', null);
    const places: Place[] = rows.map((r) => ({ scope: key, table: r.table, key: keyText(r.key) }));
    places.push(...this.notePurges(key, refs, first.gestureId, first.stamp, rows));
    if (key === TEAM) places.push(...this.afterTeam(lot));
    return places;
  }

  /** Un lot de l'équipe compte désormais : les lots dont il change le verdict. */
  private afterTeam(lot: JudgedLot): Place[] {
    this.forks = null;
    return this.rejudge(this.requireLaw().reopened(lot));
  }

  /**
   * Un lot cité n'est pas encore là. À partir du premier numéro en double, rien ne s'attend : d'autres citent la version que l'équipe n'a pas retenue, et qui n'arrivera
   * jamais ici. Ce qui en compte arrive par `TeamState.wantedVersions`, et les lots qui le citent se jugent alors de nouveau (`leaners`).
   */
  private isMissing(scope: string, have: TeamSeen, wanted: TeamSeen): boolean {
    return Object.entries(wanted).some(([deviceId, seq]) => (have[deviceId] ?? 0) < seq && (have[deviceId] ?? 0) < this.forkedFrom(scope, deviceId) - 1);
  }
  /** Lots des autres, déjà jugés, qui citent celui-ci ou un suivant : le premier de chacun. */
  private leaners(scope: string, { deviceId, seq }: OpRef): { scope: string; deviceId: string; from: number }[] {
    return this.register.scopes().flatMap(({ key }) => {
      if (key !== scope && scope !== TEAM) return [];
      return this.s.db.all<{ scope: string; deviceId: string; from: number }>(
        `SELECT scope, device_id AS deviceId, min(seq) AS "from" FROM team_ops
         WHERE scope = ?1 AND device_id <> ?2 AND state <> 'waiting' AND ${key === scope ? 'seen_id' : 'team_seen_id'} IN (SELECT id FROM team_seens WHERE json_extract(seen, '$."' || ?2 || '"') >= ?3)
         GROUP BY device_id`,
        key,
        deviceId,
        seq,
      );
    });
  }

  private wait(op: WaitingOp, reason: WaitReason): null {
    if (op.reason !== reason && op.reason !== 'malformed') this.s.db.run('UPDATE team_ops SET reason = ? WHERE scope = ? AND device_id = ? AND seq = ?', reason, op.scope, op.deviceId, op.seq);
    return null;
  }

  private refuse(key: string, parts: readonly WaitingOp[], reason: string, lists?: readonly { seen: TeamSeen; teamSeen: TeamSeen }[]): Place[] {
    this.close(key, parts, lists ?? null, 'refused', reason);
    return [];
  }

  /** Le tour de ce geste est passé, accepté ou non. La date gardée ne recule jamais, même après un lot antidaté. `lists` : `null` si l'une recule ; aucune ne se garde alors. */
  private close(key: string, parts: readonly WaitingOp[], lists: readonly { seen: TeamSeen; teamSeen: TeamSeen }[] | null, state: 'accepted' | 'refused', reason: string | null): void {
    const writer = this.requireWriter();
    let clock = parseHlc(writer.stamp);
    const before = this.register.heads(key).get(parts[0]!.deviceId) ?? NOBODY;
    let latest = before.stamp;
    parts.forEach((p, i) => {
      const { seen, teamSeen } = lists?.[i] ?? before;
      latest = later(latest, p.stamp);
      this.register.settleOp(key, p, seen, teamSeen, state, reason);
      this.register.setHead(key, p.deviceId, { seq: p.seq, sha256: p.sha256, stamp: latest, seen, teamSeen });
      clock = receive(clock, parseHlc(p.stamp), this.wallClock());
    });
    this.register.setStamp(formatHlc(clock));
  }

  /**
   * Oublie les lots d'un ordinateur après ce numéro : ce poste en tenait une version que l'équipe n'a pas retenue (`TeamState.wantedVersions`), il va
   * recevoir l'autre.
   */
  forgetAfter(scope: string, deviceId: string, seq: number): void {
    this.asReceiver(() => {
      const team = scope === TEAM ? this.teamOps() : null;
      const places: Place[] = [];
      for (const r of this.s.db.all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ? AND device_id = ? AND seq > ?', scope, deviceId, seq)) places.push({ scope, table: r.tbl, key: r.key });
      for (const r of this.s.db.all<{ seq: number }>('SELECT DISTINCT seq FROM team_purged WHERE scope = ? AND device_id = ? AND seq > ?', scope, deviceId, seq)) places.push(...this.forgetPurges(scope, [{ deviceId, seq: r.seq }]));
      const born = this.s.db.all<{ tbl: string; key: string }>("SELECT tbl, key FROM team_rows WHERE scope = ? AND device_id = ? AND seq > ? AND kind = 'insert'", scope, deviceId, seq).map((r) => ({ table: r.tbl, key: keyValues(r.key), kind: 'insert' as const }));
      this.s.db.run('DELETE FROM team_ops WHERE scope = ? AND device_id = ? AND seq > ?', scope, deviceId, seq);
      places.push(...this.claimed(scope, born));
      const last = seq > 0 ? this.register.op(scope, { deviceId, seq }) : null;
      if (last) this.register.setHead(scope, deviceId, { seq, sha256: last.sha256, stamp: this.s.db.get<{ stamp: string }>('SELECT max(stamp) AS stamp FROM team_ops WHERE scope = ? AND device_id = ? AND seq <= ?', scope, deviceId, seq)!.stamp, ...this.register.seensOf(scope, last)! });
      else this.s.db.run('DELETE FROM team_heads WHERE scope = ? AND device_id = ?', scope, deviceId);
      this.forks = null;
      places.push(...this.reciteAfter(scope, deviceId, seq), ...this.rejudge([...this.leaners(scope, { deviceId, seq: seq + 1 }), ...(team ? this.requireLaw().between(team) : [])]));
      this.faulty.clear();
      if (this.register.isOpen(scope)) this.arranger.settle(places);
    });
  }

  /** Lots d'ici pas encore partis qui citaient la version oubliée : ils ne citent plus que ce qui reste, et se jugent de nouveau. */
  private reciteAfter(scope: string, deviceId: string, seq: number): Place[] {
    const own = this.requireWriter().deviceId;
    if (own === deviceId) return [];
    const places: Place[] = [];
    for (const { key } of this.register.scopes()) {
      if (key !== scope && scope !== TEAM) continue;
      const list = key === scope ? 'seen' : 'teamSeen';
      const unsent = this.s.db.all<{ seq: number }>('SELECT seq FROM team_ops WHERE scope = ? AND device_id = ? AND sha256 IS NULL ORDER BY seq', key, own).map((r) => r.seq);
      if (unsent.length === 0) continue;
      let before = this.register.seensOf(key, { deviceId: own, seq: unsent[0]! - 1 }) ?? { seen: {}, teamSeen: {} };
      const most = Math.max(before[list][deviceId] ?? 0, seq);
      for (const n of unsent) {
        const now = this.register.seensOf(key, { deviceId: own, seq: n })!;
        const { [deviceId]: cited, ...others } = now[list];
        const kept = Math.min(cited ?? 0, most);
        const next = { ...now, [list]: kept > 0 ? { ...others, [deviceId]: kept } : others };
        this.register.setSeens(key, { deviceId: own, seq: n }, next.seen, next.teamSeen, key === TEAM ? { seen: this.news(TEAM, before.seen, next.seen), teamSeen: {} } : null);
        before = next;
      }
      const head = this.register.heads(key).get(own)!;
      this.register.setHead(key, own, { ...head, ...before });
      places.push(...this.rejudge([{ scope: key, deviceId: own, from: unsent[0]! }]));
    }
    return places;
  }

  /** Retire du registre ce qui a été effacé pour de bon et que plus personne ne peut encore toucher. Vrai : des contenus sont partis. */
  tidy(scope: string, reports: ScopeReports): boolean {
    this.requireIdle();
    return this.s.tx(() => tidyScope(this.s.db, this.catalog, this.register, scope, reports));
  }

  /**
   * Lots déjà jugés dont un acte change le verdict, puis ceux qui s'appuyaient sur eux (créations, méthode du projet) : dans l'ordre des dates,
   * chacun se juge donc sur des verdicts déjà à jour, les mêmes partout.
   */
  private rejudge(list: readonly { scope: string; deviceId: string; from: number }[]): Place[] {
    const places: Place[] = [];
    const law = this.requireLaw();
    const scopes = new Map(this.register.scopes().map((x) => [x.key, x.scope]));
    const from = new Map<string, number>();
    for (const x of list) from.set(`${x.scope} ${x.deviceId}`, Math.min(x.from, from.get(`${x.scope} ${x.deviceId}`) ?? Infinity));
    // Un geste se juge entier : on repart de son premier morceau.
    const oldest = list.flatMap((x) => {
      const op = this.register.op(x.scope, { deviceId: x.deviceId, seq: x.from });
      return op ? (this.register.op(x.scope, { deviceId: x.deviceId, seq: x.from - op.part.n + 1 })?.stamp ?? op.stamp) : [];
    });
    if (oldest.length === 0) return places;
    const changed: { scope: string; ref: OpRef }[] = [];
    const writer = this.register.writer()?.deviceId;
    const held = writer !== undefined && this.isReturning(writer) ? writer : null;
    for (const { scope, deviceId, seq } of this.register.settledSince(oldest.reduce((a, b) => (a < b ? a : b)))) {
      const descriptor = scopes.get(scope);
      if (!descriptor || deviceId === held) continue;
      const first = this.register.op(scope, { deviceId, seq })!;
      if (first.reason !== null && !first.reason.startsWith('rights:')) continue;
      const seens = this.register.seensOf(scope, first)!;
      const leans = (c: { scope: string; ref: OpRef }): boolean => (c.scope === scope ? sawOp({ deviceId, seq, seen: seens.seen }, c.ref) : c.scope === TEAM && sawOp({ deviceId: '', seq: 0, seen: seens.teamSeen }, c.ref));
      if (seq + first.part.of - 1 < (from.get(`${scope} ${deviceId}`) ?? Infinity) && !changed.some(leans)) continue;
      const lot = this.lotOf(descriptor, first);
      const { refs, rows } = lot;
      const refusal = law.judge(lot);
      const state = refusal === null ? 'accepted' : 'refused';
      for (const r of refs) this.register.setVerdict(scope, r, state, refusal === null ? null : `rights:${refusal}`);
      if (state === first.state) {
        // Refusé autrement : ce qu'il faisait naître ne compte peut-être plus, ou compte de nouveau (`mayBear`).
        if (state === 'refused' && first.reason !== `rights:${refusal}`) changed.push({ scope, ref: refs[0]! });
        continue;
      }
      if (rows.some((r) => r.table !== 'events')) changed.push({ scope, ref: refs[0]! });
      places.push(...rows.map((r) => ({ scope, table: r.table, key: keyText(r.key) })));
      if (state === 'accepted') places.push(...this.notePurges(scope, refs, first.gestureId, first.stamp, rows));
      else places.push(...this.forgetPurges(scope, refs), ...this.claimed(scope, rows));
    }
    return places;
  }

  /** Un geste déjà jugé, tel que `TeamLaw` le lit. */
  private lotOf(scope: TeamScope, first: OpHeader): JudgedLot {
    const key = teamScopeKey(scope);
    const refs = Array.from({ length: first.part.of }, (_, i) => ({ deviceId: first.deviceId, seq: first.seq + i }));
    return { scope, refs, deviceId: first.deviceId, memberId: first.memberId, ...this.register.seensOf(key, first)!, stamp: first.stamp, rows: refs.flatMap((r) => this.register.rowsOf(key, r)), acts: refs.flatMap((r) => this.register.op(key, r)!.acts) };
  }

  /** Inscrit ce qu'un geste efface pour de bon ; rend les événements et les copies d'état qui le citaient. */
  private notePurges(scope: string, refs: readonly OpRef[], gestureId: string, stamp: string, rows: readonly TeamRow[]): Place[] {
    const purges = rows.filter((r) => r.kind === 'purge' && isOwnId(this.catalog.byName.get(r.table)?.key));
    const claimed = this.claimed(scope, rows);
    if (purges.length === 0) return claimed;
    const trace = rows.find((r) => r.table === 'trash_purges' && r.kind === 'insert');
    const purgeId = trace ? String(trace.key[0]) : gestureId;
    const { deviceId, seq } = refs[0]!;
    for (const r of purges) this.s.db.run('INSERT OR IGNORE INTO team_purged (tbl, id, scope, device_id, seq, purge_id, stamp, target) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', r.table, String(r.key[0]), scope, deviceId, seq, purgeId, stamp, TRASHED.includes(r.table) ? 1 : 0);
    return [...claimed, ...this.citing(scope, purges.map((r) => ({ id: String(r.key[0]), target: TRASHED.includes(r.table) })))];
  }
  /** Créations dont l'identifiant est aussi celui d'une ligne effacée d'une autre table (`Purged`) : ce qui les cite se relit. */
  private claimed(scope: string, rows: readonly Pick<TeamRow, 'table' | 'key' | 'kind'>[]): Place[] {
    const taken = rows.flatMap((r) => {
      const id = String(r.key[0]);
      return r.kind === 'insert' && TRASHED.includes(r.table) && this.s.db.get('SELECT 1 AS x FROM team_purged WHERE id = ? AND scope = ? AND tbl <> ?', id, scope, r.table) ? [id] : [];
    });
    return taken.length === 0 ? [] : this.citing(scope, taken.map((id) => ({ id, target: true })));
  }
  private forgetPurges(scope: string, refs: readonly OpRef[]): Place[] {
    const { deviceId, seq } = refs[0]!;
    const gone = this.s.db.all<{ id: string; target: number }>('SELECT id, target FROM team_purged WHERE scope = ? AND device_id = ? AND seq = ?', scope, deviceId, seq);
    this.s.db.run('DELETE FROM team_purged WHERE scope = ? AND device_id = ? AND seq = ?', scope, deviceId, seq);
    return this.returning(scope, gone.map((r) => ({ id: r.id, target: r.target === 1 })));
  }
  /** Un effacement refusé : ce qui citait ces objets, et ce qui était parti avec eux. */
  private returning(scope: string, ids: readonly { id: string; target: boolean }[]): Place[] {
    return [...this.citing(scope, ids), ...this.orphans(scope, ids.map((r) => r.id))];
  }
  /** Lignes que cet effacement avait emportées sans les connaître : rien ne les a mises de côté, leur parent ne devait pas revenir. */
  private orphans(scope: string, parents: readonly string[]): Place[] {
    const project = this.register.scopes().find((x) => x.key === scope)?.project;
    if (project && parents.includes(project)) return this.s.db.all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ?', scope).map((r) => ({ scope, table: r.tbl, key: r.key }));
    const tables = this.catalog.tables.filter((t) => t.references.some((r) => r.required)).map((t) => t.name);
    // Une ligne partie avec son parent avait pu emporter les siennes.
    const ids = new Set(parents);
    const out: Place[] = [];
    for (const id of ids)
      for (const r of this.s.db.all<{ tbl: string; key: string }>(`SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ? AND kind = 'insert' AND instr(cells, ?) > 0 AND tbl IN (${tables.map(() => '?').join(', ')})`, scope, id, ...tables)) {
        out.push({ scope, table: r.tbl, key: r.key });
        if (isOwnId(this.catalog.byName.get(r.tbl)?.key)) ids.add(String(keyValues(r.key)[0]));
      }
    return out;
  }

  private citing(scope: string, ids: readonly { id: string; target: boolean }[]): Place[] {
    const { db } = this.s;
    const out: Place[] = timesOf(db, scope, new Set(ids.map((x) => x.id)));
    for (const { id, target } of ids) {
      for (const e of db.all<{ id: string }>('SELECT id FROM events WHERE entity_id = ?', id)) if (this.register.knows(scope, 'events', keyText([e.id]))) out.push({ scope, table: 'events', key: keyText([e.id]) });
      // Le registre, pas la table : un contenu déjà effacé ici n'y cite plus rien.
      if (target) for (const r of db.all<{ key: string }>("SELECT key FROM team_rows WHERE scope = ? AND tbl = 'events' AND instr(cells, ?) > 0", scope, id)) out.push({ scope, table: 'events', key: r.key });
    }
    // Un texte long est à part : la ligne ne dit pas ce qu'il cite.
    for (const t of this.catalog.tables) {
      if (scope === ADMINS ? t.scope !== 'admins' : t.scrubbed.length === 0) continue;
      const keys = new Set(ids.flatMap(({ id }) => db.all<{ key: string }>("SELECT DISTINCT key FROM team_rows WHERE scope = ?1 AND tbl = ?2 AND (instr(cells, ?3) > 0 OR instr(key, ?3) > 0 OR instr(cells, '\"large\"') > 0)", scope, t.name, id).map((r) => r.key)));
      for (const key of keys) out.push({ scope, table: t.name, key });
    }
    return out;
  }

  /* ---------------------------------------------------------------- Lire */

  /** Derniers numéros reçus et jugés, par portée suivie : ce que le poste dit au transport. */
  received(): Record<string, TeamSeen> {
    return Object.fromEntries(this.register.scopes().map(({ key }) => [key, this.register.received(key)]));
  }
  /** De même, avec les empreintes ; un lot d'ici pas encore fermé n'y est pas. */
  heads(scope: string): TeamHeads {
    return Object.fromEntries([...this.register.heads(scope)].flatMap(([d, h]) => (h.sha256 === null ? [] : [[d, { seq: h.seq, sha256: h.sha256 }]])));
  }

  /** Lots de l'équipe reçus et jugés, pour `TeamState`, sauf les mal formés. Un lot d'ici pas encore fermé a une empreinte provisoire. */
  teamOps(): TeamActOp[] {
    const seen = new Map<string, TeamHeads>();
    const out: TeamActOp[] = [];
    for (const r of this.s.db.all<{ device_id: string; seq: number; sha256: string | null; stamp: string; acts: string; news: string; reason: string | null }>(
      "SELECT device_id, seq, sha256, stamp, acts, news, reason FROM team_ops WHERE scope = 'team' AND state <> 'waiting' ORDER BY device_id, seq",
    )) {
      const before = seen.get(r.device_id) ?? {};
      const heads = r.reason === 'malformed' ? null : extendHeads(before, (JSON.parse(r.news) as WaitingOp['news']).seen);
      if (!heads) continue;
      seen.set(r.device_id, heads);
      if (r.reason !== 'dated') out.push({ deviceId: r.device_id, seq: r.seq, sha256: r.sha256 ?? `local:${r.seq}`, stamp: r.stamp, seen: heads, acts: JSON.parse(r.acts) as TeamAct[] });
    }
    return out;
  }

  /** Identifiants de naissance d'une ligne que l'auteur d'un geste connaissait, et l'ordinateur qui l'a créée ; ils restent après un effacement définitif. */
  birth(scope: string, table: string, key: readonly (string | number)[], lot: Viewed): { row: Row; deviceId: string; seq: number } | null {
    const of: TeamScope = scope === teamScopeKey(lot.scope) ? lot.scope : { kind: 'team' };
    return this.register.birth(scope, table, keyText(key), viewpoint(scope, lot), (ref) => this.requireLaw().mayBear(of, ref), 'by' in lot.scope && scope === teamScopeKey(lot.scope) ? lot.scope.by : null);
  }
  /** La ligne telle que l'auteur d'un geste la voyait juste avant ; `null` : il ne l'avait pas. `scope` : celle du geste, ou l'équipe. */
  seenBy(scope: string, table: string, key: readonly (string | number)[], lot: Viewed): Row | null {
    const at = viewpoint(scope, lot);
    const view = foldRow(this.catalog.byName.get(table)!, this.register.writes(scope, table, keyText(key)).filter((w) => knewOp(at, w)), this.register.text);
    return view.presence === 'present' ? view.values : null;
  }
}

/** Avec les champs que l'outil Budget ajoute, comme à l'enregistrement d'une fiche. */
const readerOf = (definition: MethodDefinition): FieldReader => ({
  unknown: (typeKey, values) => fieldIssues(definition, typeKey, values)?.map((i) => (i.path ?? '').slice('fields.'.length)) ?? null,
  computed: (typeKey, values, title) => {
    const type = typeKey === null ? undefined : findType(definition, typeKey);
    const defs = typeKey === null ? definition.projectFields : [...(type?.fields ?? []), ...toolFields(definition, typeKey)];
    const names = defs.flatMap((d) => (d.formula ? [d.key] : []));
    const now = applyFormulas(defs, values as FieldValues, title);
    // Deux dates justes chacune de son côté peuvent donner une durée hors de ses bornes : vide, elle laisse la fiche se lire et se corriger.
    const wrong = new Set(applyFieldPatch(defs, {}, now).issues.map((i) => (i.path ?? '').slice('fields.'.length)));
    for (const n of names) if (wrong.has(n)) delete now[n];
    return { names, values: now };
  },
});

/** Ce que l'auteur d'un geste avait reçu dans une portée : la sienne, ou l'équipe. */
export const viewpoint = (scope: string, lot: Viewed): OpRef & { seen: TeamSeen; stamp: string } => (scope === teamScopeKey(lot.scope) ? { ...lot.refs[0]!, seen: lot.seen, stamp: lot.stamp } : { deviceId: '', seq: 0, seen: lot.teamSeen, stamp: lot.stamp });
const atLeast = (now: TeamSeen, before: TeamSeen): TeamSeen => ({ ...now, ...Object.fromEntries(Object.entries(before).filter(([deviceId, seq]) => seq > (now[deviceId] ?? 0))) });
/** `before`, avancé d'autant d'ordinateurs que peut en citer un en-tête ; `now` lui-même si tout y tient. */
function firstNews(before: TeamSeen, now: TeamSeen): TeamSeen {
  const news = Object.entries(now).filter(([deviceId, seq]) => seq !== before[deviceId]);
  return news.length <= TEAM_LIMITS.devices ? now : { ...before, ...Object.fromEntries(news.slice(0, TEAM_LIMITS.devices)) };
}
/** L'échec tient à ce que le lot contient, pas au disque ni à la base : réessayer tel quel ne servirait à rien. */
const comesFromContent = (e: unknown): boolean => {
  const code = String((e as { code?: unknown }).code ?? '');
  return !code.startsWith('SQLITE_') || /^SQLITE_(CONSTRAINT|MISMATCH|TOOBIG)/.test(code);
};
const MAX_PARTS = 64;
const later = (a: string, b: string): string => (b > a ? b : a);
/** `extendHeads` sur les seuls numéros : hors de la portée « équipe », les empreintes citées ne se gardent pas. */
const advanced = (before: TeamSeen, news: TeamHeads): TeamSeen | null =>
  Object.entries(news).every(([deviceId, { seq }]) => seq > (before[deviceId] ?? 0)) ? { ...before, ...Object.fromEntries(Object.entries(news).map(([deviceId, { seq }]) => [deviceId, seq])) } : null;
const isOwnId = (key: readonly string[] | undefined): boolean => key?.length === 1 && key[0] === 'id';
const filesOf = (rows: readonly TeamRow[], files: TeamOp['files']): TeamOp['files'] => {
  const cited = new Set(rows.flatMap((r) => r.cells.map((c) => ('large' in c ? c.large : c.value))));
  return files.filter((f) => cited.has(f.sha256));
};

/**
 * Les lignes qui se citent restent ensemble, une fiche et ce qui en dépend ; dans leur ordre. Le projet, que tout cite, ne lie que ses propres
 * événements ; avec lui, les effacements et leur trace, et l'événement dont la fiche n'est pas là. Un événement accepté seul dirait un geste refusé.
 */
function tied(rows: readonly TeamRow[], projectId: string): TeamRow[][] {
  const groups: { ids: Set<string>; rows: { at: number; row: TeamRow }[] }[] = [];
  const own = new Set(rows.flatMap((r) => r.key.filter((k) => typeof k === 'string' && k !== projectId)).map(String));
  // Une fiche peut aussi être citée dans un texte structuré.
  const cited = (v: unknown): string[] => (typeof v !== 'string' ? [] : own.has(v) ? [v] : /^[[{]/.test(v) ? v.split(/[^\w-]+/).filter((x) => own.has(x)) : []);
  const known = new Set(rows.flatMap((r) => (r.table === 'events' ? [] : r.key.map(String))));
  rows.forEach((row, at) => {
    const ids = new Set([...row.key, ...row.cells.map((c) => ('large' in c ? null : c.value))].flatMap(cited));
    if (row.table === 'projects' || row.table === 'trash_purges' || row.kind === 'purge' || (row.table === 'events' && ![...ids].some((id) => known.has(id)))) ids.add(projectId);
    const mine = { ids, rows: [{ at, row }] };
    for (const g of groups.filter((x) => [...ids].some((id) => x.ids.has(id)))) {
      for (const id of g.ids) ids.add(id);
      mine.rows.push(...g.rows);
      groups.splice(groups.indexOf(g), 1);
    }
    groups.push(mine);
  });
  return groups.map((g) => g.rows.sort((a, b) => a.at - b.at)).sort((a, b) => a[0]!.at - b[0]!.at).map((g) => g.map((x) => x.row));
}
