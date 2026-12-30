/** Conseil donné en tête du tableau de bord d'un très gros projet (D-1124) : clôturer, puis archiver. Rien n'est fait d'office. */
import { useState } from 'react';
import { bigProjectAdvice } from '../../../core/domain/big-project';
import { ownsProject } from '../../../core/domain/project-writable';
import type { ProjectContext } from '../types';

const quietKey = (projectId: string) => `project-os:tres-gros-projet:${projectId}`;

/** « Ne plus le dire » vaut pour ce projet sur ce poste, comme les autres préférences d'affichage ; un stockage refusé montre le conseil. */
const isQuiet = (projectId: string): boolean => {
  try {
    return window.localStorage.getItem(quietKey(projectId)) === '1';
  } catch {
    return false;
  }
};

export function BigProjectNote({ ctx }: { ctx: ProjectContext }) {
  const { project } = ctx;
  const [quieted, setQuieted] = useState<string | null>(null);
  const advice = bigProjectAdvice({ status: project.status, items: ctx.items.length, writable: !project.copy && project.handedBack === undefined && ownsProject(project) });
  if (!advice || quieted === project.id || isQuiet(project.id)) return null;
  return (
    <div className="banner banner-info" role="note" data-testid="tres-gros-projet" data-print-hide="">
      Ce projet est devenu très gros ({ctx.items.length.toLocaleString('fr-FR')} éléments) : ses écrans s’ouvrent plus lentement.{' '}
      {advice === 'close'
        ? 'S’il est terminé, clôturez-le puis archivez-le : il ne ralentira plus « Mon travail » et les autres écrans communs, il reste consultable et rien n’est effacé. S’il continue, commencez plutôt la suite dans un nouveau projet.'
        : 'Il est clôturé : archivez-le pour le ranger à part. Il reste consultable et rien n’est effacé.'}{' '}
      <button type="button" className="link-button" onClick={() => ctx.showTab('sheet')}>
        Ouvrir la fiche du projet
      </button>{' '}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          setQuieted(project.id);
          try {
            window.localStorage.setItem(quietKey(project.id), '1');
          } catch {
            // Le conseil reviendra à la prochaine ouverture.
          }
        }}
      >
        Ne plus le dire
      </button>
    </div>
  );
}
