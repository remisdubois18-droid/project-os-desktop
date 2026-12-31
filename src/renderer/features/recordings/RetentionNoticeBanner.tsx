/**
 * Annonce avant l'effacement automatique d'un son ou d'une transcription (D-1441), en tête de tout écran de l'espace. Rien ne part sans elle :
 * elle n'est notée que si la fenêtre est **visible**, puis reste à l'écran jusqu'à ce que la personne la ferme.
 */
import { useContext, useEffect, useState } from 'react';
import type { RetentionNoticeToShow } from '../../../core/contracts/api/recordings';
import { recordingNoticeSentence } from '../../../core/recordings/retention-notice';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';

export function RetentionNoticeBanner() {
  const nav = useContext(NavigationContext);
  const due = useQuery(() => call('recordings.retentionNotice'), [], (n) => n.some((x) => x.entityKind.startsWith('recording'))).data ?? null;
  const [noted, setNoted] = useState<RetentionNoticeToShow | null>(null);
  const [closed, setClosed] = useState<RetentionNoticeToShow | null>(null);

  useEffect(() => {
    if (!due) return;
    const shown = () => {
      if (document.visibilityState !== 'visible') return;
      void call('recordings.retentionNoticeShown')
        .then((n) => n && setNoted(n))
        .catch(() => undefined);
    };
    shown();
    document.addEventListener('visibilitychange', shown);
    return () => document.removeEventListener('visibilitychange', shown);
  }, [due]);

  const notice = noted ?? (due === closed ? null : due);
  if (!notice) return null;
  return (
    <section className="banner banner-info" aria-label="Effacement annoncé" data-recording-retention-notice>
      <p role="status">
        <strong>Effacement annoncé.</strong> {recordingNoticeSentence(notice)}
      </p>
      <div className="recordings-actions">
        <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'recordings' })}>
          Voir les enregistrements
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setNoted(null);
            setClosed(due);
          }}
        >
          Fermer
        </Button>
      </div>
    </section>
  );
}
