/**
 * Indicateur de robustesse d'un nouveau mot de passe de l'espace (D-396, constat SEC-N08) : calculé sur le poste, rien
 * n'est envoyé. Dit aussi pourquoi un mot de passe est refusé (trop court, trop courant) et conseille une phrase de quatre
 * mots. Ce n'est qu'un conseil : seule la règle (`workspacePasswordProblem`) refuse.
 */
import { PASSPHRASE_ADVICE, passwordStrength, workspacePasswordProblem, type PasswordStrength as Strength } from '../../core/domain/workspace-password';
import { Badge } from './ui';

const LABELS: Record<Strength, { text: string; tone: string }> = {
  refuse: { text: 'Refusé', tone: 'danger' },
  faible: { text: 'Faible', tone: 'warning' },
  moyen: { text: 'Moyen', tone: 'info' },
  bon: { text: 'Bon', tone: 'success' },
};

export function PasswordStrength({ value, id }: { value: string; id?: string }) {
  const strength = value ? passwordStrength(value) : null;
  const problem = value ? workspacePasswordProblem(value) : null;
  return (
    <div id={id} data-password-strength={strength ?? 'vide'} aria-live="polite">
      {strength && (
        <p>
          Robustesse : <Badge tone={LABELS[strength].tone}>{LABELS[strength].text}</Badge>
          {problem && <span className="muted"> {problem}</span>}
        </p>
      )}
      <p className="muted">{PASSPHRASE_ADVICE}</p>
    </div>
  );
}
