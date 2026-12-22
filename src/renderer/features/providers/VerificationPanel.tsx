/**
 * Vérification complète d'une connexion d'assistant sur le service réel (US-043, D-346) : trois demandes inventées,
 * contrôlées une à une ; réussie, elle est gardée datée et la connexion est dite « vérifiée sur un compte réel ».
 * Utilisé par la rubrique « Assistant IA » (Claude) et par le réglage d'une connexion (« Services d’IA »).
 */
import { useState } from 'react';
import type { ProviderConfig, ProviderVerification } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { CheckSign } from '../../components/icons';
import { formatDateTime } from '../../components/dates';

export const VERIFICATION_TEXT =
  'Envoie trois courtes demandes inventées (un projet fictif et un compte rendu fictif, aucune donnée de vos projets) et contrôle que les réponses suivent les règles de Project OS : bonne réponse avec ses sources, changement proposé lisible, actions relevées dans un compte rendu. Réussie, elle est gardée avec sa date et le service est indiqué « vérifié sur un compte réel ». Le fournisseur facture ces demandes comme les autres.';

function VerificationResult({ verification }: { verification: ProviderVerification }) {
  return (
    <div className="providers-test" data-verification={verification.ok ? 'ok' : 'echec'}>
      <p>
        {verification.ok ? <Badge tone="success">Vérification réussie</Badge> : <Badge tone="danger">Vérification échouée</Badge>}{' '}
        <span className="small muted">
          {formatDateTime(verification.at)} par {verification.by} · modèle « {verification.model} »{verification.onStation ? ' · IA de ce poste' : ''}{!verification.current ? ' · réglage modifié depuis : à refaire' : ''}
        </span>
      </p>
      <ul className="providers-steps">
        {verification.checks.map((c, i) => (
          <li key={i}>
            <strong>
              <CheckSign ok={c.ok} /> {c.label}
            </strong>{' '}
            — {c.detail}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VerificationPanel({
  config,
  disabled,
  disabledReason,
  onBusy,
  onDone,
}: {
  config: ProviderConfig;
  disabled?: boolean;
  /** Raison affichée quand le bouton est désactivé (réglage non enregistré…). */
  disabledReason?: string | null;
  /** Prévient l'écran parent pendant la vérification (ses réglages restent figés). */
  onBusy?: (busy: boolean) => void;
  onDone: (fresh: ProviderConfig) => void;
}) {
  const [busy, setBusyState] = useState(false);
  const setBusy = (b: boolean) => {
    setBusyState(b);
    onBusy?.(b);
  };
  const [error, setError] = useState<ApiError | null>(null);
  const shown = config.verification;
  return (
    <section className="providers-verification" aria-label="Vérifier les réponses de l’IA" data-verification-panel>
      <h3>Vérifier les réponses de l’IA</h3>
      <p className="small muted">{VERIFICATION_TEXT}</p>
      <Button
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await call('providers.verify', { id: config.id });
            onDone(await call('providers.get', { id: config.id }));
          } catch (e) {
            setError(toApiError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Vérification en cours…' : shown ? 'Vérifier de nouveau' : 'Vérifier les réponses'}
      </Button>
      {disabled && disabledReason && <p className="small muted">{disabledReason}</p>}
      <ErrorBanner error={error} />
      <div role="status">{shown && <VerificationResult verification={shown} />}</div>
    </section>
  );
}
