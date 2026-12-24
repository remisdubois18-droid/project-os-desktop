/** Choix du dossier lu dans la boîte (D-588). Le dossier est ouvert en lecture seule avant d'être gardé. */
import { useEffect, useId, useState } from 'react';
import type { MailAccount } from '../../../../core/contracts/api/connectors';
import { call } from '../../../api/client';
import { Button, ErrorBanner, FormField, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

/** Ouvert depuis le menu « … » du compte : les dossiers sont lus à l'ouverture. */
export function FolderChoice({ account, onChanged, onClose }: { account: MailAccount; onChanged: () => void; onClose: () => void }) {
  const uid = useId();
  const current = account.imap!.mailbox;
  const [folders, setFolders] = useState<{ path: string; selectable: boolean }[] | null>(null);
  const [chosen, setChosen] = useState(current);
  const { busy, error, run } = useRunner();
  const id = account.id;
  useEffect(() => void run(async () => setFolders(await call('connectors.mailFolders', { id }))), [run, id]);
  return (
    <div data-mail-folder={current} className="connectors-entry">
      {folders === null && busy && <Spinner />}
      {folders !== null && (
        <FormField label="Dossier lu" htmlFor={`${uid}-f`} hint="Lecture seule : rien n’est marqué lu, déplacé ni supprimé.">
          <select id={`${uid}-f`} value={chosen} onChange={(e) => setChosen(e.target.value)}>
            {!folders.some((f) => f.path === current) && <option value={current}>{current}</option>}
            {folders.map((f) => (
              <option key={f.path} value={f.path} disabled={!f.selectable}>
                {f.path}
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        {folders !== null && (
          <Button
            disabled={busy || chosen === current}
            onClick={() =>
              void run(async () => {
                await call('connectors.mailSetFolder', { id, rev: account.rev, mailbox: chosen });
                onChanged();
              })
            }
          >
            Lire ce dossier
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </div>
  );
}
