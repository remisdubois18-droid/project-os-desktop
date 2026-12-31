/**
 * Annonce avant l'effacement automatique d'un son ou d'une transcription (D-1441), en tête de tout écran de l'espace. Rien ne part sans elle :
 * elle n'est notée que si la fenêtre est **visible**, puis reste à l'écran jusqu'à ce que la personne la ferme, relue à chaque gel ou réglage.
 */
import { useContext, useEffect, useState } from 'react';
import type { RetentionNoticeToShow } from '../../../core/contracts/api/recordings';
import { recordingNoticeSentence } from '../../../core/recordings/retention-notice';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';

/** Fermée, une annonce ne revient pas ; une nouvelle, ou la même qui n'a pas pu être notée et qui change, si. */
export const stillClosed = (closed: string | null, notice: RetentionNoticeToShow): boolean => closed !== null && (notice.noted || closed === recordingNoticeSentence(notice));

export function RetentionNoticeBanner() {
  const nav = useContext(NavigationContext);
  // Un gel, un dégel ou une date de réunion changent aussi ce qui part.
  const query = useQuery(() => call('recordings.retentionNotice'), [], (n) => n.some((x) => x.entityKind.startsWith('recording') || x.entityKind === 'workspace' || x.entityKind === 'meeting'));
  const notice = query.data ?? null;
  const [closed, setClosed] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { reload } = query;

  useEffect(() => {
    if (!notice || notice.noted) return;
    setClosed((was) => (stillClosed(was, notice) ? was : null));
    const shown = () => {
      if (document.visibilityState !== 'visible') return;
      void call('recordings.retentionNoticeShown')
        .then(() => {
          setFailed(false);
          reload();
        })
        .catch(() => setFailed(true));
    };
    shown();
    document.addEventListener('visibilitychange', shown);
    return () => document.removeEventListener('visibilitychange', shown);
  }, [notice, reload]);

  if (!notice || stillClosed(closed, notice)) return null;
  return (
    <section className="banner banner-info" aria-label="Effacement annoncé" data-recording-retention-notice>
      <p role="status">
        <strong>Effacement annoncé.</strong> {recordingNoticeSentence(notice)}
        {failed && !notice.noted && ' Cette annonce n’a pas pu être notée sur cet ordinateur : rien ne sera effacé tant qu’elle ne l’est pas.'}
      </p>
      <div className="recordings-actions">
        <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'recordings' })}>
          Voir les enregistrements
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setClosed(recordingNoticeSentence(notice))}>
          Fermer
        </Button>
      </div>
    </section>
  );
}
