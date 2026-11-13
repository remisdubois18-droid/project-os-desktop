/**
 * Section « Point sur ce poste » (chantier O, UC-42, lot C6) : créer, démarrer, arrêter le point de
 * l'équipe sur ce poste ; jeton d'amorçage affiché **une seule fois** (jamais relu) ; sauvegarde et restauration du
 * dossier du point. Aucun hébergement n'est obligatoire ; l'adresse se configure ensuite dans « Point de
 * synchronisation de l'équipe » (chantier K). L'assistant de mise en place de l'équipe (chantier P) renvoie ici.
 * Lot L6 (arbitrage `REP-20261008-1700-O-L6.md`) : à la création, l'écran dit que ce poste hébergera les données de
 * l'équipe sous la responsabilité de l'utilisateur et exige une confirmation explicite (L6-a) ; l'état de la
 * sauvegarde planifiée est affiché (L6-c).
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { HostingLocalStatus } from '../../../core/contracts/api/hosting';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';

/**
 * État de la sauvegarde planifiée du point, joint au résultat de `hosting.localStatus` par le module (lot L6-c ;
 * déclaré ici : le contrat `src/core/contracts/api/hosting.ts` n'est pas modifié, hors du périmètre du lot).
 */
interface HostingBackupInfo {
  everyHours: number;
  destinationDir: string;
  lastAt: string | null;
  lastPath: string | null;
  lastSha256: string | null;
  nextDueAt: string | null;
  overdue: boolean;
  lastError: string | null;
}

const TONES: Record<HostingLocalStatus['state'], string> = {
  absent: 'neutral',
  stopped: 'neutral',
  starting: 'warning',
  running: 'success',
  failed: 'danger',
};

/**
 * Badge court de l'état de vérification (guide du ton, règle 6 : « Conçu », « Testé sur serveur simulé », « Non vérifié
 * sous Windows », jamais confondus ; demande U-4, choix réversible, à revoir). Le point de ce poste est un vrai point
 * exercé par les essais automatisés, pas un serveur simulé : son état court est « Non vérifié sous Windows » (arrêt
 * propre, deux postes, HTTPS et installation chez un exploitant non vérifiés sous Windows). Le détail reste dans
 * l'infobulle jusqu'à la page Aide › État de vérification (second temps).
 */
const VERIFICATION_BADGE: Record<HostingLocalStatus['status'], string> = {
  designed: 'Conçu',
  simulated: 'Non vérifié sous Windows',
  // Jamais rendu par `hosting.localStatus` (aucune recette consignée, MC73-O-2) ; exigé par le type `ProviderStatus`.
  verified: 'Vérifié',
};

const TOKEN_LABELS: Record<HostingLocalStatus['bootstrapToken'], string> = {
  present: 'dans le coffre de ce poste',
  memory: 'en mémoire seulement (coffre de ce poste sans chiffrement) : à renouveler après la fermeture de l’application',
  absent: 'absent : renouvelez-le',
  unreadable: 'coffre verrouillé ou illisible : déverrouillez-le, sinon renouvelez le jeton',
};

/* SEC-C-6 : le minuteur d'oubli vit dans `token-forget.ts` (partagé avec `team-setup/PromoteWizard`) ; réexporté
 * pour les essais (`tests/unit-web/hosting-token-oubli.test.ts`). */
export { HOSTING_TOKEN_DISPLAY_MS, scheduleTokenForget, type TokenForgetTimers } from '../../components/token-forget';
import { HOSTING_TOKEN_DISPLAY_MS, scheduleTokenForget } from '../../components/token-forget';
import { askConfirm } from '../../components/confirm-dialog';

/**
 * Jeton d'amorçage rendu par la création ou le renouvellement : gardé en mémoire de l'écran jusqu'à « J'ai noté »
 * ou, au plus tard, jusqu'à la minuterie d'oubli (SEC-C-6 : jamais retenu tant que la page vit). Exporté pour les
 * essais de rendu statique.
 */
export function BootstrapToken({ token, onDone }: { token: string; onDone: () => void }) {
  const id = useId();
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  // Oubli borné de l'état : armé au montage, annulé au démontage (« J'ai noté » ou effacement déjà fait).
  useEffect(() => scheduleTokenForget(() => doneRef.current()), []);
  return (
    <section className="card banner banner-warning" aria-label="Jeton d’amorçage du point">
      <h2>Jeton d’amorçage du point</h2>
      <p>
        Affiché <strong>une seule fois</strong> : notez-le en lieu sûr. Il sert au premier administrateur pour émettre les jetons des comptes (section « Mise en
        place de l’équipe », étape 4 « Jetons des comptes »). Il reste dans le coffre de ce poste pour relancer le point (en mémoire seulement si le coffre ne peut pas chiffrer) ; jamais dans l’espace, la sauvegarde ni l’historique.
      </p>
      {/* Aucun bouton de copie : le presse-papiers est refusé par le shell (MC12-O-4, même choix que P-8) ; le jeton se
          sélectionne entièrement au focus. */}
      <FormField label="Jeton d’amorçage" htmlFor={`${id}-boot`} hint="Sélectionné entièrement au clic : copiez-le avec Ctrl+C.">
        <input id={`${id}-boot`} readOnly value={token} onFocus={(e) => e.target.select()} autoComplete="off" spellCheck={false} />
      </FormField>
      <p className="small muted">
        Effacé de l’écran au bout de {Math.round(HOSTING_TOKEN_DISPLAY_MS / 1000)} s, même sans « J’ai noté le jeton » : copiez-le sans tarder ; passé ce
        délai, il faudra le renouveler.
      </p>
      <Button variant="primary" onClick={onDone}>
        J’ai noté le jeton
      </Button>
    </section>
  );
}

export function HostingPage() {
  const id = useId();
  const toast = useToast();
  const status = useQuery(() => call('hosting.localStatus'), []);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [bootstrap, setBootstrap] = useState<string | null>(null);
  const [directory, setDirectory] = useState('');
  const [network, setNetwork] = useState<'local' | 'lan'>('local');
  const [port, setPort] = useState('');
  const [certificatePath, setCertificatePath] = useState('');
  const [keyPath, setKeyPath] = useState('');
  const [destination, setDestination] = useState('');
  const [archive, setArchive] = useState('');
  const [restoreDir, setRestoreDir] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const s = status.data as (HostingLocalStatus & { backup?: HostingBackupInfo | null }) | undefined;

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      status.reload();
      return r;
    } catch (e) {
      setError(toApiError(e));
      status.reload();
      return null;
    } finally {
      setBusy(false);
    }
  };
  const choose = async (kind: 'dir' | 'file' | 'save', title: string, set: (v: string) => void) => {
    const r = kind === 'dir' ? await call('shell.chooseDirectory', { title }) : kind === 'file' ? await call('shell.chooseFile', { title }) : await call('shell.chooseSaveFile', { title });
    if (r) set(r);
  };

  const create = async () => {
    const r = await run(() =>
      call('hosting.createLocal', {
        directory: directory.trim(),
        host: network === 'local' ? '127.0.0.1' : '0.0.0.0',
        ...(port.trim() ? { port: Number(port) } : {}),
        ...(certificatePath.trim() ? { certificatePath: certificatePath.trim() } : {}),
        ...(keyPath.trim() ? { keyPath: keyPath.trim() } : {}),
      }),
    );
    if (r) setBootstrap(r.bootstrapToken);
  };

  const running = s?.state === 'running' || s?.state === 'starting';
  return (
    <div className="page hosting">
      <header className="page-header">
        <div>
          <h1>Point sur ce poste</h1>
          <p className="muted">
            Facultatif : ce poste peut servir de point de synchronisation à l’équipe. Il doit alors rester allumé et joignable ; l’application reste utilisable
            sans point. Un point installé ailleurs (serveur de l’équipe, exploitant choisi) se décrit dans « Point de synchronisation de l’équipe ».
          </p>
        </div>
      </header>
      <ErrorBanner error={status.error ?? error} />
      {status.loading && !s && <Spinner />}
      {bootstrap && <BootstrapToken token={bootstrap} onDone={() => setBootstrap(null)} />}
      {s && (
        <>
          <p>
            État du point : <Badge tone={TONES[s.state]}>{s.stateLabel}</Badge>{' '}
            <Badge tone="warning" title={s.statusLabel}>
              {VERIFICATION_BADGE[s.status]}
            </Badge>
          </p>
          {s.lastError && (
            <p className="banner banner-error" role="alert">
              {s.lastError}
            </p>
          )}
          {!s.available && (
            <p className="banner banner-info" role="note">
              {s.reason}
            </p>
          )}
          {s.available && !s.point && (
            <section className="card" aria-label="Créer le point sur ce poste">
              <h2>Créer le point sur ce poste</h2>
              <p className="small">
                L’espace doit être un espace d’équipe. Son état initial est une sauvegarde de l’espace ouvert. Un dossier contenant un point existant de cet espace
                (par exemple restauré) est repris tel quel.
              </p>
              <p className="banner banner-info" role="note">
                Ce poste hébergera les données de l’équipe sous votre responsabilité : le dossier du point contient une copie complète de l’espace de l’équipe,
                pas une copie réduite. Le point écoute sur ce poste seulement, ou sur l’adresse indiquée ci-dessous. Un poste ou un compte réservé à cet usage
                est recommandé ; l’hébergement reste facultatif.
              </p>
              <FormField label="Dossier du point" htmlFor={`${id}-dir`} hint="Hors du dossier de l’espace ; vide, absent, ou dossier d’un point existant." required>
                <input id={`${id}-dir`} value={directory} onChange={(e) => setDirectory(e.target.value)} />
              </FormField>
              <Button size="sm" onClick={() => void choose('dir', 'Dossier du point', setDirectory)}>
                Choisir…
              </Button>
              <FormField label="Joignable depuis" htmlFor={`${id}-net`}>
                <select id={`${id}-net`} value={network} onChange={(e) => setNetwork(e.target.value as 'local' | 'lan')}>
                  <option value="local">ce poste seulement (essais)</option>
                  <option value="lan">les autres postes du réseau (HTTPS : certificat et clé exigés)</option>
                </select>
              </FormField>
              <FormField label="Port" htmlFor={`${id}-port`} hint="Vide : un port libre est choisi puis retenu (l’adresse du point doit rester stable).">
                <input id={`${id}-port`} inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} />
              </FormField>
              {network === 'lan' && (
                <>
                  <FormField label="Certificat (PEM)" htmlFor={`${id}-cert`} hint="Autosigné ou d’une autorité interne ; aucun achat nécessaire. Son empreinte sera affichée, à épingler sur chaque poste (champ « Empreinte du certificat du point » de la section « Point de synchronisation » ou, pour un poste qui rejoint, de l’assistant « Rejoindre une équipe » ; voir la documentation d’exploitation, §6).">
                    <input id={`${id}-cert`} value={certificatePath} onChange={(e) => setCertificatePath(e.target.value)} />
                  </FormField>
                  <FormField label="Clé du certificat (PEM)" htmlFor={`${id}-key`}>
                    <input id={`${id}-key`} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} />
                  </FormField>
                </>
              )}
              <label className="small">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Je confirme que ce poste hébergera les données de
                l’équipe sous ma responsabilité.
              </label>
              <Button variant="primary" disabled={busy || !directory.trim() || !confirmed} onClick={() => void create()}>
                Créer et démarrer le point
              </Button>
            </section>
          )}
          {s.point && (
            <section className="card" aria-label="Point de ce poste">
              <h2>Point de ce poste</h2>
              <dl className="small">
                <dt>Adresse à configurer sur les postes</dt>
                <dd>{s.point.url ?? 'connue après le premier démarrage'}</dd>
                <dt>Dossier</dt>
                <dd>{s.point.directory}</dd>
                <dt>Chiffrement</dt>
                <dd>{s.point.tls ? 'HTTPS' : 'aucun (ce poste seulement)'}</dd>
                {s.point.certificateSha256 && (
                  <>
                    <dt>Empreinte SHA-256 du certificat</dt>
                    <dd>
                      <code>{s.point.certificateSha256}</code>
                    </dd>
                  </>
                )}
                <dt>Jeton d’amorçage</dt>
                <dd>{TOKEN_LABELS[s.bootstrapToken]}</dd>
                <dt>Créé</dt>
                <dd>
                  le {formatDateTime(s.point.createdAt)} par {s.point.createdBy}
                </dd>
                {s.startedAt && (
                  <>
                    <dt>Démarré</dt>
                    <dd>le {formatDateTime(s.startedAt)}</dd>
                  </>
                )}
              </dl>
              {running ? (
                <Button disabled={busy} onClick={() => void run(() => call('hosting.stopLocal'))}>
                  Arrêter le point
                </Button>
              ) : (
                <>
                  <Button
                    variant="primary"
                    disabled={busy || !s.available}
                    onClick={async () => {
                      if (
                        !(await askConfirm({
                          title: 'Démarrer le point ?',
                          message: 'Démarrer le point sur ce poste ? Ce poste hébergera les données de l’équipe sous votre responsabilité ; un poste ou un compte réservé à cet usage est recommandé.',
                          confirmLabel: 'Démarrer le point',
                          cancelLabel: 'Ne pas démarrer',
                          danger: false,
                        }))
                      )
                        return;
                      await run(() => call('hosting.startLocal'));
                    }}
                  >
                    Démarrer le point
                  </Button>
                  <Button
                    disabled={busy || !s.available}
                    onClick={async () => {
                      if (!(await askConfirm({ title: 'Remplacer le jeton d’amorçage ?', message: 'Remplacer le jeton d’amorçage ? L’ancien ne vaudra plus ; les jetons des comptes déjà émis restent valables.', confirmLabel: 'Remplacer le jeton', cancelLabel: 'Garder l’ancien jeton' }))) return;
                      const r = await run(() => call('hosting.renewBootstrapToken', { confirm: true }));
                      if (r) setBootstrap(r.bootstrapToken);
                    }}
                  >
                    Renouveler le jeton d’amorçage
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={async () => {
                      if (!(await askConfirm({ title: 'Oublier ce point ?', message: 'Oublier ce point sur ce poste ? Son dossier est conservé (il peut être repris ou sauvegardé).', confirmLabel: 'Oublier ce point', cancelLabel: 'Garder ce point' }))) return;
                      await run(() => call('hosting.forgetLocal', { confirm: true }));
                    }}
                  >
                    Oublier ce point
                  </Button>
                </>
              )}
            </section>
          )}
          {s.point && s.backup && (
            <section className="card" aria-label="Sauvegarde planifiée du point">
              <h2>Sauvegarde planifiée du point</h2>
              <p className="small">
                Le point peut être la seule copie complète de l’espace : sa sauvegarde est essentielle. Toutes les {s.backup.everyHours} heures, pendant que
                l’application est ouverte et le point arrêté, une archive remplace la précédente dans « {s.backup.destinationDir} », voisin du dossier du point.
              </p>
              <dl className="small">
                <dt>Prochaine sauvegarde</dt>
                <dd>
                  {s.backup.nextDueAt ? `le ${formatDateTime(s.backup.nextDueAt)}` : 'non planifiée'}
                  {s.backup.overdue && (
                    <>
                      {' '}
                      <Badge tone="warning">en retard</Badge> — le point est en marche ou la dernière tentative a échoué ; elle aura lieu au prochain arrêt du
                      point, application ouverte.
                    </>
                  )}
                </dd>
                <dt>Dernière sauvegarde</dt>
                <dd>{s.backup.lastAt ? `le ${formatDateTime(s.backup.lastAt)} — ${s.backup.lastPath}` : 'aucune encore'}</dd>
                {s.backup.lastError && (
                  <>
                    <dt>Dernier échec</dt>
                    <dd>{s.backup.lastError}</dd>
                  </>
                )}
              </dl>
            </section>
          )}
          {s.point && (
            <section className="card" aria-label="Sauvegarder le dossier du point">
              <h2>Sauvegarder le dossier du point</h2>
              <p className="small">Point arrêté. Le dossier est copié tel quel (espace du point, jetons des comptes par empreinte, postes inscrits).</p>
              <FormField label="Archive à créer" htmlFor={`${id}-dest`}>
                <input id={`${id}-dest`} value={destination} onChange={(e) => setDestination(e.target.value)} />
              </FormField>
              <Button size="sm" onClick={() => void choose('save', 'Archive du dossier du point', setDestination)}>
                Choisir…
              </Button>
              <Button
                disabled={busy || running || !destination.trim()}
                onClick={async () => {
                  const r = await run(() => call('hosting.backupPoint', { destination: destination.trim() }));
                  if (r) toast.success(`Dossier du point sauvegardé (${r.files} fichiers).`);
                }}
              >
                Sauvegarder
              </Button>
            </section>
          )}
          {s.available && (
            <section className="card" aria-label="Restaurer un dossier de point">
              <h2>Restaurer un dossier de point</h2>
              <p className="small">Dans un dossier vide ou absent ; rien n’est démarré. Le dossier restauré se reprend ensuite par « Créer le point sur ce poste ».</p>
              <FormField label="Archive" htmlFor={`${id}-arch`}>
                <input id={`${id}-arch`} value={archive} onChange={(e) => setArchive(e.target.value)} />
              </FormField>
              <FormField label="Dossier de destination" htmlFor={`${id}-rdir`}>
                <input id={`${id}-rdir`} value={restoreDir} onChange={(e) => setRestoreDir(e.target.value)} />
              </FormField>
              <Button
                disabled={busy || !archive.trim() || !restoreDir.trim()}
                onClick={async () => {
                  const r = await run(() => call('hosting.restorePoint', { path: archive.trim(), directory: restoreDir.trim() }));
                  if (r) toast.success(`Dossier du point restauré (${r.files} fichiers).`);
                }}
              >
                Restaurer
              </Button>
            </section>
          )}
        </>
      )}
    </div>
  );
}
