/**
 * Chiffrement de l'espace ouvert (SEC-01, D-315) : la base est toujours chiffrée ; ce panneau dit si un mot de passe
 * permet de rouvrir l'espace sur un autre poste, et permet de le choisir ou de le changer (l'ancien est exigé). Il dit
 * aussi si la clé est gardée sur ce poste (case « Se souvenir sur ce poste », protégée par Windows) ou si le mot de passe
 * est demandé à chaque ouverture, et permet de passer de l'un à l'autre (« Oublier ce poste »).
 * Le mot de passe n'est envoyé qu'au backend, une fois ; il n'est jamais gardé.
 * D-396 : règle et indicateur de robustesse du nouveau mot de passe (SEC-N08), option « renouveler aussi la clé »
 * (SEC-N09), et « Se souvenir sur ce poste » refusé sur un poste qui ne sait pas protéger la clé (SEC-N10).
 * D-466 (audit du 18/12/2026) : avec une sauvegarde programmée réglée sur ce poste, « Changer aussi le mot de passe des copies
 * programmées » (cochée d'office) applique le nouveau mot de passe aux copies suivantes (`backup.schedulePasswordSet`) ;
 * avertissement durable quand Windows dit que le disque de l'espace n'est pas chiffré (`DiskEncryptionWarning`).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useState, type FormEvent } from 'react';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { PROTECTED_SCOPE, UNPROTECTED_FILES, diskNotEncryptedText } from '../../components/protection-scope';
import { PasswordStrength } from '../../components/password-strength';
import { WORKSPACE_PASSWORD_MIN as PASSWORD_MIN, workspacePasswordProblem } from '../../../core/domain/workspace-password';

export function EncryptionPanel() {
  const status = useQuery(() => call('workspace.keyStatus'), []);
  const station = useQuery(() => call('workspace.stationProtection'), []);
  const disk = useQuery(() => call('workspace.diskEncryption').catch(() => null), []);
  const [renewKey, setRenewKey] = useState(false);
  // Sauvegarde programmée réglée sur ce poste (lecture refusée ou impossible : rien n'est proposé).
  const schedule = useQuery(() => call('backup.scheduleGet').catch(() => null), []);
  const scheduled = !!schedule.data?.settings;
  const [alsoCopies, setAlsoCopies] = useState(true);
  const [copiesFailure, setCopiesFailure] = useState<string | null>(null);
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
        toast.success(remember ? 'Ce poste se souvient de l’espace : le mot de passe n’y sera plus demandé.' : 'Ce poste a oublié l’espace : le mot de passe sera demandé à la prochaine ouverture.');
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
    setCopiesFailure(null);
    const problem = workspacePasswordProblem(next);
    if (problem) return setFailure(problem);
    if (next !== next2) return setFailure('Les deux saisies du nouveau mot de passe ne sont pas identiques.');
    setBusy(true);
    const renewing = renewKey && !!s?.passwordSet;
    const copies = scheduled && alsoCopies;
    const password = next;
    // Relecture du réglage juste avant : si le coffre ne peut pas recevoir le mot de passe des copies, rien n'est changé (pas
    // de changement à moitié qui laisserait les copies suivantes sous l'ancien mot de passe).
    const ready = copies
      ? call('backup.scheduleGet').then((v) => {
          if (v.settings && v.vault !== 'usable') {
            throw new Error(
              v.vault === 'locked'
                ? 'Le coffre de ce PC est verrouillé : le mot de passe des copies programmées ne pourrait pas y être changé. Déverrouillez le coffre (plus bas sur cette page), puis recommencez, ou décochez « Changer aussi le mot de passe des copies programmées ».'
                : 'Le coffre de ce PC ne peut pas garder le mot de passe des copies programmées. Réglez le coffre (plus bas sur cette page), ou décochez « Changer aussi le mot de passe des copies programmées ».',
            );
          }
        })
      : Promise.resolve();
    void ready
      .then(() => call('workspace.setPassword', { ...(s?.passwordSet ? { current } : {}), password, ...(renewing ? { renewKey: true } : {}) }))
      .then(async () => {
        setCurrent('');
        setNext('');
        setNext2('');
        setRenewKey(false);
        toast.success(renewing ? 'Mot de passe de l’espace changé et clé renouvelée.' : s?.passwordSet ? 'Mot de passe de l’espace changé.' : 'Mot de passe de l’espace choisi.');
        status.reload();
        if (!copies) return;
        try {
          await call('backup.schedulePasswordSet', { password });
          toast.success('Les prochaines copies programmées utiliseront aussi ce mot de passe.');
        } catch (err) {
          setCopiesFailure(
            `Le mot de passe de l’espace est changé, mais pas celui des copies programmées : ${toApiError(err).message} Changez-le ensuite dans « Sauvegarde et restauration ».`,
          );
        } finally {
          schedule.reload();
        }
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };

  return (
    <section className="card" aria-labelledby="encryption-title" data-encryption-panel>
      <h2 id="encryption-title">Mot de passe de l’espace</h2>
      {status.error && <p className="banner banner-error" role="alert">{status.error.message}</p>}
      {s && (
        <>
          <p>
            <Badge tone="ok">Données des projets chiffrées</Badge>{' '}
            {s.passwordSet ? <Badge tone="ok">Mot de passe choisi</Badge> : <Badge tone="warn">Sans mot de passe</Badge>}{' '}
            <Badge tone="warn">Fichiers non chiffrés</Badge>
          </p>
          {disk.data?.state === 'not-encrypted' && (
            <p className="banner banner-warning" role="status" data-disk-encryption-warning>
              {diskNotEncryptedText(disk.data.volume)}
            </p>
          )}
          {/* Audit de simplicité (S3) : le détail déjà lu à la création de l'espace est replié ici. */}
          <MoreHelp label="Ce que protège ce mot de passe">
            <p data-protection-scope>
              {PROTECTED_SCOPE} {UNPROTECTED_FILES}
            </p>
          </MoreHelp>
          <p className="muted">
            {!s.remembered
              ? 'Ce poste ne garde pas la clé de l’espace : le mot de passe est demandé à chaque ouverture.'
              : s.protection === 'os'
                ? 'Ce poste se souvient de l’espace : sa clé est protégée par votre compte Windows et l’espace s’ouvre sans rien demander.'
                : 'Ce poste se souvient de l’espace, mais aucun trousseau du système ne protège sa clé : elle est gardée dans les réglages de votre compte, lisible par un programme lancé sous ce compte.'}
          </p>
          <div data-remember-station>
            <h3>Ce poste</h3>
            <p>{s.remembered ? <Badge tone="warn">Se souvient de l’espace</Badge> : <Badge tone="ok">Mot de passe à chaque ouverture</Badge>}</p>
            {!s.remembered && station.data && !station.data.canRemember ? (
              <p className="muted" data-remember-refused>
                Ce poste ne sait pas protéger la clé de l’espace (aucun trousseau du système, cas de Linux sans trousseau) : elle n’y est pas gardée, et le mot
                de passe est demandé à chaque ouverture.
              </p>
            ) : s.remembered && !s.passwordSet ? (
              <p className="muted">Choisissez d’abord un mot de passe ci-dessous : sans lui, l’espace ne pourrait plus être rouvert une fois ce poste oublié.</p>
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
          </div>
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
                  <input id="enc-renew" type="checkbox" checked={renewKey} onChange={(e) => setRenewKey(e.target.checked)} /> Changer aussi la clé secrète qui chiffre la base (plus long)
                </label>
                <MoreHelp>
                <p>
                  {renewKey
                    ? 'La base est réécrite avec une clé neuve : une copie ancienne du fichier de clé ne l’ouvre plus. Une ancienne sauvegarde ou une ancienne copie du dossier reste ouvrable avec l’ancien mot de passe.'
                    : 'Sans renouveler la clé, une copie ancienne du fichier de clé ouvre encore l’espace avec l’ancien mot de passe. Cochez la case si ce mot de passe a pu être connu de quelqu’un.'}
                </p>
                </MoreHelp>
              </div>
            )}
            {scheduled && (
              <div data-also-copies>
                <label className="checkbox" htmlFor="enc-also-copies">
                  <input id="enc-also-copies" type="checkbox" checked={alsoCopies} onChange={(e) => setAlsoCopies(e.target.checked)} /> Changer aussi le mot de passe des
                  copies programmées
                </label>
                <p className="muted small">
                  {alsoCopies
                    ? 'Les prochaines copies programmées seront protégées par ce nouveau mot de passe, le même que celui de l’espace, même si elles avaient un mot de passe à elles. Les copies déjà écrites gardent l’ancien : si l’ancien a pu être vu, rangez-les à l’abri ou effacez-les.'
                    : 'Les copies programmées resteront protégées par leur mot de passe actuel. Si l’ancien mot de passe de l’espace a pu être vu et qu’il protège aussi les copies, cochez la case.'}
                </p>
              </div>
            )}
            {/* S2 (audit de simplicité) : changer un mot de passe déjà choisi est un geste rare, pas l'action de la page. */}
            <Button variant={s.passwordSet ? 'secondary' : 'primary'} type="submit" disabled={busy || !next || !next2 || (s.passwordSet && !current)}>
              {s.passwordSet ? 'Changer le mot de passe' : 'Choisir ce mot de passe'}
            </Button>
          </form>
          {copiesFailure && (
            <p className="banner banner-warning" role="alert" data-copies-failure>
              {copiesFailure}
            </p>
          )}
        </>
      )}
    </section>
  );
}
