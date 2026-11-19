/**
 * Service des demandes d'absence — chantier BAO-27 (D-259, « Sans motif, sur un poste » ; UC-18, UC-36, UC-37 visés, aucun clos).
 *
 * - **Propre au poste** : la table `workcal_leave_requests` est déclarée `stationTables`, les méthodes `workcal.leave*` ne sont jamais captées
 *   et leurs écritures se font hors opération (aucune ligne au journal de synchronisation). Rien de la demande ne quitte le poste. Ce service **n'écrit jamais** les jours d'une personne : l'absence n'existe que lorsqu'elle est
 *   inscrite, ensuite, par l'ordinaire `workcal.setPerson` (captée, inchangée), sous un compte qui en a déjà le droit.
 * - **Aucun motif** : dates et partie de journée seulement ; un refus est sans texte.
 * - **Confidentialité par le service seul** : toute lecture du catalogue est accordée aux préréglages ; ce service ne rend que les demandes de
 *   l'appelant et celles qu'il a le droit de valider **à cet instant** (Administrateur, ou responsable (N+1) direct, relus à chaque appel).
 *   Un refus n'apprend rien : même message pour « n'existe pas » et « pas le droit », décidé avant tout autre contrôle.
 * - **Aucun événement** dans `events` (un événement sans projet est reçu par tout lecteur) : qui a demandé, qui a décidé et quand vivent dans
 *   la demande. Aucune horloge ne décide : seul un geste d'une personne change l'état.
 * - Rien n'est supprimé (D-64) : une demande retirée ou refusée reste, marquée par son état.
 */
import { PosError } from '../../../core/contracts/errors';
import type { WorkcalLeave, WorkcalLeaves, WorkcalPart, WorkcalSelf } from '../../../core/contracts/api/workcal';
import { newId } from '../../../core/domain/ids';
import { LEAVE_LIST_MAX, LEAVE_PENDING_LIST_MAX, LEAVE_PENDING_MAX, leaveRecordHidesNameLine, leaveRecorded, leaveSpanProblem, leaveTransition, mayDecideLeave, type LeaveAction, type LeaveStatus } from '../../../core/domain/leave';
import type { WorkspaceSession } from '../../workspace/session';
import { readPeople } from './read';
import type { WorkcalService } from './service';

interface LeaveRow {
  id: string;
  account: string;
  from_day: string;
  to_day: string;
  part: WorkcalPart;
  status: LeaveStatus;
  decided_by: string | null;
  decided_at: string | null;
  rev: number;
  created_at: string;
}

interface AccountRow {
  id: string;
  name: string;
  manager_id: string | null;
}

/** Le même refus pour « n'existe pas » et « pas le droit » : il ne dit ni nom, ni existence, ni date. */
export const LEAVE_FORBIDDEN = 'Cette demande n’existe pas sur ce poste, ou vous n’avez pas le droit de la lire ni de la décider.';
export const LEAVE_OWN_DECISION = 'Personne ne valide sa propre demande : elle doit être validée par un autre compte (un Administrateur ou votre responsable).';
export const LEAVE_TEAM_ONLY = 'Les demandes d’absence n’existent qu’en espace d’équipe : écrivez vos jours directement.';
const COLUMNS = 'id, account, from_day, to_day, part, status, decided_by, decided_at, rev, created_at';

export class LeaveService {
  /** `workcal` : le service des jours de travail, seule source de « qui appelle » et de « qui est Administrateur » (jamais redécidé ici). */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly workcal: () => WorkcalService,
  ) {}

  /** Qui appelle (compte, équipe, Administrateur), relu à chaque appel. */
  private self(): WorkcalSelf {
    return this.workcal().get().self;
  }

  private accounts(): Map<string, AccountRow> {
    return new Map(this.s.db.all<AccountRow>('SELECT id, name, manager_id FROM access_accounts').map((a) => [a.id, a]));
  }

  /** Compte courant d'un espace d'équipe, sinon refus (espace individuel : ni demande ni validation). */
  private teamAccount(self: WorkcalSelf): string {
    if (!self.team || self.accountId === null) throw new PosError('VALIDATION', LEAVE_TEAM_ONLY);
    return self.accountId;
  }

  /**
   * Écriture **hors de l'opération en cours** : une méthode déclarée non captée qui écrit laisse quand même une ligne (méthode, paramètres) au
   * journal de synchronisation du poste. Hors opération, la demande n'y laisse rien : sa seule trace est la demande elle-même.
   */
  private write(fn: () => void): void {
    this.s.outsideOperation(() => this.s.tx(fn));
  }

  private canDecide(self: WorkcalSelf, me: string, requester: string, accounts: Map<string, AccountRow>): boolean {
    return mayDecideLeave({ actor: me, requester, admin: self.admin, managerOfRequester: accounts.get(requester)?.manager_id ?? null });
  }

  /** Demandes que ce compte lit : les siennes et celles qu'il peut valider à cet instant. Jamais une autre. */
  list(): WorkcalLeaves {
    const self = this.self();
    if (!self.team || self.accountId === null) return { team: self.team, accountId: null, admin: false, hasManager: false, requests: [] };
    const me = self.accountId;
    const accounts = this.accounts();
    // Comptes dont ce compte lit les demandes à cet instant : le sien, et ceux qu'il peut valider. Le filtre est dans la requête (rien n'est
    // supprimé, D-64 : la table ne fait que grandir). Deux lectures bornées à part : les demandes **en attente d'abord** (jamais cachées par
    // des demandes décidées plus récentes), puis les décidées et retirées, les plus récentes d'abord.
    const readable = [...accounts.keys()].filter((id) => id === me || this.canDecide(self, me, id, accounts));
    if (!readable.includes(me)) readable.push(me);
    const marks = readable.map(() => '?').join(', ');
    const read = (where: string, max: number): LeaveRow[] =>
      this.s.db.all<LeaveRow>(`SELECT ${COLUMNS} FROM workcal_leave_requests WHERE account IN (${marks}) AND ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`, ...readable, max);
    const rows = [...read(`status = 'pending'`, LEAVE_PENDING_LIST_MAX), ...read(`status <> 'pending'`, LEAVE_LIST_MAX)].filter((r) => r.account === me || this.canDecide(self, me, r.account, accounts));
    // « Inscrite » : relu dans les jours non travaillés actifs de la personne (le lecteur des jours de travail), jamais une marque à part.
    // Toutes les lignes sont lues ici, côté service ; seuls deux oui ou non en sortent (`recorded`, `nameLine`), jamais une ligne.
    const offByAccount = new Map<string, ReturnType<typeof readPeople>['people'][number]['off']>();
    const people = rows.some((r) => r.status === 'approved') ? readPeople(this.s.db).people : [];
    for (const p of people) if (p.account !== null) offByAccount.set(p.account, p.off);
    const requests = rows.map((r): WorkcalLeave => {
      const span = { from: r.from_day, to: r.to_day, part: r.part };
      const mine = r.account === me;
      const recorded = r.status === 'approved' && leaveRecorded(span, offByAccount.get(r.account) ?? []);
      const accountName = accounts.get(r.account)?.name ?? '';
      return {
        id: r.id,
        account: r.account,
        accountName,
        ...span,
        status: r.status,
        recorded,
        // Dit seulement à qui peut inscrire (la personne, l'Administrateur) une demande validée et pas encore inscrite : un compte non
        // administrateur ne lit pas la ligne saisie par son nom (`workcal.get` ne lui rend que la ligne de son compte).
        nameLine: r.status === 'approved' && !recorded && (mine || self.admin) && leaveRecordHidesNameLine(r.account, accountName, people),
        decidedBy: r.decided_by,
        decidedByName: r.decided_by === null ? null : (accounts.get(r.decided_by)?.name ?? ''),
        decidedAt: r.decided_at,
        rev: r.rev,
        createdAt: r.created_at,
        mine,
        canDecide: !mine && r.status === 'pending',
      };
    });
    return { team: true, accountId: me, admin: self.admin, hasManager: (accounts.get(me)?.manager_id ?? null) !== null, requests };
  }

  /** Demande une absence pour soi-même : dates et partie de journée, rien d'autre. Ne change aucun calcul. */
  request(input: { from: string; to: string; part: WorkcalPart }): WorkcalLeaves {
    const me = this.teamAccount(this.self());
    const problem = leaveSpanProblem(input);
    if (problem) throw new PosError('VALIDATION', problem, [{ path: 'from', message: problem }]);
    this.write(() => {
      const db = this.s.db;
      const pending = db.all<{ from_day: string; to_day: string; part: string }>(`SELECT from_day, to_day, part FROM workcal_leave_requests WHERE account = ? AND status = 'pending'`, me);
      if (pending.some((p) => p.from_day === input.from && p.to_day === input.to && p.part === input.part)) throw new PosError('VALIDATION', 'Vous avez déjà une demande en attente pour ces dates.');
      if (pending.length >= LEAVE_PENDING_MAX) throw new PosError('VALIDATION', `Vous avez déjà ${LEAVE_PENDING_MAX} demandes en attente : retirez-en avant d’en ajouter.`);
      const now = this.s.now();
      db.run(
        `INSERT INTO workcal_leave_requests (id, account, from_day, to_day, part, status, decided_by, decided_at, rev, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, 'pending', NULL, NULL, 1, ?, ?, ?, ?)`,
        newId(), me, input.from, input.to, input.part, now, me, now, me,
      );
    });
    return this.list();
  }

  /** La personne retire sa demande tant qu'elle n'est pas décidée. Tout autre compte : le refus qui n'apprend rien. */
  withdraw(input: { id: string; rev: number }): WorkcalLeaves {
    const me = this.teamAccount(this.self());
    this.write(() => {
      const row = this.s.db.get<LeaveRow>(`SELECT ${COLUMNS} FROM workcal_leave_requests WHERE id = ?`, input.id);
      if (!row || row.account !== me) throw new PosError('FORBIDDEN', LEAVE_FORBIDDEN);
      this.apply(row, input.rev, 'withdraw', me, false);
    });
    return this.list();
  }

  /**
   * Valide ou refuse la demande d'un autre compte : un geste d'une personne, jamais une règle ni un délai. Change **seulement** l'état de la
   * demande ; n'écrit aucun jour de travail (l'inscription est un second temps, par `workcal.setPerson`).
   */
  decide(input: { id: string; rev: number; decision: 'approve' | 'refuse' }): WorkcalLeaves {
    const self = this.self();
    const me = this.teamAccount(self);
    this.write(() => {
      const row = this.s.db.get<LeaveRow>(`SELECT ${COLUMNS} FROM workcal_leave_requests WHERE id = ?`, input.id);
      // Le droit se décide avant tout le reste, à chaque appel : sans lui, rien n'est appris (ni existence, ni état, ni révision).
      if (row && row.account === me) throw new PosError('FORBIDDEN', LEAVE_OWN_DECISION);
      if (!row || !this.canDecide(self, me, row.account, this.accounts())) throw new PosError('FORBIDDEN', LEAVE_FORBIDDEN);
      this.apply(row, input.rev, input.decision, me, true);
    });
    return this.list();
  }

  private apply(row: LeaveRow, rev: number, action: LeaveAction, me: string, decided: boolean): void {
    if (row.rev !== rev) throw new PosError('CONFLICT', 'Cette demande a changé depuis sa lecture : relisez-la.');
    const t = leaveTransition(row.status, action);
    if ('problem' in t) throw new PosError('CONFLICT', t.problem);
    const now = this.s.now();
    const r = this.s.db.run(
      `UPDATE workcal_leave_requests SET status = ?, decided_by = ?, decided_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ? AND rev = ? AND status = 'pending'`,
      t.next, decided ? me : null, decided ? now : null, now, me, row.id, rev,
    );
    if (Number(r.changes) !== 1) throw new PosError('CONFLICT', 'Cette demande a changé depuis sa lecture : relisez-la.');
  }
}
