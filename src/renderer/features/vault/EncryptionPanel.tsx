/**
 * Chiffrement de l'espace ouvert (SEC-01, D-315) : la base est toujours chiffrée ; ce panneau dit si un mot de passe
 * permet de rouvrir l'espace sur un autre poste, et permet de le choisir ou de le changer (l'ancien est exigé). Il dit
 * aussi si la clé gardée sur ce poste est protégée par le système (Windows) ou non (poste sans trousseau).
 * Le mot de passe n'est envoyé qu'au backend, une fois ; il n'est jamais gardé.
 */
import { useState, type FormEvent } from 'react';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';

const PASSWORD_MIN = 8;

export function EncryptionPanel() {
  const status = useQuery(() => call('workspace.keyStatus'), []);
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const s = status.data;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    if (next.length < PASSWORD_MIN) return setFailure(`Le mot de passe de l’espace fait au moins ${PASSWORD_MIN} caractères.`);
    if (next !== next2) return setFailure('Les deux saisies du nouveau mot de passe ne sont pas identiques.');
    setBusy(true);
    void call('workspace.setPassword', { ...(s?.passwordSet ? { current } : {}), password: next })
      .then(() => {
        setCurrent('');
        setNext('');
        setNext2('');
        toast.success(s?.passwordSet ? 'Mot de passe de l’espace changé.' : 'Mot de passe de l’espace choisi.');
        status.reload();
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  return (
    <section className="card" aria-labelledby="encryption-title" data-encryption-panel>
      <h2 id="encryption-title">Chiffrement de l’espace</h2>
      {status.error && <p className="banner banner-error" role="alert">{status.error.message}</p>}
      {s && (
        <>
          <p>
            <Badge tone="ok">Base chiffrée</Badge>{' '}
            {s.passwordSet ? <Badge tone="ok">Mot de passe choisi</Badge> : <Badge tone="warn">Sans mot de passe</Badge>}
          </p>
          <p className="muted">
            Les données de l’espace sont illisibles hors de Project OS.{' '}
            {s.protection === 'os'
              ? 'Sur ce poste, la clé est protégée par votre compte Windows : l’espace s’ouvre sans rien demander.'
              : 'Sur ce poste, aucun trousseau du système ne protège la clé de l’espace : elle est gardée dans les réglages de votre compte, lisible par un programme lancé sous ce compte.'}
          </p>
          {!s.passwordSet && (
            <p className="banner banner-warning" role="status">
              Cet espace n’a pas de mot de passe : il ne pourra pas être rouvert sur un autre poste ni après une réinstallation de Windows
              (seules ses sauvegardes le pourront). Choisissez-en un ci-dessous.
            </p>
          )}
          <form onSubmit={submit}>
            {s.passwordSet && (
              <FormField label="Mot de passe actuel" htmlFor="enc-current" required>
                <input id="enc-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
              </FormField>
            )}
            <FormField label={s.passwordSet ? 'Nouveau mot de passe' : 'Mot de passe de l’espace'} htmlFor="enc-next" required hint="Notez-le en lieu sûr : sans lui, l’espace ne peut pas être rouvert sur un autre poste.">
              <input id="enc-next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={PASSWORD_MIN} />
            </FormField>
            <FormField label="Confirmer le mot de passe" htmlFor="enc-next2" required>
              <input id="enc-next2" type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} required minLength={PASSWORD_MIN} />
            </FormField>
            {failure && (
              <p className="banner banner-error" role="alert">
                {failure}
              </p>
            )}
            {s.passwordSet && (
              <p className="muted">
                Changer le mot de passe ne rend pas illisibles les copies déjà faites du dossier de l’espace : elles s’ouvrent encore avec
                l’ancien mot de passe.
              </p>
            )}
            <Button variant="primary" type="submit" disabled={busy || !next || !next2 || (s.passwordSet && !current)}>
              {s.passwordSet ? 'Changer le mot de passe' : 'Choisir ce mot de passe'}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
