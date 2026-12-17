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
  // Placé sur la ligne du champ par l'appelant quand il le peut, et seulement une fois la saisie commencée (premier écran, F1 :
  // « Créer l'espace » visible sans défiler à 1366×768) ; le conseil de la phrase de quatre mots n'apparaît que pour un mot de
  // passe refusé ou faible.
  const advice = strength === 'refuse' || strength === 'faible' ? PASSPHRASE_ADVICE : null;
  return (
    <div id={id} data-password-strength={strength ?? 'vide'} aria-live="polite" className="muted">
      {strength && (
        <>
          <span style={{ whiteSpace: 'nowrap' }}>
            Robustesse : <Badge tone={LABELS[strength].tone}>{LABELS[strength].text}</Badge>
          </span>
          {problem && <span> {problem}</span>}
          {advice && <span> {advice}</span>}
        </>
      )}
    </div>
  );
}
