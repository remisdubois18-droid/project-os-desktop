/**
 * Enregistrement coupé par un arrêt de l'application (D-1258, UC-30) : le son écrit est sauf, encore faut-il le dire. Le bandeau revient à
 * chaque ouverture, sur tout écran, tant que rien n'est décidé ; « Plus tard » le range jusqu'à la suivante, et la réunion le montre alors en tête.
 * Rien n'est gardé ni supprimé sans un geste.
 */
import { useSyncExternalStore } from 'react';
import type { CutCapture } from '../../../core/contracts/api/recordings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDateTime } from '../../components/dates';
import { plural } from '../../components/text';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { useNavigation } from '../../shell/navigation';
import { useLiveCapture } from './live-capture';
import { backToMeeting } from './RecordingBanner';

/** Rangés par « Plus tard » pendant ce lancement. */
let later: ReadonlySet<string> = new Set();
const watchers = new Set<() => void>();
const putOff = (id: string): void => {
  later = new Set([...later, id]);
  for (const w of watchers) w();
};
const watch = (w: () => void): (() => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};
const putOffNow = () => later;
const useLater = () => useSyncExternalStore(watch, putOffNow, putOffNow);

export const lengthText = (seconds: number): string => (seconds < 60 ? plural(Math.max(1, seconds), 'seconde', 'secondes') : plural(Math.round(seconds / 60), 'minute', 'minutes'));

function useCut(): CutCapture[] {
  const live = useLiveCapture();
  const cuts = useQuery(() => call('recordings.cutCaptures'), [], (n) => n.some((x) => x.entityKind.startsWith('recording') || x.entityKind === 'item'));
  // Fin d'enregistrement en cours : l'espace range le son, rien n'est coupé.
  return (cuts.data ?? []).filter((c) => c.id !== live.running?.captureId);
}

export function CutRecording({ cut, here, onLater }: { cut: CutCapture; /** Déjà sur l'écran de cette réunion. */ here: boolean; onLater?: () => void }) {
  const nav = useNavigation();
  const { run, error, busy } = useRunner({ once: true });
  const length = lengthText(cut.seconds);
  return (
    <section className="banner banner-warning" aria-label="Enregistrement coupé" data-cut-recording={cut.id}>
      <p role="status">
        <strong>
          {here ? 'L’enregistrement de cette réunion' : `L’enregistrement de « ${cut.title} »`}, commencé le {formatDateTime(cut.startedAt)}, a été coupé.
        </strong>{' '}
        Le son écrit avant la coupure est sauf : {length}. Gardez-le dans la réunion, ou décidez plus tard.
      </p>
      <div className="recordings-actions">
        <Button size="sm" variant="primary" disabled={busy} onClick={() => void run(() => call('recordings.recoverCapture', { captureId: cut.id, keep: true }), `Son gardé dans la réunion : ${length}.`)}>
          Garder ce son
        </Button>
        {!here && (
          <Button size="sm" onClick={() => backToMeeting(nav, cut)}>
            Voir la réunion
          </Button>
        )}
        {onLater && (
          <Button size="sm" variant="ghost" onClick={onLater}>
            Plus tard
          </Button>
        )}
      </div>
      <ErrorBanner error={error} title="Le son n’a pas été gardé. Il est toujours là." />
    </section>
  );
}

export function CutRecordingsBanner() {
  const put = useLater();
  return useCut()
    .filter((c) => !put.has(c.id))
    .map((c) => <CutRecording key={c.id} cut={c} here={false} onLater={() => putOff(c.id)} />);
}

/** En tête de la réunion, une fois le bandeau général rangé. */
export function CutRecordingHere({ meetingId }: { meetingId: string }) {
  const put = useLater();
  return useCut()
    .filter((c) => c.meetingId === meetingId && put.has(c.id))
    .map((c) => <CutRecording key={c.id} cut={c} here />);
}
