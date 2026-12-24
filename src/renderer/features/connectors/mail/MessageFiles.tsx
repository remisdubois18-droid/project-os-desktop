/** Pièces jointes d'un message reçu (D-588) : listées à la demande, chacune reprise comme document du projet sur un geste. */
import { useId, useState } from 'react';
import type { MailFile } from '../../../../core/contracts/api/connectors-canaux';
import { call } from '../../../api/client';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('fr-FR')} Ko`);

export interface DocumentType {
  key: string;
  label: string;
}

export function MessageFiles({ accountId, messageKey, types }: { accountId: string; messageKey: string; types: readonly DocumentType[] }) {
  const uid = useId();
  const [files, setFiles] = useState<MailFile[] | null>(null);
  const [adding, setAdding] = useState<{ part: string; title: string; typeKey: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const load = async () => setFiles(await call('connectors.mailFiles', { id: accountId, key: messageKey }));
  const add = (a: { part: string; title: string; typeKey: string }) =>
    run(async () => {
      const d = await call('connectors.mailFileImport', { id: accountId, key: messageKey, part: a.part, typeKey: a.typeKey, title: a.title.trim() });
      setAdding(null);
      setNotice(`Document ${d.ref} ajouté au projet.`);
      await load();
    });
  return (
    <div data-mail-files>
      {files === null ? (
        <Button size="sm" disabled={busy} onClick={() => void run(load)}>
          Pièces jointes
        </Button>
      ) : files.length === 0 ? (
        <p className="muted small">Aucune pièce jointe.</p>
      ) : (
        <ul className="connectors-lines small" aria-label="Pièces jointes du message">
          {files.map((f) => (
            <li key={f.part} data-mail-file={f.fileName}>
              {f.fileName} ({size(f.size)}){' '}
              {f.refusal ? (
                <span className="muted">— {f.refusal}</span>
              ) : f.documentId ? (
                <span className="muted">— déjà dans les documents</span>
              ) : (
                adding?.part !== f.part && (
                  <Button size="sm" disabled={busy || types.length === 0} onClick={() => setAdding({ part: f.part, title: f.fileName.replace(/\.[^.]+$/, ''), typeKey: types[0]?.key ?? '' })}>
                    Ajouter aux documents…
                  </Button>
                )
              )}
              {adding?.part === f.part && (
                <div className="connectors-form">
                  <FormField label="Titre du document" htmlFor={`${uid}-t`}>
                    <input id={`${uid}-t`} value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} />
                  </FormField>
                  {types.length > 1 && (
                    <FormField label="Type de document" htmlFor={`${uid}-k`}>
                      <select id={`${uid}-k`} value={adding.typeKey} onChange={(e) => setAdding({ ...adding, typeKey: e.target.value })}>
                        {types.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  )}
                  <p className="muted">N’ajoutez que le fichier d’un expéditeur que vous connaissez.</p>
                  <div className="connectors-actions">
                    <Button size="sm" disabled={busy || !adding.title.trim()} onClick={() => void add(adding)}>
                      Ajouter le document
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAdding(null)}>
                      Annuler
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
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
