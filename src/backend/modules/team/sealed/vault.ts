/**
 * Notes des temps et taux d'un projet partagé (D-544). Ils partent avec les temps du projet, que tous ses membres reçoivent, mais fermés : seuls leurs lecteurs
 * en ont la clé, pas seulement l'affichage.
 * - Taux d'un projet : ses responsables.
 * - Note d'un temps : la personne à qui sont ces heures, et qui gère les temps (Modification des Temps, ou responsable).
 *
 * Chaque ordinateur ferme avec des clés qu'il a tirées lui-même et remises lui-même : personne ne peut lui faire employer la sienne. Un lecteur parti fait
 * tirer une clé neuve à la saisie suivante ; un lecteur arrivé reçoit celles des valeurs encore montrées, de tout ordinateur qui les a.
 *
 * Ce qui est montré ici (`timesheets_entries.note`, `resources_project_rates`) se déduit entièrement des valeurs fermées reçues et du droit du moment, sauf
 * une saisie d'ici pas encore fermée : le coffre était verrouillé. Une identité neuve (base restaurée) n'ouvre plus ce que l'ancienne lisait : ce qui
 * est encore montré, et n'a pas changé depuis, est refermé avec ses clés à elle.
 *
 * Ce qui part de soi-même (refermé, entré depuis une liste, saisi coffre verrouillé) garde la date de sa saisie, et ne remplace donc jamais une saisie plus
 * récente (`withAsOf`). Des heures retirées gardent leur note, qui revient avec elles si le retrait ne vaut pas ; ressaisies, elles la remplacent.
 */
import { teamScopeKey, type TeamDevice, type TeamProjectScope, type TeamRow } from '../../../../core/contracts/team';
import { type ListedRate, NO_PROJECT_RATES, packSteps, PROJECT_RATES_SERVICE, RATE_AMOUNT_MAX, RATE_CURRENCY_MAX, RATE_UNIT_MAX, unpackSteps, type ProjectRatesPort, type RateStep } from '../../../../core/resources';
import { BY_ITSELF, dateOf, SEALED_TABLES, withAsOf } from '../../../../core/team/sealed';
import { TEAM_RUBRICS, teamProfileRight, teamRightAtLeast, type TeamProfileCells } from '../../../../core/team/profiles';
import { cleanNote, isOneLine, TIME_NOTE_MAX } from '../../../../core/timesheets';
import { readJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ExchangedTable } from '../changes/catalog';
import type { Sealer, TeamChanges } from '../changes/engine';
import { keyValues } from '../changes/register';
import { timeScopeOf } from '../changes/time-scope';
import type { DeviceIdentity } from '../keys/identity';
import { drawScopeKey, type ScopeKey } from '../keys/scope-keys';
import { teamHere, type TeamHere } from '../rights/port';
import { type Circle, keyIdOf, open, seal, type SealedPlace, unwrap, wrapFor } from './seals';

/** Cercle des taux d'un projet. */
const RATES = '';
const HOURS = 'timesheets_entries';

interface Reader {
  device: TeamDevice;
  personId: string | null;
  owner: boolean;
  /** Gère les temps. */
  manages: boolean;
  /** A la Modification quelque part : ses saisies sont reçues. */
  writes: boolean;
}
/** Un projet suivi ici, vu de cet ordinateur. */
interface Shared {
  id: string;
  readers: readonly Reader[];
  me: Reader;
}
interface Rate {
  amount: number | null;
  currency: string;
  unit: string;
  /** Changements datés (D-1335) ; absent s'il n'y en a pas, comme dans une valeur fermée avant eux. */
  later?: readonly RateStep[];
  at: string;
  by: string;
}
type Cell = readonly [item: string, person: string, day: string];
type KeyRow = { person_id: string; key_id: string; device_id: string; giver_id: string };

const reads = (r: Reader, person: string): boolean => r.owner || (person !== RATES && (r.manages || (r.personId !== null && r.personId === person)));
/** Ses remises de clé pour ce cercle sont acceptées par l'équipe. */
const gives = (r: Reader, person: string): boolean => reads(r, person) && r.writes;
const noteAt = (r: { project_id: string; item_id: string; person_id: string; day: string }): SealedPlace => ({ table: 'sealed_notes', project: r.project_id, person: r.person_id, key: [r.item_id, r.day] });
const rateAt = (project: string, personId: string): SealedPlace => ({ table: 'sealed_rates', project, person: RATES, key: [personId] });

export class SealedValues implements Sealer {
  /** Clés ouvertes, en mémoire seulement. */
  private readonly keys = new Map<string, Buffer>();

  /** Identités que cet ordinateur avait avant une restauration de sa base ; le coffre les garde. */
  private readonly past = new Map<string, DeviceIdentity | null>();

  /** `identity` : `null` tant que le coffre de cet ordinateur n'est pas ouvert. `former` : une identité d'avant, si le coffre la garde. */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly changes: TeamChanges,
    private readonly identity: () => DeviceIdentity | null,
    private readonly former: (teamId: string, deviceId: string) => DeviceIdentity | null,
  ) {}

  /* ---------------------------------------------------------------- Pendant un geste d'ici */

  /** Avant de noter qui le projet cite : ferme les taux saisis ici. */
  sealRates(): void {
    const { db } = this.s;
    const waiting = db.all<{ project_id: string }>('SELECT DISTINCT project_id FROM resources_project_rates WHERE sealed IS NULL');
    if (waiting.length === 0) return;
    const at = this.ready();
    // Coffre verrouillé : la saisie attend, à sa date.
    if (!at) return void db.run('UPDATE resources_project_rates SET due_at = ? WHERE sealed IS NULL AND due_at IS NULL', this.changes.stampNow());
    for (const { project_id: id } of waiting) {
      const project = this.shared(at.here, id);
      if (!project?.me.owner) continue;
      for (const { person_id: before } of db.all<{ person_id: string }>('SELECT person_id FROM resources_project_rates WHERE project_id = ? AND sealed IS NULL', id)) {
        // Le taux désigne la personne partout sous la même fiche.
        const person = this.changes.settleCard(before);
        const row = db.get<{ amount: number | null; currency: string; unit: string; later: string; updated_at: string; updated_by: string; due_at: string | null }>('SELECT * FROM resources_project_rates WHERE project_id = ? AND person_id = ?', id, person);
        if (!row) continue;
        const known = db.get('SELECT 1 AS x FROM sealed_rates WHERE project_id = ? AND person_id = ?', id, person) !== undefined;
        // Un autre responsable en a fixé un depuis : le sien vaut, et se montre à l'ouverture suivante.
        const isLate = known && row.due_at !== null && (this.sealedAt(id, 'sealed_rates', [id, person]) ?? '') > dateOf(row.due_at);
        const rate: Rate = { amount: row.amount, currency: row.currency, unit: row.unit, at: row.updated_at, by: row.updated_by.slice(0, 200) };
        const later = row.amount === null ? [] : packSteps({ amount: row.amount, currency: row.currency, unit: row.unit }, (readJson(row.later) as RateStep[] | null) ?? []);
        const sealed = isLate ? '' : withAsOf(this.close(at.identity, project, rateAt(id, person), JSON.stringify(later.length > 0 ? { ...rate, later } : rate)), row.due_at);
        if (!isLate) db.run('INSERT INTO sealed_rates (project_id, person_id, sealed) VALUES (?, ?, ?) ON CONFLICT (project_id, person_id) DO UPDATE SET sealed = excluded.sealed', id, person, sealed);
        db.run('UPDATE resources_project_rates SET sealed = ?, due_at = NULL WHERE project_id = ? AND person_id = ?', sealed, id, person);
      }
    }
  }

  /** Juste avant le relevé du geste : ferme les notes qu'il a changées, et celles qui attendaient le coffre. */
  sealNotes(touched: readonly { table: ExchangedTable; key: string; isNew: boolean }[]): void {
    const { db } = this.s;
    /** Heures neuves ici, sur une case dont cet ordinateur n'a jamais montré la note : la leur la remplace, même vide. */
    const born = new Set<string>();
    for (const { table, key, isNew } of touched) {
      if (table.name !== HOURS) continue;
      const cell = keyValues(key) as unknown as Cell;
      if (isNew && db.get('SELECT 1 AS x FROM sealed_notes x WHERE item_id = ?1 AND person_id = ?2 AND day = ?3 AND NOT EXISTS (SELECT 1 FROM team_shown_notes d WHERE d.item_id = ?1 AND d.person_id = ?2 AND d.day = ?3)', ...cell)) born.add(cell.join(' '));
      db.run(
        `INSERT INTO team_shown_notes (item_id, person_id, day, project_id, due)
         SELECT ?1, ?2, ?3, p, 1 FROM (SELECT coalesce((SELECT project_id FROM timesheets_entries WHERE item_id = ?1 AND person_id = ?2 AND day = ?3), (SELECT project_id FROM items WHERE id = ?1)) AS p) WHERE p IS NOT NULL
         ON CONFLICT (item_id, person_id, day) DO UPDATE SET due = 1`,
        ...cell,
      );
    }
    const rows = db.all<{ item_id: string; person_id: string; day: string; project_id: string; shown: string | null; due_note: string | null; due_at: string | null; there: number; note: string | null }>(
      `SELECT d.item_id, d.person_id, d.day, d.project_id, d.shown, d.due_note, d.due_at, e.item_id IS NOT NULL AS there, e.note
       FROM team_shown_notes d LEFT JOIN timesheets_entries e USING (item_id, person_id, day, project_id) WHERE d.due = 1`,
    );
    if (rows.length === 0) return;
    const at = this.ready();
    const projects = new Map<string, Shared | null>();
    const shared = (id: string): Shared | null => {
      if (at && !projects.has(id)) projects.set(id, this.shared(at.here, id));
      return projects.get(id) ?? null;
    };
    for (const r of rows) {
      const cell: Cell = [r.item_id, r.person_id, r.day];
      // Heures retirées : la note reste fermée comme elle est. Un autre les a peut-être changées au même moment, et elles restent alors avec elle.
      const isSame = !r.there || ((r.note ?? '') === (r.shown ?? '') && !born.has(cell.join(' ')));
      const waited = r.due_at !== null && r.due_note === r.note;
      // Pas partagé : la note reste ici, et le partage la reprendra (`share`). Coffre verrouillé : elle attend, à sa date.
      if (!isSame && !at && this.scopeOf(r.project_id)) {
        if (!waited) db.run('UPDATE team_shown_notes SET due_note = ?, due_at = ? WHERE item_id = ? AND person_id = ? AND day = ?', r.note, this.changes.stampNow(), ...cell);
        continue;
      }
      const project = isSame ? null : shared(r.project_id);
      db.run('UPDATE team_shown_notes SET due = 0, due_note = NULL, due_at = NULL WHERE item_id = ? AND person_id = ? AND day = ?', ...cell);
      // Seule une note changée ici se ferme : celle d'un autre, reçue et pas encore ouverte, reste comme elle est.
      if (!at || !project || !gives(project.me, r.person_id)) continue;
      const known = db.get<{ sealed: string }>('SELECT sealed FROM sealed_notes WHERE project_id = ? AND item_id = ? AND person_id = ? AND day = ?', r.project_id, ...cell)?.sealed;
      if (known !== undefined && waited && (this.sealedAt(r.project_id, 'sealed_notes', [r.project_id, ...cell]) ?? '') > dateOf(r.due_at!)) {
        // Un autre l'a changée depuis : la sienne vaut, et se montre à l'ouverture suivante.
        db.run("UPDATE team_shown_notes SET sealed = '', shown = ? WHERE item_id = ? AND person_id = ? AND day = ?", r.note, ...cell);
        continue;
      }
      const sealed = withAsOf(this.close(at.identity, project, noteAt(r), r.note ?? ''), waited ? r.due_at : null);
      db.run(
        `INSERT INTO sealed_notes (item_id, person_id, day, project_id, sealed) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (project_id, item_id, person_id, day) DO UPDATE SET sealed = excluded.sealed`,
        ...cell, r.project_id, sealed,
      );
      this.show(cell, r.project_id, sealed, r.note);
    }
  }

  /**
   * Un projet se partage, ou se suit de nouveau : ce qui a changé pendant l'arrêt est à fermer. `fresh` : sous une portée neuve, où rien de fermé n'est
   * connu ; toutes ses notes le sont alors, et ses clés d'avant, que d'anciens lecteurs ont, ne servent plus. `stoppedAt` : partagé de nouveau d'ici.
   */
  share(projectId: string, { fresh, stoppedAt }: { fresh: boolean; stoppedAt: string | null }): void {
    const { db } = this.s;
    if (fresh) {
      this.forgetSealed(projectId);
      db.run('DELETE FROM team_shown_notes AS d WHERE project_id = ? AND NOT EXISTS (SELECT 1 FROM timesheets_entries e WHERE e.item_id = d.item_id AND e.person_id = d.person_id AND e.day = d.day)', projectId);
      db.run(
        `UPDATE team_shown_notes AS d SET sealed = NULL, shown = CASE WHEN shown IS (SELECT note FROM timesheets_entries e WHERE e.item_id = d.item_id AND e.person_id = d.person_id AND e.day = d.day) THEN NULL ELSE shown END
         WHERE project_id = ?`,
        projectId,
      );
    }
    db.run('UPDATE team_shown_notes SET due = 1 WHERE project_id = ?', projectId);
    db.run(
      `INSERT OR IGNORE INTO team_shown_notes (item_id, person_id, day, project_id, due)
       SELECT item_id, person_id, day, project_id, 1 FROM timesheets_entries WHERE project_id = ? AND note IS NOT NULL`,
      projectId,
    );
    const at = this.ready();
    if (!at) return;
    const project = this.shared(at.here, projectId);
    if (!project?.me.owner) return;
    if (fresh) return this.addRates(project);
    // Pendant l'arrêt, la liste d'ici valait : ce que la personne qui partage y a changé entre dans le projet. La liste d'un autre responsable, non.
    if (stoppedAt === null || db.get('SELECT 1 AS x FROM resources_project_rates WHERE project_id = ? LIMIT 1', projectId)) return;
    const known = db.all<{ p: string }>('SELECT person_id AS p FROM sealed_rates WHERE project_id = ?', projectId).map((r) => r.p);
    for (const r of this.rates().missing(projectId, new Set())) {
      const cards = known.filter(r.isCard);
      if (cards.length > 0 && r.updatedAt > stoppedAt) this.addRate(projectId, r, [...r.cards, ...cards], null);
    }
  }

  /** Suivi sous une autre portée : les valeurs fermées en viendront. Les notes montrées restent, à qui en est lecteur, jusqu'à ce qu'elles arrivent. */
  moved(projectId: string): void {
    this.forgetSealed(projectId);
    this.s.db.run(
      `UPDATE team_shown_notes AS d SET sealed = NULL, due = 0, due_note = NULL, due_at = NULL, shown = (SELECT note FROM timesheets_entries e WHERE e.item_id = d.item_id AND e.person_id = d.person_id AND e.day = d.day) WHERE project_id = ?`,
      projectId,
    );
  }

  /** Les taux des projets dont la personne était responsable restent siens, dans la liste d'ici. */
  leave(): void {
    for (const { id } of this.s.db.all<{ id: string }>('SELECT DISTINCT project_id AS id FROM resources_project_rates')) this.rates().keep(id);
    this.keys.clear();
  }

  private forgetSealed(projectId: string): void {
    for (const table of [...SEALED_TABLES, 'team_drawn_keys']) this.s.db.run(`DELETE FROM ${table} WHERE project_id = ?`, projectId);
    this.keys.clear();
  }

  /** La note montrée ici, et la valeur fermée dont elle vient. */
  private show(cell: Cell, projectId: string, sealed: string, note: string | null): void {
    this.s.db.run(
      `INSERT INTO team_shown_notes (item_id, person_id, day, project_id, sealed, shown, due) VALUES (?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (item_id, person_id, day) DO UPDATE SET project_id = excluded.project_id, sealed = excluded.sealed, shown = excluded.shown, due = 0, due_note = NULL, due_at = NULL`,
      ...cell, projectId, sealed, note,
    );
  }
  private forget(cell: Cell): void {
    this.s.db.run('DELETE FROM team_shown_notes WHERE item_id = ? AND person_id = ? AND day = ?', ...cell);
  }

  /* ---------------------------------------------------------------- Après une réception, ou un changement de droit */

  /** Tout ce qui est reçu est jugé et rangé : ouvre ce que cet ordinateur peut lire, retire ce qu'il ne doit plus lire, remet les clés dues. */
  pass(): void {
    if (this.s.inBatch || this.s.isClosed) return;
    this.sweep();
    const at = this.ready();
    if (!at) return;
    const { db } = this.s;
    const projects = this.changes.register.scopes().flatMap((x) => (x.scope.kind === 'time' ? (this.shared(at.here, x.scope.id) ?? []) : []));
    const again = projects.flatMap((p) => this.toCloseAgain(at.identity, p));
    if (again.length > 0) this.s.tx(() => again.forEach((write) => write()));
    const lacking = projects.filter((p) => this.ratesToAdd(p).length > 0);
    // Saisies d'avant l'ouverture du coffre : `beforeCommit` les ferme.
    if (lacking.length > 0 || db.get('SELECT 1 AS x FROM team_shown_notes WHERE due = 1 UNION ALL SELECT 1 FROM resources_project_rates WHERE sealed IS NULL LIMIT 1')) {
      this.s.tx(() => lacking.forEach((p) => this.addRates(p)));
    }
    for (const project of projects) {
      const writes = [...this.notesToShow(at.identity, project), ...this.ratesToShow(at.identity, project)];
      if (writes.length > 0) {
        this.changes.locally(() => {
          writes.forEach((write) => write());
          this.tell(project.id);
        });
      }
      const wraps = this.wrapsDue(at.identity, project);
      if (wraps.length > 0) this.s.tx(() => wraps.forEach((w) => this.give(at.identity, project.id, w.person, w.key, w.to)));
    }
  }

  /**
   * Taux d'un projet dont la personne n'est plus responsable, notes des autres dans un projet qui ne lui est plus ouvert : ils quittent cet ordinateur.
   * Partage arrêté : la copie est la sienne, avec les notes qu'elle lisait alors, et les taux d'un responsable rejoignent sa liste là où elle n'en dit rien. N'a besoin ni du coffre, ni
   * d'être encore dans l'équipe.
   */
  sweep(): void {
    const here = teamHere(this.s);
    if (!here) return;
    const { db } = this.s;
    const { state, memberId, deviceId } = here;
    const isIn = state.readersOf({ kind: 'team' }).some((d) => d.id === deviceId);
    const me = state.listMembers().find((m) => m.id === memberId)?.personId ?? '';
    for (const { id } of db.all<{ id: string }>('SELECT DISTINCT project_id AS id FROM team_shown_notes WHERE person_id <> ?', me)) {
      const scope = this.scopeOf(id);
      if (scope ? isIn && state.readersOf(scope).some((d) => d.id === deviceId) : this.lastRight(here, id)?.manages !== false) continue;
      this.changes.locally(() => {
        db.run(
          `UPDATE timesheets_entries AS e SET note = NULL WHERE project_id = ? AND person_id <> ?
           AND EXISTS (SELECT 1 FROM team_shown_notes d WHERE d.item_id = e.item_id AND d.person_id = e.person_id AND d.day = e.day AND d.due = 0 AND d.shown = e.note)`,
          id, me,
        );
        db.run('DELETE FROM team_shown_notes WHERE project_id = ? AND person_id <> ? AND due = 0', id, me);
        this.tell(id);
      });
    }
    for (const { id } of db.all<{ id: string }>('SELECT DISTINCT project_id AS id FROM resources_project_rates')) {
      const scope = this.scopeOf(id);
      if (scope && this.shared(here, id)?.me.owner) continue;
      this.changes.locally(() => {
        if (!scope && this.lastRight(here, id)?.owner !== false) this.rates().keep(id);
        db.run('DELETE FROM resources_project_rates WHERE project_id = ?', id);
        this.tell(id);
      });
    }
  }

  /**
   * À refermer avec ses clés à elle, à la date d'origine : ce qui est montré ici, inchangé, et dont la clé n'est plus lisible (identité neuve) ; et une note
   * d'ici dont l'équipe n'a aucune valeur, une fois ses temps reçus.
   */
  private toCloseAgain(identity: DeviceIdentity, project: Shared): (() => void)[] {
    const { db } = this.s;
    const isLost = (person: string, sealed: string): boolean => {
      const keyId = keyIdOf(sealed);
      return keyId !== null && gives(project.me, person) && this.keyOf(identity, { project: project.id, person }, keyId) === null;
    };
    const kept = db.all<{ item_id: string; person_id: string; day: string; note: string; sealed: string | null }>(
      `SELECT e.item_id, e.person_id, e.day, e.note, x.sealed FROM timesheets_entries e LEFT JOIN sealed_notes x USING (item_id, person_id, day, project_id) LEFT JOIN team_shown_notes d USING (item_id, person_id, day)
       WHERE e.project_id = ? AND e.note IS NOT NULL AND coalesce(d.due, 0) = 0 AND d.sealed IS x.sealed`,
      project.id,
    );
    const isReceived = db.get("SELECT 1 AS x FROM team_ops WHERE scope = ? AND state = 'accepted' LIMIT 1", teamScopeKey(timeScopeOf(this.scopeOf(project.id)!))) !== undefined;
    const rates = db.all<{ person_id: string; sealed: string }>('SELECT person_id, r.sealed FROM resources_project_rates r JOIN sealed_rates x USING (project_id, person_id) WHERE project_id = ? AND r.sealed = x.sealed', project.id);
    return [
      ...kept
        .filter((r) => (r.sealed === null ? isReceived && gives(project.me, r.person_id) : isLost(r.person_id, r.sealed)))
        .map(
          (r) => () =>
            void db.run(
              `INSERT INTO team_shown_notes (item_id, person_id, day, project_id, due, due_note, due_at) VALUES (?, ?, ?, ?, 1, ?, ?)
               ON CONFLICT (item_id, person_id, day) DO UPDATE SET project_id = excluded.project_id, sealed = NULL, shown = NULL, due = 1, due_note = excluded.due_note, due_at = excluded.due_at`,
              r.item_id, r.person_id, r.day, project.id, r.note, BY_ITSELF + (this.sealedAt(project.id, 'sealed_notes', [project.id, r.item_id, r.person_id, r.day]) ?? ''),
            ),
        ),
      ...rates
        .filter((r) => isLost(RATES, r.sealed))
        .map((r) => () => void db.run('UPDATE resources_project_rates SET sealed = NULL, due_at = ? WHERE project_id = ? AND person_id = ?', BY_ITSELF + (this.sealedAt(project.id, 'sealed_rates', [project.id, r.person_id]) ?? ''), project.id, r.person_id)),
    ];
  }

  private notesToShow(identity: DeviceIdentity, project: Shared): (() => void)[] {
    const { db } = this.s;
    const rows = db.all<{ item_id: string; person_id: string; day: string; project_id: string; note: string | null; sealed: string | null; source: string | null; shown: string | null }>(
      `SELECT e.item_id, e.person_id, e.day, e.project_id, e.note, x.sealed, d.sealed AS source, d.shown
       FROM timesheets_entries e LEFT JOIN sealed_notes x USING (item_id, person_id, day, project_id) LEFT JOIN team_shown_notes d USING (item_id, person_id, day)
       WHERE e.project_id = ? AND (e.note IS NOT NULL OR x.sealed IS NOT NULL) AND coalesce(d.due, 0) = 0`,
      project.id,
    );
    // Notes gardées d'heures retirées : effacées depuis, ou que cette personne n'a plus à lire.
    const leftovers = db
      .all<{ item_id: string; person_id: string; day: string; sealed: string | null }>(
        `SELECT d.item_id, d.person_id, d.day, x.sealed FROM team_shown_notes d LEFT JOIN sealed_notes x USING (item_id, person_id, day, project_id)
         WHERE d.project_id = ? AND d.due = 0 AND NOT EXISTS (SELECT 1 FROM timesheets_entries e WHERE e.item_id = d.item_id AND e.person_id = d.person_id AND e.day = d.day)`,
        project.id,
      )
      .filter((r) => r.sealed === null || !reads(project.me, r.person_id))
      .map((r) => () => this.forget([r.item_id, r.person_id, r.day]));
    return leftovers.concat(rows.flatMap((r) => {
      const cell: Cell = [r.item_id, r.person_id, r.day];
      const mayRead = reads(project.me, r.person_id);
      if (mayRead && r.sealed !== null && r.source === r.sealed && r.note === r.shown) return [];
      const text = mayRead && r.sealed !== null ? this.read(identity, noteAt(r), r.sealed) : null;
      const note = soundNote(text);
      const write = (): void => void db.run('UPDATE timesheets_entries SET note = ? WHERE item_id = ? AND person_id = ? AND day = ?', note, ...cell);
      if (text !== null) return [() => (write(), this.show(cell, project.id, r.sealed!, note))];
      // Rien à en lire. Ce qui venait de l'équipe s'en va ; une note qu'elle n'a jamais eue reste à cet ordinateur.
      const isReceived = r.shown !== null && r.note === r.shown && (r.source !== null || !mayRead);
      return isReceived ? [() => (write(), this.forget(cell))] : [];
    }));
  }

  private ratesToShow(identity: DeviceIdentity, project: Shared): (() => void)[] {
    if (!project.me.owner) return [];
    const { db } = this.s;
    const here = new Map(db.all<{ person_id: string; sealed: string | null }>('SELECT person_id, sealed FROM resources_project_rates WHERE project_id = ?', project.id).map((r) => [r.person_id, r.sealed]));
    const out: (() => void)[] = [];
    for (const { person_id: person, sealed } of db.all<{ person_id: string; sealed: string }>('SELECT person_id, sealed FROM sealed_rates WHERE project_id = ?', project.id)) {
      const shown = here.get(person);
      // Saisi ici, pas encore fermé.
      if (shown === null || shown === sealed) {
        here.delete(person);
        continue;
      }
      const rate = soundRate(this.read(identity, rateAt(project.id, person), sealed));
      if (!rate) continue;
      here.delete(person);
      out.push(() =>
        db.run(
          `INSERT INTO resources_project_rates (project_id, person_id, amount, currency, unit, later, updated_at, updated_by, sealed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (project_id, person_id) DO UPDATE SET amount = excluded.amount, currency = excluded.currency, unit = excluded.unit, later = excluded.later, updated_at = excluded.updated_at,
             updated_by = excluded.updated_by, sealed = excluded.sealed`,
          project.id, person, rate.amount, rate.currency, rate.unit, JSON.stringify(rate.later ?? []), rate.at, rate.by, sealed,
        ),
      );
    }
    for (const [person, sealed] of here) if (sealed !== null) out.push(() => db.run('DELETE FROM resources_project_rates WHERE project_id = ? AND person_id = ?', project.id, person));
    return out;
  }

  /** Taux de la liste d'ici pour les personnes de ce projet dont aucun responsable n'a encore rien dit. */
  private ratesToAdd(project: Shared): ReturnType<ProjectRatesPort['missing']> {
    if (!project.me.owner) return [];
    const known = new Set(this.s.db.all<{ p: string }>('SELECT person_id AS p FROM sealed_rates WHERE project_id = ? UNION SELECT person_id FROM resources_project_rates WHERE project_id = ?', project.id, project.id).map((r) => r.p));
    return this.rates().missing(project.id, known);
  }
  private addRates(project: Shared): void {
    for (const r of this.ratesToAdd(project)) this.addRate(project.id, r, r.cards, BY_ITSELF);
  }
  /** Sans valeur fermée : à fermer. `dueAt` sans date : venu de lui-même de la liste, il ne remplace aucun taux saisi pour ce projet. */
  private addRate(projectId: string, r: ListedRate, cards: Iterable<string>, dueAt: typeof BY_ITSELF | null): void {
    for (const id of new Set(cards)) this.s.db.run('INSERT OR REPLACE INTO resources_project_rates (project_id, person_id, amount, currency, unit, later, updated_at, updated_by, sealed, due_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)', projectId, id, r.amount, r.currency, r.unit, JSON.stringify(r.later ?? []), r.updatedAt, r.updatedBy, dueAt);
  }
  private rates(): ProjectRatesPort {
    return this.s.service<ProjectRatesPort>(PROJECT_RATES_SERVICE, () => NO_PROJECT_RATES);
  }

  /** L'écran relit. */
  private tell(projectId: string): void {
    this.s.notify({ entityKind: 'project', entityId: projectId, projectId, action: 'updated' });
  }

  /* ---------------------------------------------------------------- Clés */

  /** Clé avec laquelle cet ordinateur ferme pour ce cercle, remise à tous ses lecteurs : la sienne, tant qu'aucun de ceux qui l'ont reçue n'est parti. */
  private close(identity: DeviceIdentity, project: Shared, place: SealedPlace, text: string): string {
    const { db } = this.s;
    const { person } = place;
    const allowed = new Set(project.readers.filter((r) => reads(r, person)).map((r) => r.device.id));
    for (const { key_id: keyId } of db.all<{ key_id: string }>('SELECT key_id FROM team_drawn_keys WHERE project_id = ? AND person_id = ? AND device_id = ? ORDER BY rowid DESC', project.id, person, identity.deviceId)) {
      if ([...this.holdersOf(identity, project.id, keyId)].some((id) => !allowed.has(id))) continue;
      const key = this.keyOf(identity, { project: project.id, person }, keyId);
      if (!key) continue;
      const mine = new Set(
        db.all<{ id: string }>('SELECT device_id AS id FROM sealed_keys WHERE project_id = ? AND person_id = ? AND key_id = ? AND giver_id = ?', project.id, person, keyId, identity.deviceId).map((r) => r.id),
      );
      this.give(identity, project.id, person, { keyId, key }, project.readers.filter((r) => allowed.has(r.device.id) && !mine.has(r.device.id)));
      return seal(identity.teamId, place, { keyId, key }, text);
    }
    const drawn = drawScopeKey();
    db.run('INSERT INTO team_drawn_keys (key_id, project_id, person_id, device_id) VALUES (?, ?, ?, ?)', drawn.keyId, project.id, person, identity.deviceId);
    this.give(identity, project.id, person, drawn, project.readers.filter((r) => allowed.has(r.device.id)));
    return seal(identity.teamId, place, drawn, text);
  }

  /**
   * Ordinateurs qui ont reçu cette clé, d'ici ou de qui l'avait déjà, d'après tous les lots, retirés ou refusés compris : ce qui est parti reste lisible de qui
   * l'a reçu. Ce qu'en dit un ordinateur qui ne l'a jamais eue ne compte pas.
   */
  private holdersOf(identity: DeviceIdentity, projectId: string, keyId: string): Set<string> {
    const scope = teamScopeKey(timeScopeOf(this.scopeOf(projectId)!));
    const given = this.s.db.all<{ by: string; key: string }>("SELECT DISTINCT device_id AS by, key FROM team_rows WHERE scope = ? AND tbl = 'sealed_keys' AND instr(key, ?) > 0", scope, keyId);
    const holders = new Set([identity.deviceId]);
    for (let n = 0; n !== holders.size; ) {
      n = holders.size;
      for (const g of given) if (holders.has(g.by)) holders.add(String(keyValues(g.key)[3]));
    }
    return holders;
  }

  private give(identity: DeviceIdentity, project: string, person: string, key: ScopeKey, to: readonly Reader[]): void {
    for (const { device } of to) {
      this.s.db.run(
        `INSERT INTO sealed_keys (project_id, person_id, key_id, device_id, giver_id, wrap) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (project_id, person_id, key_id, device_id, giver_id) DO UPDATE SET wrap = excluded.wrap`,
        project, person, key.keyId, device.id, identity.deviceId, wrapFor(identity.teamId, { project, person }, key, device),
      );
    }
  }

  /**
   * Clés à remettre : celles des valeurs montrées, aux lecteurs qui ne les ont pas. Ne compte que la remise d'ici ou d'un responsable : une fausse remise
   * priverait sinon quelqu'un de la bonne.
   */
  private wrapsDue(identity: DeviceIdentity, project: Shared): { person: string; key: ScopeKey; to: Reader[] }[] {
    const { db } = this.s;
    const used = new Map<string, Set<string>>();
    const use = (person: string, sealed: string): void => {
      const keyId = keyIdOf(sealed);
      if (keyId !== null && gives(project.me, person)) used.set(person, (used.get(person) ?? new Set()).add(keyId));
    };
    for (const r of db.all<{ person_id: string; k: string }>('SELECT person_id, min(sealed) AS k FROM sealed_notes WHERE project_id = ? GROUP BY person_id, substr(sealed, 1, 36)', project.id)) use(r.person_id, r.k);
    for (const r of db.all<{ k: string }>('SELECT min(sealed) AS k FROM sealed_rates WHERE project_id = ? GROUP BY substr(sealed, 1, 36)', project.id)) use(RATES, r.k);
    if (used.size === 0) return [];
    const owners = new Set(project.readers.filter((r) => r.owner).map((r) => r.device.id));
    const given = new Set(
      db.all<KeyRow>('SELECT person_id, key_id, device_id, giver_id FROM sealed_keys WHERE project_id = ?', project.id)
        .filter((g) => g.giver_id === identity.deviceId || owners.has(g.giver_id))
        .map((g) => `${g.person_id} ${g.key_id} ${g.device_id}`),
    );
    return [...used].flatMap(([person, keyIds]) =>
      [...keyIds].flatMap((keyId) => {
        const to = project.readers.filter((r) => reads(r, person) && !given.has(`${person} ${keyId} ${r.device.id}`));
        const key = to.length > 0 ? this.keyOf(identity, { project: project.id, person }, keyId) : null;
        return key ? [{ person, key: { keyId, key }, to }] : [];
      }),
    );
  }

  private keyOf(identity: DeviceIdentity, circle: Circle, keyId: string): Buffer | null {
    const at = JSON.stringify([identity.deviceId, circle.project, circle.person, keyId]);
    const known = this.keys.get(at);
    if (known) return known;
    // Une fausse remise ne redonne pas son identifiant : la suivante est essayée.
    for (const { wrap } of this.s.db.all<{ wrap: string }>('SELECT wrap FROM sealed_keys WHERE project_id = ? AND person_id = ? AND key_id = ? AND device_id = ? ORDER BY giver_id', circle.project, circle.person, keyId, identity.deviceId)) {
      const key = unwrap(identity, circle, keyId, wrap);
      if (!key) continue;
      this.keys.set(at, key);
      return key;
    }
    // Base restaurée : la clé avait été remise à l'identité d'avant, et personne d'autre n'a peut-être le droit de la redonner (`wrapsDue` la redonne).
    for (const { device_id: id, wrap } of this.s.db.all<{ device_id: string; wrap: string }>('SELECT device_id, wrap FROM sealed_keys WHERE project_id = ? AND person_id = ? AND key_id = ? AND device_id <> ? ORDER BY device_id, giver_id', circle.project, circle.person, keyId, identity.deviceId)) {
      if (!this.past.has(id)) this.past.set(id, this.former(identity.teamId, id));
      const before = this.past.get(id);
      const key = before ? unwrap(before, circle, keyId, wrap) : null;
      if (!key) continue;
      this.keys.set(at, key);
      return key;
    }
    return null;
  }

  /** Voir `Sealer`. */
  noteIn(row: TeamRow, rows: readonly TeamRow[]): string | null {
    const [project, item, person, day] = row.key.map(String);
    const cell = row.cells.find((c) => c.column === 'sealed');
    const at = this.ready();
    if (!at || row.table !== 'sealed_notes' || !cell || !('value' in cell) || typeof cell.value !== 'string') return null;
    const place = noteAt({ project_id: project!, item_id: item!, person_id: person!, day: day! });
    const keyId = keyIdOf(cell.value);
    const key = keyId === null ? null : (this.keyOf(at.identity, { project: project!, person: person! }, keyId) ?? this.refusedKey(at.identity, { project: project!, person: person! }, keyId, rows));
    return key && soundNote(open(at.identity.teamId, place, key, cell.value));
  }
  /** Clé tirée ici et refusée avec la saisie qu'elle ferme : elle ne sert qu'à relire celle-ci. */
  private refusedKey(identity: DeviceIdentity, circle: Circle, keyId: string, rows: readonly TeamRow[]): Buffer | null {
    const own = this.s.db.all<{ key: string; cells: string }>("SELECT key, cells FROM team_rows WHERE tbl = 'sealed_keys' AND device_id = ? AND instr(key, ?) > 0", identity.deviceId, keyId).map((r) => ({ key: JSON.parse(r.key) as TeamRow['key'], cells: JSON.parse(r.cells) as TeamRow['cells'] }));
    for (const { key, cells } of [...rows.filter((r) => r.table === 'sealed_keys'), ...own]) {
      const wrap = cells.find((c) => c.column === 'wrap');
      if (!key.includes(keyId) || !key.includes(circle.person) || !wrap || !('value' in wrap) || typeof wrap.value !== 'string') continue;
      const opened = unwrap(identity, circle, keyId, wrap.value);
      if (opened) return opened;
    }
    return null;
  }
  private sealedAt(projectId: string, table: 'sealed_notes' | 'sealed_rates', key: readonly string[]): string | null {
    return this.changes.sealedAt(teamScopeKey(timeScopeOf(this.scopeOf(projectId)!)), table, key);
  }

  private read(identity: DeviceIdentity, place: SealedPlace, sealed: string): string | null {
    const keyId = keyIdOf(sealed);
    const key = keyId === null ? null : this.keyOf(identity, { project: place.project, person: place.person }, keyId);
    return key && open(identity.teamId, place, key, sealed);
  }

  /* ---------------------------------------------------------------- Qui lit quoi */

  private ready(): { here: TeamHere; identity: DeviceIdentity } | null {
    const here = teamHere(this.s);
    const identity = here && this.identity();
    return here && identity && identity.deviceId === here.deviceId ? { here, identity } : null;
  }

  private scopeOf(projectId: string): TeamProjectScope | null {
    const found = this.changes.register.scopes().find((x) => x.scope.kind === 'time' && x.scope.id === projectId)?.scope;
    return found?.kind === 'time' ? { ...found, kind: 'project' } : null;
  }

  /** Partage arrêté : ce que la personne y lisait alors, même si cet ordinateur ne l'apprend qu'après. `null` : jamais partagé. */
  private lastRight({ state, memberId, deviceId }: TeamHere, id: string): { owner: boolean; manages: boolean } | null {
    const scope = this.changes.register.lastScopeOf(id);
    if (scope?.kind !== 'project') return null;
    const access = state.lastAccessOf(scope, { memberId, deviceId });
    const cells = access.kind === 'profile' ? (state.listProfiles().find((p) => p.id === access.profileId)?.cells ?? {}) : {};
    const owner = access.kind === 'owner';
    return { owner, manages: owner || teamRightAtLeast(teamProfileRight(cells, 'temps'), 'edit') };
  }
  /** `null` : pas suivi ici, ou cet ordinateur n'y a plus d'accès. */
  private shared(here: TeamHere, id: string): Shared | null {
    const scope = this.scopeOf(id);
    if (!scope) return null;
    const { state } = here;
    const profiles = new Map(state.listProfiles().map((p) => [p.id, p.cells]));
    const people = new Map(state.listMembers().map((m) => [m.id, m.personId]));
    const readers = state.readersOf(scope).map((device): Reader => {
      const access = state.accessOf(scope, device.memberId);
      const cells: TeamProfileCells = access.kind === 'profile' ? (profiles.get(access.profileId) ?? {}) : {};
      const owner = access.kind === 'owner';
      const edits = (r: (typeof TEAM_RUBRICS)[number]): boolean => owner || teamRightAtLeast(teamProfileRight(cells, r), 'edit');
      return { device, personId: people.get(device.memberId) ?? null, owner, manages: edits('temps'), writes: TEAM_RUBRICS.some(edits) };
    });
    const me = readers.find((r) => r.device.id === here.deviceId);
    return me ? { id, readers, me } : null;
  }
}

/** Écrit par un autre ordinateur, sans les contrôles d'ici : ce que la feuille de temps n'accepterait pas ne se montre pas. */
function soundNote(text: string | null): string | null {
  const note = cleanNote(text);
  return note !== null && note.length <= TIME_NOTE_MAX && isOneLine(note) ? note : null;
}
function soundRate(text: string | null): Rate | null {
  const r = text === null ? null : (readJson(text) as (Omit<Partial<Rate>, 'later'> & { later?: unknown }) | null);
  if (r === null || typeof r !== 'object') return null;
  const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
  const { amount, currency, unit, at, by, later = [] } = r;
  const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= RATE_AMOUNT_MAX;
  if (!isText(currency, RATE_CURRENCY_MAX) || !isText(unit, RATE_UNIT_MAX) || !isText(at, 40) || !isText(by, 200)) return null;
  if (amount === null) return { amount, currency, unit, at, by };
  if (!isAmount(amount)) return null;
  const steps = unpackSteps({ amount, currency, unit }, later);
  return steps && { amount, currency, unit, later: steps, at, by };
}
