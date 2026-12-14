/**
 * Tranche l3-6 (D-293 Q28) : choix du chef de projet « déplacer une carte change son statut et l'avancement du projet », par projet
 * (table `board_status_choice`, une ligne par projet). Absence de ligne : le statut suit la colonne (audit US-029, `followsStatusOf`) ;
 * seul un « Non » enregistré fait du tableau un simple rangement.
 *
 * Règles de rejeu (comme le reste du module, `service.ts`) : les gardes de **règle** (projet modifiable, statuts communs) ne valent qu'à
 * l'origine ; au rejeu, la valeur absolue reçue est appliquée. Même valeur : aucune écriture, aucun événement. Le choix ne touche aucun
 * élément : c'est le dépôt d'une carte, à l'écran, qui passe par `items.transition` (mêmes droits et conditions que la fiche).
 *
 * `statusLayout` rend, pour un tableau, ce que lit la règle unique du noyau (`core/domain/board-status.ts`) : le choix et les
 * colonnes-statuts (colonnes de départ existantes, identifiants calculés par `startColumnId`, jamais recalculés à l'écran).
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardStatusChoice } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode } from '../../../core/domain/board';
import { STATUS_CHOICE_INELIGIBLE, followsStatusOf, statusChoiceSummary, statusEligibility, statusColumnPairs, type StatusColumn, type StatusLayout } from '../../../core/domain/board-status';
import type { WorkspaceSession } from '../../workspace/session';
import { startColumnId } from './migrations';

interface ChoiceRow {
  follows_status: number;
  set_at: string;
  set_by: string;
}

/** Choix du projet, ou `null` (pas encore répondu). */
export function readStatusChoice(s: WorkspaceSession, projectId: string): BoardStatusChoice | null {
  const row = s.db.get<ChoiceRow>('SELECT follows_status, set_at, set_by FROM board_status_choice WHERE project_id = ?', projectId);
  return row ? { followsStatus: Number(row.follows_status) === 1, setAt: row.set_at, setBy: row.set_by } : null;
}

/** Ce que la règle lit d'un tableau : choix, colonnes-statuts (toutes, visibles), colonnes visibles et connues. */
export interface ServiceStatusLayout extends StatusLayout {
  choice: BoardStatusChoice | null;
  /** Colonnes-statuts existantes, archivées comprises (rendues par `board.get`). */
  all: StatusColumn[];
  /** Colonnes-statuts visibles (= `statusColumns`). */
  visible: StatusColumn[];
}

export function statusLayout(s: WorkspaceSession, project: Project, view: ViewDef, def: MethodDefinition): ServiceStatusLayout {
  const choice = readStatusChoice(s, project.id);
  const known = s.db.all<{ id: string }>('SELECT id FROM board_columns WHERE project_id = ? AND view_key = ?', project.id, view.key).map((r) => r.id);
  const archived = new Set(s.db.all<{ column_id: string }>('SELECT column_id FROM board_archived_columns WHERE project_id = ? AND view_key = ?', project.id, view.key).map((r) => r.column_id));
  const info = boardMode(def, view);
  const all = info.mode === 'fixed' ? statusColumnPairs(info.workflow, known, (k) => startColumnId(project.id, view.key, k)) : [];
  const visible = all.filter((c) => !archived.has(c.columnId));
  return {
    choice,
    follows: followsStatusOf(choice),
    all,
    visible,
    statusColumns: visible,
    visibleIds: new Set(known.filter((id) => !archived.has(id))),
    knownIds: new Set(known),
  };
}

export class BoardStatusChoiceService {
  constructor(private readonly s: WorkspaceSession) {}

  set(p: { projectId: string; followsStatus: boolean }): { projectId: string; statusChoice: BoardStatusChoice } {
    return this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : son tableau ne se règle pas.');
      if (!this.s.callInfo().replayed) {
        this.s.projects.assertWritable(project);
        const def = this.s.projects.methodOf(project);
        if (statusEligibility(def, def.views, {}) === 'no-shared-status') throw new PosError('VALIDATION', STATUS_CHOICE_INELIGIBLE);
      }
      const current = readStatusChoice(this.s, project.id);
      if (current && current.followsStatus === p.followsStatus) return { projectId: project.id, statusChoice: current };
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO board_status_choice (project_id, follows_status, set_at, set_by) VALUES (?, ?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET follows_status = excluded.follows_status, set_at = excluded.set_at, set_by = excluded.set_by`,
        project.id, p.followsStatus ? 1 : 0, now, who,
      );
      this.s.record({ projectId: project.id, entityKind: 'board', entityId: project.id, action: 'board.statusChoiceSet', data: { summary: statusChoiceSummary(p.followsStatus) } });
      return { projectId: project.id, statusChoice: readStatusChoice(this.s, project.id)! };
    });
  }
}
