/**
 * Indicateur de robustesse d'un nouveau mot de passe de l'espace (D-396, constat SEC-N08) : calculé sur le poste, rien
 * n'est envoyé. Trop court : compte les caractères (NOV-08, audit du 21/12/2026) ; trop courant : dit pourquoi il est refusé et
 * conseille une phrase de quatre mots. Ce n'est qu'un conseil : seule la règle (`workspacePasswordProblem`) refuse.
 */
import { PASSPHRASE_ADVICE, passwordStrength, WORKSPACE_PASSWORD_MIN, workspacePasswordProblem, type PasswordStrength as Strength } from '../../core/domain/workspace-password';
import { plural } from '../../core/domain/text';
import { Badge } from './ui';

const LABELS: Record<Strength, { text: string; tone: string }> = {
  refuse: { text: 'Refusé', tone: 'danger' },
  faible: { text: 'Faible', tone: 'warning' },
  moyen: { text: 'Moyen', tone: 'info' },
  bon: { text: 'Bon', tone: 'success' },
};

/**
 * `problemShown` : l'appelant affiche déjà la raison du refus sous le champ (erreur de la création) ; l'indicateur ne la répète
 * pas (ERG-17, audit du 21/12/2026 : le même message s'affichait deux fois).
 */
export function PasswordStrength({ value, id, problemShown = false }: { value: string; id?: string; problemShown?: boolean }) {
  const strength = value ? passwordStrength(value) : null;
  // Pendant la saisie, un mot de passe encore trop court n'est pas une faute : seul le nombre de caractères est dit.
  if (value && value.length < WORKSPACE_PASSWORD_MIN) {
    return (
      <div id={id} data-password-strength="refuse" aria-live="polite" className="muted">
        {plural(value.length, 'caractère', 'caractères')} sur {WORKSPACE_PASSWORD_MIN}
      </div>
    );
  }
  const problem = value && !problemShown ? workspacePasswordProblem(value) : null;
  // Placé sur la ligne du champ par l'appelant quand il le peut, et seulement une fois la saisie commencée (premier écran, F1 :
  // « Créer l'espace » visible sans défiler à 1366×768) ; le conseil de la phrase de quatre mots n'apparaît que pour un mot de
  // passe refusé ou faible.
  const advice = (strength === 'refuse' && !problemShown) || strength === 'faible' ? PASSPHRASE_ADVICE : null;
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
