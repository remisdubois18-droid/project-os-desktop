/**
 * « Mes projets » de « Mon travail » (D-516) : où en est chaque projet actif, blocages puis retards d'abord. Mêmes nombres que la liste
 * des projets pour l'avancement (`cardWorkCounts`). Toujours tous les projets, quelle que soit l'étendue choisie : un projet n'est
 * pas « à moi » ou à un autre, il est ouvert ou non.
 */
import type { ReactNode } from 'react';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { ProgressBar } from '../../components/progress-bar';
import { Button, DashboardCard } from '../../components/ui';
import { cardWorkCounts, WORK_COUNTS_TITLE } from '../projects/progress-counts';
import type { MyWork, ProjectWork } from './data';

const SHOWN = 6;

const blockedOf = (p: ProjectWork) => p.blocked?.length ?? 0;
/** Un élément bloqué et en retard n'est compté que bloqué, comme en tête de l'écran ; une carte de tableau ne met pas son projet en retard (D-69). */
const lateOf = (p: ProjectWork) => p.overdue.filter((e) => !p.blocked?.some((b) => b.id === e.id) && !p.cards?.has(e.id)).length;

/** Bloqués dont la date est aussi passée : dits avec les bloqués, pour que le compte se retrouve dans le Portefeuille (D-814). */
const blockedLateOf = (p: ProjectWork) => p.overdue.filter((e) => p.blocked?.some((b) => b.id === e.id) && !p.cards?.has(e.id)).length;

/** Projets par gravité : blocages, puis retards ; à égalité, l'ordre reçu. */
export const projectsBySeverity = (w: MyWork): ProjectWork[] => [...w.projects].sort((a, b) => blockedOf(b) - blockedOf(a) || lateOf(b) - lateOf(a));

export function MyProjects({ work, mine = false, onOpen, onAll, create }: { work: MyWork; mine?: boolean; onOpen: (projectId: string) => void; onAll: () => void; /** « Nouveau projet » (D-814). */ create?: ReactNode }) {
  const projects = projectsBySeverity(work);
  return (
    <DashboardCard title="Mes projets" count={projects.length} testId="my-work-projects">
      {mine && <p className="small muted">Tous les éléments de chaque projet, pas seulement les vôtres.</p>}
      <ul className="cockpit-list my-work-projects">
        {projects.slice(0, SHOWN).map((p) => {
          const { open, done } = cardWorkCounts(p.project);
          const unread = p.failed.includes('items.list') || p.failed.includes('projects.get');
          const blocked = blockedOf(p);
          const late = lateOf(p);
          return (
            <li key={p.project.id} data-project-line={p.project.id}>
              <button type="button" className="link-button" onClick={() => onOpen(p.project.id)}>
                {p.project.name}
              </button>
              <span className="small muted" title={WORK_COUNTS_TITLE}>
                {open + done === 0 ? 'rien à mesurer' : `${plural(done, 'terminé', 'terminés')} sur ${open + done}`}
              </span>
              <ProgressBar done={done} counted={open + done} />
              {unread && <span className="small muted my-work-project-state">Blocages et retards non lus</span>}
              {!unread && blocked + late > 0 && (
                <span className="small my-work-project-state">
                  {blocked > 0 && <span className="is-blocked"><Sign kind="blocked" /> {plural(blocked, 'bloqué', 'bloqués')}{blockedLateOf(p) > 0 && (blocked === 1 ? ', en retard aussi' : `, dont ${blockedLateOf(p)} en retard`)}</span>}
                  {late > 0 && <span className="is-late"><Sign kind="late" /> {blockedLateOf(p) > 0 ? plural(late, 'autre en retard', 'autres en retard') : `${late} en retard`}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {projects.length > SHOWN && (
        <Button variant="ghost" size="sm" onClick={onAll}>
          Tous les projets ({projects.length})
        </Button>
      )}
      {create}
    </DashboardCard>
  );
}
