/** « Prendre celle de l'équipe… » (D-548) : la copie d'ici, arrivée autrement, devient un projet à part ; celle de l'équipe arrive aux échanges suivants. */
import { PosError } from '../../../../core/contracts/errors';
import type { WorkspaceSession } from '../../../workspace/session';
import type { BackendModule } from '../../types';
import { setCopyAside } from '../changes/set-aside';
import { teamPort } from '../members/ports';
import { isTeamAdmin, linkedScope, managedScope } from './gate';
import { teamHere } from './port';

const refuse = (message: string): never => {
  throw new PosError('CONFLICT', message);
};

export async function takeTeamCopy(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string): Promise<{ projectId: string; name: string }> {
  const { id, name } = await setCopyAside(s, modules, projectId, () => requireTakeable(s, projectId));
  teamPort(s, 'places').soon();
  return { projectId: id, name };
}

function requireTakeable(s: WorkspaceSession, projectId: string): void {
  s.projects.get(projectId); // NOT_FOUND
  const here = teamHere(s);
  const scope = here && managedScope(s, here, projectId);
  if (!here || !scope) return refuse('Ce projet n’est pas partagé avec vous : il n’y a pas d’autre copie à prendre.');
  if (linkedScope(s, here, projectId)) return refuse('Votre copie est déjà celle de l’équipe.');
  if (here.state.accessOf(scope, here.memberId).kind === 'none') {
    throw new PosError('FORBIDDEN', isTeamAdmin(here) ? 'Donnez-vous d’abord un accès à ce projet : sans lui, rien n’arriverait.' : 'Ce projet ne vous est plus ouvert : rien n’arriverait.');
  }
  if (s.inBatch) return refuse('Une opération en plusieurs étapes est en cours. Réessayez dans un instant.');
  // Le retour d'un prêt se reconnaît à l'identifiant du projet. Un projet pris ou reçu pour de bon n'attend rien.
  if (s.db.get("SELECT 1 AS x FROM project_relays WHERE project_id = ? AND state = 'open' AND (role = 'gave' OR kind = 'lend')", projectId)) {
    return refuse('Votre copie est prêtée ou empruntée. Terminez d’abord ce prêt, dans la Fiche projet.');
  }
  // Un dossier porte l'identifiant de son projet : les deux copies se le disputeraient.
  if (s.db.get('SELECT 1 AS x FROM project_folders WHERE project_id = ? UNION SELECT 1 FROM project_folder_moves WHERE project_id = ?', projectId, projectId)) {
    return refuse('Les documents de votre copie sont dans un dossier à part. Ramenez-les d’abord dans l’Espace de travail, dans la Fiche projet.');
  }
}
