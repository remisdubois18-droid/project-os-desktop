/**
 * Console de séance (UC-30) : le point courant et le suivant, un minuteur et Précédent / Suivant, dans l'étape
 * « Tenue » de la même fenêtre. Le point courant et le minuteur sont un état local de l'écran : aucune donnée
 * n'est enregistrée par la console. Les notes du point et les accès « Saisir un objet… » / « Proposer… » sont ceux
 * du point courant, fournis par l'appelant. « Projeter » ouvre l'écran public (SCR-E4) : la console n'envoie au
 * processus principal que le titre du point, l'état du minuteur et l'écran noir — jamais de notes ni de point suivant.
 * Diapositives (SCR-E5c) : le volet `SlidesPane` rend la diapositive courante ; son image (jetable) s'ajoute à l'état
 * relayé, les notes de l'orateur restent dans la console.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AgendaPoint } from '../../../core/contracts/api/meetings';
import { Button } from '../../components/ui';
import type { AppEventName } from '../../../core/contracts/bridge';
import { SlidesPane } from './SlidesPane';

/** Durée écoulée en « mm:ss » (« h:mm:ss » au-delà d'une heure). */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h > 0 ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Index du point courant : celui de l'identifiant retenu, sinon le premier (point retiré ou jamais choisi). */
export function currentIndex(points: AgendaPoint[], currentId: string | null): number {
  const i = currentId ? points.findIndex((p) => p.id === currentId) : -1;
  return i >= 0 ? i : 0;
}

export function SessionConsole({ points, meetingId, children }: { points: AgendaPoint[]; meetingId?: string; children: (point: AgendaPoint, index: number, current: boolean) => ReactNode }) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  // Écran public : le principal est l'unique relais ; la fenêtre publique calcule son chronomètre depuis l'ancre.
  const [anchor, setAnchor] = useState({ base: 0, at: Date.now() });
  const [projecting, setProjecting] = useState(false);
  const [noir, setNoir] = useState(false);
  const projectingRef = useRef(false);
  projectingRef.current = projecting;
  const title = points[currentIndex(points, currentId)]?.title ?? '';
  const [slide, setSlide] = useState<string | null>(null);
  const publicState = { titre: title, minuteur: { enMarche: running, secondesDeBase: anchor.base, horodatage: anchor.at }, noir, ...(slide ? { diapo: slide } : {}) };
  const callPublic = (method: string, params?: unknown) => {
    window.projectOs?.invoke(method, params).catch(() => undefined);
  };
  useEffect(() => {
    const off = window.projectOs?.on('publicScreen.state' as AppEventName, ((p: { ouvert: boolean; noir: boolean }) => {
      setProjecting(p.ouvert);
      setNoir(p.noir);
    }) as never);
    return () => {
      off?.();
      // Quitter l'étape « Tenue » ou changer de réunion ferme l'écran public.
      if (projectingRef.current) callPublic('publicScreen.close');
    };
  }, []);
  useEffect(() => {
    if (projecting) callPublic('publicScreen.update', publicState);
  }, [projecting, title, running, anchor, noir, slide]);

  if (points.length === 0) {
    return (
      <div className="meetings-console" data-console>
        <p className="muted">L’ordre du jour est vide : ajoutez des points dans l’étape « Préparation ».</p>
        {meetingId && (
          <>
            <div className="meetings-console-public" role="group" aria-label="Écran public">
              {projecting ? (
                <Button size="sm" variant="ghost" data-public-stop onClick={() => callPublic('publicScreen.close')}>
                  Arrêter la projection
                </Button>
              ) : (
                <Button size="sm" data-public-start onClick={() => callPublic('publicScreen.open', publicState)}>
                  Projeter
                </Button>
              )}
            </div>
            <SlidesPane meetingId={meetingId} onSlide={setSlide} />
          </>
        )}
      </div>
    );
  }
  const index = currentIndex(points, currentId);
  const point = points[index]!;
  const next = points[index + 1];
  const go = (to: number) => {
    setCurrentId(points[to]!.id);
    setSeconds(0);
    setAnchor({ base: 0, at: Date.now() });
  };
  return (
    <div className="meetings-console" data-console>
      <div className="meetings-console-bar">
        <div>
          <div className="small muted">
            Point {index + 1} sur {points.length}
          </div>
          <div className="meetings-console-current" data-console-current>
            {point.title}
          </div>
          <div className="small muted" data-console-next>
            {next ? `Suivant : ${next.title}` : 'Dernier point de l’ordre du jour'}
          </div>
        </div>
        <div className="meetings-console-timer" role="group" aria-label="Minuteur du point">
          <output className="meetings-console-time" aria-live="off">
            {formatElapsed(seconds)}
          </output>
          <Button size="sm" onClick={() => { setAnchor({ base: seconds, at: Date.now() }); setRunning(!running); }} aria-pressed={running}>
            {running ? 'Pause' : seconds > 0 ? 'Reprendre' : 'Démarrer'}
          </Button>
          <Button size="sm" variant="ghost" disabled={seconds === 0} onClick={() => { setRunning(false); setSeconds(0); setAnchor({ base: 0, at: Date.now() }); }}>
            Remettre à zéro
          </Button>
        </div>
        <div className="meetings-console-public" role="group" aria-label="Écran public">
          {projecting ? (
            <>
              <Button size="sm" aria-pressed={noir} data-public-black onClick={() => setNoir(!noir)}>
                Écran noir
              </Button>
              <Button size="sm" variant="ghost" data-public-stop onClick={() => callPublic('publicScreen.close')}>
                Arrêter la projection
              </Button>
            </>
          ) : (
            <Button size="sm" data-public-start onClick={() => callPublic('publicScreen.open', publicState)}>
              Projeter
            </Button>
          )}
        </div>
        <div className="meetings-console-nav">
          <Button size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
            Précédent
          </Button>
          <Button size="sm" variant="primary" disabled={!next} onClick={() => go(index + 1)}>
            Suivant
          </Button>
        </div>
      </div>
      <SlidesPane meetingId={point.meetingId} onSlide={setSlide} />
      {/* Tous les points restent montés (seul le courant est visible) : changer de point ne perd aucune saisie non enregistrée. */}
      <ol className="meetings-points">{points.map((p, i) => children(p, i, i === index))}</ol>
    </div>
  );
}
