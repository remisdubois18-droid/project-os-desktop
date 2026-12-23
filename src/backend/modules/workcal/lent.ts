/**
 * **Écrivain unique de la copie des jours de travail portée par un prêt** (CAL-i, D-136 Q5 (a), D-177) : le seul code qui écrit
 * `workcal_project_copies` chez le prêteur. `projectfile` le déclenche avant la fabrication du fichier (crochet `prepare`) et lui demande un
 * retour arrière sur tout échec qui suit. La mise à jour par un fichier (F3, `update.ts`) et la création (`apply.ts`) écrivent aussi les lignes
 * *reçues*, comme pour toute table reprise ; ce fichier-ci n'écrit jamais chez l'emprunteur.
 *
 * - **Prêt** (`lend`) : la copie est écrite ou remplacée, seulement si son contenu (genre, nom, données ; jamais l'`id`) diffère de celle en place.
 *   **Don définitif** : toute copie antérieure du projet est retirée.
 * - **Instantané du jour du prêt** : « Enregistrer », « Exporter », « Rendre », « Prolonger » et la mise à jour ne l'écrivent jamais.
 * - **Sans événement** : une écriture dans une transaction, jamais un événement (dérogation à la règle 2 de `docs/CONTRACTS.md` §2, limitée à cette copie,
 *   comme le fichier du don) ; la trace `relay_given` suffit, aucune date ni aucun nom de la copie n'entre dans un événement.
 * - **Taille** : une copie qui dépasse la borne refuse le prêt avec une phrase, rien n'est écrit — jamais une copie tronquée en silence.
 */
import { PosError } from '../../../core/contracts/errors';
import { LENT_COPY_DATA_MAX } from '../../../core/contracts/api/workcal';
import { readSpec, type ButtonSpec } from '../../../core/domain/automation-steps';
import { buildLentCopy, namesInProject, newCopyId, parseLentCopy, type LentCopyRow } from '../../../core/domain/workcal-lent';
import type { WorkcalProjectCalendar } from '../../../core/contracts/api/workcal';
import type { WorkspaceSession } from '../../workspace/session';
import { readWorkcal } from './read';

const TOO_LONG = 'Les jours de travail à porter avec ce prêt sont trop nombreux pour voyager dans le fichier : réduisez les fermetures, les jours travaillés ou les absences notés, puis réessayez. Rien n’a été écrit.';
const UNREADABLE = 'Les jours de travail de cet Espace de travail ne peuvent pas être copiés dans le prêt : le projet n’a pas été prêté. Rien n’a été écrit.';

interface StoredRow extends LentCopyRow {
  id: string;
}

const parseFields = (text: string): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse(text);
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** Les lignes que le prêt de ce projet écrirait aujourd'hui (rien n'est écrit). */
export function lentCopyRows(session: WorkspaceSession, projectId: string): LentCopyRow[] {
  const db = session.db;
  const project = session.projects.get(projectId);
  const definition = session.projects.methodOf(project);
  const items = db.all<{ type_key: string; fields: string }>('SELECT type_key, fields FROM items WHERE project_id = ?', projectId).map((r) => ({ typeKey: r.type_key, fields: parseFields(r.fields) }));
  const hasTable = (name: string): boolean => !!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", name);
  const cardTemplates = hasTable('board_card_templates')
    ? db.all<{ type_key: string; fields: string }>('SELECT type_key, fields FROM board_card_templates WHERE project_id = ? AND archived_at IS NULL', projectId).map((r) => ({ typeKey: r.type_key, fields: parseFields(r.fields) }))
    : [];
  const buttons: ButtonSpec[] = hasTable('automation_buttons')
    ? db
        .all<{ scope: 'card' | 'board'; steps: string }>('SELECT scope, steps FROM automation_buttons WHERE project_id = ? AND archived_at IS NULL', projectId)
        .flatMap((r) => {
          const spec = readSpec(r.steps, r.scope);
          return spec ? [spec] : [];
        })
    : [];
  const names = namesInProject({ definition, items, cardTemplates, buttons });
  const state = readWorkcal(db);
  const rows = buildLentCopy({ team: state.team, people: state.people }, names);
  if (rows.some((r) => r.data.length > LENT_COPY_DATA_MAX)) throw new PosError('VALIDATION', TOO_LONG, { reason: 'too_big' });
  try {
    parseLentCopy(rows);
  } catch {
    throw new PosError('VALIDATION', UNREADABLE);
  }
  return rows;
}

/** Ce qu'un prêt écrirait, avec ses dates (« Voir ce qui voyage ») : la même fonction que l'écrivain. Lecture seule. */
export function previewLentCopy(session: WorkspaceSession, projectId: string): WorkcalProjectCalendar {
  return parseLentCopy(lentCopyRows(session, projectId));
}

const sameRows = (a: readonly LentCopyRow[], b: readonly LentCopyRow[]): boolean => {
  const key = (r: LentCopyRow): string => `${r.kind}\u0000${r.name ?? ''}\u0000${r.data}`;
  const x = a.map(key).sort();
  const y = b.map(key).sort();
  return x.length === y.length && x.every((k, i) => k === y[i]);
};

/**
 * Écrit (prêt) ou retire (don définitif) la copie de ce projet chez le prêteur. Rend la fonction de **retour arrière** : à appeler sur tout échec qui
 * suit (fabrication refusée, ligne de relais, écriture du fichier). Elle rétablit les lignes d'avant, avec leurs identifiants, et ne lève jamais.
 */
export function prepareLentCopy(session: WorkspaceSession, projectId: string, lend: boolean): () => void {
  const db = session.db;
  if (!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'workcal_project_copies'")) return () => undefined;
  const wanted = lend ? lentCopyRows(session, projectId) : [];
  const current = db.all<StoredRow>('SELECT id, kind, name, data FROM workcal_project_copies WHERE project_id = ?', projectId);
  if (sameRows(current, wanted)) return () => undefined;
  const put = (rows: readonly (LentCopyRow & { id?: string })[]): void => {
    db.run('DELETE FROM workcal_project_copies WHERE project_id = ?', projectId);
    for (const r of rows) db.run('INSERT INTO workcal_project_copies (id, project_id, kind, name, data) VALUES (?, ?, ?, ?, ?)', r.id ?? newCopyId(), projectId, r.kind, r.name, r.data);
  };
  session.tx(() => put(wanted));
  let undone = false;
  return () => {
    if (undone) return;
    undone = true;
    try {
      session.tx(() => put(current));
    } catch {
      /* le retour arrière ne masque pas la cause de l'échec */
    }
  };
}
