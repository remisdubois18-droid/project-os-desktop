/**
 * Espace antérieur au chiffrement (constat SEC-N02 de l'audit du 2026-12-16) : sa base est en clair et il n'a pas de fichier
 * de clé. Il n'est jamais protégé sans accord : la personne choisit un mot de passe pour lui (deux saisies), ou ne l'ouvre pas.
 * Avertit aussi que ce cas peut venir d'une base remplacée, si l'espace avait déjà été protégé.
 */
import { useEffect, useId, useState, type FormEvent } from 'react';
import { WORKSPACE_PASSWORD_MIN, workspacePasswordProblem } from '../../core/domain/workspace-password';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button, FormField } from './ui';
import { PROTECTED_SCOPE, UNPROTECTED_FILES } from './protection-scope';
import { MoreHelp } from './MoreHelp';
import { PasswordStrength } from './password-strength';

/** Ouverture refusée parce que l'espace n'est pas protégé (`WORKSPACE_NOT_PROTECTED`). */
export function notProtected(e: { code: string } | null | undefined): boolean {
  return e?.code === 'WORKSPACE_NOT_PROTECTED';
}

export function ProtectWorkspacePrompt({
  directory,
  busy,
  onProtect,
  onCancel,
}: {
  directory: string;
  busy: boolean;
  /** Mot de passe choisi (déjà contrôlé : longueur, deux saisies identiques) et case « Se souvenir sur ce poste ». */
  onProtect: (password: string, remember: boolean) => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [rememberChecked, setRememberChecked] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const id = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = workspacePasswordProblem(password);
    if (problem) return setFailure(problem);
    if (password !== password2) return setFailure('Les deux saisies du mot de passe de l’espace ne sont pas identiques.');
    setFailure(null);
    onProtect(password, rememberChecked);
  };

  return (
    <section className="card" aria-labelledby="ws-protect-title" data-workspace-protect-prompt>
      <h2 id="ws-protect-title">Cet espace n’est pas protégé par un mot de passe</h2>
      <p>
        Les données de l’espace du dossier « {directory} » se lisent sans mot de passe. Il a sans doute été créé avant que Project OS ne protège les espaces :
        choisissez un mot de passe pour le protéger, puis il s’ouvrira.
      </p>
      <p className="banner banner-warning" role="note">
        Si vous aviez déjà protégé cet espace par un mot de passe, ne l’ouvrez pas : sa base a pu être remplacée par quelqu’un qui a accès à son dossier.
        Restaurez plutôt une sauvegarde.
      </p>
      <p className="muted">
        {PROTECTED_SCOPE} {UNPROTECTED_FILES}
      </p>
      <form onSubmit={submit}>
        <FormField label="Nouveau mot de passe de l’espace" htmlFor={`${id}-1`} required hint="Notez-le en lieu sûr : sans lui, aucune récupération n’est possible.">
          <input id={`${id}-1`} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={WORKSPACE_PASSWORD_MIN} />
        </FormField>
        <PasswordStrength value={password} />
        <FormField label="Confirmer le mot de passe" htmlFor={`${id}-2`} required>
          <input id={`${id}-2`} type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required minLength={WORKSPACE_PASSWORD_MIN} />
        </FormField>
        <RememberOnStation id={`${id}-remember`} checked={rememberChecked} onChange={setRememberChecked} />
        {failure && (
          <p className="banner banner-error" role="alert">
            {failure}
          </p>
        )}
        <Button variant="primary" type="submit" disabled={busy || !password}>
          Protéger et ouvrir l’espace
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Ne pas ouvrir
        </Button>
      </form>
    </section>
  );
}

/**
 * Case « Se souvenir sur ce poste » (D-315, choix du propriétaire du 2026-12-14) : décochée par défaut, comme KeePass.
 * Cochée, la clé de l'espace est gardée sur ce poste et le mot de passe n'y est plus demandé ; décochée, il est demandé à
 * chaque ouverture et rien ne reste sur un poste prêté. D-396 (constat SEC-N10) : la case dit comment la clé serait gardée
 * (protection du système) ; un poste qui ne sait pas la protéger (Linux sans trousseau) ne la garde pas : case désactivée,
 * avec l'explication.
 */
export function RememberOnStation({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  const station = useQuery(() => call('workspace.stationProtection'), []);
  const p = station.data;
  const refused = p !== undefined && !p.canRemember;
  useEffect(() => {
    if (refused && checked) onChange(false);
  }, [refused, checked, onChange]);
  return (
    <div data-remember-protection={p?.protection ?? 'inconnue'}>
      <label className="checkbox" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked && !refused} disabled={p === undefined || refused} onChange={(e) => onChange(e.target.checked)} /> Se souvenir sur ce poste
      </label>
      {refused ? (
        <p className="muted" data-remember-refused>
          Ce poste ne sait pas protéger la clé de l’espace (aucun trousseau du système, cas de Linux sans trousseau) : elle n’y est pas gardée, et le mot de
          passe est demandé à chaque ouverture.
        </p>
      ) : (
        /* F1 (UX-R01) : une phrase visible ; la précaution est nommée par le bouton qui la déplie. */
        p && (
          <MoreHelp
            lead={
              p.protection === 'os'
                ? 'Cochée, le mot de passe ne sera plus demandé sur ce poste : la clé de l’espace y sera gardée sous la protection du système (votre compte Windows).'
                : 'Cochée, le mot de passe ne sera plus demandé sur ce poste, mais aucun trousseau du système ne protège la clé : elle serait lisible par un programme lancé sous votre compte.'
            }
            label="Poste prêté ou partagé ?"
          >
            <p>Ne la cochez pas sur un poste prêté ou partagé : le mot de passe est alors demandé à chaque ouverture et rien ne reste sur le poste.</p>
          </MoreHelp>
        )
      )}
      {station.error && (
        <p className="banner banner-error" role="alert">
          {station.error.message}
        </p>
      )}
    </div>
  );
}
