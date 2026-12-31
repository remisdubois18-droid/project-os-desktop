/**
 * Règle de conservation des projets clos (FDP-09, options A et B, D-469) : lecture des projets, annonces, réglage, gel, effacement.
 * Calcul pur : `src/core/retention/`. Effacement : le seul mécanisme de l'application (`TRASH_PORT`, D-379), jamais un second.
 *
 * Suite d'un effacement, dans l'ordre : le projet est encore à échéance et rien ne le retient → copie de sécurité chiffrée → **relu**
 * après la copie → effacé en une transaction, avec les fiches de personnes plus citées et le compte rendu. Une étape refusée : rien
 * n'est effacé, et l'écran dit pourquoi.
 *
 * Pendant la copie (elle dure), geler, dégeler, changer ou retirer la règle restent possibles et comptent : la relecture qui suit en
 * tient compte (V-03, vérification du 22/12/2026). L'effacement lui-même se fait d'un trait : un geste qui arrive après lui est refusé,
 * et le refus dit où est la copie.
 */
import type { RetentionPreview, RetentionProject, RetentionReport, RetentionState } from '../../../core/contracts/api/retention';
import { RECORDING_NOTICES_PORT, type RecordingNotices } from '../../../core/recordings/retention-notice';
import type { RetentionMode, RetentionNotice } from '../../../core/retention';
import { announcedSentence, blockOf, dueOn, effectiveEraseOn, isDue, mayErase, nextNotice, reminderDue, RETENTION_RULES, ruleSentence, withReminder, years as yearsText } from '../../../core/retention';
import { AUTO_BACKUP_DIR } from '../../../core/backup/format';
import { BACKUP_PORT, type BackupPort } from '../../../core/backup/port';
import type { Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { addDays, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { plural } from '../../../core/domain/text';
import { PEOPLE_FICHES_PORT, type PeopleFichesPort } from '../../../core/people/port';
import { NO_TEAM_PLACES, TEAM_PLACES_SERVICE, type TeamPlacesOf } from '../../../core/team/places';
import { TRASH_PORT, type TrashPort } from '../../../core/trash/port';
import { checksumOf } from '../../util/hash';
import { liveEvent } from '../../workspace/aside-events';
import type { Db } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import type { StationMarks } from './station-mark';

interface RuleRow {
  years: number;
  mode: RetentionMode;
  set_at: string;
  set_by: string;
  station_token: string;
  blocked_at: string | null;
  blocked_message: string | null;
  failed_on: string | null;
}

interface ProjectRow {
  id: string;
  name: string;
  status: 'active' | 'closed' | 'archived';
  deleted_at: string | null;
  closed_at: string | null;
  lent: number;
  hold_reason: string | null;
  held_at: string | null;
  held_by: string | null;
  notice_closed_on: string | null;
  announced_on: string | null;
  erase_on: string | null;
  reminded_on: string | null;
  items: number;
  meetings: number;
  files: number;
}

type Reviewed = RetentionProject & { notice: RetentionNotice | null; lent: boolean; shared: 'shared' | 'no_access' | null };

// `lent` : prêté, donné, ou tenu pour quelqu'un d'autre ; un projet reçu définitivement est à la personne et compte comme les siens.
const projectsSql = (db: Db): string => `
  SELECT p.id, p.name, p.status, p.deleted_at,
    (SELECT e.at FROM events e WHERE e.project_id = p.id AND e.entity_kind = 'project' AND e.entity_id = p.id AND e.action = 'closed' AND ${liveEvent(db, 'e')} ORDER BY e.seq DESC LIMIT 1) AS closed_at,
    EXISTS (SELECT 1 FROM project_relays r WHERE r.project_id = p.id AND r.state = 'open' AND (r.role = 'gave' OR r.kind = 'lend')) AS lent,
    h.reason AS hold_reason, h.held_at, h.held_by,
    a.closed_on AS notice_closed_on, a.announced_on, a.erase_on, a.reminded_on,
    (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id) AS items,
    (SELECT COUNT(*) FROM meeting_details m WHERE m.project_id = p.id) AS meetings,
    (SELECT COUNT(*) FROM card_files f WHERE f.project_id = p.id) + (SELECT COUNT(*) FROM meeting_attachments f WHERE f.project_id = p.id)
      + (SELECT COUNT(*) FROM document_versions f WHERE f.project_id = p.id) + (SELECT COUNT(*) FROM recordings f WHERE f.project_id = p.id AND f.audio_deleted_at IS NULL) AS files
  FROM projects p
  LEFT JOIN retention_holds h ON h.project_id = p.id
  LEFT JOIN retention_announcements a ON a.project_id = p.id
  WHERE p.status IN ('closed', 'archived') OR h.project_id IS NOT NULL
  ORDER BY closed_at, p.name, p.id`;

/** Où est la copie faite juste avant un effacement. */
const copySentence = (fileName: string) =>
  `Une copie de sécurité chiffrée de l’Espace de travail a été faite juste avant. Elle reste ${RETENTION_RULES.safetyCopyDays} jours dans le dossier « ${AUTO_BACKUP_DIR} » de l’Espace de travail, sous le nom « ${fileName} ».`;

export class RetentionService {
  /** Un effacement est demandé, copie de sécurité comprise : pas de second effacement en même temps. */
  private busy = false;
  /** Copie de sécurité d'un effacement commencé : à partir de là seulement, un geste ne l'arrête plus. */
  private erasingAfter: string | null = null;
  /** L'ouverture a bien contrôlé la marque du poste : sans ce contrôle, aucun effacement automatique. */
  private checked = false;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly marks: StationMarks,
  ) {}

  private port<T>(key: string): T {
    return this.s.service<T>(key, () => {
      throw new PosError('UNSUPPORTED', 'Cette fonction n’est pas disponible dans ce service.');
    });
  }

  private rule(): RuleRow | null {
    return this.s.db.get<RuleRow>('SELECT * FROM retention_rule WHERE id = 1') ?? null;
  }

  /** Partagé, et ouvert ou non à la personne de cet ordinateur ; `null` : à elle seule. */
  private sharing(projectId: string): 'shared' | 'no_access' | null {
    const places = this.s.service<TeamPlacesOf>(TEAM_PLACES_SERVICE, () => NO_TEAM_PLACES)(projectId);
    return places && (places.open.some((d) => d.deviceId === places.here) ? 'shared' : 'no_access');
  }

  /** Les projets clôturés ou archivés (et un projet en cours gelé, que rien ne rend « à échéance ») sous une règle de `n` années (`null` : aucune), avec leur annonce telle qu'elle est notée. */
  private projects(n: number | null): Reviewed[] {
    const today = this.s.today();
    return this.s.db.all<ProjectRow>(projectsSql(this.s.db)).map((r) => {
      const c = { closedOn: r.closed_at === null ? null : toIsoDate(new Date(r.closed_at)), lent: r.lent === 1 || this.s.handedBack(r.id) !== null, shared: this.sharing(r.id), held: r.hold_reason !== null };
      const notice = r.announced_on === null ? null : { closedOn: r.notice_closed_on!, announcedOn: r.announced_on, eraseOn: r.erase_on!, remindedOn: r.reminded_on };
      return {
        id: r.id,
        name: r.name,
        status: r.status,
        trashed: r.deleted_at !== null,
        closedOn: c.closedOn,
        lent: c.lent,
        shared: c.shared,
        dueOn: n === null || c.closedOn === null ? null : dueOn(c.closedOn, n),
        due: n !== null && isDue(c, n, today),
        block: blockOf(c),
        hold: r.hold_reason === null ? null : { reason: r.hold_reason, at: r.held_at!, by: r.held_by! },
        eraseOn: notice === null ? null : effectiveEraseOn(notice, today),
        reminder: reminderDue(notice, today),
        items: r.items,
        meetings: r.meetings,
        files: r.files,
        notice,
      };
    });
  }

  private view({ notice: _n, lent: _l, shared: _s, ...p }: Reviewed): RetentionProject {
    return p;
  }

  state(): RetentionState {
    const rule = this.rule();
    const projects = this.projects(rule?.years ?? null);
    // Un empêchement n'est dit que tant qu'un projet attend encore de partir.
    const waiting = projects.some((p) => p.due && mayErase(p.notice, this.s.today()));
    return {
      today: this.s.today(),
      rule: rule && { years: rule.years, mode: rule.mode, setAt: rule.set_at, setBy: rule.set_by },
      projects: projects.map((p) => this.view(p)),
      blocked: waiting && rule?.blocked_at ? { at: rule.blocked_at, message: rule.blocked_message ?? '' } : null,
      report: this.unread(),
    };
  }

  private unread(): RetentionReport | null {
    const rows = this.s.db.all<{ at: string; automatic: number; projects: number; items: number; files: number; people: number; files_left: number; copy_name: string }>(
      'SELECT * FROM retention_reports WHERE seen_at IS NULL ORDER BY at DESC',
    );
    const last = rows[0];
    if (!last) return null;
    const sum = (k: 'projects' | 'items' | 'files' | 'people' | 'files_left') => rows.reduce((n, r) => n + r[k], 0);
    return {
      at: last.at,
      automatic: rows.some((r) => r.automatic === 1),
      projects: sum('projects'),
      items: sum('items'),
      files: sum('files'),
      people: sum('people'),
      filesLeft: sum('files_left'),
      copyName: last.copy_name,
      copyUntil: addDays(toIsoDate(new Date(last.at)), RETENTION_RULES.safetyCopyDays),
    };
  }

  /* ------------------------------------------------------------------ réglage */

  preview(years: number, mode: RetentionMode): RetentionPreview {
    const rule = this.rule();
    const due = this.projects(years).filter((p) => p.due);
    const restartsNotice = mode === 'erase' && (rule === null || rule.mode !== 'erase' || years < rule.years);
    const kept = (p: Reviewed) => (restartsNotice ? null : p.notice);
    const today = this.s.today();
    const dates = mode === 'erase' ? due.map((p) => nextNotice({ closedOn: p.closedOn, lent: false, held: false }, years, kept(p), today)!.eraseOn).sort() : [];
    return {
      fingerprint: checksumOf({ years, mode, from: rule && { years: rule.years, mode: rule.mode, at: rule.set_at }, due: due.map((p) => [p.id, p.closedOn]) }),
      projects: due.map((p) => this.view(p)),
      restartsNotice,
      firstEraseOn: dates[0] ?? null,
    };
  }

  setRule(years: number, mode: RetentionMode, fingerprint: string): RetentionState {
    const s = this.s;
    this.refuseInBatch();
    s.tx(() => {
      const rule = this.rule();
      if (rule === null && mode !== 'announce') {
        throw new PosError('VALIDATION', 'Le premier réglage annonce seulement : enregistrez la durée, regardez les projets concernés, puis activez l’effacement. Rien n’a changé.');
      }
      const preview = this.preview(years, mode);
      if (preview.fingerprint !== fingerprint) throw new PosError('CONFLICT', 'Les projets concernés ont changé depuis l’aperçu : relisez-le puis confirmez de nouveau. Rien n’a changé.');
      if (rule !== null && rule.years === years && rule.mode === mode) return;
      if (preview.restartsNotice || mode === 'announce') s.db.run('DELETE FROM retention_announcements');
      const token = newId();
      s.db.run(
        `INSERT INTO retention_rule (id, years, mode, set_at, set_by, station_token) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET years = excluded.years, mode = excluded.mode, set_at = excluded.set_at, set_by = excluded.set_by,
           station_token = excluded.station_token, blocked_at = NULL, blocked_message = NULL, failed_on = NULL`,
        years,
        mode,
        s.now(),
        s.actor.name,
        token,
      );
      this.marks.set(s.info.id, s.info.directory, token);
      this.trace(
        'retention.rule_set',
        `Durée de conservation des projets clos : ${yearsText(years)}, ${mode === 'erase' ? 'effacement à l’échéance' : 'annoncer seulement'}`,
        { due: preview.projects.length },
        [
          { field: 'retention.years', before: rule?.years ?? null, after: years },
          { field: 'retention.mode', before: rule?.mode ?? null, after: mode },
        ],
      );
    });
    this.review();
    return this.state();
  }

  clearRule(): RetentionState {
    const s = this.s;
    this.refuseInBatch();
    s.tx(() => {
      const rule = this.rule();
      if (rule === null) return;
      s.db.run('DELETE FROM retention_announcements');
      s.db.run('DELETE FROM retention_rule');
      this.trace('retention.rule_cleared', 'Durée de conservation des projets clos retirée : plus rien n’est annoncé ni effacé', {}, [
        { field: 'retention.years', before: rule.years, after: null },
        { field: 'retention.mode', before: rule.mode, after: null },
      ]);
    });
    this.marks.set(s.info.id, s.info.directory, null);
    return this.state();
  }

  private trace(action: string, summary: string, data: Record<string, unknown>, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action, changes, data: { ...data, summary } });
  }

  private refuseInBatch(): void {
    if (this.s.inBatch) throw new PosError('CONFLICT', 'La conservation ne se règle pas au milieu d’un autre geste : réessayez dans un instant. Rien n’a changé.');
    if (this.erasingAfter !== null) throw new PosError('CONFLICT', `Un effacement a déjà commencé : ce geste arrive trop tard et n’a rien changé. ${copySentence(this.erasingAfter)}`);
  }

  /** Projet visé par un gel ; effacé entre-temps par la règle : le refus dit ce qui s'est passé et où est la copie de sécurité. */
  private target(projectId: string): Project {
    const s = this.s;
    if (s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId) === undefined) {
      // Les lignes du Journal du projet restent, sans contenu : leur jeton mène à la trace de l'effacement, qui nomme la copie.
      const erased = s.db.get<{ copy: string }>(
        `SELECT json_extract(t.data, '$.copy') AS copy FROM events t
         WHERE t.entity_kind = 'workspace' AND t.action = 'project_purged' AND json_extract(t.data, '$.copy') IS NOT NULL
           AND json_extract(t.data, '$.purgeId') = (SELECT json_extract(e.data, '$.purged') FROM events e WHERE e.project_id = ? ORDER BY e.seq DESC LIMIT 1)`,
        projectId,
      );
      if (erased) {
        const kept = this.port<BackupPort>(BACKUP_PORT)
          .safetyCopies()
          .some((c) => c.fileName === erased.copy);
        throw new PosError('NOT_FOUND', `Ce projet a été effacé par la durée de conservation : ce geste arrive trop tard et n’a rien changé.${kept ? ` ${copySentence(erased.copy)}` : ''}`);
      }
    }
    return s.projects.get(projectId);
  }

  /* ------------------------------------------------------------------ gel */

  hold(projectId: string, reason: string): RetentionState {
    const s = this.s;
    this.refuseInBatch();
    s.tx(() => {
      const project = this.target(projectId);
      // Un projet en cours se gèle aussi (D-1440) : ses enregistrements, eux, ont une durée.
      s.db.run(
        'INSERT INTO retention_holds (project_id, reason, held_at, held_by) VALUES (?, ?, ?, ?) ON CONFLICT (project_id) DO UPDATE SET reason = excluded.reason, held_at = excluded.held_at, held_by = excluded.held_by',
        projectId,
        reason,
        s.now(),
        s.actor.name,
      );
      s.db.run('DELETE FROM retention_announcements WHERE project_id = ?', projectId);
      // `projectId` dans les données : ce texte part avec le projet s'il est un jour effacé (D-379).
      this.trace('retention.held', `Projet « ${project.name} » gelé : ni lui ni ses enregistrements ne seront effacés à l’échéance. Motif : ${reason}`, { projectId });
    });
    return this.state();
  }

  release(projectId: string): RetentionState {
    const s = this.s;
    this.refuseInBatch();
    s.tx(() => {
      const project = this.target(projectId);
      if (s.db.run('DELETE FROM retention_holds WHERE project_id = ?', projectId).changes > 0) {
        s.service<RecordingNotices>(RECORDING_NOTICES_PORT, () => ({ restart: () => undefined })).restart();
        this.trace('retention.released', `Projet « ${project.name} » dégelé : la durée de conservation s’applique de nouveau`, { projectId });
      }
    });
    this.review();
    return this.state();
  }

  /* ------------------------------------------------------------------ annonces */

  /**
   * À l'ouverture d'un espace : une copie restaurée, ou un espace venu d'un autre poste, perd ses annonces (le délai recommence entier) ;
   * puis les annonces du jour. Sans règle : rien n'est lu de plus, rien n'est écrit.
   */
  opened(): void {
    const s = this.s;
    const rule = this.rule();
    if (rule === null) {
      this.checked = true;
      return;
    }
    if (this.marks.get(s.info.id, s.info.directory) !== rule.station_token) {
      s.tx(() => s.db.run('DELETE FROM retention_announcements'));
    }
    this.renewMark();
    this.checked = true;
    this.review();
  }

  /** Nouvelle marque : le poste d'abord, puis l'espace. Un arrêt entre les deux vaut « copie » : le délai recommence, rien ne part. */
  private renewMark(): void {
    const token = newId();
    this.marks.set(this.s.info.id, this.s.info.directory, token);
    this.s.tx(() => this.s.db.run('UPDATE retention_rule SET station_token = ?', token));
  }

  /** Met les annonces à jour pour aujourd'hui ; rend les projets qui peuvent partir maintenant (effacement activé seulement). */
  review(): Reviewed[] {
    const s = this.s;
    const rule = this.rule();
    if (rule === null || rule.mode !== 'erase' || s.inBatch) return [];
    const today = s.today();
    const projects = this.projects(rule.years);
    const changed = projects.flatMap((p) => {
      const next = nextNotice({ closedOn: p.closedOn, lent: p.lent, shared: p.shared, held: p.hold !== null }, rule.years, p.notice, today);
      return next === p.notice ? [] : [{ p, next }];
    });
    // Annonces de projets qui ne sont plus clôturés (rouverts) : le compte s'arrête.
    const stale = s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM retention_announcements a JOIN projects p ON p.id = a.project_id WHERE p.status = 'active'")!.n;
    if (changed.length > 0 || stale > 0) {
      s.tx(() => {
        s.db.run("DELETE FROM retention_announcements WHERE project_id IN (SELECT id FROM projects WHERE status = 'active')");
        for (const { p, next } of changed) {
          s.db.run('DELETE FROM retention_announcements WHERE project_id = ?', p.id);
          if (next !== null) {
            s.db.run('INSERT INTO retention_announcements (project_id, closed_on, announced_on, erase_on, reminded_on) VALUES (?, ?, ?, ?, ?)', p.id, next.closedOn, next.announcedOn, next.eraseOn, next.remindedOn);
          }
          p.notice = next;
        }
        const fresh = changed.flatMap((c) => c.next?.eraseOn ?? []);
        if (fresh.length > 0) this.trace('retention.announced', `Effacement annoncé : ${announcedSentence(fresh)} (${ruleSentence(rule.years)})`, { count: fresh.length });
      });
    }
    return projects.filter((p) => p.due && mayErase(p.notice, today));
  }

  /** Le rappel des derniers jours a été montré à l'écran : le délai du rappel commence. */
  reminderShown(): RetentionState {
    const s = this.s;
    if (!s.inBatch && this.rule()?.mode === 'erase') {
      this.review();
      const today = s.today();
      s.tx(() => {
        let n = 0;
        for (const p of this.projects(this.rule()!.years)) {
          if (!reminderDue(p.notice, today)) continue;
          const next = withReminder(p.notice!, today);
          n += s.db.run('UPDATE retention_announcements SET reminded_on = ?, erase_on = ? WHERE project_id = ?', next.remindedOn, next.eraseOn, p.id).changes;
        }
        if (n > 0) this.trace('retention.reminded', `Rappel montré avant effacement : ${plural(n, 'projet clos', 'projets clos')}`, { count: n });
      });
    }
    return this.state();
  }

  reportSeen(): RetentionState {
    this.s.tx(() => this.s.db.run('UPDATE retention_reports SET seen_at = ? WHERE seen_at IS NULL', this.s.now()));
    return this.state();
  }

  /* ------------------------------------------------------------------ effacement */

  /** Passage du jour : annonces, puis effacement des projets annoncés dont le délai est écoulé. Vieilles copies de sécurité retirées. */
  async pass(): Promise<'idle' | 'erased' | 'blocked'> {
    const s = this.s;
    // Espace repris sur un autre poste : ses copies de sécurité et ses projets ne sont plus à nous.
    if (this.busy || s.inBatch || s.isClosed || s.lockLost) return 'idle';
    this.pruneCopies();
    if (!this.checked) this.opened();
    const ready = this.review();
    if (ready.length === 0 || this.rule()!.failed_on === s.today()) return 'idle';
    try {
      return (await this.erase(() => this.review(), true)) > 0 ? 'erased' : 'idle';
    } catch (e) {
      // Un autre geste s'est ouvert pendant la copie : repris au passage suivant.
      if (s.isClosed || s.inBatch || s.lockLost) return 'idle';
      this.block(PosError.is(e) ? e.message : 'L’effacement à l’échéance a échoué : rien n’a été effacé.');
      return 'blocked';
    }
  }

  /** Copies de sécurité gardées `safetyCopyDays` jours entiers, jugées au jour du passage précédent (`StationMarks.passed`). */
  private pruneCopies(): void {
    const s = this.s;
    const backup = this.port<BackupPort>(BACKUP_PORT);
    if (backup.safetyCopies().length === 0) return;
    const before = this.marks.passed(s.info.id, s.info.directory, s.today());
    if (before !== null) backup.pruneSafetyCopies(`${addDays(before, 1 - RETENTION_RULES.safetyCopyDays)}T00:00:00.000Z`);
  }

  private block(message: string): void {
    this.s.tx(() => this.s.db.run('UPDATE retention_rule SET blocked_at = ?, blocked_message = ?', this.s.now(), message));
  }

  async eraseNow(projectId: string, confirmName: string): Promise<RetentionState> {
    const s = this.s;
    this.refuseInBatch();
    s.requireLockOwned();
    const candidate = () => {
      const rule = this.rule();
      if (rule === null) throw new PosError('VALIDATION', 'Aucune durée de conservation n’est réglée : rien n’a été effacé.');
      const p = this.projects(rule.years).find((x) => x.id === projectId);
      if (p?.shared === 'no_access') throw new PosError('VALIDATION', 'Vous n’avez plus accès à ce projet partagé : votre copie ne peut pas être effacée ici. Rien n’a été effacé.');
      if (p?.shared) throw new PosError('VALIDATION', 'Ce projet est partagé avec votre équipe : l’effacer ici l’effacerait chez tout le monde. Arrêtez d’abord le partage. Rien n’a été effacé.');
      if (!p?.due) throw new PosError('VALIDATION', 'Ce projet n’est pas arrivé à échéance, ou il est gelé, prêté ou rouvert : rien n’a été effacé.');
      if (p.name.trim() !== confirmName.trim()) throw new PosError('VALIDATION', 'Le nom saisi n’est pas celui du projet : rien n’a été effacé.');
      return [p];
    };
    candidate();
    await this.erase(candidate, false);
    if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant l’effacement.');
    return this.state();
  }

  /**
   * `ready` est relu **après** la copie de sécurité : un projet rouvert, gelé ou prêté entre-temps ne part pas, ni aucun projet si la
   * règle a été retirée ou allongée. Rend le nombre de projets effacés ; aucun : la copie, inutile, est retirée.
   */
  private async erase(ready: () => Reviewed[], automatic: boolean): Promise<number> {
    const s = this.s;
    if (this.busy) throw new PosError('CONFLICT', 'La copie de sécurité d’un autre effacement est en cours : attendez sa fin, puis recommencez. Ce projet n’a pas été effacé.');
    this.busy = true;
    const backup = this.port<BackupPort>(BACKUP_PORT);
    let copy: { fileName: string } | null = null;
    let erased = 0;
    try {
      copy = await backup.safetyCopy();
      const { fileName } = copy;
      if (s.isClosed) return 0;
      if (s.inBatch) throw new PosError('CONFLICT', 'Un autre geste est en cours : l’effacement sera repris plus tard. Rien n’a été effacé.');
      s.requireLockOwned();
      const projects = ready();
      const rule = this.rule();
      if (rule === null || projects.length === 0) return 0;
      const n = rule.years;
      this.erasingAfter = fileName;
      const fiches = this.port<PeopleFichesPort>(PEOPLE_FICHES_PORT);
      const trash = this.port<TrashPort>(TRASH_PORT);
      const reportId = newId();
      let failure: unknown = null;
      // Fiches citées avant, tenues à jour d'un projet à l'autre : une seule lecture de l'espace de plus par projet.
      let cited = fiches.cited();
      for (const p of projects) {
        let still = cited;
        try {
          const r = trash.eraseClosedProject(p.id, {
            summary: `${automatic ? 'Effacement à échéance' : 'Effacement à la demande, échéance dépassée'} (${ruleSentence(n)})`,
            afterRows: (purgeId) => {
              still = fiches.cited(cited);
              const people = fiches.erase(new Set([...cited].filter((id) => !still.has(id))), purgeId);
              // Compte rendu dans la même transaction : un arrêt entre deux projets ne le fait pas mentir.
              s.db.run(
                `INSERT INTO retention_reports (id, at, automatic, projects, items, files, people, files_left, copy_name) VALUES (?, ?, ?, 1, ?, ?, ?, 0, ?)
                 ON CONFLICT (id) DO UPDATE SET projects = projects + 1, items = items + excluded.items, files = files + excluded.files, people = people + excluded.people`,
                reportId,
                s.now(),
                automatic ? 1 : 0,
                p.items,
                p.files,
                people,
                fileName,
              );
              return { retention: { years: n, automatic }, people, copy: fileName };
            },
          });
          if (r.filesLeft.length > 0) s.tx(() => s.db.run('UPDATE retention_reports SET files_left = files_left + ? WHERE id = ?', r.filesLeft.length, reportId));
        } catch (e) {
          // Un projet qui résiste n'empêche pas les autres ; il est dit, et retenté le lendemain.
          failure = e;
        }
        // Jugé sur la base, pas sur l'exception : un incident **après** la validation (fichiers à retirer) laisse le projet effacé, et la copie sert.
        if (s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', p.id) === undefined) {
          erased += 1;
          cited = still;
        }
      }
      this.renewMark();
      s.tx(() => s.db.run('UPDATE retention_rule SET blocked_at = NULL, blocked_message = NULL, failed_on = ?', failure === null || !automatic ? null : s.today()));
      if (failure !== null) throw failure;
      return erased;
    } finally {
      this.busy = false;
      this.erasingAfter = null;
      if (copy !== null && erased === 0) backup.discardSafetyCopy(copy.fileName);
    }
  }
}
