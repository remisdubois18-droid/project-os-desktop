/**
 * Ligne d'état du moteur de transcription du poste (C2) : une phrase, la marche à suivre quand il n'est pas installé, et
 * un bloc replié « Détails techniques » (seul endroit où les noms du moteur et les fichiers manquants peuvent apparaître).
 * Modèle absent (D-334, installateur allégé) : boutons « Télécharger le modèle » et « Copier depuis un dossier »,
 * avancement et annulation.
 */
import { useEffect, useRef, useState } from 'react';
import type { LocalModelInstall } from '../../../core/contracts/api/providers';
import { call, toApiError } from '../../api/client';
import { Badge, Button } from '../../components/ui';
import { modelProgressText, type EngineView } from './transcription-model';

/** Événement de la fenêtre émis après l'installation du modèle : chaque lecture de l'état du moteur se relit (D-334). */
const MODEL_INSTALLED = 'project-os:modele-transcription-installe';

/** Relit l'état du moteur quand le modèle vient d'être installé depuis n'importe quel écran de la fenêtre. */
export function useOnModelInstalled(reload: () => void): void {
  useEffect(() => {
    const on = () => reload();
    window.addEventListener(MODEL_INSTALLED, on);
    return () => window.removeEventListener(MODEL_INSTALLED, on);
  }, [reload]);
}

export function EngineStatusView({ view }: { view: EngineView }) {
  return (
    <div className="transcription-engine" data-engine-action={view.action} role="status">
      <p>
        <Badge tone={view.tone}>{view.title}</Badge>
      </p>
      <p className="small">{view.text}</p>
      {view.steps.length > 0 && (
        <ol className="small transcription-steps">
          {view.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
      {view.action === 'install_model' && <ModelInstallActions />}
      {view.technical && (
        <details className="small">
          <summary>Détails techniques</summary>
          <p className="transcription-technical">{view.technical}</p>
        </details>
      )}
    </div>
  );
}

/** Installation du modèle : téléchargement ou copie depuis un dossier, avancement relu chaque demi-seconde, annulation. */
export function ModelInstallActions() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<LocalModelInstall | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  // Installation déjà en cours (écran rouvert pendant le téléchargement) : l'avancement reprend, sans second lancement.
  useEffect(() => {
    call('providers.localModelProgress').then(
      (p) => {
        if (mounted.current && p) {
          setProgress(p);
          setRunning(true);
          watchUntilDone();
        }
      },
      () => undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Suit une installation lancée ailleurs jusqu'à sa fin, puis relit l'état du moteur. */
  const watchUntilDone = () => {
    const t = setInterval(() => {
      call('providers.localModelProgress').then(
        (p) => {
          if (!mounted.current) return clearInterval(t);
          if (p) return setProgress(p);
          clearInterval(t);
          if (mounted.current) setRunning(false);
          window.dispatchEvent(new Event(MODEL_INSTALLED));
        },
        () => clearInterval(t),
      );
    }, 1000);
  };
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      call('providers.localModelProgress').then(
        (p) => mounted.current && setProgress(p),
        () => undefined,
      );
    }, 500);
    return () => clearInterval(t);
  }, [running]);

  const run = async (fn: () => Promise<unknown>) => {
    setMessage(null);
    setRunning(true);
    try {
      await fn();
      if (mounted.current) setMessage('Modèle installé et vérifié sur ce poste.');
      window.dispatchEvent(new Event(MODEL_INSTALLED));
    } catch (e) {
      const err = toApiError(e);
      if (mounted.current) setMessage(err.code === 'CANCELLED' ? 'Installation annulée : rien n’a été gardé.' : err.message);
    } finally {
      if (mounted.current) {
        setRunning(false);
        setProgress(null);
      }
    }
  };
  const download = () => run(() => call('providers.localModelDownload'));
  const fromFolder = async () => {
    const dir = await call('shell.chooseDirectory', { title: 'Dossier qui contient le modèle de transcription' });
    if (dir) await run(() => call('providers.localModelImport', { directory: dir }));
  };

  return (
    <div className="transcription-model-install" data-model-install>
      {!running ? (
        <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="primary" size="sm" onClick={download}>
            Télécharger le modèle
          </Button>
          <Button size="sm" onClick={() => void fromFolder()}>
            Copier depuis un dossier…
          </Button>
        </p>
      ) : (
        <div className="small">
          <progress aria-label="Installation du modèle de transcription" max={progress?.of || 1} value={progress?.done ?? 0} />
          <p>{progress ? modelProgressText(progress) : 'Préparation…'}</p>
          <Button size="sm" onClick={() => void call('providers.localModelCancel')}>
            Annuler
          </Button>
        </div>
      )}
      {message && (
        <p className="small" data-model-install-message>
          {message}
        </p>
      )}
    </div>
  );
}
