/**
 * Documents d'un emplacement hors du poste (D-587) : Google Drive ou dossier Nextcloud, WebDAV. Même parcours que
 * `microsoft/MicrosoftDocuments.tsx` : ouvrir un dossier, déposer un document après aperçu et accord, reprendre un fichier.
 * Un document Google se reprend dans un format au choix.
 */
import { useId, useState } from 'react';
import { STORAGE_EXPORT_LABELS, type StorageEntry, type StorageExportFormat } from '../../../../core/connectors/storage/files';
import type { StorageDepositPreview, StorageFolder, StorageKind, StoragePlaces } from '../../../../core/contracts/api/connectors-google';
import { portableFileName } from '../../../../core/domain/archive-paths';
import { formatSize } from '../../../../core/domain/text';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

interface Source {
  kind: StorageKind;
  id: string;
}

/**
 * Nom proposé pour enregistrer un fichier en ligne sur ce poste. Google et Nextcloud acceptent « Réunion 10:00 » ou « Bilan 12/10/2026 »,
 * que Windows refuse ou coupe. L'extension d'origine est gardée ; un document Google prend celle du format choisi.
 */
export function proposedFileName(name: string, format?: StorageExportFormat): string {
  const extension = format ? '' : (/(?!^)\.[A-Za-z0-9]{1,15}$/.exec(name)?.[0] ?? '');
  return `${portableFileName(name.slice(0, name.length - extension.length), 'Document', 120)}${format ? `.${format}` : extension}`;
}

function Deposit({ source, folder, onDone }: { source: Source; folder: StorageFolder; onDone: () => void }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [projectId, setProjectId] = useState('');
  const chosen = projectId || projects.data?.[0]?.id || '';
  const documents = useQuery(() => (chosen ? call('documents.list', { projectId: chosen }) : Promise.resolve([])), [chosen]);
  const deposable = (documents.data ?? []).filter((d) => d.currentVersion !== null);
  const [documentId, setDocumentId] = useState('');
  const doc = documentId || deposable[0]?.item.id || '';
  const [remoteName, setRemoteName] = useState('');
  const [preview, setPreview] = useState<StorageDepositPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const input = { ...source, placeId: folder.placeId, folderId: folder.folderId, projectId: chosen, documentId: doc, ...(remoteName.trim() ? { remoteName: remoteName.trim() } : {}) };
  const reset = () => {
    setPreview(null);
    setConsent(false);
  };
  const look = () =>
    run(async () => {
      reset();
      setNotice(null);
      setPreview(await call('connectors.storageDepositPreview', input));
    });
  const send = (p: StorageDepositPreview) =>
    run(async () => {
      // L'accord ne sert qu'une fois : l'aperçu tombe, que le dépôt aboutisse ou non.
      reset();
      const done = await call('connectors.storageDepositSend', { ...input, fingerprint: p.fingerprint, consent: true });
      setNotice([`« ${done.fileName} » déposé dans « ${p.folderName} ».`, done.warning, done.traced ? null : 'Sa trace n’a pas pu être écrite dans l’historique du projet.'].filter(Boolean).join(' '));
      onDone();
    });
  return (
    <div className="connectors-part" data-storage-deposit>
      <h4>Déposer un document du projet ici</h4>
      <FormField label="Projet" htmlFor={`${uid}-project`}>
        <select id={`${uid}-project`} value={chosen} onChange={(e) => { setProjectId(e.target.value); setDocumentId(''); reset(); }}>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Document" htmlFor={`${uid}-doc`} hint="La dernière version du document est déposée.">
        <select id={`${uid}-doc`} value={doc} onChange={(e) => { setDocumentId(e.target.value); setRemoteName(''); reset(); }}>
          {deposable.map((d) => (
            <option key={d.item.id} value={d.item.id}>
              {d.item.ref} — {d.item.title} (version {d.currentVersion})
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Nom du fichier déposé" htmlFor={`${uid}-name`} hint="Laisser vide pour reprendre le titre du document.">
        <input id={`${uid}-name`} value={remoteName} maxLength={255} onChange={(e) => { setRemoteName(e.target.value); reset(); }} />
      </FormField>
      <div className="connectors-actions">
        <Button disabled={busy || !chosen || !doc} onClick={() => void look()}>
          Voir ce qui sera déposé
        </Button>
      </div>
      {preview && (
        <div aria-label="Dépôt exact" className="connectors-mail-preview">
          <p className="small">
            « {preview.fileName} », version {preview.version}
            {preview.latestVersion > preview.version ? ` (une version ${preview.latestVersion} existe)` : ''}, {preview.size} octets. Destination : « {preview.folderName} » sur {preview.destination}, avec le compte {preview.from}.
          </p>
          <p className="small muted">Empreinte SHA-256 : {preview.sha256}</p>
          {preview.nameTaken ? (
            <p role="alert" className="small">
              Un fichier « {preview.fileName} » existe déjà ici : il ne sera pas remplacé. Changez le nom ou le dossier.
            </p>
          ) : (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que ce fichier soit déposé ici avec mon compte.
              </label>
              <div className="connectors-actions">
                <Button variant="primary" disabled={busy || !consent} onClick={() => void send(preview)}>
                  Déposer
                </Button>
              </div>
            </>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}

export function StorageDocuments({ source, title, hint }: { source: Source; title: string; hint: string }) {
  const [places, setPlaces] = useState<StoragePlaces | null>(null);
  const [folder, setFolder] = useState<StorageFolder | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const browse = (placeId: string, folderId?: string) => call('connectors.storageBrowse', { ...source, placeId, ...(folderId ? { folderId } : {}) });
  const open = (placeId: string, folderId?: string) =>
    run(async () => {
      setNotice(null);
      setFolder(await browse(placeId, folderId));
    });
  const look = () =>
    run(async () => {
      const found = await call('connectors.storagePlaces', source);
      setPlaces(found);
      setNotice(null);
      // Un seul emplacement : il s'ouvre sans un choix de plus.
      if (found.places.length === 1) setFolder(await browse(found.places[0]!.id));
    });
  const fetchFile = (placeId: string, e: StorageEntry, format?: StorageExportFormat) =>
    run(async () => {
      setNotice(null);
      const target = await call('shell.chooseSaveTarget', { title: 'Reprendre le fichier sur ce poste', defaultPath: proposedFileName(e.name, format) });
      if (!target) return;
      const got = await call('connectors.storageFetch', { ...source, placeId, itemId: e.id, ...(format ? { format } : {}), targetPath: target.path, ...(target.replaceConfirmed ? { overwrite: true } : {}) });
      setNotice(`« ${got.fileName} » enregistré sur ce poste (${got.filePath}). Pour l’ajouter à un projet : « Documents », « Ajouter », puis « Ajouter un document… ».`);
    });
  return (
    <fieldset className="connectors-fieldset" data-storage-documents={source.kind}>
      <legend>{title}</legend>
      <p className="hint">{hint}</p>
      <div className="connectors-actions">
        <Button disabled={busy} onClick={() => void look()}>
          Voir mes documents
        </Button>
      </div>
      {(places?.problems ?? []).map((p) => (
        <p key={p} role="status" className="small">
          {p}
        </p>
      ))}
      {places && places.places.length > 1 && (
        <ul className="connectors-places" aria-label="Emplacements" data-storage-places>
          {places.places.map((p) => (
            <li key={p.id}>
              <Button size="sm" disabled={busy} onClick={() => void open(p.id)}>
                Ouvrir {p.label}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {folder && (
        <div aria-label="Dossier ouvert" className="connectors-form" data-storage-folder={folder.name}>
          <div className="connectors-folder">
            <strong>{folder.name}</strong>
            {folder.parentId && (
              <Button size="sm" disabled={busy} onClick={() => void open(folder.placeId, folder.parentId!)}>
                Remonter
              </Button>
            )}
          </div>
          {folder.problems.map((p) => (
            <p key={p} role="status" className="small">
              {p}
            </p>
          ))}
          {folder.entries.length === 0 ? (
            <p className="small">Aucun fichier ici.</p>
          ) : (
            <table className="table connectors-files" aria-label="Contenu du dossier">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Modifié</th>
                  <th>Taille</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {folder.entries.map((e) => (
                  <tr key={e.id}>
                    <td>{e.folder ? `${e.name} (dossier)` : e.name}</td>
                    <td>{e.modifiedAt ? formatDateTime(e.modifiedAt) : ''}</td>
                    <td>{e.size === null ? '' : formatSize(e.size)}</td>
                    <td>
                      <div className="connectors-actions">
                        {e.folder && (
                          <Button size="sm" disabled={busy} aria-label={`Ouvrir ${e.name}`} onClick={() => void open(folder.placeId, e.id)}>
                            Ouvrir
                          </Button>
                        )}
                        {!e.folder && !e.exports && (
                          <Button size="sm" disabled={busy} aria-label={`Reprendre ${e.name} sur ce poste`} onClick={() => void fetchFile(folder.placeId, e)}>
                            Reprendre sur ce poste…
                          </Button>
                        )}
                        {(e.exports ?? []).map((f) => (
                          <Button key={f} size="sm" disabled={busy} aria-label={`Reprendre ${e.name} en ${STORAGE_EXPORT_LABELS[f]}`} onClick={() => void fetchFile(folder.placeId, e, f)}>
                            Reprendre en {STORAGE_EXPORT_LABELS[f]}…
                          </Button>
                        ))}
                        {e.exports?.length === 0 && <span className="small muted">Se lit seulement en ligne</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {folder.depositable ? (
            <Deposit key={`${folder.placeId}:${folder.folderId}`} source={source} folder={folder} onDone={() => void open(folder.placeId, folder.folderId)} />
          ) : (
            <p className="small">Le service ne permet pas de déposer un fichier dans ce dossier.</p>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}
