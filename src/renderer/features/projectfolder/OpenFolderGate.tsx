/** Ouvre « Ouvrir le projet d'un dossier » quand il a été demandé depuis l'accueil ou la liste des projets, une fois l'Espace de travail ouvert. */
import { askOpenFolder, useOpenFolderAsked } from '../../components/open-folder-request';
import { OpenFolderDialog } from './OpenFolderDialog';

export function OpenFolderGate({ onOpenProject }: { onOpenProject: (projectId: string) => void }) {
  if (!useOpenFolderAsked()) return null;
  return (
    <OpenFolderDialog
      initial={null}
      onClose={() => askOpenFolder(false)}
      onOpenProject={(projectId) => {
        askOpenFolder(false);
        onOpenProject(projectId);
      }}
    />
  );
}
