/**
 * Documents OneDrive et SharePoint d'un compte Microsoft 365 (D-358 ; US-039) : choisir une bibliothèque (son OneDrive,
 * ou celle d'un site SharePoint trouvé par son nom), parcourir ses dossiers, **déposer** un document d'un projet dans le
 * dossier ouvert (aperçu exact, puis accord ; jamais de remplacement) et **reprendre** un fichier sur ce poste. Aucun
 * jeton ni adresse de téléchargement ne passe par cet écran.
 */
import { useId, useState } from 'react';
import type { M365Account, M365DepositPreview, M365Folder, M365Place } from '../../../../core/contracts/api/connectors';
import { formatSize } from '../../../../core/domain/text';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

const sizeOf = (n: number | null) => (n === null ? '' : formatSize(n));

function Deposit({ account, folder, onDone }: { account: M365Account; folder: M365Folder; onDone: () => void }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [projectId, setProjectId] = useState('');
  const chosen = projectId || projects.data?.[0]?.id || '';
  const documents = useQuery(() => (chosen ? call('documents.list', { projectId: chosen }) : Promise.resolve([])), [chosen]);
  const [documentId, setDocumentId] = useState('');
  const doc = documentId || documents.data?.find((d) => d.currentVersion !== null)?.item.id || '';
  const [preview, setPreview] = useState<M365DepositPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [remoteName, setRemoteName] = useState('');
  const { busy, error, run } = useRunner();
  const named = remoteName.trim();
  const input = { id: account.id, projectId: chosen, documentId: doc, driveId: folder.driveId, folderId: folder.folderId, ...(named ? { remoteName: named } : {}) };
  const reset = () => {
    setPreview(null);
    setConsent(false);
  };
  return (
    <div className="connectors-part" data-m365-deposit>
      <h4>Déposer un document du projet dans ce dossier</h4>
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
          {(documents.data ?? [])
            .filter((d) => d.currentVersion !== null)
            .map((d) => (
              <option key={d.item.id} value={d.item.id}>
                {d.item.ref} — {d.item.title} (version {d.currentVersion})
              </option>
            ))}
        </select>
      </FormField>
      <FormField label="Nom du fichier dans Microsoft 365" htmlFor={`${uid}-name`} hint="Laisser vide : titre du document et extension de la version.">
        <input id={`${uid}-name`} value={remoteName} maxLength={255} onChange={(e) => { setRemoteName(e.target.value); reset(); }} />
      </FormField>
      <div className="connectors-actions">
        <Button disabled={busy || !chosen || !doc} onClick={() => void run(async () => { reset(); setNotice(null); setPreview(await call('connectors.m365DepositPreview', input)); })}>
          Voir ce qui sera déposé
        </Button>
      </div>
      {preview && (
        <div aria-label="Dépôt exact" className="connectors-mail-preview">
          <p className="small">
            « {preview.fileName} » — version {preview.version}
            {preview.latestVersion > preview.version ? ` (une version ${preview.latestVersion} existe)` : ''}, {preview.size} octets, empreinte SHA-256 {preview.sha256} — dans « {preview.folderName} », depuis {preview.from} par {preview.destination}. Aucun fichier existant n’est remplacé.
          </p>
          {preview.nameTaken ? (
            <p role="alert" className="small">
              Un fichier « {preview.fileName} » existe déjà dans ce dossier : il ne sera pas remplacé. Donnez-lui un autre nom ci-dessus ou choisissez un autre dossier.
            </p>
          ) : (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que ce fichier soit déposé dans ce dossier depuis mon compte.
              </label>
              <Button
                variant="primary"
                disabled={busy || !consent}
                onClick={() =>
                  void run(async () => {
                    const done = await call('connectors.m365DepositSend', { ...input, fingerprint: preview.fingerprint, consent: true });
                    reset();
                    setNotice(`« ${done.fileName} » déposé dans « ${preview.folderName} ».${done.traced ? '' : ' Sa trace n’a pas pu être écrite dans l’historique du projet.'}`);
                    onDone();
                  })
                }
              >
                Déposer
              </Button>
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

export function MicrosoftDocuments({ account }: { account: M365Account }) {
  const uid = useId();
  const [search, setSearch] = useState('');
  const [places, setPlaces] = useState<M365Place[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [folder, setFolder] = useState<M365Folder | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const look = (siteSearch?: string) =>
    run(async () => {
      const r = await call('connectors.m365Places', { id: account.id, ...(siteSearch ? { siteSearch } : {}) });
      setPlaces(r.places);
      setProblems(r.problems);
    });
  const open = (driveId: string, folderId?: string) =>
    run(async () => {
      setNotice(null);
      setFolder(await call('connectors.m365Folder', { id: account.id, driveId, ...(folderId ? { folderId } : {}) }));
    });
  const fetchFile = (itemId: string, name: string) =>
    run(async () => {
      if (!folder) return;
      const target = await call('shell.chooseSaveTarget', { title: 'Reprendre le fichier sur ce poste', defaultPath: name });
      if (!target) return;
      const got = await call('connectors.m365Fetch', { id: account.id, driveId: folder.driveId, itemId, targetPath: target.path, ...(target.replaceConfirmed ? { overwrite: true } : {}) });
      setNotice(`« ${got.fileName} » enregistré sur ce poste (${got.filePath}). Pour l’ajouter à un projet : « Documents », « Ajouter », puis « Ajouter un document… ».`);
    });
  return (
    <fieldset className="connectors-fieldset" data-m365-files={account.id}>
      <legend>Documents OneDrive et SharePoint</legend>
      <p className="hint">Seuls les dossiers qui vous sont déjà ouverts sont visibles. Un dépôt ne remplace jamais un fichier existant.</p>
      <div className="connectors-actions">
        <Button disabled={busy} onClick={() => void look()}>
          Mon OneDrive
        </Button>
      </div>
      <div className="connectors-entry">
        <FormField label="Chercher un site SharePoint" htmlFor={`${uid}-site`} hint="Au moins deux lettres du nom du site.">
          <input id={`${uid}-site`} value={search} onChange={(e) => setSearch(e.target.value)} />
        </FormField>
        <Button disabled={busy || search.trim().length < 2} onClick={() => void look(search.trim())}>
          Chercher
        </Button>
      </div>
      {problems.map((p) => (
        <p key={p} role="status" className="small">
          {p}
        </p>
      ))}
      {places && (
        <ul className="connectors-places" aria-label="Bibliothèques" data-m365-places>
          {places.map((p) => (
            <li key={p.driveId}>
              <Button size="sm" disabled={busy} onClick={() => void open(p.driveId)}>
                Ouvrir {p.label}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {folder && (
        <div aria-label="Dossier ouvert" className="connectors-form" data-m365-folder={folder.name ?? 'racine'}>
          <div className="connectors-folder">
            <strong>{folder.name ?? 'Racine de la bibliothèque'}</strong>
            {folder.parentId && (
              <Button size="sm" disabled={busy} onClick={() => void open(folder.driveId, folder.parentId!)}>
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
            <p className="small">Ce dossier est vide.</p>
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
                    <td>{e.folder ? '' : sizeOf(e.size)}</td>
                    <td>
                      {e.folder ? (
                        <Button size="sm" disabled={busy} onClick={() => void open(folder.driveId, e.id)}>
                          Ouvrir
                        </Button>
                      ) : (
                        <Button size="sm" disabled={busy} onClick={() => void fetchFile(e.id, e.name)}>
                          Reprendre sur ce poste…
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Deposit key={`${folder.driveId}:${folder.folderId}`} account={account} folder={folder} onDone={() => void open(folder.driveId, folder.folderId)} />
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
