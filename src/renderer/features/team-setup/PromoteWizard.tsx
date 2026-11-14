/**
 * Assistant « Passer en équipe » (UC-42, lot C7 (a) à (c) ; chantier P). Interface seulement : il enchaîne des méthodes
 * publiques (`backup.create`, `access.status`, `access.accounts`, `sync.*`) et **renvoie** aux écrans existants :
 * « Membres et rôles » (K) pour le passage en équipe, ses conséquences et la création des comptes (NOUVEAU-V7-01) ;
 * « Point de synchronisation » (K) pour le détail et le journal ; écran d'hébergement (O) pour lancer un point sur ce
 * poste, dès qu'il existe (NOUVEAU-V7-03). Paramètres validés par les schémas du contrat (NOUVEAU-V7-02).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { SyncHostingProfile } from '../../../core/contracts/api/sync';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { workspaceSections } from '../registry';
import { TokenCopyFlow, type CopyOutcome } from './copy-messages';
import { HOSTING_TOKEN_DISPLAY_MS, scheduleTokenForget } from '../../components/token-forget';
import { contractProblems } from './validation';
import { useVaultChangeWatcher } from '../../api/vault-reload';

/** Clé de la section d'hébergement du chantier O (module `hosting`) ; renvoi affiché seulement si elle existe. */
const HOSTING_SECTION = 'hosting';

const TOKEN_LABELS = {
  absent: 'aucun jeton sur ce poste',
  ok: 'jeton enregistré sur ce poste',
  'other-address': 'jeton saisi pour une autre adresse : à ressaisir',
  unavailable: 'coffre du poste indisponible : aucun jeton ne peut être enregistré sur ce poste',
  unreadable: 'coffre du poste verrouillé ou illisible : déverrouillez-le (bandeau du coffre) ; s’il reste illisible, ressaisissez le jeton',
} as const;

const NODE_LABELS = {
  individual: 'espace individuel',
  unavailable: 'coffre du poste indisponible : inscription impossible',
  'not-registered': 'poste non inscrit au point',
  unreadable: 'coffre du poste verrouillé ou illisible : déverrouillez-le (bandeau du coffre) ; s’il reste illisible, réinscrivez ce poste',
  registered: 'poste inscrit',
} as const;

function Step({ n, title, done, children }: { n: number; title: string; done: boolean | null; children: ReactNode }) {
  return (
    <section className="card team-step" aria-label={`Étape ${n} : ${title}`}>
      <h2>
        {n}. {title}{' '}
        {done === null ? null : done ? <Badge tone="success">fait</Badge> : <Badge tone="warning">à faire</Badge>}
      </h2>
      {children}
    </section>
  );
}

function Problems({ list }: { list: string[] | null }) {
  if (!list) return null;
  return (
    <ul className="field-error" role="alert" aria-label="Paramètres refusés">
      {list.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
}

function backupName(workspace: string): string {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${workspace.replace(/[\\/:*?"<>|]+/g, '-')}-avant-equipe-${stamp}.posbackup`;
}

export function PromoteWizard() {
  const id = useId();
  const { navigate } = useNavigation();
  const ws = useQuery(() => call('workspace.current'), []);
  const access = useQuery(() => call('access.status'), []);
  const accounts = useQuery(() => call('access.accounts'), []);
  const sync = useQuery(() => call('sync.status'), []);
  const profiles = useQuery(() => call('sync.profiles'), [], () => false);
  const [backup, setBackup] = useState<{ kind: 'done'; path: string } | { kind: 'skipped' } | null>(null);
  // SEC-01 : la sauvegarde avant le passage en équipe est chiffrée par un mot de passe dédié (jamais réutilisé ailleurs).
  const [backupPw, setBackupPw] = useState('');
  const [backupPw2, setBackupPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Coffre déverrouillé pendant que la page est ouverte : l'état du jeton et du poste est relu (equipe-2).
  const veilleDuCoffre = useVaultChangeWatcher(() => {
    // Toutes les lectures de l'assistant : un coffre verrouillé en fait échouer plusieurs (l'alerte de la page le dit).
    ws.reload();
    access.reload();
    accounts.reload();
    sync.reload();
    profiles.reload();
    setError(null);
  });
  const [problems, setProblems] = useState<string[] | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [profile, setProfile] = useState<SyncHostingProfile | null>(null);
  const [ownToken, setOwnToken] = useState('');
  const [bootstrap, setBootstrap] = useState('');
  const [issued, setIssued] = useState<{ accountName: string; token: string } | null>(null);
  /** Résultat de la copie du jeton par le shell (P-8) : délai d'effacement, ou message si la copie est impossible. */
  const [copy, setCopy] = useState<CopyOutcome | null>(null);
  const [clipboardNote, setClipboardNote] = useState<string | null>(null);
  /** Déroulé copie / fermeture (règle d'effacement, MC20-P-1, MC21-P-1), testé sans React. */
  const copyFlow = useRef(
    new TokenCopyFlow({ copy: (secret) => call('shell.copySecret', { secret }), clear: () => call('shell.clearCopiedSecret') }),
  ).current;
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);
  const [revoked, setRevoked] = useState<{ name: string; revoked: boolean } | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setProblems(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
      access.reload();
      accounts.reload();
      sync.reload();
    }
  };

  /** Copie par le processus principal (`shell.copySecret`, P-8) : le moteur de rendu n'a pas accès au presse-papiers. */
  const copyIssued = async () => {
    if (issued) setCopy(await copyFlow.copy(issued.token));
  };

  /** Fermeture (bouton, Échap, croix, fond) : le déroulé décide de l'effacement (`shell.clearCopiedSecret`). */
  const closeIssued = async () => {
    setIssued(null);
    setCopy(null);
    setClipboardNote(null);
    const note = await copyFlow.close();
    if (note) setClipboardNote(note);
  };

  // SEC-C-6 : le jeton émis affiché « une seule fois » est oublié de l'écran au délai borné, même sans « J'ai remis »
  // (même minuteur partagé que l'hébergement). closeIssued efface aussi la copie éventuelle du presse-papiers.
  // Hooks avant tout retour anticipé : leur ordre ne dépend jamais de l'état des requêtes.
  const closeIssuedRef = useRef(closeIssued);
  closeIssuedRef.current = closeIssued;
  useEffect(() => {
    if (!issued) return;
    return scheduleTokenForget(() => void closeIssuedRef.current());
  }, [issued]);

  const a = access.data;
  const s = sync.data;
  // La veille du coffre est rendue aussi quand la page n'a que l'alerte (lectures refusées, coffre verrouillé) : c'est
  // justement là qu'un déverrouillage doit la relire (equipe-2).
  if (!a || !s)
    return (
      <>
        {veilleDuCoffre}
        {access.error || sync.error ? <ErrorBanner error={access.error ?? sync.error} /> : <Spinner />}
      </>
    );

  const team = a.team;
  const backupResolved = backup !== null || team;
  const hasHosting = workspaceSections().some((x) => x.key === HOSTING_SECTION);
  const currentUrl = url ?? s.point?.url ?? '';
  const currentProfile = profile ?? s.point?.profile ?? 'poste';
  const others = (accounts.data ?? []).filter((x) => x.active);
  const me = a.currentAccount;

  const saveBackup = () =>
    run(async () => {
      const destination = await call('shell.chooseSaveFile', {
        title: 'Enregistrer une sauvegarde avant le passage en équipe',
        defaultPath: backupName(ws.data?.name ?? 'Espace'),
        filters: [{ name: 'Sauvegarde Project OS', extensions: ['posbackup'] }],
      });
      if (!destination) return;
      const info = await call('backup.create', { destination, password: backupPw });
      setBackupPw('');
      setBackupPw2('');
      setBackup({ kind: 'done', path: info.path });
    });

  const configure = () => {
    const params = { url: currentUrl, profile: currentProfile };
    const p = contractProblems('sync.configure', params);
    if (p) return setProblems(p);
    void run(() => call('sync.configure', params));
  };

  const saveOwnToken = () => {
    const params = { token: ownToken };
    const p = contractProblems('sync.setToken', params);
    if (p) return setProblems(p);
    void run(async () => {
      await call('sync.setToken', params);
      setOwnToken('');
    });
  };

  const issue = (accountId: string) => {
    const params = { accountId, bootstrapToken: bootstrap };
    const p = contractProblems('sync.issueAccountToken', params);
    if (p) return setProblems(p);
    void run(async () => {
      const r = await call('sync.issueAccountToken', params);
      setIssued({ accountName: r.accountName, token: r.token });
      setClipboardNote(null);
    });
  };

  const revoke = (account: { id: string; name: string }) => {
    const params = { accountId: account.id, bootstrapToken: bootstrap };
    const p = contractProblems('sync.revokeAccountToken', params);
    setRevoking(null);
    if (p) return setProblems(p);
    void run(async () => {
      const r = await call('sync.revokeAccountToken', params);
      setRevoked({ name: account.name, revoked: r.revoked });
    });
  };

  return (
    <div className="team-wizard">
      {veilleDuCoffre}
      <ErrorBanner error={error} />
      <Problems list={problems} />

      <Step n={1} title="Sauvegarde avant le passage en équipe" done={team ? null : backup !== null}>
        <p>
          Le passage en équipe change la façon dont l’espace est utilisé (comptes, droits). Une sauvegarde permet de revenir à l’état actuel. Elle est proposée,
          pas imposée.
        </p>
        {backup?.kind === 'done' && <p data-testid="team-backup-path">Sauvegarde créée et vérifiée : {backup.path}</p>}
        {backup?.kind === 'skipped' && <p>Vous avez choisi de continuer sans sauvegarde.</p>}
        <FormField label="Mot de passe de la sauvegarde" htmlFor={`${id}-backup-pw`} hint="8 caractères minimum ; sans ce mot de passe le fichier est illisible, aucune récupération possible.">
          <input id={`${id}-backup-pw`} type="password" autoComplete="off" value={backupPw} onChange={(e) => setBackupPw(e.target.value)} />
        </FormField>
        <FormField label="Confirmation du mot de passe" htmlFor={`${id}-backup-pw2`}>
          <input id={`${id}-backup-pw2`} type="password" autoComplete="off" value={backupPw2} onChange={(e) => setBackupPw2(e.target.value)} />
        </FormField>
        {backupPw2.length > 0 && backupPw !== backupPw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
        <div className="row">
          <Button variant="primary" disabled={busy || backupPw.length < 8 || backupPw !== backupPw2} onClick={saveBackup}>
            Sauvegarder l’espace maintenant…
          </Button>
          {!team && backup === null && (
            <Button disabled={busy} onClick={() => setBackup({ kind: 'skipped' })}>
              Continuer sans sauvegarde
            </Button>
          )}
        </div>
      </Step>

      <Step n={2} title="Espace d’équipe et comptes" done={team}>
        <p data-testid="team-access-state">
          {team
            ? `Espace d’équipe. Compte sur ce poste : ${me?.name ?? 'aucun'}. Comptes actifs : ${others.length}.`
            : 'Espace individuel : le passage en équipe n’a pas encore été fait.'}
        </p>
        <p className="muted small">
          Le passage en équipe, ses conséquences et la création des comptes se font dans l’écran « Membres et rôles », qui les explique et demande votre
          confirmation. Revenez ensuite ici.
        </p>
        <Button variant={team ? 'secondary' : 'primary'} disabled={!backupResolved} onClick={() => navigate({ kind: 'section', key: 'access' })}>
          Ouvrir « Membres et rôles »
        </Button>
        {!backupResolved && <p className="hint">Sauvegardez l’espace ou choisissez de continuer sans sauvegarde (étape 1).</p>}
      </Step>

      <Step n={3} title="Adresse du point de synchronisation" done={team ? !!s.point : null}>
        {!team ? (
          <p className="muted">Disponible après le passage en équipe (étape 2).</p>
        ) : (
          <>
            <p className="muted small">
              Le point est installé là où l’équipe le décide : sur un poste, un serveur local ou un hébergement choisi. Aucun fournisseur n’est imposé.
            </p>
            {hasHosting ? (
              <p>
                Pour lancer un point sur ce poste, utilisez l’écran d’hébergement, puis revenez ici avec son adresse et son jeton d’amorçage.{' '}
                <Button size="sm" onClick={() => navigate({ kind: 'section', key: HOSTING_SECTION })}>
                  Ouvrir l’hébergement du point
                </Button>
              </p>
            ) : (
              <p className="small" data-testid="team-hosting-pending">
                Le lancement d’un point sur ce poste depuis l’application n’est pas encore disponible dans cette version : indiquez l’adresse d’un point installé
                par l’équipe.
              </p>
            )}
            <FormField label="Adresse du point" htmlFor={`${id}-url`} hint="Adresse https du point (http seulement vers ce poste lui-même).">
              <input id={`${id}-url`} value={currentUrl} onChange={(e) => setUrl(e.target.value)} placeholder="https://serveur.exemple" />
            </FormField>
            <FormField label="Profil d’hébergement du point" htmlFor={`${id}-profile`}>
              <select id={`${id}-profile`} value={currentProfile} onChange={(e) => setProfile(e.target.value as SyncHostingProfile)}>
                {profiles.data?.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </FormField>
            <Button variant="primary" disabled={busy} onClick={configure}>
              Enregistrer l’adresse du point
            </Button>
            {s.point && <p className="small" data-testid="team-point">Adresse enregistrée : {s.point.url} ({s.point.destination})</p>}
          </>
        )}
      </Step>

      <Step n={4} title="Jetons des comptes" done={null}>
        {!team || !s.point ? (
          <p className="muted">Disponible quand l’adresse du point est enregistrée (étape 3).</p>
        ) : (
          <>
            <p className="small">
              Le jeton d’amorçage est remis au lancement du point. Il n’est jamais conservé par l’application : saisissez-le ici pour émettre le jeton de chaque
              compte. Chaque jeton de compte n’est affiché <strong>qu’une seule fois</strong> : remettez-le à son titulaire.
            </p>
            <FormField label="Jeton d’amorçage du point" htmlFor={`${id}-bootstrap`}>
              <input id={`${id}-bootstrap`} type="password" autoComplete="off" value={bootstrap} onChange={(e) => setBootstrap(e.target.value)} />
            </FormField>
            {others.length === 0 ? (
              <p className="muted">Aucun compte actif : créez les comptes dans « Membres et rôles ».</p>
            ) : (
              <table className="table" aria-label="Comptes de l’équipe">
                <thead>
                  <tr>
                    <th>Compte</th>
                    <th>Jeton</th>
                  </tr>
                </thead>
                <tbody>
                  {others.map((x) => (
                    <tr key={x.id}>
                      <td>
                        {x.name}
                        {me?.id === x.id ? ' (ce poste)' : ''}
                      </td>
                      <td>
                        <div className="row">
                          <Button size="sm" disabled={busy} onClick={() => issue(x.id)} aria-label={`Émettre le jeton de ${x.name}`}>
                            Émettre le jeton…
                          </Button>
                          <Button size="sm" variant="danger" disabled={busy} onClick={() => setRevoking({ id: x.id, name: x.name })} aria-label={`Révoquer le jeton de ${x.name}`}>
                            Révoquer…
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {revoked && (
              <p className="small" role="status" data-testid="team-revoked">
                {revoked.revoked
                  ? `Jeton de ${revoked.name} révoqué : le point refuse désormais ce jeton. Émettez-en un nouveau si le compte doit continuer à synchroniser.`
                  : `Aucun jeton actif pour ${revoked.name} : rien n’a été révoqué.`}
              </p>
            )}
          </>
        )}
      </Step>

      <Step n={5} title="Jeton et inscription de ce poste" done={team ? s.node.state === 'registered' : null}>
        {!team || !s.point ? (
          <p className="muted">Disponible quand l’adresse du point est enregistrée (étape 3).</p>
        ) : (
          <>
            <p data-testid="team-station-state">
              Jeton : {TOKEN_LABELS[s.token]}. Inscription : {NODE_LABELS[s.node.state]}.
            </p>
            {/* Champ toujours rendu (MC12-P-1) : désactivé, avec la raison, quand le coffre du poste est indisponible. */}
            <FormField
              label="Jeton du compte de ce poste"
              htmlFor={`${id}-own`}
              hint={
                s.token === 'unavailable'
                  ? 'Coffre du poste indisponible : le jeton ne peut pas être enregistré sur ce poste (jamais en clair).'
                  : 'Le jeton émis pour votre compte à l’étape 4 ; gardé dans le coffre de ce poste seulement.'
              }
            >
              <input id={`${id}-own`} type="password" autoComplete="off" disabled={s.token === 'unavailable'} value={ownToken} onChange={(e) => setOwnToken(e.target.value)} />
            </FormField>
            <div className="row">
              <Button disabled={busy || s.token === 'unavailable'} onClick={saveOwnToken}>
                Enregistrer le jeton sur ce poste
              </Button>
              <Button variant="primary" disabled={busy || s.token !== 'ok' || s.node.state === 'registered'} onClick={() => void run(() => call('sync.register'))}>
                Inscrire ce poste au point
              </Button>
            </div>
          </>
        )}
      </Step>

      <Step n={6} title="Synchroniser et suivre" done={null}>
        <p>
          La synchronisation, l’essai de connexion et le journal des opérations se trouvent dans l’écran « Point de synchronisation ».{' '}
          <Button size="sm" onClick={() => navigate({ kind: 'section', key: 'sync' })}>
            Ouvrir « Point de synchronisation »
          </Button>
        </p>
        <p className="banner banner-info" role="note" data-testid="team-files-limit">
          Limite de cette version : les projets que chaque compte peut lire, les réunions, les droits de l’équipe et les pièces jointes sont transmis aux
          autres postes ; l’audio et la transcription d’un enregistrement restent sur le poste qui l’a fait tant qu’ils ne sont pas partagés.
        </p>
      </Step>

      {revoking && (
        <Modal
          title={`Révoquer le jeton de ${revoking.name}`}
          onClose={() => setRevoking(null)}
          footer={
            <>
              <Button onClick={() => setRevoking(null)}>Annuler</Button>
              <Button variant="danger" onClick={() => revoke(revoking)}>
                Révoquer le jeton
              </Button>
            </>
          }
        >
          <p>
            Le point refusera le jeton actuel de ce compte : les postes qui l’utilisent ne pourront plus envoyer ni recevoir d’opérations. Le compte, ses droits et
            l’historique ne sont pas modifiés ; un nouveau jeton peut être émis ensuite.
          </p>
        </Modal>
      )}

      {clipboardNote && (
        <p className="small" role="status" data-testid="team-clipboard-cleared">
          {clipboardNote}
        </p>
      )}

      {issued && (
        <Modal
          title={`Jeton du compte ${issued.accountName}`}
          onClose={() => void closeIssued()}
          footer={
            <Button variant="primary" onClick={() => void closeIssued()}>
              J’ai remis le jeton
            </Button>
          }
        >
          <p>
            <strong>Ce jeton n’est affiché qu’une seule fois</strong> et n’est pas conservé par l’application. Remettez-le à son titulaire par un moyen sûr.
          </p>
          <p>
            <code data-testid="issued-token" className="token-once">
              {issued.token}
            </code>
          </p>
          <div className="row">
            <Button size="sm" onClick={() => void copyIssued()}>
              Copier le jeton
            </Button>
            {copy && (
              <span className="small" role="status" data-testid="team-copy-state">
                {copy.ok
                  ? `Jeton copié : il sera effacé du presse-papiers dans ${copy.clearAfterSeconds} s, à la fermeture de cette fenêtre ou de l’application, s’il s’y trouve encore.`
                  : copy.message}
              </span>
            )}
          </div>
          <p className="small muted" data-testid="team-clipboard-note">
            Le jeton peut aussi être sélectionné en un clic et copié au clavier (Ctrl+C) ; l’application ne l’efface alors pas. Une fois copié, il passe par le
            presse-papiers du système : son historique peut le garder, et sa synchronisation entre appareils, si elle est activée, l’envoyer hors de ce poste.
          </p>
          <p className="small muted">
            Effacé de l’écran au bout de {Math.round(HOSTING_TOKEN_DISPLAY_MS / 1000)} s, même sans « J’ai remis le jeton » : remettez-le sans tarder ;
            passé ce délai, il faudra en émettre un nouveau.
          </p>
        </Modal>
      )}
    </div>
  );
}
