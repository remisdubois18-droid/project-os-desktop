/**
 * Indicateur de robustesse d'un nouveau mot de passe (D-396, constat SEC-N08) : calculé sur le poste, rien n'est envoyé. Dit
 * aussi pourquoi un mot de passe est refusé (trop court, trop courant) et conseille une phrase de quatre mots. Ce n'est
 * qu'un conseil : seule la règle (`newPasswordProblem`) refuse. D-466 : sert aussi aux mots de passe des copies, des
 * exports chiffrés et du coffre (`subject`).
 */
import { PASSPHRASE_ADVICE, newPasswordProblem, passwordStrength, type PasswordStrength as Strength, type PasswordSubject } from '../../core/domain/workspace-password';
import { Badge } from './ui';

const LABELS: Record<Strength, { text: string; tone: string }> = {
  refuse: { text: 'Refusé', tone: 'danger' },
  faible: { text: 'Faible', tone: 'warning' },
  moyen: { text: 'Moyen', tone: 'info' },
  bon: { text: 'Bon', tone: 'success' },
};

export function PasswordStrength({ value, id, subject = 'workspace' }: { value: string; id?: string; subject?: PasswordSubject }) {
  const strength = value ? passwordStrength(value) : null;
  const problem = value ? newPasswordProblem(value, subject) : null;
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
