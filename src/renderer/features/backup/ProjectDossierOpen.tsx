/**
 * « Ouvrir un dossier exporté » (mandat D-288, tranche s36a2, suite de S36-a ; UC-03, UC-22, UC-27 ; décision D-302).
 *
 * - Claire choisit un dossier exporté : `.posdossier` (chiffré, mot de passe demandé) ou `.zip` (en clair).
 * - Elle choisit ce que Project OS en fait : l'extraire dans un dossier (recommandé), enregistrer l'archive déchiffrée (`.zip`,
 *   dossier chiffré seulement) ou le vérifier seulement, sans copie.
 * - Project OS contrôle chaque pièce contre l'empreinte de `dossier.json` et dit « N pièces conformes, M altérées, K manquantes »,
 *   avec la liste des pièces à vérifier. Mot de passe faux : refus clair, rien d'écrit.
 * - Méthode `backup.verifyProjectDossier`, appelable **sans espace ouvert** : la fenêtre ne lit rien de l'espace. La progression
 *   et l'annulation sont celles des opérations longues de l'écran (`backup.progress`, `backup.cancel`).
 * - Le dossier extrait n'est pas ouvert par le logiciel (l'ouverture d'un fichier est réservée aux fichiers de l'espace) : la
 *   fenêtre donne le chemin d'`index.html`.
 */
import { useState } from 'react';
import type { ProjectDossierCheck } from '../../../core/contracts/api/backup';
import { DOSSIER_EXTENSION, DOSSIER_PLAIN_EXTENSION } from '../../../core/backup/dossier';
import { formatDateFr } from '../../../core/domain/dates';
import { call, toApiError, type ApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { OperationProgress, cancelledMessage, isCancelled, useBackupProgress } from './common';

export const DOSSIER_OPEN_METHOD = 'backup.verifyProjectDossier' as const;

/** Ce que la fenêtre fait du dossier : l'extraire (recommandé), enregistrer l'archive déchiffrée, ou le vérifier seulement. */
export type DossierOpenMode = 'directory' | 'zip' | 'check';

/** Vrai si le nom désigne un dossier chiffré (mot de passe demandé). */
export const isEncryptedDossierName = (path: string): boolean => path.toLowerCase().endsWith(`.${DOSSIER_EXTENSION}`);

/** Nom de fichier (dernier segment, séparateur Windows ou POSIX), sans extension. */
export function dossierBaseName(path: string): string {
  const last = path.split(/[\\/]/).pop() ?? path;
  return last.replace(/\.(posdossier|zip)$/i, '') || 'dossier';
}

/**
 * Le bouton est actif : un fichier choisi, aucune opération en cours, un mot de passe pour un dossier chiffré, un mode permis.
 * `encrypted` : dossier chiffré, d'après son nom ou d'après le service (« indiquez son mot de passe » pour un fichier renommé).
 */
export function dossierCanOpen(s: { path: string | null; password: string; mode: DossierOpenMode; busy: boolean; encrypted?: boolean }): boolean {
  if (s.busy || !s.path) return false;
  const encrypted = s.encrypted ?? isEncryptedDossierName(s.path);
  if (encrypted && s.password.length === 0) return false;
  return s.mode !== 'zip' || encrypted;
}

/** Paramètres de l'appel : mot de passe seulement pour un dossier chiffré, sortie selon le mode. */
export function dossierOpenParams(path: string, password: string, mode: DossierOpenMode, destination: string | null, overwrite: boolean, encrypted = isEncryptedDossierName(path)) {
  const base = encrypted && password.length > 0 ? { path, password } : { path };
  if (mode === 'check' || destination === null) return base;
  return mode === 'zip' ? { ...base, output: { kind: 'zip' as const, destination, overwrite } } : { ...base, output: { kind: 'directory' as const, destination } };
}

/** Fenêtre d'enregistrement de la destination (dossier extrait : nouveau nom de dossier ; archive : `.zip`). */
export function dossierOpenSaveRequest(path: string, mode: 'directory' | 'zip') {
  const base = dossierBaseName(path);
  return mode === 'zip'
    ? { title: 'Enregistrer l’archive déchiffrée du dossier', defaultPath: `${base}.${DOSSIER_PLAIN_EXTENSION}`, filters: [{ name: 'Archive ZIP', extensions: [DOSSIER_PLAIN_EXTENSION] }] }
    : { title: 'Nom du dossier où extraire le dossier du projet', defaultPath: base };
}

/** Phrase de tête du résultat : projet, auteur et date de l'export, puis le décompte. */
export function dossierCheckHeadline(r: ProjectDossierCheck): string {
  // Jour de l'export à l'heure du poste (un export fait à 23 h 30 n'est pas daté du lendemain).
  const at = r.generatedAt ? new Date(r.generatedAt) : null;
  const day = at && !Number.isNaN(at.getTime()) ? formatDateFr(`${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`) : '';
  const when = day ? ` le ${day}` : '';
  return `Dossier du projet « ${r.project.name} », exporté par ${r.generatedBy}${when} (${r.encrypted ? 'chiffré' : 'en clair'}) : ${r.summary}.`;
}

/** Phrases complémentaires : pièces absentes dès l'export, entrées inattendues, copie écrite. */
export function dossierCheckNotes(r: ProjectDossierCheck): string[] {
  const out: string[] = [];
  const n = r.counts.notCopied;
  if (n > 0) out.push(`${plural(n, 'pièce était déjà absente', 'pièces étaient déjà absentes')} à l’export : l’index ${n > 1 ? 'les nomme' : 'la nomme'}.`);
  const u = r.counts.unexpected;
  if (u > 0) out.push(`${plural(u, 'fichier inattendu', 'fichiers inattendus')} dans l’archive, ${u > 1 ? 'ni vérifiés ni extraits' : 'ni vérifié ni extrait'}.`);
  if (r.output?.kind === 'zip') out.push(`Archive déchiffrée enregistrée : ${r.output.path}`);
  if (r.output?.kind === 'directory') out.push(`Dossier extrait : ${r.output.path}${r.index ? `. Ouvrez « index.html » dans un navigateur : ${r.index}` : ''}`);
  return out;
}

/** Carte de l'écran « Sauvegarde et restauration » : ouvre la fenêtre. */
export function ProjectDossierOpenCard({ busy }: { busy: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card backup-card" aria-labelledby="backup-dossier-open" data-testid="backup-dossier-open">
      <h2 id="backup-dossier-open">Ouvrir un dossier exporté</h2>
      <p className="muted">Déchiffre le dossier d’un projet reçu (.posdossier ou .zip) et vérifie chaque pièce contre son empreinte, sans rien changer à l’espace.</p>
      <Button disabled={busy} onClick={() => setOpen(true)}>
        Ouvrir un dossier exporté…
      </Button>
      {open && <ProjectDossierOpenDialog onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Fenêtre « Ouvrir un dossier exporté » : utilisable avec ou sans espace ouvert. */
export function ProjectDossierOpenDialog({ onClose }: { onClose: () => void }) {
  const [path, setPath] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<DossierOpenMode>('directory');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectDossierCheck | null>(null);
  const progress = useBackupProgress(running);
  // Le service a dit que le fichier est chiffré (dossier chiffré renommé en « .zip ») : le mot de passe est alors demandé.
  const [askedPassword, setAskedPassword] = useState(false);
  const encrypted = path !== null && (askedPassword || isEncryptedDossierName(path));

  const choose = async () => {
    setError(null);
    const chosen = await call('shell.chooseFile', { title: 'Choisir le dossier d’un projet', filters: [{ name: 'Dossier d’un projet', extensions: [DOSSIER_EXTENSION, DOSSIER_PLAIN_EXTENSION] }] });
    if (!chosen) return;
    setPath(chosen);
    setAskedPassword(false);
    setResult(null);
    setPassword('');
    if (!isEncryptedDossierName(chosen) && mode === 'zip') setMode('directory');
  };

  const run = async () => {
    if (!path) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      let destination: string | null = null;
      let overwrite = false;
      if (mode !== 'check') {
        const target = await call('shell.chooseSaveTarget', dossierOpenSaveRequest(path, mode));
        if (!target) return;
        destination = target.path;
        overwrite = target.replaceConfirmed;
      }
      const r = await call(DOSSIER_OPEN_METHOD, dossierOpenParams(path, password, mode, destination, overwrite, encrypted));
      setPassword('');
      setResult(r);
    } catch (e) {
      if (isCancelled(e)) setNotice(cancelledMessage(e));
      else {
        const err = toApiError(e);
        if ((err.details as { passwordRequired?: unknown } | undefined)?.passwordRequired) setAskedPassword(true);
        setError(err);
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <Modal
      title="Ouvrir un dossier exporté"
      onClose={() => {
        if (!running) onClose();
      }}
      footer={
        <>
          <Button onClick={onClose} disabled={running}>
            Fermer
          </Button>
          <Button variant="primary" disabled={!dossierCanOpen({ path, password, mode, busy: running, encrypted })} onClick={() => void run()}>
            Ouvrir et vérifier…
          </Button>
        </>
      }
    >
      <div data-testid="dossier-open">
        <p className="muted small">Le dossier se lit sans espace ouvert ; rien n’est écrit dans un espace. La copie est écrite hors de tout espace Project OS.</p>
        <ErrorBanner error={error} title={error ? 'Le dossier n’a pas été ouvert' : undefined} />
        <div className="form-field">
          <Button onClick={() => void choose()} disabled={running}>
            Choisir le fichier du dossier…
          </Button>{' '}
          <span data-testid="dossier-open-file">{path ? (path.split(/[\\/]/).pop() ?? path) : 'Aucun fichier choisi'}</span>
        </div>
        {encrypted && (
          <div className="form-field">
            <label htmlFor="dossier-open-pw">Mot de passe du dossier</label>
            <input id="dossier-open-pw" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} disabled={running} />
          </div>
        )}
        <fieldset className="form-field">
          <legend>Que faire du dossier ?</legend>
          <label className="checkbox">
            <input type="radio" name="dossier-open-mode" checked={mode === 'directory'} onChange={() => setMode('directory')} disabled={running} /> L’extraire dans un
            dossier (recommandé)
          </label>
          {encrypted && (
            <label className="checkbox">
              <input type="radio" name="dossier-open-mode" checked={mode === 'zip'} onChange={() => setMode('zip')} disabled={running} /> Enregistrer l’archive
              déchiffrée (.zip)
            </label>
          )}
          <label className="checkbox">
            <input type="radio" name="dossier-open-mode" checked={mode === 'check'} onChange={() => setMode('check')} disabled={running} /> Le vérifier seulement,
            sans copie
          </label>
        </fieldset>
        {mode !== 'check' && (
          <p className="muted small">
            La copie est en clair : toute personne qui l’obtient lit le dossier. Si l’application s’arrête brutalement pendant l’écriture, un élément dont le nom
            finit par « .project-os-tmp » peut rester à côté : supprimez-le.
          </p>
        )}
        {running && <OperationProgress label="Ouverture du dossier" progress={progress} />}
        {notice && (
          <p className="banner banner-info" role="status">
            {notice}
          </p>
        )}
        {result && (
          <div className={`banner ${result.total > 0 ? 'banner-warning' : 'banner-info'}`} role="status" data-testid="dossier-open-result">
            <p>
              <strong>{dossierCheckHeadline(result)}</strong>
            </p>
            {result.problems.length > 0 && (
              <ul data-testid="dossier-open-problems">
                {result.problems.map((p) => (
                  <li key={p.entry}>
                    {p.label} : {p.state === 'altered' ? 'altérée (autre contenu que celui exporté)' : 'manquante'}
                  </li>
                ))}
                {result.total > result.problems.length && <li>… et {plural(result.total - result.problems.length, 'autre', 'autres')}</li>}
              </ul>
            )}
            {dossierCheckNotes(result).map((n) => (
              <p key={n} className="small">
                {n}
              </p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

/**
 * Action de l'accueil **sans espace ouvert** (poste neuf) : « Ouvrir un dossier exporté… ». Prête pour l'emplacement
 * `welcomeActions` du module « backup » ; la ligne qui la déclare dans `features/backup/index.tsx` est un passage demandé à la
 * coordination (fichier hors attribution de s36a2).
 */
export function WelcomeDossierOpen() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Ouvrir un dossier exporté…</Button>
      {open && <ProjectDossierOpenDialog onClose={() => setOpen(false)} />}
    </>
  );
}
