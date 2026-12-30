/**
 * Écran « Mises à jour » (SEC-04, US-006 ; D-338) : version installée, source des nouvelles versions (dossier ou adresse
 * https), vérification au lancement, « Vérifier maintenant » et « Installer et redémarrer ». Tout contrôle (signature de
 * l'avis, empreinte de l'installateur, confirmation) est fait par le processus principal : cet écran ne fait que demander.
 */
import { useContext, useEffect, useState, type FormEvent } from 'react';
import type { UpdateCheck, UpdateState } from '../../../core/contracts/api/shell';
import { call, toApiError } from '../../api/client';
import { ProgressBar } from '../../components/progress-bar';
import { Badge, Button, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { requestHelpNews } from '../../shell/menu/help-request';
import { NavigationContext } from '../../shell/navigation';
import { formatUpdateSize, rememberUpdateCheck } from './update-check';

type SourceKind = 'none' | 'folder' | 'url';
type Download = UpdateState['download'];
const DOWNLOAD_POLL_MS = 500;

export function UpdatesPanel() {
  const toast = useToast();
  // À l'accueil, sans Espace de travail ouvert, l'Aide n'est pas là : le lien non plus.
  const nav = useContext(NavigationContext);
  const [state, setState] = useState<UpdateState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kind, setKind] = useState<SourceKind>('none');
  const [folder, setFolder] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<'save' | 'check' | 'install' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [check, setCheck] = useState<UpdateCheck | null>(null);
  const [download, setDownload] = useState<Download>(null);

  const apply = (s: UpdateState) => {
    setState(s);
    const src = s.settings.source;
    setKind(src ? src.kind : 'none');
    setFolder(src?.kind === 'folder' ? src.path : '');
    setUrl(src?.kind === 'url' ? src.url : '');
    setCheck(s.lastCheck);
    setDownload(s.download);
  };

  useEffect(() => {
    void call('shell.getUpdateState')
      .then(apply)
      .catch((e: unknown) => setLoadError(toApiError(e).message));
  }, []);

  // Avancement relu tant qu'une installation est en route, même commencée avant que cet écran soit rouvert.
  const following = busy === 'install' || download !== null;
  useEffect(() => {
    if (!following) return undefined;
    const timer = setInterval(() => void call('shell.getUpdateState').then((s) => setDownload(s.download)).catch(() => {}), DOWNLOAD_POLL_MS);
    return () => clearInterval(timer);
  }, [following]);

  if (loadError) {
    return (
      <section className="card" aria-labelledby="updates-title" data-updates-panel>
        <h2 id="updates-title">Mises à jour de Project OS</h2>
        <p className="muted">{loadError}</p>
      </section>
    );
  }
  if (!state) return null;

  const saved = state.settings.source;
  const dirty = kind !== (saved ? saved.kind : 'none') || (kind === 'folder' && folder.trim() !== (saved?.kind === 'folder' ? saved.path : '')) || (kind === 'url' && url.trim() !== (saved?.kind === 'url' ? saved.url : ''));

  const save = (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const params = kind === 'none' ? { source: 'none' as const } : kind === 'folder' ? { source: 'folder' as const, folderPath: folder.trim() } : { source: 'url' as const, url: url.trim() };
    setBusy('save');
    void call('shell.setUpdateSettings', params)
      .then((s) => {
        apply(s);
        const kept = s.settings.source ? s.settings.source.kind : 'none';
        if (kept !== kind) return; // « Annuler » dans la confirmation : rien n'a changé.
        toast.success(kind !== 'none' ? 'Source des mises à jour enregistrée.' : 'Plus aucune source de mise à jour : rien ne sera vérifié.');
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(null));
  };

  const toggleAuto = (autoCheck: boolean) => {
    void call('shell.setUpdateSettings', { autoCheck })
      .then(apply)
      .catch((err: unknown) => setFailure(toApiError(err).message));
  };

  const chooseFolder = () => {
    void call('shell.chooseDirectory', { title: 'Dossier où sont déposées les nouvelles versions', purpose: 'updatesFolder', ...(folder ? { defaultPath: folder } : {}) })
      .then((p) => {
        if (p) setFolder(p);
      })
      .catch((err: unknown) => setFailure(toApiError(err).message));
  };

  const checkNow = () => {
    setFailure(null);
    setBusy('check');
    void call('shell.checkForUpdate', { trigger: 'manual' })
      .then((c) => {
        setCheck(c);
        rememberUpdateCheck(c);
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(null));
  };

  const install = (version: string) => {
    setFailure(null);
    setBusy('install');
    void call('shell.installUpdate', { version })
      .then((r) => {
        if (r.outcome === 'restarting') toast.success('Installateur vérifié : Project OS va se fermer pour installer la nouvelle version.');
        else if (r.outcome === 'failed') setFailure(r.message ?? 'La mise à jour n’a pas pu être installée.');
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => {
        setBusy(null);
        setDownload(null);
      });
  };

  const cancelDownload = () => void call('shell.cancelUpdateDownload').catch((err: unknown) => setFailure(toApiError(err).message));

  return (
    <section className="card" aria-labelledby="updates-title" data-updates-panel>
      <h2 id="updates-title">Mises à jour de Project OS</h2>
      <p>
        Version installée : <strong data-current-version>{state.currentVersion}</strong>
        {nav && (
          <>
            {' '}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                requestHelpNews();
                nav.navigate({ kind: 'help' });
              }}
            >
              Voir les nouveautés
            </button>
          </>
        )}
      </p>
      {state.installProblem && (
        <p className="banner banner-warning" role="status" data-update-problem>
          {state.installProblem}
        </p>
      )}
      {!state.enabled ? (
        <p className="banner banner-info" role="status" data-updates-disabled>
          Les mises à jour ne sont pas encore activées pour cette version. Pour en installer une nouvelle, fermez Project OS, puis lancez son
          installateur. Vos Espaces de travail et vos réglages restent en place.
        </p>
      ) : (
        <>
          <p className="muted">
            Les nouvelles versions sont déposées dans un dossier (réseau, synchronisé, clé USB) ou à une adresse internet. Project OS n’y regarde que si vous
            le réglez ici ; aucune autre connexion n’est faite.
          </p>
          <form onSubmit={save} data-updates-source>
            <fieldset>
              <legend>Où trouver les nouvelles versions</legend>
              <label>
                <input type="radio" name="update-source" checked={kind === 'none'} onChange={() => setKind('none')} /> Nulle part (pas de mise à jour)
              </label>
              <label>
                <input type="radio" name="update-source" checked={kind === 'folder'} onChange={() => setKind('folder')} /> Dans un dossier
              </label>
              <label>
                <input type="radio" name="update-source" checked={kind === 'url'} onChange={() => setKind('url')} /> À une adresse internet
              </label>
            </fieldset>
            {kind === 'folder' && (
              <FormField label="Dossier des nouvelles versions" htmlFor="update-folder" required hint="Le dossier qui contient l’installateur et son avis de version (project-os-update.json).">
                <input id="update-folder" type="text" value={folder} onChange={(e) => setFolder(e.target.value)} required />
              </FormField>
            )}
            {kind === 'folder' && (
              <Button variant="secondary" type="button" onClick={chooseFolder}>
                Choisir le dossier…
              </Button>
            )}
            {kind === 'url' && (
              <FormField label="Adresse des nouvelles versions" htmlFor="update-url" required hint="Adresse https de la page où sont publiées les versions (ou de l’avis de version lui-même).">
                <input id="update-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" required />
              </FormField>
            )}
            <Button variant="primary" type="submit" disabled={busy !== null || !dirty}>
              Enregistrer
            </Button>
          </form>
          <label>
            <input type="checkbox" checked={state.settings.autoCheck} disabled={!saved} onChange={(e) => toggleAuto(e.target.checked)} data-update-autocheck /> Regarder au
            lancement s’il y a une nouvelle version (une fois par jour au plus)
          </label>
          <p>
            <Button variant="secondary" onClick={checkNow} disabled={busy !== null || !saved || dirty}>
              {busy === 'check' ? 'Vérification…' : 'Vérifier maintenant'}
            </Button>
          </p>
          {check && <CheckResult check={check} canInstall={state.canInstall} cannotInstallReason={state.cannotInstallReason} installing={following} download={download} onInstall={install} onCancel={cancelDownload} />}
          <p className="muted" data-updates-signature>
            {state.windowsSignature === 'required'
              ? 'Chaque nouvelle version est contrôlée avant d’être installée : avis de version signé par l’éditeur, empreinte de l’installateur et signature Windows de l’éditeur.'
              : 'Chaque nouvelle version est contrôlée avant d’être installée : avis de version signé par l’éditeur et empreinte de l’installateur. L’installateur n’a pas encore de signature Windows ; ce contrôle s’ajoutera dès qu’un certificat sera acheté.'}
          </p>
        </>
      )}
      {failure && (
        <p className="banner banner-error" role="alert">
          {failure}
        </p>
      )}
    </section>
  );
}

function CheckResult({
  check,
  canInstall,
  cannotInstallReason,
  installing,
  download,
  onInstall,
  onCancel,
}: {
  check: UpdateCheck;
  canInstall: boolean;
  cannotInstallReason: string | undefined;
  installing: boolean;
  download: Download;
  onInstall: (version: string) => void;
  onCancel: () => void;
}) {
  if (check.outcome === 'up_to_date') return <p data-update-result="up_to_date"><Badge tone="ok">À jour</Badge> {check.message ?? 'Vous avez la dernière version déposée.'}</p>;
  if (check.outcome === 'failed')
    return (
      <p className="banner banner-warning" role="status" data-update-result="failed">
        Vérification impossible : {check.message}
      </p>
    );
  if (check.outcome !== 'available' || !check.available) return null;
  const a = check.available;
  return (
    <div className="banner banner-info" role="status" data-update-result="available">
      <p>
        <strong>Version {a.version} disponible</strong> (publiée le {a.publishedAt.split('-').reverse().join('/')}, {formatUpdateSize(a.size)}).
      </p>
      {a.notes && <p style={{ whiteSpace: 'pre-wrap' }}>{a.notes}</p>}
      {download ? (
        <div data-update-download>
          <p>
            Téléchargement : {formatUpdateSize(download.received)} sur {formatUpdateSize(download.total)} <ProgressBar done={download.received} counted={download.total} />
          </p>
          <Button variant="secondary" onClick={onCancel}>
            Annuler le téléchargement
          </Button>
        </div>
      ) : canInstall ? (
        <Button variant="primary" onClick={() => onInstall(a.version)} disabled={installing}>
          {installing ? 'Contrôle…' : 'Installer et redémarrer'}
        </Button>
      ) : (
        <p className="muted">{cannotInstallReason ?? 'Lancez l’installateur à la main.'}</p>
      )}
    </div>
  );
}
