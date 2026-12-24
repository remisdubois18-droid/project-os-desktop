/** Choix du dossier partagé de l'équipe : fenêtre du système, puis essai du dossier avant d'aller plus loin. */
import { useState } from 'react';
import { call } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { Sign } from '../../components/icons';
import type { Runner } from '../../components/use-runner';
import { placeRefusal } from './team-texts';

const HINTS = {
  create: 'Choisissez un dossier vide, que toute l’équipe peut ouvrir et modifier. Les échanges y sont chiffrés.',
  join: 'C’est le dossier indiqué par la personne qui vous a invité.',
  move: 'Choisissez le dossier à son nouvel emplacement.',
} as const;

export function PlaceField({ purpose, folder, onChange, runner }: { purpose: keyof typeof HINTS; folder: string | null; onChange: (folder: string | null) => void; runner: Runner }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const choose = () =>
    runner.run(async () => {
      const chosen = await call('shell.chooseDirectory', { title: 'Dossier partagé de l’équipe', purpose: 'teamFolder' });
      if (chosen === null) return;
      onChange(null);
      setRefusal(null);
      setChecking(true);
      const check = await call('team.checkPlace', { folderPath: chosen }).finally(() => setChecking(false));
      const reason = placeRefusal(check, purpose);
      if (reason === null) onChange(chosen);
      else setRefusal(`${chosen} : ${reason}`);
    });
  return (
    <div className="form-field">
      <span className="team-field-label">Dossier partagé</span>
      <div className="team-place">
        {folder !== null && (
          <span className="team-path" data-testid="team-place">
            <Sign kind="yes" /> {folder}
          </span>
        )}
        <Button disabled={runner.busy} onClick={() => void choose()}>
          {folder === null ? 'Choisir le dossier…' : 'Changer…'}
        </Button>
      </div>
      <div className="hint" role="status">
        {checking ? 'Vérification du dossier…' : ''}
      </div>
      <div className="hint">{HINTS[purpose]}</div>
      {refusal !== null && <ErrorBanner error={{ message: refusal }} />}
    </div>
  );
}
