/** Bloc « Dossier partagé » (F2) : le dossier des documents de ce poste est le dossier partagé ; le réglage reste dans sa rubrique, ici on y renvoie. */
import type { DocumentsFolderState } from '../../../core/contracts/api/documents';
import { Badge, Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { FOLDER_STAYS, sharedFolderView } from './sharing-messages';

export function SharedFolderBlock({ folder }: { folder: DocumentsFolderState | undefined }) {
  const nav = useNavigation();
  if (!folder) return null;
  const view = sharedFolderView({ folder: folder.folder, status: folder.status, message: folder.message });
  return (
    <section aria-labelledby="sharing-folder-title" className="sharing-block">
      <h2 id="sharing-folder-title">Dossier partagé</h2>
      <p>
        {view.text} {view.word && <Badge tone={view.word === 'joignable' ? 'success' : 'warning'}>{view.word}</Badge>}
      </p>
      {view.message && (
        <p className="banner banner-error" role="alert">
          {view.message}
        </p>
      )}
      <p>
        <Button variant={folder.folder === null ? 'primary' : 'secondary'} onClick={() => nav.navigate({ kind: 'section', key: 'documents-folder' })}>
          {view.chooseLabel}
        </Button>
      </p>
      <p className="muted">{FOLDER_STAYS}</p>
    </section>
  );
}
