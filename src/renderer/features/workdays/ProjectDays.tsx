/**
 * Fenêtre « Jours de travail du projet » (D-1367, UC-16), ouverte depuis le Planning. Le projet suit les jours de l'équipe ; on ne règle ici que ce qui
 * diffère. Après l'enregistrement, les tâches qui perdent des jours sont proposées comme pour les jours de l'équipe (D-1240).
 */
import { useEffect, useRef, useState } from 'react';
import type { WorkcalProjectDays } from '../../../core/contracts/api/workcal';
import { followsTeam, NO_PROJECT_DAYS, PROJECT_DAYS_TO_SET } from '../../../core/domain/workcal-project';
import { toApiError } from '../../api/client';
import { saveProjectDays } from '../../api/workcal';
import { Button, Modal } from '../../components/ui';
import type { ProjectDaysProps } from '../types';
import { useLostDays } from './LostDays';
import { RhythmWeeks, SpanRows } from './PersonDaysEditor';
import { JOINED_NOTE } from './people-workdays-messages';
import { draftOfProject, paramsOfProjectDraft, projectProblem, rebaseProjectDraft, type ProjectDraft } from './project-days-model';

export const TITLE = 'Jours de travail du projet';
export const LEAD = 'Ce projet suit les jours de l’équipe. Réglez ici seulement ce qui est différent pour lui.';
export const EVERYONE = 'Vaut aussi pour les personnes qui ont leur propre rythme (leurs absences comptent toujours)';
export const READ_ONLY = 'Vous ne pouvez pas changer ces jours dans ce projet.';

export function ProjectDays({ project, state, canEdit, open, onClose }: ProjectDaysProps) {
  const lost = useLostDays(project.id);
  const days = state.projects?.find((p) => p.projectId === project.id)?.days;
  return (
    <>
      {open && (
        <ProjectDaysWindow
          days={days}
          canEdit={canEdit}
          onSave={async (next, seen) => {
            const after = await saveProjectDays({ projectId: project.id, ...next, ...(seen ? { seen } : {}) });
            void lost.check(state, after);
          }}
          onClose={onClose}
        />
      )}
      {lost.node}
    </>
  );
}

/**
 * `days` : `undefined`, le projet suit l'équipe ; `null`, illisibles. `onSave` lève en cas de refus. `seen` : ce que la fenêtre avait lu, pour ne pas effacer
 * ce qu'un collègue a noté depuis (D-1480) ; absent, les jours donnés remplacent tout.
 */
export function ProjectDaysWindow({ days, canEdit, onSave, onClose }: { days: WorkcalProjectDays | null | undefined; canEdit: boolean; onSave(next: WorkcalProjectDays, seen?: WorkcalProjectDays): Promise<void>; onClose(): void }) {
  const [draft, setDraft] = useState<ProjectDraft>(() => draftOfProject(days ?? NO_PROJECT_DAYS));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const off = busy || !canEdit;
  const put = (part: Partial<ProjectDraft>) => setDraft((d) => ({ ...d, ...part }));
  const base = useRef(days);
  const [joined, setJoined] = useState(false);
  const stamp = JSON.stringify(days ?? null);
  // Changés ailleurs pendant que la fenêtre est ouverte : la liste se met à jour, la saisie reste.
  useEffect(() => {
    const was = draftOfProject(base.current ?? NO_PROJECT_DAYS);
    if (JSON.stringify(base.current ?? null) === stamp) return;
    setJoined(JSON.stringify(draft) !== JSON.stringify(was));
    setDraft(rebaseProjectDraft(draft, base.current ?? NO_PROJECT_DAYS, days ?? NO_PROJECT_DAYS));
    base.current = days;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  const save = async (next: ProjectDraft, all = false) => {
    const problem = projectProblem(next);
    setError(problem ?? '');
    if (problem || busy) return;
    setBusy(true);
    try {
      await onSave(paramsOfProjectDraft(next), all || base.current === null ? undefined : (base.current ?? NO_PROJECT_DAYS));
      onClose();
    } catch (e) {
      setError(toApiError(e).message);
      setBusy(false);
    }
  };
  const box = (label: string, checked: boolean, change: (on: boolean) => void) => (
    <label className="workdays-check">
      <input type="checkbox" checked={checked} disabled={off} onChange={(e) => change(e.target.checked)} /> <span>{label}</span>
    </label>
  );
  const own = days === null || (days && !followsTeam(days));
  return (
    <Modal
      wide
      title={TITLE}
      onClose={onClose}
      unsaved={JSON.stringify(draft) !== JSON.stringify(draftOfProject(days ?? NO_PROJECT_DAYS))}
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          {canEdit && own && (
            <Button disabled={busy} onClick={() => void save(draftOfProject(NO_PROJECT_DAYS), true)}>
              Suivre de nouveau l’équipe
            </Button>
          )}
          {canEdit && (
            <Button variant="primary" disabled={busy} onClick={() => void save(draft)} data-testid="project-days-save">
              Enregistrer
            </Button>
          )}
        </>
      }
    >
      <div className="workdays-editor" data-testid="project-days">
        {(days !== null || !canEdit) && <p>{canEdit ? LEAD : READ_ONLY}</p>}
        {days === null && <p className="workdays-problem">{PROJECT_DAYS_TO_SET}</p>}
        {box('Travaille pendant les fermetures de l’équipe', draft.openOnClosures, (openOnClosures) => put({ openOnClosures }))}
        {box('Travaille les jours fériés', draft.openOnHolidays, (openOnHolidays) => put({ openOnHolidays }))}
        {box('A sa propre semaine', draft.ownWeek, (ownWeek) => put({ ownWeek }))}
        {draft.ownWeek && (
          <div className="workdays-rhythm">
            <RhythmWeeks index={0} r={draft.week} disabled={off} onChange={(week) => put({ week })} />
            {box(EVERYONE, draft.everyone, (everyone) => put({ everyone }))}
          </div>
        )}
        <SpanRows id="project-days-closed" title="Fermetures du projet" hint="En plus de celles de l’équipe." list={draft.closed} disabled={off} onChange={(closed) => put({ closed })} />
        <SpanRows id="project-days-worked" title="Jours travaillés quand même" hint="Un jour que l’équipe ne travaille pas, et que ce projet travaille." list={draft.worked} disabled={off} onChange={(worked) => put({ worked })} />
        {joined && (
          <p role="status" className="muted" data-testid="project-days-joined">
            {JOINED_NOTE}
          </p>
        )}
        {error && (
          <p role="alert" className="workdays-problem">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
