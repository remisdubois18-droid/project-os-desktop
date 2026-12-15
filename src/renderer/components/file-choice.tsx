/**
 * Choix d'un fichier par le dialogue du système (audit du 2026-12-11, UX-03, US-046, D-340) : le chemin ne se tape plus
 * au clavier. Le champ montre le fichier choisi en lecture seule (associé à son libellé par `id`, lu par les lecteurs
 * d'écran) ; le bouton ouvre le dialogue. `choose` rend le chemin choisi, ou `null` si la personne a renoncé.
 */
import { useState } from 'react';
import { toApiError, type ApiError } from '../api/client';
import { Button } from './ui';

export function FileChoice({
  id,
  value,
  choose,
  onChosen,
  onError,
  buttonLabel = 'Choisir le fichier…',
  emptyText = 'Aucun fichier choisi',
  disabled = false,
}: {
  id: string;
  value: string;
  choose: () => Promise<string | null>;
  onChosen: (path: string) => void;
  onError?: (error: ApiError) => void;
  buttonLabel?: string;
  emptyText?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="input-row">
      <input id={id} readOnly value={value} placeholder={emptyText} title={value || undefined} />
      <Button
        disabled={disabled || busy}
        onClick={async () => {
          setBusy(true);
          try {
            const chosen = await choose();
            if (chosen) onChosen(chosen);
          } catch (e) {
            onError?.(toApiError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {buttonLabel}
      </Button>
    </div>
  );
}
