/** Modèles à compléter, et fiche du registre déjà remplie d'après les réglages de cet ordinateur (D-1433). */
import { useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner } from '../../components/ui';

export function RegisterCard({ onModels }: { onModels: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la fiche du registre', defaultPath: 'fiche-du-registre.docx', filters: [{ name: 'Document Word', extensions: ['docx'] }] });
      if (!target) return;
      const r = await call('retention.exportRegister', { targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Fiche enregistrée. Il reste ${plural(r.blanks, 'passage surligné', 'passages surlignés')} à compléter.`);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" aria-labelledby="retention-models-title">
      <h2 id="retention-models-title">Modèles à compléter</h2>
      <p>Fiche du registre, analyse d’impact, information des participants à une réunion : trois textes à relire avec votre délégué à la protection des données.</p>
      <ErrorBanner error={error} />
      <div className="input-row">
        <Button size="sm" onClick={onModels}>
          Ouvrir les modèles RGPD
        </Button>
        <Button size="sm" disabled={busy} title="Fichier Word : durées, services et outils réglés sur cet ordinateur" onClick={() => void save()}>
          Enregistrer la fiche du registre remplie…
        </Button>
      </div>
    </section>
  );
}
