/** Paramètres, rubrique « Raccourci d'ajout » (D-748) : changer les touches, ou couper le raccourci. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { QuickAddShortcut } from '../../../../core/contracts/api/shell';
import { DEFAULT_QUICK_KEYS, quickKeysText, readQuickKeys } from '../../../../core/ui/quick-window';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button } from '../../../components/ui';

export function QuickAddPage() {
  const read = useQuery<QuickAddShortcut>(() => call('shell.getQuickAddShortcut'), []);
  const [changed, setChanged] = useState<QuickAddShortcut | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const field = useRef<HTMLButtonElement>(null);
  const now = changed ?? read.data;

  // Le raccourci en place se tait pendant le choix ; il revient quoi qu'il arrive.
  useEffect(() => {
    if (!choosing) return;
    void call('shell.holdQuickAddShortcut', { held: true }).catch(() => undefined);
    return () => void call('shell.holdQuickAddShortcut', { held: false }).catch(() => undefined);
  }, [choosing]);

  const save = async (patch: { enabled?: boolean; keys?: string }, said: (s: QuickAddShortcut) => string) => {
    try {
      const next = await call('shell.setQuickAddShortcut', patch);
      setChanged(next);
      setMessage({ tone: 'ok', text: said(next) });
    } catch (e) {
      setMessage({ tone: 'error', text: toApiError(e).message });
    }
  };
  const press = (e: KeyboardEvent) => {
    if (!choosing) return;
    // Tab et Échap gardent leur rôle : on peut toujours sortir au clavier.
    if (e.key === 'Tab') return setChoosing(false);
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return setChoosing(false);
    if (e.repeat) return;
    const keys = readQuickKeys(e);
    if (keys.kind === 'refused') setMessage({ tone: 'error', text: keys.why });
    if (keys.kind !== 'keys') return;
    setChoosing(false);
    void save({ keys: keys.keys }, (s) => `Votre raccourci est maintenant ${quickKeysText(s.keys)}.`);
  };

  return (
    <div className="page" data-testid="quick-add-page">
      <h1>Raccourci d’ajout</h1>
      <p>Ajoutez une tâche sans quitter le logiciel où vous êtes. Une petite fenêtre s’ouvre, vous écrivez, puis Entrée.</p>
      {now && (
        <fieldset className="form-section">
          <legend>Touches</legend>
          <label className="checkbox">
            <input type="checkbox" checked={now.enabled} onChange={(e) => void save({ enabled: e.target.checked }, (s) => (s.enabled ? 'Le raccourci est actif.' : 'Le raccourci est coupé.'))} />
            Ajouter une tâche par un raccourci, même quand Project OS n’est pas devant
          </label>
          {now.enabled && (
            <div className="quick-keys">
              <button ref={field} type="button" className="btn" data-quick-keys={now.keys} aria-describedby="quick-keys-hint" onClick={() => { setMessage(null); setChoosing(true); }} onBlur={() => setChoosing(false)} onKeyDown={press}>
                {choosing ? 'Appuyez sur vos touches…' : `${quickKeysText(now.keys)} : changer`}
              </button>
              {now.keys !== DEFAULT_QUICK_KEYS && (
                <Button variant="ghost" onClick={() => { void save({ keys: DEFAULT_QUICK_KEYS }, (s) => `Votre raccourci est de nouveau ${quickKeysText(s.keys)}.`); field.current?.focus(); }}>
                  Remettre {quickKeysText(DEFAULT_QUICK_KEYS)}
                </Button>
              )}
              <p id="quick-keys-hint" className="hint muted small">Gardez deux touches parmi Ctrl, Alt et Maj, puis appuyez sur une lettre, un chiffre ou une touche F1 à F12. Échap annule.</p>
            </div>
          )}
          {now.state === 'taken' && (
            <p className="banner banner-warning" data-quick-taken>
              {quickKeysText(now.keys)} est déjà pris par un autre logiciel : le raccourci ne marche pas. Choisissez d’autres touches, ou fermez cet autre logiciel.
            </p>
          )}
          <p role="status" className={message?.tone === 'error' ? 'quick-keys-error' : undefined}>{message?.text ?? ''}</p>
          <p className="hint muted small">Réglage gardé sur ce poste. Project OS doit être ouvert, même caché près de l’horloge. Si l’Espace de travail est verrouillé, son mot de passe est demandé d’abord.</p>
        </fieldset>
      )}
    </div>
  );
}
