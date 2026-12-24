/** Section « Dossiers Nextcloud et WebDAV » de la page « Connecteurs » (D-587) : dossiers de ce poste et leurs documents. */
import { useId, useState } from 'react';
import type { ConnectorRemoteTest } from '../../../../core/contracts/api/connectors';
import type { StorageAccount } from '../../../../core/contracts/api/connectors-google';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { exceptProjectContent } from '../../../api/refresh';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AccountHead, TestResult } from '../AccountSection';
import { StorageDocuments } from './StorageDocuments';

const SECRET_LABELS: Record<StorageAccount['secret'], string> = { ok: 'Prêt', absent: 'Mot de passe à saisir', reenter: 'Mot de passe à ressaisir', locked: 'Coffre verrouillé' };

function NewFolder({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const { busy, error, run } = useRunner();
  const submit = () =>
    run(async () => {
      await call('connectors.storageCreate', { label: label.trim(), url: url.trim(), username: username.trim(), appPassword });
      onDone();
    });
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`}>Nouveau dossier Nextcloud ou WebDAV</h3>
      <FormField label="Nom du dossier" htmlFor={`${uid}-label`} required>
        <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      <FormField label="Adresse du dossier" htmlFor={`${uid}-url`} required hint="Nextcloud la donne dans Fichiers, puis Paramètres. Vous pouvez y ajouter le nom d’un sous-dossier.">
        <input id={`${uid}-url`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://nuage.exemple.org/remote.php/dav/files/camille/Projets" />
      </FormField>
      <FormField label="Identifiant" htmlFor={`${uid}-user`} required>
        <input id={`${uid}-user`} value={username} autoComplete="off" onChange={(e) => setUsername(e.target.value)} />
      </FormField>
      <FormField label="Mot de passe d’application" htmlFor={`${uid}-password`} required hint="À créer dans Nextcloud, page Sécurité. Il reste dans le coffre de ce poste.">
        <input id={`${uid}-password`} type="password" value={appPassword} autoComplete="off" onChange={(e) => setAppPassword(e.target.value)} />
      </FormField>
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || !url.trim() || !username.trim() || !appPassword.trim()} onClick={() => void submit()}>
          Relier le dossier
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

function FolderCard({ account, onChange }: { account: StorageAccount; onChange: () => void }) {
  const uid = useId();
  const [password, setPassword] = useState('');
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const { busy, error, run } = useRunner();
  const [removing, setRemoving] = useState(false);
  const toEnter = account.secret === 'absent' || account.secret === 'reenter' || test?.ok === false;
  return (
    <li className="connectors-account" data-storage-account={account.label}>
      <AccountHead
        name={account.label}
        state={<Badge tone={account.secret === 'ok' ? 'success' : 'warning'}>{SECRET_LABELS[account.secret]}</Badge>}
        busy={busy}
        rare={[{ label: 'Retirer le dossier…', onSelect: () => setRemoving(true) }]}
      >
        {account.mine && account.secret === 'ok' && (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.storageTest', { id: account.id })))}>
            Tester
          </Button>
        )}
      </AccountHead>
      <p className="small">
        {account.url}, identifiant {account.username}
      </p>
      {account.secret === 'locked' && <p role="status">Déverrouillez le coffre de ce poste pour utiliser ce dossier.</p>}
      {!account.mine && <p role="status">Ce dossier a été relié sous un autre profil ({account.createdBy}). Reliez-le sous votre profil.</p>}
      {account.mine && toEnter && (
        <div className="connectors-entry">
          <FormField label="Mot de passe d’application" htmlFor={`${uid}-password`}>
            <input id={`${uid}-password`} type="password" value={password} autoComplete="off" onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          <Button disabled={busy || !password.trim()} onClick={() => void run(async () => { await call('connectors.storageSetSecret', { id: account.id, appPassword: password }); setPassword(''); setTest(null); onChange(); })}>
            Enregistrer le mot de passe
          </Button>
        </div>
      )}
      {removing && (
        <Modal
          title={`Retirer le dossier « ${account.label} »`}
          onClose={() => setRemoving(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(false)}>
                Annuler
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void run(async () => { await call('connectors.storageArchive', { id: account.id, rev: account.rev }); setRemoving(false); onChange(); })}>
                Retirer
              </Button>
            </>
          }
        >
          <p>Le mot de passe est effacé de ce poste. Les fichiers restent sur le serveur.</p>
          <p>Pour vous en servir de nouveau, il faudra ressaisir l’adresse et le mot de passe.</p>
          <ErrorBanner error={error} />
        </Modal>
      )}
      <p className="small muted">Retirer efface le mot de passe de ce poste. Les fichiers restent sur le serveur.</p>
      {test && <TestResult test={test} />}
      <ErrorBanner error={error} />
      {account.mine && account.secret === 'ok' && <StorageDocuments source={{ kind: 'webdav', id: account.id }} title="Documents du dossier" hint="Un dépôt ne remplace jamais un fichier existant." />}
    </li>
  );
}

export function StoragePanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const accounts = useQuery(() => call('connectors.storageAccounts'), [], exceptProjectContent);
  if (!creating && !accounts.error && (accounts.data ?? []).length === 0) return null;
  return (
    <section className="connectors-region" aria-label="Dossiers Nextcloud et WebDAV" data-storage-panel>
      <h2>Dossiers Nextcloud et WebDAV</h2>
      <p className="hint">Déposez un document après un aperçu et votre accord, ou reprenez un fichier sur ce poste.</p>
      <ErrorBanner error={accounts.error} />
      {creating && <NewFolder onDone={() => { onCreatingChange(false); accounts.reload(); }} onCancel={() => onCreatingChange(false)} />}
      <ul className="connectors-accounts">
        {(accounts.data ?? []).map((a) => (
          <FolderCard key={a.id} account={a} onChange={accounts.reload} />
        ))}
      </ul>
    </section>
  );
}
