/** Choix du dossier lu dans la boîte (D-588). Le dossier est ouvert en lecture seule avant d'être gardé. */
import { useId, useState } from 'react';
import type { MailAccount } from '../../../../core/contracts/api/connectors';
import { call } from '../../../api/client';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

export function FolderChoice({ account, onChanged }: { account: MailAccount; onChanged: () => void }) {
  const uid = useId();
  const current = account.imap!.mailbox;
  const [folders, setFolders] = useState<{ path: string; selectable: boolean }[] | null>(null);
  const [chosen, setChosen] = useState(current);
  const { busy, error, run } = useRunner();
  return (
    <div data-mail-folder={current}>
      {folders === null ? (
        <Button size="sm" disabled={busy} onClick={() => void run(async () => setFolders(await call('connectors.mailFolders', { id: account.id })))}>
          Changer de dossier…
        </Button>
      ) : (
        <div className="providers-row">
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
          <Button
            disabled={busy || chosen === current}
            onClick={() =>
              void run(async () => {
                await call('connectors.mailSetFolder', { id: account.id, rev: account.rev, mailbox: chosen });
                onChanged();
              })
            }
          >
            Lire ce dossier
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setFolders(null)}>
            Annuler
          </Button>
        </div>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}
