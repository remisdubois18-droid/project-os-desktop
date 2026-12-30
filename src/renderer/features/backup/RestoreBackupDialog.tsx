/**
 * Dialogue de restauration (UC-03) : choisir une sauvegarde, la vérifier, choisir un dossier vide ou
 * nouveau, restaurer, puis ouvrir l'espace restauré. Utilisable sans espace ouvert (accueil).
 * Mode « comme copie » présélectionné (R-14, écart EC-35) : nouvel identifiant et nom distinct ; le mode
 * « à l'identique » reste au choix (reprise d'un espace perdu, nouveau poste). Sauf si les documents sont dans le
 * dossier partagé de l'entreprise (P4G) : « à l'identique » est alors présélectionné et la copie refusée avant coup.
 * Mot de passe oublié (D-501) : la clé de secours imprimée ouvre la sauvegarde, puis l'espace restauré, où un nouveau mot de passe est choisi.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { BackupInspection, RestoreResult } from '../../../core/contracts/api/backup';
import { call, joinPath, toApiError, type ApiError } from '../../api/client';
import type { RecoverySheet } from '../../../core/domain/recovery-key';
import { maySpaceExit } from '../../components/before-close';
import { MoreHelp } from '../../components/MoreHelp';
import { emptyRecoveryWords, recoveryWordsComplete, RecoveryWordsInput, unknownWordsOf } from '../../components/recovery/RecoveryWordsInput';
import { BACKUP_SHEET_LIMITS, sheetDay } from '../../components/recovery/texts';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { notProtected, ProtectWorkspacePrompt } from '../../components/protect-workspace';
import { RestoreDiagnostic } from './RestoreDiagnostic';
import { SyncedFolderNotice, useSyncedFolderCheck } from './SyncedFolderNotice';
import { BACKUP_FILTERS, InspectionSummary, OperationProgress, SummaryLine, cancelledMessage, isCancelled, useBackupProgress } from './common';

/** Erreur « mot de passe requis » d'un fichier chiffré (details.passwordRequired, module backup). */
const asksPassword = (e: unknown) => !!(e as { details?: { passwordRequired?: unknown } } | null)?.details?.passwordRequired;
/** Feuille qui ouvre la sauvegarde (details.sheet) ou l'espace qu'elle contient (details.recoverySheet), dite par le refus ; `null` : aucune. */
function sheetOf(e: unknown): RecoverySheet | null {
  const d = (e as { details?: { sheet?: RecoverySheet | null; recoverySheet?: RecoverySheet } } | null)?.details;
  return d?.sheet ?? d?.recoverySheet ?? null;
}
const vaultLocked = (e: unknown): boolean => !!(e as { details?: { vaultLocked?: unknown } } | null)?.details?.vaultLocked;
/** Copie automatique, sans mot de passe, dont la clé manque à ce poste ou reste dans son coffre verrouillé : la clé de secours l'ouvre. */
function asksSheet(e: unknown): boolean {
  const d = (e as { details?: { keyMissing?: unknown } } | null)?.details;
  return sheetOf(e) !== null && (!!d?.keyMissing || vaultLocked(e));
}
/** Sauvegarde sans clé de base jointe (zip non chiffré) : le mot de passe de l'espace sauvegardé est requis (D-315). */
const asksWorkspacePassword = (e: unknown) => (e as { code?: unknown } | null)?.code === 'WORKSPACE_KEY_NEEDED';
/** Espace restauré qui s'ouvre avec un mot de passe (un espace sans mot de passe ne s'ouvre que sur son poste : le message suffit). */
const opensWithPassword = (e: unknown) => asksWorkspacePassword(e) && (e as { details?: { passwordSet?: unknown } }).details?.passwordSet !== false;

/** Documents dans le dossier partagé de l'entreprise : la restauration « comme copie » est refusée par le service (D-44). */
export const copyRefusedForSharedDocuments = (info: BackupInspection): boolean => (info.sharedDocuments ?? 0) > 0;

/**
 * Mode présélectionné : « comme copie », sauf si la sauvegarde ne peut pas être restaurée ainsi, ou sur un poste sans aucun
 * espace (FSE-15, audit du 21/12/2026) : rien ne peut s'y confondre, « À l'identique » reprend l'espace sous son nom d'origine.
 */
export const defaultRestoreAsCopy = (info: BackupInspection, freshStation = false): boolean => !freshStation && !copyRefusedForSharedDocuments(info);

/** Phrase du refus du service (`backup/archive.ts`), dite avant la validation plutôt qu'après. */
const sharedCopyWarning = (n: number): string =>
  `Cette sauvegarde ne contient pas les documents rangés dans le « Dossier des documents » partagé de l’entreprise (${plural(n, 'document', 'documents')}) : une copie (nouvel Espace de travail) ne peut pas les retrouver. Restaurez sans créer de copie.`;

/** Choix du mode de restauration et nom de la copie. */
export function RestoreModeSection({ info, asCopy, name, onMode, onName }: { info: BackupInspection; asCopy: boolean; name: string; onMode: (copy: boolean) => void; onName: (name: string) => void }) {
  const modeId = useId();
  const nameId = useId();
  const copyRefused = copyRefusedForSharedDocuments(info);
  return (
    <fieldset className="backup-restore-mode">
      <legend>Mode de restauration</legend>
      <div className="backup-restore-radios">
        <label>
          <input type="radio" name={`${modeId}-mode`} checked={asCopy} disabled={copyRefused} onChange={() => onMode(true)} /> Comme copie
        </label>
        <label>
          <input type="radio" name={`${modeId}-mode`} checked={!asCopy} onChange={() => onMode(false)} /> À l’identique
        </label>
      </div>
      {copyRefused && (
        <p className="banner banner-warning" role="status">
          {sharedCopyWarning(info.sharedDocuments ?? 0)}
        </p>
      )}
      <p className="hint">
        {asCopy
          ? 'Nouvel identifiant d’Espace de travail et nom distinct : la copie ne se confond pas avec l’Espace de travail d’origine s’il existe encore. Tout l’historique est conservé ; la restauration y est inscrite.'
          : 'Même identifiant que l’Espace de travail sauvegardé : pour reprendre un Espace de travail perdu ou sur un nouveau poste. Si l’original existe encore, les deux porteront le même identifiant.'}
      </p>
      {asCopy && (
        <FormField label="Nom de la copie" htmlFor={nameId} required>
          <input id={nameId} value={name} maxLength={120} onChange={(e) => onName(e.target.value)} required />
        </FormField>
      )}
    </fieldset>
  );
}

/** L'erreur est montrée en bas de la fenêtre, sauf quand le champ du dossier des documents la porte (sous la ligne de flottaison, elle passait inaperçue). */
export const showsAlertAtBottom = (atDocumentsFolder: boolean): boolean => !atDocumentsFolder;

/** Champ du dossier des documents partagé, suivi de l'alerte qui le concerne, qui défile jusqu'à l'écran quand elle apparaît. */
export function DocumentsFolderField({ id, value, busy, error, onChange, onChoose }: { id: string; value: string; busy: boolean; error: ApiError | null; onChange: (v: string) => void; onChoose: () => void }) {
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);
  return (
    <>
      <FormField
        label="Dossier des documents partagé de l’entreprise"
        htmlFor={id}
        required
        hint="Les documents de cet Espace de travail sont rangés dans un dossier partagé de l’entreprise, pas dans la sauvegarde. Indiquez où se trouve ce dossier sur ce poste (lecteur réseau ou dossier synchronisé) : il doit être joignable et vous devez pouvoir y écrire. Sans lui, la sauvegarde ne peut pas être restaurée sur ce poste."
      >
        <div className="input-row">
          <input id={id} value={value} onChange={(e) => onChange(e.target.value)} required />
          <Button onClick={onChoose} disabled={busy}>
            Parcourir…
          </Button>
        </div>
      </FormField>
      <div ref={alertRef}>
        <ErrorBanner error={error} title={error ? 'Restauration impossible' : undefined} />
      </div>
    </>
  );
}

/** Corps de l'écran « Espace restauré » : résumé, puis diagnostic des pièces quand le résultat le porte (x-b1, EXT-B1). */
export function RestoredWorkspace({ done }: { done: RestoreResult }) {
  return (
    <>
      <div role="status">
        <p>
          {done.copiedFrom ? (
            <>
              Copie « {done.workspace.name} » de l’Espace de travail « {done.copiedFrom.name} » restaurée dans :
            </>
          ) : (
            <>L’Espace de travail « {done.workspace.name} » a été restauré à l’identique dans :</>
          )}
          <br />
          <span className="backup-path">{done.directory}</span>
        </p>
        {done.copiedFrom && (
          <p className="muted">Nouvel identifiant d’Espace de travail : la copie ne se confond pas avec l’original. Tout l’historique est conservé ; la restauration y est inscrite.</p>
        )}
        <p>
          <SummaryLine summary={done.summary} />
        </p>
      </div>
      {/* Diagnostic des pièces (x-b1, EXT-B1) : absent d'un ancien producteur, l'écran reste celui d'avant. */}
      {done.documents && <RestoreDiagnostic diagnostic={done.documents} />}
      {/* D-1282 : reste d'une restauration que rien n'a pu retirer ; il garde une copie de données, et sert peut-être encore ailleurs. */}
      {done.leftovers && (
        <div className="banner banner-warning" role="status" data-restore-leftovers>
          <p>
            {done.leftovers.length > 1
              ? 'Les dossiers de préparation d’autres restaurations sont restés à côté. Ils peuvent contenir une copie de vos données. Si aucune restauration n’est en cours, supprimez-les :'
              : 'Le dossier de préparation d’une autre restauration est resté à côté. Il peut contenir une copie de vos données. Si aucune restauration n’est en cours, supprimez-le :'}
          </p>
          <ul>
            {done.leftovers.map((d) => (
              <li key={d}>
                <span className="backup-path">{d}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** `freshStation` : ouverte depuis l'accueil d'un poste sans aucun espace connu (FSE-15). */
export function RestoreBackupDialog({ initialPath, onClose, freshStation = false }: { initialPath?: string | null; onClose: () => void; freshStation?: boolean }) {
  const fileId = useId();
  const dirId = useId();
  const pwId = useId();
  const [path, setPath] = useState(initialPath ?? '');
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  /** Résultat de la vérification : il reçoit le focus du clavier quand il paraît (le bouton, désactivé pendant la vérification,
   * l'avait perdu ; ACC-N04, D-380). */
  const checkResult = useRef<HTMLElement>(null);
  useEffect(() => {
    if (inspection) checkResult.current?.focus();
  }, [inspection]);
  const [directory, setDirectory] = useState('');
  const [asCopy, setAsCopy] = useState(true);
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<RestoreResult | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);
  // SEC-01 : mot de passe de l'enveloppe chiffrée, demandé avant vérification puis réutilisé à la restauration.
  const [pwNeeded, setPwNeeded] = useState(false);
  const [password, setPassword] = useState('');
  // D-315 : sauvegarde qui ne joint pas la clé de la base (zip non chiffré) ; le mot de passe de l'espace sauvegardé la remplace.
  const [wsPwNeeded, setWsPwNeeded] = useState(false);
  const [wsPassword, setWsPassword] = useState('');
  // D-501 : feuille qui ouvre aussi la sauvegarde, et ses mots recopiés à la place du mot de passe (`null` : mot de passe demandé).
  const [sheet, setSheet] = useState<RecoverySheet | null>(null);
  const [words, setWords] = useState<string[] | null>(null);
  /** Mot de passe que la feuille remplace, et auquel on peut revenir ; `null` : aucun n'ouvrirait ce fichier ici. */
  const [backTo, setBackTo] = useState<'backup' | 'workspace' | null>(null);
  const wsPwId = useId();
  // Poste neuf (P4C, D-33) : la sauvegarde range ses documents dans un dossier partagé de l'entreprise ; dossier de ce poste demandé.
  const [needsDocumentsFolder, setNeedsDocumentsFolder] = useState(false);
  const [documentsFolder, setDocumentsFolder] = useState('');
  const docsId = useId();
  const progress = useBackupProgress(!!busy);
  /** Dossier du nouvel espace synchronisé par un service de nuage (SAV-6b) : dit sous le champ, dossier du PC proposé. */
  const synced = useSyncedFolderCheck(directory);
  // Fermer le dialogue pendant une vérification ou une restauration l'annule : rien ne se termine en silence.
  const close = () => {
    if (busy) void call('backup.cancel');
    onClose();
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setCancelled(null);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) setCancelled(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  /** Un autre fichier est choisi : plus rien de ce qui ouvrait le précédent. */
  const forgetKeys = () => {
    setPwNeeded(false);
    setPassword('');
    setWsPwNeeded(false);
    setWsPassword('');
    setSheet(null);
    setWords(null);
    setBackTo(null);
  };

  const check = (p: string, pw?: string, wsPw?: string, sheetWords?: string[] | null) =>
    run('Vérification de la sauvegarde…', async () => {
      setInspection(null);
      try {
        const info = await call('backup.inspect', { path: p, ...(pw !== undefined ? { password: pw } : {}), ...(wsPw !== undefined ? { workspacePassword: wsPw } : {}), ...(sheetWords ? { passphrase: sheetWords.join(' ') } : {}) });
        setInspection(info);
        // Vrai seulement si l'enveloppe est chiffrée par un mot de passe : le même mot de passe servira à la restauration.
        setPwNeeded(pw !== undefined);
        setName(`${info.workspace.name} (copie)`.slice(0, 120));
        setAsCopy(defaultRestoreAsCopy(info, freshStation));
        if (!directory) setDirectory(await call('workspace.suggestDirectory', { name: `${info.workspace.name} (restauré)` }));
      } catch (e) {
        // Enveloppe chiffrée sans mot de passe : afficher le champ ; mot de passe faux ou clé absente : l'erreur reste visible.
        if (pw === undefined && !sheetWords && asksPassword(e)) {
          setSheet(sheetOf(e));
          setPwNeeded(true);
          return;
        }
        if (!sheetWords && asksSheet(e)) {
          setSheet(sheetOf(e));
          setWords(emptyRecoveryWords());
          // Coffre du poste resté verrouillé : cela se dit, la feuille n'est que l'autre moyen.
          if (vaultLocked(e)) throw e;
          return;
        }
        if (wsPw === undefined && !sheetWords && asksWorkspacePassword(e)) {
          setSheet(sheetOf(e));
          setWsPwNeeded(true);
          return;
        }
        throw e;
      }
    });

  useEffect(() => {
    if (initialPath) void check(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseFile = () =>
    run('Choix du fichier…', async () => {
      const p = await call('shell.chooseFile', { title: 'Choisir la sauvegarde à restaurer', filters: BACKUP_FILTERS });
      if (!p) return;
      setPath(p);
      forgetKeys();
      setBusy(null);
      await check(p);
    });

  const chooseDirectory = () =>
    run('Choix du dossier…', async () => {
      const parent = await call('shell.chooseDirectory', { title: 'Dossier dans lequel créer l’Espace de travail restauré', purpose: 'workspaceLocation' });
      if (parent && inspection) setDirectory(joinPath(parent, `${inspection.workspace.name} (restauré)`.replace(/[<>:"/\\|?*]/g, ' ')));
    });

  const chooseDocumentsFolder = () =>
    run('Choix du dossier…', async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier des documents partagé de l’entreprise', purpose: 'documentsFolder' });
      if (folder) setDocumentsFolder(folder);
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!inspection) {
      void check(path.trim(), pwNeeded && !words ? password : undefined, wsPwNeeded ? wsPassword : undefined, words);
      return;
    }
    void run('Restauration en cours…', async () => {
      // Le mot de passe n'est transmis que pour une enveloppe chiffrée ; ignoré côté service sinon.
      const params = {
        path: inspection.path,
        directory: directory.trim(),
        ...(words ? { passphrase: words.join(' ') } : pwNeeded ? { password } : {}),
        ...(wsPwNeeded ? { workspacePassword: wsPassword } : {}),
        ...(asCopy ? { copy: { name: name.trim() } } : {}),
        ...(needsDocumentsFolder && documentsFolder.trim() ? { documentsFolderPath: documentsFolder.trim() } : {}),
      };
      try {
        setDone(await call('backup.restore', params));
      } catch (e) {
        // Documents dans un dossier partagé non réglé sur ce poste : on demande ce dossier plutôt que de rester bloqué.
        // Une restauration en copie reste refusée (message du service) : seule la restauration à l'identique le reprend.
        const err = toApiError(e);
        if (!asCopy && (err.details as { setting?: unknown } | undefined)?.setting === 'Dossier des documents') setNeedsDocumentsFolder(true);
        else throw e;
      }
    });
  };

  /** Sauvegarde antérieure au chiffrement restaurée : mot de passe à choisir avant de l'ouvrir (SEC-N02). */
  const [protect, setProtect] = useState(false);
  /** Mot de passe de l'espace restauré : sa clé n'est gardée que pour l'ouverture qui suit, refusée ou non. `null` : pas encore demandé. */
  const [openPassword, setOpenPassword] = useState<string | null>(null);
  const openRestored = () =>
    run('Ouverture de l’Espace de travail restauré…', async () => {
      if (!done || !(await maySpaceExit())) return;
      try {
        // Mot de passe oublié : la même feuille ouvre l'espace restauré, et un nouveau mot de passe y est aussitôt demandé.
        if (words) await call('workspace.openWithRecovery', { directory: done.directory, passphrase: words.join(' ') });
        else await call('workspace.open', { directory: done.directory, ...(openPassword ? { password: openPassword } : {}) });
      } catch (e) {
        if (openPassword === null && opensWithPassword(e)) return setOpenPassword('');
        if (!notProtected(toApiError(e))) throw e;
        setProtect(true);
        return;
      }
      onClose();
    });
  const openProtected = (password: string, remember: boolean) =>
    run('Protection et ouverture de l’Espace de travail restauré…', async () => {
      if (!done || !(await maySpaceExit())) return;
      await call('workspace.open', { directory: done.directory, protectWithPassword: password, ...(remember ? { rememberOnStation: true } : {}) });
      onClose();
    });

  if (done) {
    return (
      <Modal
        title="Espace de travail restauré"
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Fermer</Button>
            <Button variant="primary" onClick={() => void openRestored()} disabled={!!busy || openPassword === ''}>
              Ouvrir l’Espace de travail restauré
            </Button>
          </>
        }
      >
        <RestoredWorkspace done={done} />
        {words && <p data-restored-with-sheet>Votre clé de secours ouvrira cet Espace de travail. Vous choisirez aussitôt un nouveau mot de passe.</p>}
        {openPassword !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void openRestored();
            }}
          >
            <FormField label="Mot de passe de l’Espace de travail" htmlFor={wsPwId} required hint="Celui de l’Espace de travail sauvegardé, pas celui de la sauvegarde.">
              <input id={wsPwId} type="password" autoComplete="off" autoFocus value={openPassword} onChange={(e) => setOpenPassword(e.target.value)} required />
            </FormField>
          </form>
        )}
        {protect && <ProtectWorkspacePrompt directory={done.directory} busy={!!busy} onProtect={(pw, remember) => void openProtected(pw, remember)} onCancel={() => setProtect(false)} />}
        {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
        <ErrorBanner error={error} />
      </Modal>
    );
  }

  return (
    <Modal
      title="Restaurer une sauvegarde"
      wide
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button
            variant="primary"
            type="submit"
            form={`${fileId}-form`}
            disabled={!!busy || !path.trim() || (words ? !recoveryWordsComplete(words) : pwNeeded && !password) || (wsPwNeeded && !wsPassword) || (!!inspection && (!directory.trim() || (asCopy && (!name.trim() || copyRefusedForSharedDocuments(inspection))) || (needsDocumentsFolder && !documentsFolder.trim())))}
          >
            {inspection ? 'Restaurer' : 'Vérifier la sauvegarde'}
          </Button>
        </>
      }
    >
      <form id={`${fileId}-form`} onSubmit={submit} className="backup-restore-form">
        <FormField label="Fichier de sauvegarde" htmlFor={fileId} required hint="Fichier .posbackup créé par Project OS.">
          <div className="input-row">
            <input
              id={fileId}
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setInspection(null);
                forgetKeys();
              }}
              required
            />
            <Button onClick={() => void chooseFile()} disabled={!!busy}>
              Parcourir…
            </Button>
          </div>
        </FormField>
        {words && !inspection && (
          <div data-backup-sheet>
            {sheet && (
              <p>
                Prenez la feuille au repère <strong>{sheet.mark}</strong>, du {sheetDay(sheet.createdAt)}.
              </p>
            )}
            <p className="muted">{BACKUP_SHEET_LIMITS}</p>
            <RecoveryWordsInput
              words={words}
              onChange={(w) => {
                setWords(w);
                setError(null);
              }}
              unknown={unknownWordsOf(error)}
              disabled={!!busy}
            />
            {backTo && (
              <Button
                onClick={() => {
                  setWords(null);
                  setWsPwNeeded(backTo === 'workspace');
                  setError(null);
                }}
                disabled={!!busy}
              >
                Revenir au mot de passe
              </Button>
            )}
          </div>
        )}
        {pwNeeded && !words && (
          <FormField
            label="Mot de passe de la sauvegarde"
            htmlFor={pwId}
            required
            hint="Cette sauvegarde est chiffrée : le mot de passe choisi à sa création est requis pour la vérifier et la restaurer."
          >
            <input id={pwId} type="password" autoComplete="off" autoFocus={backTo !== null} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </FormField>
        )}
        {wsPwNeeded && (
          <FormField
            label="Mot de passe de l’Espace de travail sauvegardé"
            htmlFor={wsPwId}
            required
            hint="Cette sauvegarde ne contient pas la clé des données : le mot de passe de l’Espace de travail, choisi à sa création, permet de l’ouvrir."
          >
            <input id={wsPwId} type="password" autoComplete="off" autoFocus={backTo !== null} value={wsPassword} onChange={(e) => setWsPassword(e.target.value)} required />
          </FormField>
        )}
        {(pwNeeded || wsPwNeeded) && !words && !inspection && (
          <MoreHelp key={path} label="Mot de passe oublié ?" testId="backup-password-forgotten">
            {sheet ? (
              <>
                <p>
                  Cette sauvegarde s’ouvre aussi avec votre clé de secours imprimée : feuille <strong>{sheet.mark}</strong>, du {sheetDay(sheet.createdAt)}.
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    setBackTo(wsPwNeeded ? 'workspace' : 'backup');
                    setPassword('');
                    setWsPwNeeded(false);
                    setWsPassword('');
                    setError(null);
                    setWords(emptyRecoveryWords());
                  }}
                  disabled={!!busy}
                >
                  J’ai ma clé de secours
                </Button>
              </>
            ) : (
              <p>Aucune clé de secours n’ouvre cette sauvegarde : elle ne s’ouvre qu’avec {wsPwNeeded ? 'le mot de passe de l’Espace de travail' : 'son mot de passe'}. Personne ne peut le retrouver.</p>
            )}
          </MoreHelp>
        )}
        {inspection && (
          <>
            <section className="backup-restore-check" aria-label="Résultat de la vérification" tabIndex={-1} ref={checkResult} data-testid="backup-check-result">
              <p>
                <strong>Sauvegarde valide.</strong>
              </p>
              <InspectionSummary info={inspection} showFile={false} />
            </section>
            <RestoreModeSection info={inspection} asCopy={asCopy} name={name} onMode={setAsCopy} onName={setName} />
            <p>Aucun Espace de travail existant n’est jamais remplacé.</p>
            <FormField label="Dossier du nouvel Espace de travail" htmlFor={dirId} required hint="Dossier inexistant ou vide.">
              <div className="input-row">
                <input id={dirId} value={directory} onChange={(e) => setDirectory(e.target.value)} required />
                <Button onClick={() => void chooseDirectory()} disabled={!!busy}>
                  Parcourir…
                </Button>
              </div>
            </FormField>
            <SyncedFolderNotice check={synced} disabled={!!busy} onUse={setDirectory} />
            {needsDocumentsFolder && (
              <DocumentsFolderField id={docsId} value={documentsFolder} busy={!!busy} error={error} onChange={setDocumentsFolder} onChoose={() => void chooseDocumentsFolder()} />
            )}
          </>
        )}
      </form>
      {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
      {cancelled && (
        <p className="banner banner-warning" role="status">
          {cancelled}
        </p>
      )}
      {showsAlertAtBottom(inspection !== null && needsDocumentsFolder) && <ErrorBanner error={error} title={error ? 'Restauration impossible' : undefined} />}
    </Modal>
  );
}
