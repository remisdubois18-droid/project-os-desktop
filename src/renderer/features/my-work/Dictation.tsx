/**
 * « Dicter » dans l'ajout rapide (D-1104) : une phrase dite, lue par le moteur de ce poste, puis placée dans le champ pour être relue. Rien n'est
 * ajouté sans Entrée, rien n'est enregistré, rien ne part.
 */
import { useEffect, useRef, useState } from 'react';
import { DICTATION_MAX_MS } from '../../../core/providers/localStt';
import { call, toApiError } from '../../api/client';
import { microphoneRefusal } from '../../components/microphone-refusal';
import { recordShortly, type ShortRecording } from '../../components/short-recording';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';

type Phase = 'idle' | 'starting' | 'listening' | 'reading';

/** Un peu avant l'échéance de la garde du micro, pour que l'arrêt vienne toujours d'ici. */
const LISTEN_MS = DICTATION_MAX_MS - 1000;

const SAID: Record<Phase, string> = {
  idle: '',
  starting: '',
  listening: 'Micro ouvert, parlez. Rien n’est enregistré.',
  reading: 'Lecture de la phrase sur cet ordinateur…',
};

export function Dictation({ onText }: { onText: (text: string) => void }) {
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>('idle');
  const live = useRef<{ id: string; sound: ShortRecording | null; timer?: number } | null>(null);
  const gone = useRef(false);
  const failed = (lines: string[]) => {
    if (!gone.current) setPhase('idle');
    toast.error('Rien n’a été dicté', lines);
  };
  const close = (id: string) => void call('recordings.dictation', { action: 'stop', dictationId: id }).catch(() => undefined);

  const leave = () => {
    const l = live.current;
    live.current = null;
    if (!l) return;
    window.clearTimeout(l.timer);
    l.sound?.drop();
    close(l.id);
  };
  // Écran quitté ou page rechargée pendant la dictée : le micro est rendu et le son oublié.
  useEffect(() => {
    gone.current = false;
    window.addEventListener('pagehide', leave);
    return () => {
      gone.current = true;
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  const finish = async () => {
    const l = live.current;
    if (!l?.sound) return;
    live.current = null;
    window.clearTimeout(l.timer);
    setPhase('reading');
    try {
      const wav = await l.sound.finish();
      close(l.id);
      const { text } = await call('providers.dictate', { wav });
      if (gone.current) return;
      setPhase('idle');
      if (text) onText(text);
      else toast.info('Aucune parole n’a été entendue. Rapprochez-vous du micro et recommencez.');
    } catch (e) {
      close(l.id);
      failed([toApiError(e).message]);
    }
  };

  const start = async () => {
    setPhase('starting');
    let id: string;
    try {
      const engine = await call('providers.localEngine');
      if (engine.state === 'model_missing') return failed(['La dictée se lit sur cet ordinateur avec le modèle de transcription, qui n’y est pas encore. Installez-le depuis « Transcription », dans une réunion.']);
      if (engine.state === 'not_installed') return failed(['Le moteur de transcription n’est pas installé sur cet ordinateur.']);
      id = (await call('recordings.dictation', { action: 'start' })).dictationId;
    } catch (e) {
      return failed([toApiError(e).message]);
    }
    if (gone.current) return close(id);
    const mine: NonNullable<typeof live.current> = { id, sound: null };
    live.current = mine;
    try {
      const sound = await recordShortly();
      // Écran quitté pendant la demande du micro : il est rendu aussitôt.
      if (live.current !== mine) return sound.drop();
      mine.sound = sound;
      mine.timer = window.setTimeout(() => void finish(), LISTEN_MS);
      setPhase('listening');
    } catch (e) {
      if (live.current === mine) live.current = null;
      close(id);
      failed([microphoneRefusal(e)]);
    }
  };

  const listening = phase === 'listening';
  return (
    <>
      <Button size="sm" variant={listening ? 'secondary' : 'ghost'} data-dictation={phase} disabled={phase === 'starting' || phase === 'reading'} title={listening ? undefined : 'Dire la tâche au lieu de l’écrire. Le son est lu sur cet ordinateur et n’est pas gardé.'} onClick={() => void (listening ? finish() : start())}>
        {listening ? 'Terminer la dictée' : phase === 'reading' ? 'Lecture…' : 'Dicter'}
      </Button>
      <span className="quick-add-dictation small muted" role="status">
        {SAID[phase]}
      </span>
    </>
  );
}
