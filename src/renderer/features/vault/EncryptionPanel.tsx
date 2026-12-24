/**
 * Chiffrement de l'espace ouvert (SEC-01, D-315) : la base est toujours chiffrée ; ce panneau dit si un mot de passe
 * permet de rouvrir l'espace sur un autre poste, et permet de le choisir ou de le changer (l'ancien est exigé). Il dit
 * aussi si la clé est gardée sur ce poste (case « Se souvenir sur ce poste », protégée par Windows) ou si le mot de passe
 * est demandé à chaque ouverture, et permet de passer de l'un à l'autre (« Oublier ce poste »).
 * Le mot de passe n'est envoyé qu'au backend, une fois ; il n'est jamais gardé.
 * D-485 : clé de secours à imprimer (`RecoveryPanel`), pour rouvrir l'espace quand le mot de passe est oublié.
 * D-396 : règle et indicateur de robustesse du nouveau mot de passe (SEC-N08), option « renouveler aussi la clé »
 * (SEC-N09), et « Se souvenir sur ce poste » refusé sur un poste qui ne sait pas protéger la clé (SEC-N10).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useState, type FormEvent } from 'react';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Badge, Button, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { PROTECTED_SCOPE, UNPROTECTED_FILES } from '../../components/protection-scope';
import { PasswordStrength } from '../../components/password-strength';
import { ProjectKeysFollowUp, ProjectKeysNotice } from '../../components/recovery/ProjectKeys';
import { RecoveryPanel } from './RecoveryPanel';
import { WORKSPACE_PASSWORD_MIN as PASSWORD_MIN, workspacePasswordProblem } from '../../../core/domain/workspace-password';

/** Choix proposés, en minutes ; `null` : jamais après inactivité. */
const LOCK_CHOICES = [5, 10, 15, 30, 60];

/** « Verrouiller après … minutes » (FDP-04, D-465) : réglage de ce poste, sans effet sur un espace qui s'ouvre sans mot de passe. */
function LockAfter({ asksPassword }: { asksPassword: boolean }) {
  const lock = useQuery(() => call('workspace.lockSettings'), [], exceptProjectContent);
  const toast = useToast();
  const [failure, setFailure] = useState<string | null>(null);
  if (lock.error) return <p className="banner banner-error" role="alert">{lock.error.message}</p>;
  if (!lock.data) return null;
  const after = lock.data.afterMinutes;
  const choices = after === null || LOCK_CHOICES.includes(after) ? LOCK_CHOICES : [...LOCK_CHOICES, after].sort((a, b) => a - b);
  const save = (minutes: number | null) => {
    setFailure(null);
    call('workspace.setLockAfter', { minutes })
      .then(() => {
        toast.success(minutes === null ? 'L’Espace de travail ne se verrouillera plus après inactivité.' : `L’Espace de travail se verrouillera après ${minutes} minutes sans activité.`);
        lock.reload();
      })
      .catch((err: unknown) => setFailure(toApiError(err).message));
  };
  return (
    <div data-lock-after>
      <FormField
        label="Verrouiller l’Espace de travail sans activité"
        htmlFor="lock-after"
        error={failure ?? undefined}
        hint={
          asksPassword
            ? 'L’Espace de travail se verrouille aussi quand vous verrouillez Windows et à la mise en veille, même avec « Jamais ». Une saisie en cours est gardée et proposée à la réouverture. Rien ne se verrouille pendant un enregistrement, une projection, une sauvegarde ou le travail d’une extension.'
            : 'Sans effet pour cet Espace de travail : ce poste l’ouvre sans demander de mot de passe. Pour qu’il se verrouille, choisissez un mot de passe et faites oublier ce poste.'
        }
      >
        <select id="lock-after" value={after ?? 'jamais'} onChange={(e) => save(e.target.value === 'jamais' ? null : Number(e.target.value))}>
          {choices.map((m) => (
            <option key={m} value={m}>
              Après {m} {m > 1 ? 'minutes' : 'minute'}
            </option>
          ))}
          <option value="jamais">Jamais</option>
        </select>
      </FormField>
    </div>
  );
}

export function EncryptionPanel() {
  const status = useQuery(() => call('workspace.keyStatus'), [], exceptProjectContent);
  const station = useQuery(() => call('workspace.stationProtection'), [], exceptProjectContent);
  const [renewKey, setRenewKey] = useState(false);
  const [justRenewed, setJustRenewed] = useState(false);
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [rememberPassword, setRememberPassword] = useState('');
  const [rememberFailure, setRememberFailure] = useState<string | null>(null);
  const s = status.data;

  const setRemembered = (remember: boolean) => {
    setRememberFailure(null);
    setBusy(true);
    void call('workspace.rememberOnStation', { remember, ...(rememberPassword ? { password: rememberPassword } : {}) })
      .then(() => {
        setRememberPassword('');
        toast.success(remember ? 'Ce poste se souvient de l’Espace de travail : le mot de passe n’y sera plus demandé.' : 'Ce poste a oublié l’Espace de travail : le mot de passe sera demandé à la prochaine ouverture.');
        status.reload();
      })
      .catch((err: unknown) => setRememberFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  const toggleRemember = (e: FormEvent) => {
    e.preventDefault();
    setRemembered(!s?.remembered);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const problem = workspacePasswordProblem(next);
    if (problem) return setFailure(problem);
    if (next !== next2) return setFailure('Les deux saisies du nouveau mot de passe ne sont pas identiques.');
    setBusy(true);
    const renewing = renewKey && !!s?.passwordSet;
    void call('workspace.setPassword', { ...(s?.passwordSet ? { current } : {}), password: next, ...(renewing ? { renewKey: true } : {}) })
      .then(() => {
        setCurrent('');
        setNext('');
        setNext2('');
        setRenewKey(false);
        if (renewing) setJustRenewed(true);
        toast.success(renewing ? 'Mot de passe de l’Espace de travail changé et clé renouvelée.' : s?.passwordSet ? 'Mot de passe de l’Espace de travail changé.' : 'Mot de passe de l’Espace de travail choisi.');
        status.reload();
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  return (
    <section className="card" aria-labelledby="encryption-title" data-encryption-panel>
      <h2 id="encryption-title">Chiffrement de l’Espace de travail</h2>
      {status.error && <p className="banner banner-error" role="alert">{status.error.message}</p>}
      {s && (
        <>
          <p>
            <Badge tone="ok">Données des projets chiffrées</Badge>{' '}
            {s.passwordSet ? <Badge tone="ok">Mot de passe choisi</Badge> : <Badge tone="warn">Sans mot de passe</Badge>}{' '}
            <Badge tone="warn">Certains fichiers restent lisibles</Badge>
          </p>
          {/* Audit de simplicité (S3) : le détail déjà lu à la création de l'espace est replié ici. */}
          <MoreHelp label="Ce que protège ce mot de passe">
            <p data-protection-scope>
              {PROTECTED_SCOPE} {UNPROTECTED_FILES}
            </p>
          </MoreHelp>
          <p className="muted">
            {!s.remembered
              ? 'Ce poste ne garde pas la clé de l’Espace de travail : le mot de passe est demandé à chaque ouverture.'
              : s.protection === 'os'
                ? 'Ce poste se souvient de l’Espace de travail : sa clé est protégée par votre compte Windows et il s’ouvre sans rien demander.'
                : 'Ce poste se souvient de l’Espace de travail, mais aucun trousseau du système ne protège sa clé : elle est gardée dans les réglages de votre compte, lisible par un programme lancé sous ce compte.'}
          </p>
          <div data-remember-station>
            <h3>Ce poste</h3>
            <p>{s.remembered ? <Badge tone="warn">Se souvient de l’Espace de travail</Badge> : <Badge tone="ok">Mot de passe à chaque ouverture</Badge>}</p>
            {!s.remembered && station.data && !station.data.canRemember ? (
              <p className="muted" data-remember-refused>
                Ce poste ne sait pas protéger la clé de l’Espace de travail (aucun trousseau du système, cas de Linux sans trousseau) : elle n’y est pas gardée, et le mot
                de passe est demandé à chaque ouverture.
              </p>
            ) : s.remembered && !s.passwordSet ? (
              <p className="muted">Choisissez d’abord un mot de passe ci-dessous : sans lui, l’Espace de travail ne pourrait plus être rouvert une fois ce poste oublié.</p>
            ) : (
              <form onSubmit={toggleRemember}>
                <FormField
                  label="Mot de passe, pour ce poste"
                  htmlFor="enc-remember"
                  required
                  hint={
                    s.remembered
                      ? 'Si ce poste est prêté ou partagé, faites-le oublier. Saisissez le mot de passe pour vérifier que vous le connaissez : il sera demandé à la prochaine ouverture.'
                      : 'Seulement sur votre poste personnel : le mot de passe n’y sera plus demandé.'
                  }
                >
                  <input id="enc-remember" type="password" autoComplete="current-password" value={rememberPassword} onChange={(e) => setRememberPassword(e.target.value)} required />
                </FormField>
                <Button type="submit" disabled={busy || !rememberPassword}>
                  {s.remembered ? 'Oublier ce poste' : 'Se souvenir sur ce poste'}
                </Button>
              </form>
            )}
            {rememberFailure && (
              <p className="banner banner-error" role="alert">
                {rememberFailure}
              </p>
            )}
            <LockAfter asksPassword={s.passwordSet && !s.remembered} />
          </div>
          <ProjectKeysFollowUp justRenewed={justRenewed} />
          <RecoveryPanel passwordSet={s.passwordSet} onRenewed={() => setJustRenewed(true)} />
          {!s.passwordSet && (
            <p className="banner banner-warning" role="status">
              Cet Espace de travail n’a pas de mot de passe : il ne pourra pas être rouvert sur un autre poste ni après une réinstallation de Windows
              (seules ses sauvegardes le pourront). Choisissez-en un ci-dessous.
            </p>
          )}
          <form onSubmit={submit} data-change-password>
            <h3>{s.passwordSet ? 'Changer de mot de passe' : 'Choisir un mot de passe'}</h3>
            {s.passwordSet && (
              <FormField label="Mot de passe actuel" htmlFor="enc-current" required>
                <input id="enc-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
              </FormField>
            )}
            <FormField label={s.passwordSet ? 'Nouveau mot de passe' : 'Mot de passe de l’Espace de travail'} htmlFor="enc-next" required hint="Notez-le en lieu sûr : sans lui ni clé de secours, l’Espace de travail ne peut pas être rouvert sur un autre poste.">
              <input id="enc-next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={PASSWORD_MIN} />
            </FormField>
            <PasswordStrength value={next} />
            <FormField label="Confirmer le mot de passe" htmlFor="enc-next2" required>
              <input id="enc-next2" type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} required minLength={PASSWORD_MIN} />
            </FormField>
            {failure && (
              <p className="banner banner-error" role="alert">
                {failure}
              </p>
            )}
            {s.passwordSet && (
              <div data-renew-key>
                <label className="checkbox" htmlFor="enc-renew">
                  <input id="enc-renew" type="checkbox" checked={renewKey} onChange={(e) => setRenewKey(e.target.checked)} /> Renouveler aussi la clé (plus long)
                </label>
                <MoreHelp>
                <p>
                  {renewKey
                    ? 'La base est réécrite avec une clé neuve : une copie ancienne du fichier de clé ne l’ouvre plus. Une ancienne sauvegarde ou une ancienne copie du dossier reste ouvrable avec l’ancien mot de passe.'
                    : 'Sans renouveler la clé, une copie ancienne du fichier de clé ouvre encore l’Espace de travail avec l’ancien mot de passe. Cochez la case si ce mot de passe a pu être connu de quelqu’un.'}
                </p>
                </MoreHelp>
                {renewKey && <ProjectKeysNotice />}
              </div>
            )}
            {/* S2 (audit de simplicité) : changer un mot de passe déjà choisi est un geste rare, pas l'action de la page. */}
            <Button variant={s.passwordSet ? 'secondary' : 'primary'} type="submit" disabled={busy || !next || !next2 || (s.passwordSet && !current)}>
              {s.passwordSet ? 'Changer le mot de passe' : 'Choisir ce mot de passe'}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
