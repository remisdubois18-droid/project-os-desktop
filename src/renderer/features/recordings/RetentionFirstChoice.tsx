/**
 * Mise en route de la conservation des enregistrements (D-421, SEC-N15 ; D-1251, choix du propriétaire du 30/12/2026 : 6 mois à
 * partir du compte rendu). Montré tant qu'aucune règle n'a été choisie pour l'espace : 6 mois après le compte rendu
 * présélectionnés, une autre durée ou « sans limite » au choix ; rien n'est réglé ni effacé avant « Valider ».
 * Le choix ne bloque pas l'enregistrement : sans validation, rien n'est supprimé (comportement d'avant).
 */
import { useId, useState } from 'react';
import type { RecordingSettings, RetentionSetup } from '../../../core/contracts/api/recordings';
import { RETENTION_DEFAULT_DAYS, RETENTION_DEFAULT_JUSTIFICATION, RETENTION_DEFAULT_LABEL, RETENTION_LABELS, RETENTION_WITHOUT_MINUTES, retentionChoicePending, retentionSpan } from '../../../core/recordings/retention';
import { RECORDING_NOTICE_DAYS } from '../../../core/recordings/retention-notice';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField } from '../../components/ui';

type Choice = 'default' | 'other' | 'none';

/** Phrase rendue après la validation (pure, essayée à part). */
export function setupDoneSentence(r: Pick<RetentionSetup, 'autoEnabled' | 'overdue'>, days: number | null): string {
  if (days === null) return 'Choix enregistré : sans limite de durée, rien n’est effacé. Vous pouvez le changer dans Portefeuille, Réunions, affichage « Enregistrements ».';
  const base = `Choix enregistré : ${retentionSpan(days, 'minutes')}, pour le son et pour les transcriptions.`;
  const auto = r.autoEnabled.length > 0 ? ` Ce qui dépasse cette durée sera effacé à l’ouverture de l’Espace de travail, après une annonce à l’écran au moins ${RECORDING_NOTICE_DAYS} jours avant ; chaque enregistrement dit sa date.` : ' L’effacement se fera quand vous appliquerez la règle (Portefeuille, Réunions, affichage « Enregistrements ») ; chaque enregistrement dit sa date.';
  const late = r.overdue.length > 0
    ? ` ${r.overdue.map((o) => `${RETENTION_LABELS[o.kind]} : ${plural(o.count, 'élément dépasse', 'éléments dépassent')} déjà cette durée`).join(' ; ')} — rien n’a été effacé ; revoyez l’aperçu dans Portefeuille, Réunions, affichage « Enregistrements », avant d’activer l’effacement automatique.`
    : '';
  return base + auto + late;
}

/** `main` : ce choix est le geste principal de l'écran (rubrique) ; dans une réunion, c'est démarrer l'enregistrement. */
export function RetentionFirstChoiceView({ onSaved, main = true }: { onSaved: (message: string) => void; main?: boolean }) {
  const uid = useId();
  const [choice, setChoice] = useState<Choice>('default');
  const [other, setOther] = useState('');
  const [just, setJust] = useState<string | null>(null);
  // Effacement automatique : proposé, jamais coché d'avance (R-31 : jamais activé par défaut ; question au propriétaire, D-421).
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const justification = just ?? (choice === 'default' ? RETENTION_DEFAULT_JUSTIFICATION : '');
  const days = choice === 'default' ? RETENTION_DEFAULT_DAYS : choice === 'none' ? null : other.trim() ? Number(other) : NaN;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (Number.isNaN(days as number)) throw new Error('Indiquez la durée en jours (un nombre entier de 1 à 36 500).');
      const r = await call('recordings.setupRetention', { days, auto: days !== null && auto, ...(days !== null && justification.trim() ? { justification: justification.trim() } : {}) });
      onSaved(setupDoneSentence(r, days));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="recordings-box" data-retention-first>
      <legend>Combien de temps garder les enregistrements ?</legend>
      <MoreHelp lead="Rien n’est réglé ni effacé tant que vous n’avez pas validé.">
        <p>
          Le son et le texte des réunions sont des données personnelles : mieux vaut ne pas les garder plus longtemps qu’utile. Une fois le compte rendu publié, ils
          servent surtout à le vérifier. Choisissez ce qui convient à votre usage.
        </p>
        <p>
          La durée vaut pour le son et pour les transcriptions ; vous pourrez la changer, ou les régler séparément, dans Portefeuille, Réunions, affichage « Enregistrements ». Les sauvegardes
          déjà faites ne sont pas modifiées.
        </p>
      </MoreHelp>
      <ErrorBanner error={error} />
      <div role="radiogroup" aria-label="Durée de conservation" className="recordings-retention-choice">
        <label className="recordings-check">
          <input type="radio" name={`${uid}-c`} checked={choice === 'default'} onChange={() => setChoice('default')} /> {RETENTION_DEFAULT_LABEL} (proposé)
        </label>
        <label className="recordings-check">
          <input type="radio" name={`${uid}-c`} checked={choice === 'other'} onChange={() => setChoice('other')} /> Une autre durée
        </label>
        {choice === 'other' && (
          <FormField label="Durée en jours, après le compte rendu" htmlFor={`${uid}-d`}>
            <input id={`${uid}-d`} type="number" min={1} max={36500} value={other} onChange={(e) => setOther(e.target.value)} />
          </FormField>
        )}
        <label className="recordings-check">
          <input type="radio" name={`${uid}-c`} checked={choice === 'none'} onChange={() => setChoice('none')} /> Sans limite : rien n’est effacé
        </label>
      </div>
      {choice !== 'none' && (
        <>
          <p className="small muted">{RETENTION_WITHOUT_MINUTES}</p>
          <FormField label="Pourquoi cette durée (obligatoire)" htmlFor={`${uid}-j`}>
            <input id={`${uid}-j`} value={justification} onChange={(e) => setJust(e.target.value)} />
          </FormField>
          <label className="recordings-check">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Effacer automatiquement ce qui dépasse cette durée (à chaque ouverture de l’Espace de travail)
          </label>
        </>
      )}
      <Button {...(main ? { variant: 'primary' as const } : {})} disabled={busy} onClick={() => void save()}>
        Valider cette durée
      </Button>
    </fieldset>
  );
}

/** Bloc autonome : lit les réglages, ne s'affiche que tant qu'aucune règle n'est choisie, puis dit ce qui a été enregistré. */
export function RetentionFirstChoice({ settings, onSaved }: { settings?: RecordingSettings | undefined; onSaved?: () => void }) {
  const own = useQuery(() => (settings ? Promise.resolve(settings) : call('recordings.settings')), [settings], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const [done, setDone] = useState<string | null>(null);
  if (done)
    return (
      <p className="small" role="status" data-retention-first-done>
        {done}
      </p>
    );
  const s = settings ?? own.data;
  if (!s || !retentionChoicePending(s.retention)) return null;
  return (
    <RetentionFirstChoiceView
      main={!!settings}
      onSaved={(m) => {
        setDone(m);
        own.reload();
        onSaved?.();
      }}
    />
  );
}
