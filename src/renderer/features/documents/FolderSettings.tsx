/**
 * Écran « Dossier des documents » (P4B, UC-25/27, RC-18) : réglage de ce poste. Les fichiers des documents (versions,
 * modèles) peuvent être rangés dans un dossier partagé de l'entreprise ; ProjectOS ne synchronise aucun fichier.
 * Limites affichées telles qu'elles sont écrites au guide 08 : pas de coédition, pas de verrou entre postes, dossier
 * sauvegardé par l'entreprise, droits du partage.
 */
import { useEffect, useState } from 'react';
import type { DocumentsFolderChange, DocumentsFolderState } from '../../../core/contracts/api/documents';
import { ApiError, call, toApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';

export function FolderSettings() {
  const [state, setState] = useState<DocumentsFolderState | null>(null);
  const [done, setDone] = useState<DocumentsFolderChange | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      setState(await call('documents.getFolder', {}));
    } catch (e) {
      setError(toApiError(e));
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const change = async (folder: string | null) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const r = await call('documents.setFolder', { folderPath: folder });
      setDone(r);
      setState(r);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const choose = async () => {
    setError(null);
    try {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier partagé des documents' });
      if (folder) await change(folder);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  if (!state && !error) return <Spinner />;
  return (
    <div className="page documents-folder">
      <header className="documents-header">
        <div>
          <h1>Dossier des documents</h1>
          <p className="muted">
            Réglage de ce poste. Les fichiers des documents et des modèles peuvent être rangés dans un dossier partagé de l’entreprise, au lieu de l’espace. Les
            réunions, les imports et les enregistrements restent dans l’espace.
          </p>
        </div>
      </header>
      <ErrorBanner error={error} />
      {state && (
        <section>
          <p>
            {state.folder === null ? (
              <>Les documents sont rangés dans l’espace (réglage par défaut).</>
            ) : (
              <>
                Dossier réglé : <code>{state.folder}</code>{' '}
                {state.status === 'reachable' ? <Badge tone="success">joignable</Badge> : <Badge tone="warning">dossier injoignable</Badge>}
              </>
            )}
          </p>
          {state.status === 'unreachable' && state.message && (
            <div className="banner banner-error" role="alert">
              {state.message} L’espace reste ouvert, mais aucun document ne peut y être écrit tant que le dossier n’est pas rétabli ; rien n’est écrit dans l’espace à la place.
            </div>
          )}
          {state.folder !== null && state.notInBackups > 0 && (
            <p className="muted">
              {plural(state.notInBackups, 'fichier de document est rangé', 'fichiers de documents sont rangés')} dans ce dossier : {state.notInBackups > 1 ? 'ils ne sont' : 'il n’est'} pas inclus
              dans les sauvegardes de ProjectOS. L’entreprise doit sauvegarder ce dossier.
            </p>
          )}
          <p>
            <Button variant="primary" onClick={() => void choose()} disabled={busy}>
              {state.folder === null ? 'Choisir un dossier…' : 'Changer de dossier…'}
            </Button>{' '}
            <Button onClick={() => void refresh()} disabled={busy}>
              Contrôler le dossier
            </Button>{' '}
            {state.folder !== null && (
              <Button onClick={() => void change(null)} disabled={busy}>
                Ranger de nouveau les documents dans l’espace
              </Button>
            )}
          </p>
          {busy && <Spinner label="Copie vérifiée des documents en cours…" />}
          {done && (
            <p role="status">
              Réglage enregistré : {plural(done.copied, 'fichier copié', 'fichiers copiés')} (empreinte vérifiée), {plural(done.alreadyThere, 'déjà présent à l’identique', 'déjà présents à l’identique')}
              {done.missing > 0 ? `, ${plural(done.missing, 'fichier enregistré manquant', 'fichiers enregistrés manquants')}` : ''}. Rien n’a été écrasé ni supprimé : les anciennes copies restent où elles étaient.
            </p>
          )}
        </section>
      )}
      <section>
        <h2>À savoir</h2>
        <ul>
          <li>Pas de coédition : deux personnes qui modifient le même document en même temps ne sont pas protégées l’une de l’autre ; ProjectOS ne pose aucun verrou entre postes.</li>
          <li>Le dossier est sauvegardé par l’entreprise, pas par ProjectOS. Restaurer une sauvegarde ne rend pas ces documents.</li>
          <li>Les droits sur le dossier sont ceux du partage : ProjectOS contrôle les droits par projet, mais n’empêche pas l’Explorateur d’ouvrir les fichiers.</li>
          <li>Chaque poste règle son propre dossier. Les chemins réseau Windows (\\serveur\partage) n’ont pas été vérifiés.</li>
        </ul>
      </section>
    </div>
  );
}
