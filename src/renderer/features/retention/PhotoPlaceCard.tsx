/** Lieu de la prise de vue des photos jointes (D-1430) : retiré par défaut ; ce réglage de l'ordinateur le garde. */
import { useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ErrorBanner } from '../../components/ui';

export function PhotoPlaceCard() {
  const setting = useQuery(() => call('cardfile.photoPlace'), []);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (keep: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await call('cardfile.setPhotoPlace', { keep });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setting.reload();
      setBusy(false);
    }
  };
  return (
    <section className="card" aria-labelledby="retention-photos-title">
      <h2 id="retention-photos-title">Photos jointes</h2>
      <p>Un téléphone écrit dans chaque photo l’endroit où elle a été prise. Project OS le retire de la copie qu’il joint ; votre fichier d’origine n’est pas touché.</p>
      {setting.data && (
        <label className="checkbox">
          <input type="checkbox" checked={setting.data.keep} disabled={busy} onChange={(e) => void save(e.target.checked)} />
          Garder le lieu de la prise de vue (sur cet ordinateur)
        </label>
      )}
      <ErrorBanner error={error ?? setting.error} />
    </section>
  );
}
