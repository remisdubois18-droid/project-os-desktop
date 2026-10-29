/**
 * Détail d'un fichier du dossier partagé (F2) : l'aperçu (`projectfile.inspect`) puis « Créer le projet sur ce poste » (`projectfile.apply`
 * avec le code de contrôle de l'aperçu). Un état du **même** composant que la liste, réinitialisé par la clé du fichier (`key={path}` chez
 * l'appelant) : aucun état d'un fichier précédent ne survit. Le chemin vient toujours de la liste (`entry.path`), l'écran n'en construit aucun.
 */
import { useEffect, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileApplied, ProjectFileInspection, ProjectFileListEntry } from '../../../core/contracts/api/projectfile';
import { call, toApiError } from '../../api/client';
import { Button, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { FOCUS_IDS, NO_UPDATE, createResultView, entryTitle, focusTarget, previewView, refusalMessage } from './sharing-messages';
import { focusId } from './use-sharing';

export function FileDetailPanel({ entry, name, confirmName, onBack, onCreated }: { entry: ProjectFileListEntry; name: NameStatus | undefined; confirmName: () => Promise<boolean>; onBack: () => void; onCreated: () => void }) {
  const nav = useNavigation();
  const [insp, setInsp] = useState<ProjectFileInspection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ProjectFileApplied | null>(null);

  useEffect(() => {
    let active = true;
    setInsp(null);
    setLoadError(null);
    call('projectfile.inspect', { filePath: entry.path }).then(
      (r) => {
        if (!active) return;
        setInsp(r);
        focusId(focusTarget({ kind: 'detail-opened' }));
      },
      (e) => {
        if (!active) return;
        setLoadError(refusalMessage(toApiError(e)));
        focusId(focusTarget({ kind: 'detail-failed' }));
      },
    );
    return () => {
      active = false;
    };
  }, [entry.path]);

  const create = async () => {
    if (!insp || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Premier geste de partage : le nom est confirmé d'abord ; annulé, rien n'est créé.
      if (name && !name.confirmed && !(await confirmName())) return;
      const applied = await call('projectfile.apply', { filePath: entry.path, expected: { bodySha256: insp.bodySha256 } });
      setCreated(applied);
      onCreated();
      focusId(focusTarget({ kind: 'create-done' }));
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
    } finally {
      setBusy(false);
    }
  };

  const preview = insp ? previewView(insp, name ?? null) : null;
  const result = created ? createResultView(created) : null;
  return (
    <section aria-labelledby={FOCUS_IDS.detailTitle} className="sharing-block sharing-detail">
      <h2 id={FOCUS_IDS.detailTitle} tabIndex={-1}>
        {preview?.title ?? entryTitle(entry)}
      </h2>
      {!insp && !loadError && <Spinner label="Lecture du fichier…" />}
      {loadError && (
        <div className="banner banner-error" role="alert">
          {loadError}
        </div>
      )}
      {preview && (
        <>
          <ul className="sharing-meta">
            {preview.meta.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          {preview.documents.length > 0 && (
            <div>
              <h3>Documents</h3>
              <ul>
                {preview.documents.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.attachments.length > 0 && (
            <div>
              <h3>Pièces jointes</h3>
              <ul>
                {preview.attachments.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.notCarried.length > 0 && (
            <div>
              <h3>Ce qui n’est pas repris</h3>
              <ul>
                {preview.notCarried.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.warnings.length > 0 && (
            <div className="banner banner-warning">
              <ul>
                {preview.warnings.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="banner banner-warning" role="note">
            <ul>
              {preview.identity.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
          {preview.blockers.length > 0 && (
            <div className="banner banner-error" role="alert">
              <ul>
                {preview.blockers.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
              {insp?.blockers.some((b) => b.reason === 'already_present') && <p>{NO_UPDATE}</p>}
            </div>
          )}
        </>
      )}
      {error && (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      )}
      <div role="status" aria-live="polite">
        {result && (
          <div id={FOCUS_IDS.createResult} tabIndex={-1} className="sharing-result">
            <p>{result.headline}</p>
            <ul>
              {result.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="sharing-actions">
        {created ? (
          <Button variant="primary" onClick={() => nav.navigate({ kind: 'project', projectId: created.projectId })}>
            Ouvrir le projet
          </Button>
        ) : (
          <Button variant="primary" onClick={() => void create()} disabled={busy || !preview?.canCreate} aria-busy={busy}>
            Créer le projet sur ce poste
          </Button>
        )}{' '}
        <Button onClick={onBack}>Retour à la liste</Button>
      </p>
    </section>
  );
}
