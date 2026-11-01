/**
 * Geste 2 (F2) : « Ouvrir un projet du dossier partagé ». La liste des fichiers (le plus récent d'abord, chacun avec son état dit par des
 * mots, jamais par la couleur seule), un bouton par fichier ouvrable, « Actualiser », puis le détail (`FileDetailPanel`). Le focus ne se
 * perd jamais : détail → titre du détail ; retour → entrée qui l'avait ouvert, ou le titre de la rubrique si elle a disparu.
 */
import { useEffect, useRef, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileList } from '../../../core/contracts/api/projectfile';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ApiError } from '../../api/client';
import { FileDetailPanel } from './FileDetailPanel';
import { FOCUS_IDS, HEADER_HINT, REFRESH_HINT, entryDetail, entryExplanation, entryOpenable, entryTitle, entryWord, focusTarget, listView, viewButtonName } from './sharing-messages';
import { entrySignatureWord } from './signature-messages';
import { focusId } from './use-sharing';

export function OpenProjectPanel({
  list,
  loading,
  error,
  name,
  confirmName,
  reload,
  onCreated,
  onRecognized,
}: {
  list: ProjectFileList | null | undefined;
  loading: boolean;
  error: ApiError | null;
  name: NameStatus | undefined;
  confirmName: () => Promise<boolean>;
  reload: () => void;
  onCreated: () => void;
  onRecognized: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null); // nom du fichier ouvert : une clé stable de la liste
  const wasRefreshing = useRef(false);
  const entry = open === null ? undefined : list?.entries.find((e) => e.fileName === open);

  // L'entrée ouverte a disparu de la liste (actualisation) : retour à la liste, focus au titre de la rubrique.
  useEffect(() => {
    if (open !== null && list && !entry) {
      setOpen(null);
      focusId(focusTarget({ kind: 'entry-gone' }));
    }
  }, [open, list, entry]);

  // Après « Actualiser » : le focus reste sur le bouton.
  useEffect(() => {
    if (wasRefreshing.current && !loading) {
      wasRefreshing.current = false;
      focusId(focusTarget({ kind: 'refreshed' }));
    }
  }, [loading]);

  const back = (fileName: string) => {
    setOpen(null);
    focusId(focusTarget({ kind: 'back-to-list', entry: fileName, entryStillListed: !!list?.entries.some((e) => e.fileName === fileName) }));
  };

  if (entry)
    return <FileDetailPanel key={entry.path} entry={entry} name={name} confirmName={confirmName} onBack={() => back(entry.fileName)} onCreated={onCreated} onRecognized={onRecognized} />;

  const view = list ? listView(list) : null;
  return (
    <section aria-labelledby="sharing-open-title" className="sharing-block">
      <h2 id="sharing-open-title">Ouvrir un projet du dossier partagé</h2>
      <ErrorBanner error={error} />
      {view?.kind === 'none' && <p>{view.text}</p>}
      {view?.kind === 'unreachable' && (
        <p className="banner banner-error" role="alert">
          {view.text}
        </p>
      )}
      {view?.kind === 'empty' && <p>{view.text}</p>}
      {view?.notes.map((n, i) => (
        <p key={i} className="muted">
          {n}
        </p>
      ))}
      {list && list.entries.length > 0 && (
        <>
          <ul className="sharing-entries" aria-label="Fichiers de projet du dossier partagé">
            {list.entries.map((e) => {
              const word = entryWord(e);
              const why = entryExplanation(e);
              return (
                <li key={e.fileName} className="sharing-entry">
                  <div className="sharing-entry-title">
                    <strong>{entryTitle(e)}</strong> {word && <Badge tone={word === 'Déjà sur ce poste' ? undefined : 'warning'}>{word}</Badge>}
                  </div>
                  <div className="muted">{entryDetail(e)}</div>
                  {entrySignatureWord(e) && <div className="muted sharing-signature-word">{entrySignatureWord(e)}</div>}
                  {why && <div className="muted">{why}</div>}
                  {entryOpenable(e) && (
                    <Button id={FOCUS_IDS.entry(e.fileName)} size="sm" aria-label={viewButtonName(e)} onClick={() => setOpen(e.fileName)}>
                      Voir ce que contient ce fichier
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="muted">{HEADER_HINT}</p>
        </>
      )}
      <p>
        <Button
          id={FOCUS_IDS.refresh}
          onClick={() => {
            wasRefreshing.current = true;
            reload();
          }}
          disabled={loading}
        >
          Actualiser
        </Button>
      </p>
      {loading && <Spinner label="Lecture du dossier partagé…" />}
      <p className="muted">{REFRESH_HINT}</p>
    </section>
  );
}
