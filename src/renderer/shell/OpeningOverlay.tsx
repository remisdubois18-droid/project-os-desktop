/**
 * Ouverture d'un espace qui le met à jour (écart EC-25, réponse A-9) : sauvegarde de sécurité avec progression,
 * annulable tant que l'espace n'est pas modifié. Affichée par-dessus l'écran courant, qui reste en place : l'écran qui a
 * demandé l'ouverture montre ensuite son éventuel message d'échec.
 */
import { useEffect, useRef, useState } from 'react';
import type { WorkspaceOpening } from '../../core/contracts/entities';
import { formatSize } from '../../core/domain/text';
import { call } from '../api/client';
import { focusOrigin, restoreFocus } from '../components/ui';

export function OpeningOverlay({ opening }: { opening: WorkspaceOpening }) {
  const [asked, setAsked] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Comme la fenêtre commune : le déclencheur est noté avant de prendre le focus et le reçoit à la fermeture (annulation,
    // échec) s'il est encore là et atteignable.
    const declencheur = focusOrigin();
    dialog.current?.focus();
    return () => restoreFocus(declencheur);
  }, []);
  const pct = opening.totalBytes > 0 ? Math.min(100, Math.round((opening.doneBytes / opening.totalBytes) * 100)) : null;
  const cancelling = asked || opening.cancelling;
  return (
    <div className="opening-overlay" data-opening>
      <div className="opening-card" role="dialog" aria-modal="true" aria-labelledby="opening-title" aria-describedby="opening-help" tabIndex={-1} ref={dialog}>
        <h2 id="opening-title">Mise à jour de l’Espace de travail</h2>
        <p className="opening-path">{opening.directory}</p>
        <p id="opening-help">
          Cette version de Project OS change la façon dont vos données sont rangées. Une copie de sécurité est d’abord faite, dans le dossier{' '}
          <code>files/backup/auto</code> de l’Espace de travail. Elle s’ouvre seulement sur cet ordinateur, ou avec la clé de secours imprimée.
          Ensuite, l’ancienne version de Project OS ne pourra plus ouvrir cet Espace de travail.
        </p>
        <div className="opening-progress" role="group" aria-label="Ouverture en cours">
          <div className="opening-progress-head">
            <strong aria-live="polite" data-opening-phase>
              {opening.phase}…
            </strong>
            {pct !== null && <span data-opening-percent>{pct} %</span>}
          </div>
          <progress max={100} value={pct ?? undefined} aria-label={opening.phase} />
          <div className="opening-progress-foot">
            <span className="muted small">
              {opening.detail ?? 'Préparation…'}
              {opening.totalBytes > 0 ? ` · ${formatSize(opening.doneBytes)} sur ${formatSize(opening.totalBytes)}` : ''}
            </span>
            {opening.cancellable ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={cancelling}
                onClick={() => {
                  setAsked(true);
                  void call('workspace.cancelOpening');
                }}
              >
                {cancelling ? 'Annulation…' : 'Annuler l’ouverture'}
              </button>
            ) : (
              <span className="muted small">Mise à jour en cours : ne fermez pas l’application.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
