/**
 * Accueil sans espace ouvert : créer, ouvrir ou rouvrir un espace de travail local (UC-02). Un seul chemin à l'écran (S1,
 * D-431) : créer son premier espace, rouvrir l'un de ses espaces, ou répondre à la question en cours ; le reste est replié.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ApiParams } from '../../core/contracts/api';
import type { PosErrorData } from '../../core/contracts/errors';
import { ApiError, call, joinPath, toApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { focusLost } from '../components/focus-back';
import { neverChanges } from '../api/refresh';
import { Button, ErrorBanner, FormField, formatDateTime } from '../components/ui';
import { RestoreBackupDialog, SalvageDialog } from '../features/backup';
import { isCancelled } from '../features/backup/common';
import { bindCreationPassword, dropCreationPassword, holdCreationPassword } from '../features/backup/creation-password';
import { SyncedFolderNotice, useSyncedFolderCheck } from '../features/backup/SyncedFolderNotice';
import { foreignLockOf, LockTakeOverPanel, type ForeignLock } from './LockTakeOver';
import { filesToLeave, UpdateWithoutFiles } from './UpdateWithoutFiles';
import { welcomeActions } from '../features/registry';
import { WelcomeActionList } from './welcome-actions';
import './welcome-s1.css';
import { notProtected, ProtectWorkspacePrompt, RememberOnStation } from '../components/protect-workspace';
import { PROTECTED_SCOPE, UNPROTECTED_FILES } from '../components/protection-scope';
import { MoreHelp } from '../components/MoreHelp';
import { askOpenFolder, OPEN_FOLDER, useOpenFolderAsked } from '../components/open-folder-request';
import { FROM_WELCOME_CREATE, FROM_WELCOME_OPEN } from '../features/projectfolder/open-texts';
import { PasswordStrength } from '../components/password-strength';
import { WORKSPACE_PASSWORD_MIN, workspacePasswordProblem } from '../../core/domain/workspace-password';
import type { RecoverySheet } from '../../core/domain/recovery-key';
import { offerRecovery, takeReopening } from '../components/recovery/offer';
import { emptyRecoveryWords, recoveryWordsComplete, RecoveryWordsInput, unknownWordsOf } from '../components/recovery/RecoveryWordsInput';
import { sheetDay } from '../components/recovery/texts';
import { PASSWORD_FORGOTTEN_TEXT } from '../../core/ui/how-to';
import { WelcomeDrawing } from '../components/frise-drawing';
import { Sign } from '../components/icons';

/** Ouverture refusée parce qu'un fichier de document manque dans l'espace (P4D) : peut être un dossier partagé non réglé. */
function missingDocumentsFile(e: { code: string; details?: unknown }): boolean {
  const d = e.details as { integrity?: unknown; path?: unknown } | undefined;
  return e.code === 'WORKSPACE_INVALID' && d?.integrity === 'missing_file' && typeof d.path === 'string' && d.path.startsWith('files/documents/');
}

/** Espace verrouillé tout seul (FDP-04, D-465) : son nom et pourquoi ; `null` pour tout autre refus. */
function lockedOf(e: { code: string; details?: unknown } | null | undefined): { name: string; why: string } | null {
  const l = e?.code === 'WORKSPACE_KEY_NEEDED' ? (e.details as { locked?: { reason?: unknown; name?: unknown } } | undefined)?.locked : undefined;
  if (!l || typeof l.name !== 'string') return null;
  return { name: l.name, why: l.reason === 'manual' ? 'à votre demande' : l.reason === 'idle' ? 'après un moment sans activité' : l.reason === 'suspend' ? 'à la mise en veille de l’ordinateur' : 'en même temps que votre session de l’ordinateur' };
}

/**
 * Espace chiffré dont la clé n'est pas sur ce poste (D-315) : mot de passe de l'espace à saisir. `passwordSet` faux : aucun
 * mot de passe n'existe, l'espace ne s'ouvre que sur le poste qui l'a créé (message seul, sans saisie).
 */
function keyNeeded(e: { code: string; details?: unknown } | null | undefined): { passwordSet: boolean; wrong: boolean } | null {
  if (e?.code !== 'WORKSPACE_KEY_NEEDED') return null;
  const d = e.details as { passwordSet?: unknown; wrongPassword?: unknown } | undefined;
  return { passwordSet: d?.passwordSet !== false, wrong: d?.wrongPassword === true };
}

/** Clé de secours de l'espace refusé (D-485) : sa feuille si l'on sait qu'elle existe ; `true` : peut-être une (renouvellement coupé). */
function recoveryOf(e: { details?: unknown } | null | undefined): RecoverySheet | boolean {
  const d = e?.details as { recoverySheet?: RecoverySheet; renewalInterrupted?: unknown } | undefined;
  return d?.recoverySheet ?? d?.renewalInterrupted === true;
}

/** Fichier de l'espace absent ou abîmé (FSE-14) : l'issue est une sauvegarde, le geste est proposé sous le message. */
function restoreAdvised(e: { details?: unknown } | null | undefined): boolean {
  return (e?.details as { restore?: unknown } | undefined)?.restore === true;
}

/** Fichier d'identité absent ou abîmé, données là (D-1284) : dossier où le refaire, proposé avant la sauvegarde ; `null` pour tout autre refus. */
function rebuildIn(e: { details?: unknown } | null | undefined): string | null {
  const d = e?.details as { rebuild?: unknown; directory?: unknown } | undefined;
  return d?.rebuild === true && typeof d.directory === 'string' ? d.directory : null;
}

/** Base abîmée (D-1403) : dossier dont ce qui se lit encore peut être récupéré ; `null` pour tout autre refus. */
function salvageIn(e: { details?: unknown } | null | undefined): string | null {
  const d = e?.details as { salvage?: unknown; directory?: unknown } | undefined;
  return d?.salvage === true && typeof d.directory === 'string' ? d.directory : null;
}

function RestoreAdvice({ busy, onRebuild, onSalvage, onRestore }: { busy: boolean; onRebuild: (() => void) | null; onSalvage: (() => void) | null; onRestore: () => void }) {
  return (
    <p data-restore-advice>
      {onRebuild && (
        <>
          <Button variant="primary" onClick={onRebuild} disabled={busy}>
            Refaire ce fichier et ouvrir
          </Button>{' '}
        </>
      )}
      <Button onClick={onRestore} disabled={busy}>
        Restaurer une sauvegarde…
      </Button>
      {onSalvage && (
        <>
          {' '}
          <Button variant="ghost" onClick={onSalvage} disabled={busy}>
            Récupérer ce qui se lit encore…
          </Button>
        </>
      )}
    </p>
  );
}

/** Dernier nom d'un chemin de dossier : « C:\\Projets\\DSI » → « DSI ». */
const folderName = (directory: string): string => directory.split(/[\\/]+/).filter(Boolean).pop() ?? directory;

/** Chemin complet : lettre de lecteur, chemin réseau ou racine. Un chemin relatif se lirait depuis le dossier de travail de l'application. */
const ABSOLUTE_PATH = /^([a-zA-Z]:[\\/]|\\\\|\/)/;
export const FULL_PATH_NEEDED = 'Indiquez le chemin complet du dossier, depuis la racine du disque (ou utilisez « Parcourir… »).';

/** FSE-07 : confirmation pour garder un dossier synchronisé par un service de nuage. */
export const SYNCED_CONFIRM_LABEL =
  'Je garde ce dossier quand même : je sais qu’il est copié dans le nuage et qu’un Espace de travail ouvert sur deux postes à la fois peut s’abîmer.';
export const SYNCED_CONFIRM_NEEDED = 'Ce dossier est synchronisé : choisissez un dossier du PC, ou cochez la case pour le garder quand même.';

/** NOV-23 : au cinquième essai refusé, l'aide en cas d'oubli s'ouvre d'elle-même. */
const FORGOTTEN_OPEN_AFTER = 5;

/** Nom de réserve du profil quand le compte du poste n'en donne aucun (`backend-app.ts`). */
const PLACEHOLDER_NAME = 'Utilisateur';

function sanitize(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Mes projets';
}

export function Welcome({ startupError, startupDirectory = null }: { startupError: PosErrorData | null; startupDirectory?: string | null }) {
  const info = useQuery(() => call('app.info'), [], neverChanges);
  const recent = useQuery(() => call('workspace.recent'), []);
  // FSE-09 (audit du 21/12/2026) : réglages du poste trouvés abîmés au lancement ; dit ici, une seule lecture (aucun rafraîchissement).
  const settingsRepairedRead = useQuery(() => call('app.startup').then((s) => s.settingsRepaired ?? null), [], () => false).data ?? null;
  // Dit une seule fois par lancement : une fois l'accueil quitté (espace ouvert), l'avis ne revient pas au retour à l'accueil.
  const settingsRepaired = settingsNotice.done ? null : settingsRepairedRead;
  useEffect(() => () => {
    if (settingsRepairedRead) settingsNotice.done = true;
  }, [settingsRepairedRead]);
  const [name, setName] = useState('Mes projets');
  const [directory, setDirectory] = useState('');
  const [dirEdited, setDirEdited] = useState(false);
  const [userName, setUserName] = useState('');
  const [openPath, setOpenPath] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  /** Ouverture annulée par l'utilisateur pendant la sauvegarde de sécurité (EC-25) : information, pas une erreur. */
  const [cancelled, setCancelled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [salvaging, setSalvaging] = useState<string | null>(null);
  /** « Ouvrir le projet d'un dossier… » (D-485) : la fenêtre du geste s'ouvre une fois l'espace créé ou rouvert. */
  const folderAsked = useOpenFolderAsked();
  /** Dossier de la dernière tentative d'ouverture : sert à proposer la reprise d'un espace ouvert sur un autre poste. */
  const [attempted, setAttempted] = useState<string | null>(null);
  /** Espace dont les documents manquent (dossier partagé peut-être non réglé sur ce poste) : invite du dossier des documents. */
  /** `password`, `remember` : saisis à l'invite du mot de passe, renvoyés avec le dossier (la clé n'est pas gardée entre deux essais). */
  const [docsPrompt, setDocsPrompt] = useState<{ directory: string; original: ApiError; password?: string; passphrase?: string; remember?: boolean; takeOver?: { host: string; since: string } } | null>(null);
  const [documentsFolder, setDocumentsFolder] = useState('');
  const docsId = useId();
  /** Mot de passe du nouvel espace (D-315), deux fois. */
  const [wsPassword, setWsPassword] = useState('');
  const [wsPassword2, setWsPassword2] = useState('');
  /** Case « Se souvenir sur ce poste » (D-315) : décochée par défaut, rien n'est gardé sur un poste prêté. */
  const [wsRemember, setWsRemember] = useState(false);
  /** UX-N04 (C5) : erreurs de la création rattachées à leur champ, en français, effacées dès que la saisie change. */
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'ws-dir' | 'ws-password' | 'ws-password2' | 'ws-synced-ok', string>>>({});
  /** Champ en défaut où le curseur vient d'être posé : son erreur est lue avec lui, pas une seconde fois à part (D-1315). */
  const [readWithField, setReadWithField] = useState<string | null>(null);
  /** « Afficher le mot de passe » (UX-N04) : les deux saisies en clair, à la demande. */
  const [showPassword, setShowPassword] = useState(false);
  /** S1 (D-431) : options de la création (dossier, « Se souvenir », votre nom), repliées ; rouvertes par une erreur sur le dossier. */
  const [optionsOpen, setOptionsOpen] = useState(false);
  /** Saisie d'un champ de la création : efface son erreur et le bandeau périmé (UX-N04). */
  const edited = (field: 'ws-name' | 'ws-dir' | 'ws-password' | 'ws-password2') => {
    setError(null);
    // Un autre dossier rend périmée l'erreur de la confirmation du dossier synchronisé (FSE-07).
    const stale = field === 'ws-dir' ? ['ws-dir', 'ws-synced-ok'] : [field];
    setFieldErrors((f) => {
      if (!stale.some((k) => k in f)) return f;
      const next = { ...f };
      for (const k of stale) delete next[k as keyof typeof next];
      return next;
    });
  };
  /** Espace chiffré à ouvrir dont la clé n'est pas sur ce poste : saisie de son mot de passe (D-315). */
  /** `takeOver` : reprise du verrou d'un autre poste confirmée, en attente du mot de passe (FSE-01) ; elle suit la saisie. */
  const [keyPrompt, setKeyPrompt] = useState<{ directory: string; recovery: RecoverySheet | boolean; passwordless?: boolean; takeOver?: { host: string; since: string } } | null>(null);
  /** « J'ai ma clé de secours » (D-485) : mots recopiés de la feuille, en mémoire de cet écran seulement ; `null` : on saisit le mot de passe. */
  const [sheetWords, setSheetWords] = useState<string[] | null>(null);
  const [openPassword, setOpenPassword] = useState('');
  const [openRemember, setOpenRemember] = useState(false);
  /** NOV-23 : saisie en clair à la demande, et nombre d'essais refusés (l'aide en cas d'oubli se montre après le premier). */
  const [showOpenPassword, setShowOpenPassword] = useState(false);
  const [openFailures, setOpenFailures] = useState(0);
  const keyId = useId();
  /** Espace antérieur au chiffrement : protection par un mot de passe à accepter avant de l'ouvrir (SEC-N02). */
  const [protectPrompt, setProtectPrompt] = useState<{ directory: string } | null>(null);
  /**
   * Clé absente de ce poste : demande le mot de passe, ou directement les mots de la feuille quand l'espace n'a pas de mot de passe
   * (D-485). `false` : ni l'un ni l'autre n'est possible, le message du refus reste.
   */
  const askKey = (directory: string, refusal: { code: string; details?: unknown }, takeOver?: { host: string; since: string }): boolean => {
    const needed = keyNeeded(refusal);
    const recovery = recoveryOf(refusal);
    if (!needed || (!needed.passwordSet && !recovery)) return false;
    setKeyPrompt({ directory, recovery, ...(needed.passwordSet ? {} : { passwordless: true }), ...(takeOver ? { takeOver } : {}) });
    setSheetWords(needed.passwordSet ? null : emptyRecoveryWords());
    return true;
  };
  // « Fermer l'espace et utiliser la feuille » (Protection et mots de passe) : la saisie des mots s'ouvre tout de suite.
  useEffect(() => {
    const target = takeReopening();
    if (!target) return;
    setKeyPrompt({ directory: target.directory, recovery: target.sheet });
    setSheetWords(emptyRecoveryWords());
  }, []);
  // Réouverture du démarrage refusée faute de clé sur ce poste (D-315) : même saisie, pour le dernier espace.
  useEffect(() => {
    if (startupDirectory && startupError) askKey(startupDirectory, startupError);
    // D-372 : réouverture du démarrage refusée faute de documents : même invite qu'à l'ouverture (dossier, ou ouvrir sans eux).
    if (startupDirectory && startupError && missingDocumentsFile(startupError)) {
      setDocsPrompt({ directory: startupDirectory, original: new ApiError(startupError.code, startupError.message, startupError.details) });
    }
    if (startupDirectory && notProtected(startupError)) setProtectPrompt({ directory: startupDirectory });
  }, [startupError, startupDirectory]);
  /** Dossier synchronisé par un service de nuage (SAV-6b) : dit sous le champ, avec un dossier du PC proposé. */
  const synced = useSyncedFolderCheck(directory);
  /**
   * FSE-07 (audit du 21/12/2026) : créer l'espace dans un dossier synchronisé demande une confirmation explicite, valable pour ce
   * dossier seulement (changer de dossier la retire).
   */
  const [syncedConfirmedFor, setSyncedConfirmedFor] = useState<string | null>(null);
  const syncedUnconfirmed = !!synced?.synced && syncedConfirmedFor !== directory.trim();
  // Un autre dossier retire la confirmation : revenir au premier la redemande.
  useEffect(() => {
    setSyncedConfirmedFor((c) => (c === directory.trim() ? c : null));
  }, [directory]);

  /** Nom de session confirmé au premier partage de projet (F2) : il ne se change plus ici, mais par la rubrique « Partage de projets » (une seule fois). */
  const [nameConfirmed, setNameConfirmed] = useState(false);

  // Accueil affiché : aucun espace ouvert, le mot de passe d'une création précédente ne reste pas en mémoire (D-371).
  useEffect(() => dropCreationPassword(), []);
  // ACC-N08 (lot G4) : à l'arrivée sur l'accueil, le curseur du clavier se pose sur le premier espace récent, sinon sur le nom
  // de l'espace à créer ; jamais s'il est déjà ailleurs (mot de passe demandé, saisie commencée).
  const recentLoaded = recent.data !== null && recent.data !== undefined;
  useEffect(() => {
    if (!recentLoaded || !focusLost()) return;
    (document.querySelector<HTMLElement>('.recent-open') ?? document.getElementById('ws-name'))?.focus();
  }, [recentLoaded]);

  useEffect(() => {
    // Nom du poste proposé seulement si la personne n'a encore rien saisi : arrivé après sa saisie (poste lent), il la
    // remplaçait en silence et l'historique portait le nom du compte Windows (vu sur une machine GitHub, D-365).
    // NOV-10 : le nom de réserve du poste (« Utilisateur ») n'est pas un nom : champ laissé vide, la personne écrit le sien.
    void call('profile.get').then((p) => setUserName((saisi) => (saisi === '' && p.name !== PLACEHOLDER_NAME ? p.name : saisi)));
    void call('profile.nameStatus').then((s) => setNameConfirmed(s.confirmed), () => undefined);
  }, []);

  // Curseur dans le champ : la proposition attend qu'il en sorte, sinon elle s'ajoutait à un chemin en cours de saisie (poste lent).
  // Des références, pas un état : redessiner le champ au moment où il prend le curseur défait la sélection.
  const inDirectory = useRef(false);
  const waitingDirectory = useRef<string | null>(null);
  useEffect(() => {
    waitingDirectory.current = null;
    if (dirEdited) return;
    let active = true;
    void call('workspace.suggestDirectory', { name: sanitize(name) }).then((d) => {
      if (!active) return;
      if (inDirectory.current) waitingDirectory.current = d;
      else setDirectory(d);
    });
    return () => {
      active = false;
    };
  }, [name, dirEdited]);
  const leaveDirectory = () => {
    inDirectory.current = false;
    if (waitingDirectory.current !== null) setDirectory(waitingDirectory.current);
    waitingDirectory.current = null;
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setCancelled(false);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) setCancelled(true);
      else setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    void createChecked();
  };
  const createChecked = async () => {
    // UX-N04 (C5) : contrôles de l'application, chacun sous son champ (plus de bulles du système ni de bandeau général) ;
    // le premier champ en défaut reçoit le curseur.
    const found: typeof fieldErrors = {};
    const target = directory.trim();
    if (!ABSOLUTE_PATH.test(target)) found['ws-dir'] = FULL_PATH_NEEDED;
    const passwordProblem = workspacePasswordProblem(wsPassword);
    if (passwordProblem) found['ws-password'] = passwordProblem;
    else if (wsPassword !== wsPassword2) found['ws-password2'] = 'Les deux saisies du mot de passe de l’Espace de travail ne sont pas identiques.';
    // FSE-07 : vérification du dossier pas encore revenue (saisie ou collage suivi aussitôt d'Entrée) : elle est faite ici,
    // avant de créer ; une vérification impossible ne bloque pas (jamais un refus).
    let syncedNow = synced;
    if (!syncedNow && !found['ws-dir']) syncedNow = await call('backup.checkDirectory', { path: target }).catch(() => null);
    if (syncedNow?.synced && syncedConfirmedFor !== target) found['ws-synced-ok'] = SYNCED_CONFIRM_NEEDED;
    setFieldErrors(found);
    const first = (['ws-dir', 'ws-password', 'ws-password2', 'ws-synced-ok'] as const).find((k) => found[k]);
    if (first) {
      setError(null);
      // Curseur déjà dans ce champ (Entrée tapée depuis lui) : il ne bouge pas, l'erreur est donc annoncée.
      setReadWithField(document.activeElement?.id === first ? null : first);
      if (first === 'ws-dir') setOptionsOpen(true);
      // Le bloc replié s'ouvre au rendu suivant : le curseur s'y pose ensuite.
      setTimeout(() => document.getElementById(first)?.focus(), 0);
      return;
    }
    void run(async () => {
      if (!nameConfirmed && userName.trim()) await call('profile.update', { name: userName.trim() });
      // D-371 : le mot de passe protège aussi la copie proposée à l'arrivée dans l'espace (« Où garder une copie ? »),
      // seulement si la personne accepte qu'il reste sur ce poste (« Se souvenir sur ce poste ») : la programmation le garde
      // au coffre du PC. Sinon la proposition demande un mot de passe propre à la copie.
      if (wsRemember) holdCreationPassword(wsPassword);
      try {
        const { id } = await call('workspace.create', { directory: directory.trim(), name: name.trim(), password: wsPassword, ...(wsRemember ? { rememberOnStation: true } : {}) });
        bindCreationPassword(id);
        offerRecovery(id);
      } catch (e) {
        dropCreationPassword();
        throw e;
      }
    });
  };

  const browseCreate = () =>
    void run(async () => {
      const parent = await call('shell.chooseDirectory', { title: 'Dossier dans lequel créer l’Espace de travail', purpose: 'workspaceLocation' });
      if (parent) {
        setDirectory(joinPath(parent, sanitize(name)));
        setDirEdited(true);
      }
    });

  /** Espace dont la personne a demandé de refaire le fichier d'identité (D-1284) : le mot de passe ou une reprise de verrou peuvent encore être demandés. */
  const rebuilding = useRef<string | null>(null);
  const rebuildAnd = <P extends { directory: string }>(params: P): P => (rebuilding.current === params.directory ? { ...params, rebuildManifest: true } : params);
  const open = async (directory: string, rebuild = false) => {
    rebuilding.current = rebuild ? directory : null;
    setAttempted(directory);
    setDocsPrompt(null);
    setKeyPrompt(null);
    setSheetWords(null);
    setProtectPrompt(null);
    setProtecting(null);
    try {
      return await openCall({ directory });
    } catch (e) {
      const err = toApiError(e);
      // Espace chiffré venu d'un autre poste (D-315) : saisie du mot de passe de l'espace au lieu de l'impasse.
      if (askKey(directory, err)) {
        setOpenPassword('');
        // Compteur propre à l'espace demandé (NOV-23) : les refus d'un autre espace ne comptent pas ici.
        setOpenFailures(0);
        setOpenRemember(false);
        return null;
      }
      // Espace antérieur au chiffrement (SEC-N02) : jamais protégé sans accord ; mot de passe à choisir.
      if (notProtected(err)) {
        setProtectPrompt({ directory });
        return null;
      }
      // Au lieu de l'impasse : l'invite du dossier partagé ; le message d'origine reste lisible dans l'invite.
      if (!missingDocumentsFile(err)) throw e;
      setDocumentsFolder('');
      setDocsPrompt({ directory, original: err });
      return null;
    }
  };

  const rebuildOf = (refusal: { details?: unknown } | null) => {
    const directory = rebuildIn(refusal);
    return directory === null ? null : () => void run(() => open(directory, true));
  };

  const salvageOf = (refusal: { details?: unknown } | null) => {
    const directory = salvageIn(refusal);
    return directory === null ? null : () => setSalvaging(directory);
  };

  const openWithPassword = (e: FormEvent) => {
    e.preventDefault();
    if (!keyPrompt || !openPassword) return;
    void run(async () => {
      try {
        await openCall({
          directory: keyPrompt.directory,
          password: openPassword,
          ...(openRemember ? { rememberOnStation: true } : {}),
          ...(keyPrompt.takeOver ? { takeOverLock: keyPrompt.takeOver } : {}),
        });
        setKeyPrompt(null);
        setOpenFailures(0);
      } catch (err) {
        // Mot de passe juste ; reste le dossier partagé des documents : même invite qu'à l'ouverture, qui renverra le mot de passe.
        const e = toApiError(err);
        // Mot de passe refusé (NOV-23) ; un essai retardé après plusieurs refus n'a pas été jugé : il ne compte pas.
        if (keyNeeded(e)?.wrong) setOpenFailures((n) => n + 1);
        if (!missingDocumentsFile(e)) throw err;
        setKeyPrompt(null);
        setDocumentsFolder('');
        setDocsPrompt({ directory: keyPrompt.directory, original: e, password: openPassword, remember: openRemember, ...(keyPrompt.takeOver ? { takeOver: keyPrompt.takeOver } : {}) });
      }
    });
  };

  /** Ouvre avec les mots de la feuille (D-485), une fois recopiés. `takeOver` : reprise du verrou d'un autre poste, déjà confirmée. */
  const openWithSheet = async (directory: string, words: readonly string[], takeOver: { host: string; since: string } | undefined) => {
    const passphrase = words.join(' ');
    setAttempted(directory);
    try {
      await openSheetCall({ directory, passphrase, ...(takeOver ? { takeOverLock: takeOver } : {}) });
      setSheetWords(null);
      setKeyPrompt(null);
    } catch (err) {
      const e = toApiError(err);
      if (!missingDocumentsFile(e)) throw err;
      // La feuille est la bonne ; reste le dossier partagé des documents : même invite, qui renverra les mots.
      setKeyPrompt(null);
      setSheetWords(null);
      setDocumentsFolder('');
      setDocsPrompt({ directory, original: e, passphrase, ...(takeOver ? { takeOver } : {}) });
    }
  };

  /**
   * Dernière ouverture demandée, pour la refaire sans les fichiers que le refus vient de nommer (D-619). Tenue en mémoire de cet écran, avec
   * le mot de passe ou les mots de la feuille déjà saisis.
   */
  const lastOpening = useRef<((updateWithoutFiles: string) => Promise<unknown>) | null>(null);
  const openCall = (asked: ApiParams<'workspace.open'>) => {
    const params = rebuildAnd(asked);
    // Espace protégé avant le refus : c'est désormais son mot de passe.
    const { protectWithPassword, ...rest } = params;
    const again = protectWithPassword === undefined ? rest : { ...rest, password: protectWithPassword };
    lastOpening.current = (updateWithoutFiles) => call('workspace.open', { ...again, updateWithoutFiles });
    return call('workspace.open', params);
  };
  const openSheetCall = (asked: ApiParams<'workspace.openWithRecovery'>) => {
    const params = rebuildAnd(asked);
    lastOpening.current = (updateWithoutFiles) => call('workspace.openWithRecovery', { ...params, updateWithoutFiles });
    return call('workspace.openWithRecovery', params);
  };
  const updateWithoutFiles = (list: string) => {
    // Sans erreur d'une ouverture demandée ici, le refus montré est celui de la réouverture du démarrage.
    const again = error ? lastOpening.current : (startupDirectory ? (files: string) => call('workspace.open', { directory: startupDirectory, updateWithoutFiles: files }) : null);
    if (again) void run(() => again(list));
  };

  /** Mot de passe choisi pour protéger un espace antérieur, gardé pour une reprise de verrou demandée ensuite (même dossier). */
  const [protecting, setProtecting] = useState<{ directory: string; password: string; remember: boolean } | null>(null);
  const openProtected = (password: string, remember: boolean) => {
    if (!protectPrompt) return;
    const { directory } = protectPrompt;
    setAttempted(directory);
    setProtecting({ directory, password, remember });
    void run(async () => {
      try {
        await openCall({ directory, protectWithPassword: password, ...(remember ? { rememberOnStation: true } : {}) });
        setProtectPrompt(null);
        setProtecting(null);
      } catch (err) {
        // Espace protégé ; reste le dossier partagé des documents : même invite, qui renverra le nouveau mot de passe.
        const e = toApiError(err);
        if (!missingDocumentsFile(e)) throw err;
        setProtectPrompt(null);
        setDocumentsFolder('');
        setDocsPrompt({ directory, original: e, password, remember });
      }
    });
  };

  const browseDocumentsFolder = () =>
    void run(async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier des documents partagé de l’entreprise', purpose: 'documentsFolder' });
      if (folder) setDocumentsFolder(folder);
    });

  /** Ouverture reprise après l'invite des documents, avec ce qui avait ouvert l'espace : mot de passe ou feuille de secours. */
  const reopenWithDocuments = (documents: { documentsFolderPath: string } | { withoutMissingDocuments: true }) => {
    if (!docsPrompt) return;
    const { directory, password, passphrase, remember, takeOver } = docsPrompt;
    const common = { directory, ...documents, ...(takeOver ? { takeOverLock: takeOver } : {}) };
    void run(() =>
      passphrase
        ? openSheetCall({ ...common, passphrase })
        : openCall({ ...common, ...(password ? { password } : {}), ...(remember ? { rememberOnStation: true } : {}) }),
    );
  };

  const openWithDocumentsFolder = (e: FormEvent) => {
    e.preventDefault();
    if (docsPrompt && documentsFolder.trim()) {
      reopenWithDocuments({ documentsFolderPath: documentsFolder.trim() });
    }
  };

  /** D-372 : ouvrir l'espace sans ses documents ; les pièces absentes sont listées dans « Fichiers à vérifier ». */
  const openWithoutDocuments = () => reopenWithDocuments({ withoutMissingDocuments: true });

  const browseOpen = () =>
    void run(async () => {
      const dir = await call('shell.chooseDirectory', { title: 'Dossier de l’Espace de travail à ouvrir', purpose: 'workspaceLocation' });
      if (dir) await open(dir);
    });

  const openTyped = (e: FormEvent) => {
    e.preventDefault();
    if (!openPath.trim()) return;
    void run(async () => {
      if (!ABSOLUTE_PATH.test(openPath.trim())) throw new ApiError('VALIDATION', FULL_PATH_NEEDED);
      await open(openPath.trim());
    });
  };

  // Reprise en attente du mot de passe (FSE-01) : seule l'invite du mot de passe est montrée.
  const lockedHere = keyPrompt && keyPrompt.directory === startupDirectory ? lockedOf(startupError) : null;
  const foreignLock = keyPrompt?.takeOver || docsPrompt?.takeOver ? null : (foreignLockOf(error, attempted) ?? (error ? null : foreignLockOf(startupError, startupDirectory)));
  const takeOver = (lock: ForeignLock) =>
    void run(async () => {
      const takeOverLock = { host: lock.host, since: lock.since };
      // Mots de la feuille déjà recopiés (D-485) : la reprise se fait avec eux.
      if (sheetWords && keyPrompt?.directory === lock.directory) return openWithSheet(lock.directory, sheetWords, takeOverLock);
      try {
        await openCall({
          directory: lock.directory,
          takeOverLock,
          // Espace antérieur dont la protection était demandée (SEC-N02) : le mot de passe choisi suit la reprise.
          ...(protecting?.directory === lock.directory ? { protectWithPassword: protecting.password, ...(protecting.remember ? { rememberOnStation: true } : {}) } : {}),
        });
      } catch (e) {
        // FSE-01 (audit du 21/12/2026) : clé de l'espace non gardée sur ce poste. Le verrou de l'autre poste n'a pas été
        // touché ; le mot de passe est demandé ici, et la reprise ne se fait qu'avec lui.
        const err = toApiError(e);
        // Dossier partagé des documents non réglé sur ce poste : même invite qu'à l'ouverture, qui garde la reprise (relecture, point 3).
        if (missingDocumentsFile(err)) {
          setDocumentsFolder('');
          setDocsPrompt({ directory: lock.directory, original: err, takeOver: takeOverLock });
          return;
        }
        if (!askKey(lock.directory, err, takeOverLock)) throw e;
        setOpenPassword('');
        setOpenRemember(false);
      }
    });

  /** Fichiers sans lesquels la mise à jour refusée peut se faire (D-619) ; `null` : le refus affiché n'est pas celui-là. */
  const leaving = filesToLeave(error ?? (keyPrompt || cancelled ? null : startupError));
  const desktop = info.data?.desktop ?? false;
  /** Liste des espaces récents lue (ou illisible) : l'écran peut choisir son chemin principal. */
  const recentDone = recentLoaded || recent.failed;
  const recentList = recent.data ?? [];
  const hasRecent = recentList.length > 0;
  /** Une question en cours (mot de passe, protection, dossier des documents, reprise d'un verrou) : elle seule est montrée. */
  const prompting = !!(keyPrompt || protectPrompt || docsPrompt || foreignLock);
  /** Nom d'un espace récent connu par son dossier (S1 : on nomme l'espace plutôt que son chemin). */
  const nameOf = (dir: string): string | null => recentList.find((r) => r.directory === dir)?.name ?? null;

  /** Espaces déjà ouverts sur ce poste : un clic les rouvre (S1 : le seul chemin de la réouverture). */
  const recentCard = hasRecent && (
    <section className="card" aria-labelledby="recent-title" data-recent-card>
      <h2 id="recent-title">Mes Espaces de travail</h2>
      <ul className="recent-list">
        {recentList.map((r) => (
          <li key={r.directory}>
            <button
              type="button"
              className="recent-open"
              disabled={busy || !r.available}
              onClick={() => void run(() => open(r.directory))}
            >
              <span className="recent-name">{r.name}</span>
              <span className="recent-date">
                {r.available ? `Ouvert le ${formatDateTime(r.lastOpenedAt)}` : 'Dossier introuvable (déplacé ou supprimé)'}
              </span>
              <span className="recent-path">{r.directory}</span>
            </button>
            <Button size="sm" variant="ghost" aria-label={`Retirer ${r.name} de la liste`} onClick={() => void run(async () => { await call('workspace.forgetRecent', { directory: r.directory }); recent.reload(); })}>
              Retirer
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );

  /** Ouvrir un espace qui n'est pas dans la liste : dossier, chemin ou sauvegarde. */
  const openCard = (
    <section className="card" aria-labelledby="open-title" data-open-card>
      <h2 id="open-title">Ouvrir un Espace de travail existant</h2>
      {desktop && (
        <p>
          <Button onClick={browseOpen} disabled={busy}>
            Choisir le dossier d’un Espace de travail…
          </Button>
        </p>
      )}
      <form onSubmit={openTyped} className="input-row">
        <label htmlFor="open-path" className="sr-only">
          Chemin d’un Espace de travail existant
        </label>
        <input id="open-path" placeholder="Chemin d’un Espace de travail existant" value={openPath} onChange={(e) => setOpenPath(e.target.value)} />
        <Button type="submit" disabled={busy || !openPath.trim()}>
          Ouvrir
        </Button>
      </form>
      {/* Premier lancement : le lien est visible sous la carte de création (FSE-15) ; ici seulement dans les autres cas. */}
      {(hasRecent || prompting) && (
        <p>
          <Button onClick={() => setRestoring(true)} disabled={busy}>
            Restaurer une sauvegarde…
          </Button>{' '}
          <Button onClick={() => askOpenFolder(true)} disabled={busy}>
            {OPEN_FOLDER}
          </Button>
        </p>
      )}
    </section>
  );

  const createCard = (
    <section className="card" aria-labelledby="create-title" data-create-card>
      <h2 id="create-title">{hasRecent ? 'Créer un Espace de travail' : 'Créer mon Espace de travail'}</h2>
      <p className="muted">Vos projets sont rangés dans un dossier de votre PC. Le mot de passe chiffre leurs données ; les fichiers joints restent lisibles.</p>
      <form onSubmit={create} noValidate>
        <FormField label="Nom de l’Espace de travail" htmlFor="ws-name" required>
          <input
            id="ws-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              edited('ws-name');
            }}
            required
            maxLength={120}
          />
        </FormField>
        {/* NOV-10, FDP-15 (audit du 21/12/2026, choix du propriétaire) : « Votre nom » visible et modifiable, prérempli au mieux
            depuis le compte du poste ; il est écrit dans l'historique et dans les fichiers échangés. */}
        <FormField
          label="Votre nom"
          htmlFor="ws-user"
          hint={
            nameConfirmed
              ? 'Votre nom est confirmé : il ne se change plus ici. Pour le changer (une seule fois), ouvrez la rubrique Partage de projets.'
              : userName.trim()
                ? 'Votre prénom et votre nom : ils disent qui a fait quoi dans l’historique et dans les fichiers que vous échangez.'
                : // Revue du chantier : laissé vide, le nom de réserve serait écrit partout ; la personne en est prévenue.
                  'Votre prénom et votre nom : ils disent qui a fait quoi dans l’historique et dans les fichiers que vous échangez. Laissé vide, vous y serez « Utilisateur ».'
          }
        >
          <input id="ws-user" value={userName} onChange={(e) => setUserName(e.target.value)} maxLength={120} readOnly={nameConfirmed} placeholder="Prénom Nom" autoComplete="name" />
        </FormField>
        <FormField
          label="Mot de passe de l’Espace de travail"
          htmlFor="ws-password"
          required
          hint={`${WORKSPACE_PASSWORD_MIN} caractères au minimum. Notez-le sur papier : personne ne pourra le retrouver.`}
          error={fieldErrors['ws-password']}
          errorAtField={readWithField === 'ws-password'}
        >
          {/* D-396 : la robustesse s'affiche sur la ligne du champ (F1 : « Créer l'espace » reste visible sans défiler à 1366×768). */}
          <div className="ws-password-row" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              id="ws-password"
              aria-invalid={fieldErrors['ws-password'] ? true : undefined}
              aria-labelledby="ws-password-label"
              aria-describedby={fieldErrors['ws-password'] ? 'ws-password-error ws-password-hint ws-password-strength' : 'ws-password-hint ws-password-strength'}
              style={{ flex: 1, minWidth: 0 }}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={wsPassword}
              onChange={(e) => {
                setWsPassword(e.target.value);
                edited('ws-password');
              }}
              required
              minLength={WORKSPACE_PASSWORD_MIN}
            />
            <PasswordStrength value={wsPassword} id="ws-password-strength" problemShown={!!fieldErrors['ws-password']} />
          </div>
        </FormField>
        {/* F1 (UX-R01) : l'essentiel reste sous le champ (SEC-N03 en une phrase) ; le détail de ce qu'il protège est déplié à la demande. */}
        <MoreHelp label="Ce que protège ce mot de passe" testId="ws-password-more">
          <p>{PROTECTED_SCOPE}</p>
          <p>{UNPROTECTED_FILES}</p>
          <p>Il sert aussi à rouvrir l’Espace de travail sur un autre poste ou après une réinstallation de Windows.</p>
        </MoreHelp>
        <FormField label="Confirmer le mot de passe" htmlFor="ws-password2" required error={fieldErrors['ws-password2']} errorAtField={readWithField === 'ws-password2'}>
          <div className="input-row">
            <input
              id="ws-password2"
              aria-invalid={fieldErrors['ws-password2'] ? true : undefined}
              aria-labelledby="ws-password2-label"
              aria-describedby={fieldErrors['ws-password2'] ? 'ws-password2-error' : undefined}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={wsPassword2}
              onChange={(e) => {
                setWsPassword2(e.target.value);
                edited('ws-password2');
              }}
              required
              minLength={WORKSPACE_PASSWORD_MIN}
            />
            {/* UX-N04 (C5) : sur la ligne de la confirmation, pour garder « Créer l'espace » dans la fenêtre (UX-N03). */}
            <label className="checkbox" htmlFor="ws-show-password">
              <input id="ws-show-password" type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} /> Afficher le mot de passe
            </label>
          </div>
        </FormField>
        {/* S1 (D-431) : un service de nuage sur le dossier proposé se dit même options repliées. */}
        <SyncedFolderNotice
          check={synced}
          disabled={busy}
          onUse={(d) => {
            setDirectory(d);
            setDirEdited(true);
            edited('ws-dir');
          }}
        />
        {/* FSE-07 (audit du 21/12/2026) : garder ce dossier demande de cocher cette case, pour ce dossier-là. */}
        {/* Affichée aussi quand la vérification faite au clic a trouvé le dossier synchronisé avant l'avis. */}
        {(synced?.synced || fieldErrors['ws-synced-ok']) && (
          <div className="field" data-synced-confirm>
            <label className="checkbox" htmlFor="ws-synced-ok">
              <input
                id="ws-synced-ok"
                type="checkbox"
                checked={!syncedUnconfirmed}
                aria-invalid={fieldErrors['ws-synced-ok'] ? true : undefined}
                aria-describedby={fieldErrors['ws-synced-ok'] ? 'ws-synced-ok-error' : undefined}
                onChange={(e) => {
                  setSyncedConfirmedFor(e.target.checked ? directory.trim() : null);
                  setFieldErrors((f) => {
                    const next = { ...f };
                    delete next['ws-synced-ok'];
                    return next;
                  });
                }}
              />{' '}
              {SYNCED_CONFIRM_LABEL}
            </label>
            {fieldErrors['ws-synced-ok'] && (
              <p id="ws-synced-ok-error" className="field-error" role="alert">
                {fieldErrors['ws-synced-ok']}
              </p>
            )}
          </div>
        )}
        {/* S1 (D-431) : le dossier est proposé d'office, « Se souvenir » reste décoché ; tout se change ici, replié. Une erreur
            sur le dossier rouvre ce bloc. « Votre nom » est sorti du bloc (NOV-10, choix du propriétaire du 21/12/2026). */}
        <details className="welcome-more welcome-options" data-create-options open={optionsOpen} onToggle={(e) => setOptionsOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary><Sign kind="closed" /> Changer l’emplacement</summary>
          <FormField label="Dossier de l’Espace de travail" htmlFor="ws-dir" required hint="Le dossier sera créé s’il n’existe pas ; il doit être vide." error={fieldErrors['ws-dir']}>
            <div className="input-row">
              <input
                id="ws-dir"
                value={directory}
                onFocus={() => (inDirectory.current = true)}
                onBlur={leaveDirectory}
                onChange={(e) => {
                  waitingDirectory.current = null;
                  setDirectory(e.target.value);
                  setDirEdited(true);
                  edited('ws-dir');
                }}
                required
              />
              {desktop && (
                <Button onClick={browseCreate} disabled={busy}>
                  Parcourir…
                </Button>
              )}
            </div>
          </FormField>
          <RememberOnStation id="ws-remember" checked={wsRemember} onChange={setWsRemember} />
        </details>
        {/* S2 (D-434) : avec un espace récent ou une question en cours, le bouton bleu est celui de l'ouverture. */}
        <Button variant={hasRecent || prompting ? 'secondary' : 'primary'} type="submit" disabled={busy || !name.trim() || !directory.trim()}>
          Créer l’Espace de travail
        </Button>
      </form>
    </section>
  );

  /**
   * S1 (D-431, audit de simplicité du 17/12) : un seul chemin à l'écran. Premier lancement : créer son espace. Réouverture :
   * la liste de ses espaces, ou la seule question en cours (mot de passe…). Le reste (autre espace, sauvegarde, création,
   * actions des modules) est replié sous un lien.
   */
  const others = (
    <details className="welcome-more welcome-others" data-welcome-others>
      {/* Premier lancement : la sauvegarde a son lien sous la carte (FSE-15), le bloc replié ne sert plus qu'à ouvrir un espace. */}
      <summary><Sign kind="closed" /> {hasRecent || prompting ? 'Ouvrir un autre Espace de travail ou en créer un' : 'J’ai déjà un Espace de travail'}</summary>
      <div className="welcome-grid">
        {prompting && recentCard}
        {openCard}
        {(hasRecent || prompting) && createCard}
      </div>
    </details>
  );

  return (
    <main className="welcome" data-welcome-ready={recentDone ? '' : undefined}>
      <header className="welcome-header">
        <h1>Project OS</h1>
        <WelcomeDrawing />
      </header>
      {/* D-519 : la feuille de l'apparence « Frise », la même que dans l'espace ; une page courte s'y pose plus bas. */}
      <div className={`welcome-sheet${hasRecent || prompting ? ' is-short' : ''}`}>

      {/* D-373 : un espace chiffré dont la clé n'est pas gardée sur ce poste demande son mot de passe à chaque réouverture :
          c'est le cas normal, dit par l'invite du mot de passe seule, sans bandeau d'échec. */}
      {startupError &&
        !(startupDirectory && keyNeeded(startupError)?.passwordSet && !keyNeeded(startupError)?.wrong) &&
        (isCancelled(startupError) ? (
          <p className="banner banner-warning" role="status" data-startup-cancelled>
            Réouverture du dernier Espace de travail annulée à votre demande : rien n’a été modifié. Sa mise à jour et la sauvegarde de
            sécurité qui la précède seront refaites à sa prochaine ouverture.
          </p>
        ) : (
          <>
            <ErrorBanner error={startupError} title="Le dernier Espace de travail utilisé n’a pas pu être rouvert." />
            {!error && restoreAdvised(startupError) && <RestoreAdvice busy={busy} onRebuild={rebuildOf(startupError)} onSalvage={salvageOf(startupError)} onRestore={() => setRestoring(true)} />}
          </>
        ))}
      {/* Ouverture refusée, Espace de travail tenu ailleurs : le panneau de reprise le dit déjà. Une reprise refusée, elle, s'explique ici. */}
      {(!foreignLock || foreignLock.changed) && <ErrorBanner error={error} />}
      {leaving && <UpdateWithoutFiles count={leaving.count} busy={busy} onUpdate={() => updateWithoutFiles(leaving.list)} />}
      {restoreAdvised(error) && <RestoreAdvice busy={busy} onRebuild={rebuildOf(error)} onSalvage={salvageOf(error)} onRestore={() => setRestoring(true)} />}
      {settingsRepaired && <SettingsRepairedNotice repaired={settingsRepaired} canBrowse={info.data?.desktop ?? false} busy={busy} onReopen={browseOpen} />}
      {keyPrompt && (
        <section className="card" aria-labelledby="ws-key-title" data-workspace-key-prompt>
          <h2 id="ws-key-title">{lockedHere ? `« ${lockedHere.name} » est verrouillé` : nameOf(keyPrompt.directory) ? `Ouvrir « ${nameOf(keyPrompt.directory)} »` : 'Mot de passe de l’Espace de travail'}</h2>
          {lockedHere ? (
            <p className="muted" id="ws-key-why" data-workspace-locked>
              L’Espace de travail s’est verrouillé {lockedHere.why}. Saisissez {sheetWords ? 'les mots de votre feuille' : 'son mot de passe'} pour reprendre : si vous étiez en train d’écrire, votre saisie vous sera proposée.
            </p>
          ) : (
            <p className="muted">
              {sheetWords
                ? 'Saisissez les mots de la feuille, dans l’ordre.'
                : nameOf(keyPrompt.directory)
                  ? 'Saisissez le mot de passe de cet Espace de travail.'
                  : `Saisissez le mot de passe de l’Espace de travail du dossier « ${folderName(keyPrompt.directory)} ».`}
            </p>
          )}
          {keyPrompt.takeOver && (
            <p className="small" data-workspace-key-takeover>
              L’Espace de travail sera repris sur ce poste une fois {sheetWords ? 'les mots vérifiés' : 'le mot de passe vérifié'}. D’ici là, rien n’est repris.
            </p>
          )}
          {sheetWords ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (recoveryWordsComplete(sheetWords)) void run(() => openWithSheet(keyPrompt.directory, sheetWords, keyPrompt.takeOver));
              }}
              data-recovery-open
            >
              {typeof keyPrompt.recovery === 'object' && (
                <p>
                  Prenez la feuille au repère <strong>{keyPrompt.recovery.mark}</strong>, du {sheetDay(keyPrompt.recovery.createdAt)}.
                </p>
              )}
              <RecoveryWordsInput
                words={sheetWords}
                onChange={(w) => {
                  setSheetWords(w);
                  setError(null);
                }}
                unknown={unknownWordsOf(error)}
                disabled={busy}
              />
              <div className="recovery-actions">
                <Button variant="primary" type="submit" disabled={busy || !recoveryWordsComplete(sheetWords)}>
                  Ouvrir avec la clé de secours
                </Button>
                <Button
                  onClick={() => {
                    setSheetWords(null);
                    if (keyPrompt.passwordless) setKeyPrompt(null);
                    setError(null);
                  }}
                  disabled={busy}
                >
                  {keyPrompt.passwordless ? 'Ne pas ouvrir' : 'Revenir au mot de passe'}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={openWithPassword}>
              <FormField label="Mot de passe de l’Espace de travail" htmlFor={keyId} required>
                <div className="input-row">
                  <input id={keyId} aria-describedby={lockedHere ? 'ws-key-why' : undefined} type={showOpenPassword ? 'text' : 'password'} autoComplete="current-password" autoFocus value={openPassword} onChange={(e) => setOpenPassword(e.target.value)} required />
                  {/* NOV-23 (audit du 21/12/2026) : comme à la création, la saisie se lit en clair à la demande. */}
                  <label className="checkbox" htmlFor={`${keyId}-show`}>
                    <input id={`${keyId}-show`} type="checkbox" checked={showOpenPassword} onChange={(e) => setShowOpenPassword(e.target.checked)} /> Afficher le mot de passe
                  </label>
                </div>
              </FormField>
              {/* NOV-23 : dès qu'un essai est refusé, ce qu'on peut faire en cas d'oubli ; déplié d'office au cinquième essai. */}
              {(openFailures > 0 || keyPrompt.recovery) && (
                <details className="welcome-more" data-password-forgotten open={openFailures >= FORGOTTEN_OPEN_AFTER || undefined}>
                  <summary><Sign kind="closed" /> Mot de passe oublié ?</summary>
                  <p>{PASSWORD_FORGOTTEN_TEXT}</p>
                  <p>
                    {keyPrompt.recovery && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setOpenPassword('');
                            setError(null);
                            setSheetWords(emptyRecoveryWords());
                          }}
                          disabled={busy}
                        >
                          J’ai ma clé de secours
                        </Button>{' '}
                      </>
                    )}
                    <Button size="sm" onClick={() => setRestoring(true)} disabled={busy}>
                      Restaurer une sauvegarde…
                    </Button>
                  </p>
                </details>
              )}
              <RememberOnStation id="ws-key-remember" checked={openRemember} onChange={setOpenRemember} />
              <Button variant="primary" type="submit" disabled={busy || !openPassword}>
                Ouvrir l’Espace de travail
              </Button>
              <Button
                onClick={() => {
                  setKeyPrompt(null);
                  setOpenFailures(0);
                  setError(null); // le refus parlait de cet espace : il n'a plus d'objet
                }}
                disabled={busy}
              >
                Ne pas ouvrir
              </Button>
            </form>
          )}
          {/* NOV-21 (audit du 21/12/2026) : l'espace est nommé ; son chemin complet est derrière « Détails ». */}
          <MoreHelp label="Détails" testId="workspace-key-details">
            <p>Dossier de l’Espace de travail : {keyPrompt.directory}</p>
          </MoreHelp>
        </section>
      )}
      {protectPrompt && <ProtectWorkspacePrompt directory={protectPrompt.directory} busy={busy} onProtect={openProtected} onCancel={() => setProtectPrompt(null)} />}
      {docsPrompt && (
        <section className="card" aria-labelledby="docs-folder-title">
          <h2 id="docs-folder-title">Les documents de cet Espace de travail sont-ils dans un dossier partagé de l’entreprise ?</h2>
          <p className="muted">
            Les fichiers de documents de l’Espace de travail « {docsPrompt.directory} » ne sont pas dans son dossier. S’ils sont rangés dans un
            dossier partagé de l’entreprise, indiquez où il se trouve sur ce poste (lecteur réseau ou dossier synchronisé). Il doit
            contenir les documents de cet Espace de travail, et vous devez pouvoir y écrire.
          </p>
          <form onSubmit={openWithDocumentsFolder}>
            <FormField label="Dossier des documents partagé de l’entreprise" htmlFor={docsId} required>
              <div className="input-row">
                <input id={docsId} value={documentsFolder} onChange={(e) => setDocumentsFolder(e.target.value)} required />
                {desktop && (
                  <Button onClick={browseDocumentsFolder} disabled={busy}>
                    Parcourir…
                  </Button>
                )}
              </div>
            </FormField>
            <Button variant="primary" type="submit" disabled={busy || !documentsFolder.trim()}>
              Ouvrir l’Espace de travail avec ce dossier
            </Button>
            <Button onClick={openWithoutDocuments} disabled={busy}>
              Ouvrir sans ces documents
            </Button>
            <Button onClick={() => setDocsPrompt(null)} disabled={busy}>
              Non, ne pas ouvrir
            </Button>
          </form>
          <details>
            <summary>Message d’origine (fichiers réellement perdus ?)</summary>
            <ErrorBanner error={docsPrompt.original} />
          </details>
        </section>
      )}
      {cancelled && (
        <p className="banner banner-warning" role="status">
          Ouverture annulée à votre demande : rien n’a été modifié. Vous pourrez l’ouvrir plus tard ; la mise à jour et
          sa sauvegarde de sécurité seront alors refaites.
        </p>
      )}
      {foreignLock && <LockTakeOverPanel key={`${foreignLock.directory}:${foreignLock.since}`} lock={foreignLock} busy={busy} onTakeOver={takeOver} />}

      {folderAsked && (
        <div className="banner banner-info welcome-folder" role="status" data-welcome-folder>
          <p>{hasRecent || prompting ? FROM_WELCOME_OPEN : FROM_WELCOME_CREATE}</p>
          <Button size="sm" onClick={() => askOpenFolder(false)}>
            Annuler
          </Button>
        </div>
      )}
      {/* Le chemin principal : la question en cours, sinon ses espaces, sinon la création du premier espace. */}
      {!prompting && recentDone && (hasRecent ? recentCard : createCard)}
      {/* FSE-15 (audit du 21/12/2026, choix du propriétaire) : sur un poste sans espace, la restauration d'une sauvegarde est un
          lien visible sous la création, pour qui change de poste ; « Créer l'espace » reste le seul bouton bleu. */}
      {!prompting && recentDone && !hasRecent && (
        <p className="welcome-restore" data-welcome-restore>
          Vous changez de poste ?{' '}
          <Button variant="ghost" size="sm" onClick={() => setRestoring(true)} disabled={busy}>
            Restaurer une sauvegarde…
          </Button>{' '}
          <Button variant="ghost" size="sm" onClick={() => askOpenFolder(true)} disabled={busy}>
            {OPEN_FOLDER}
          </Button>
        </p>
      )}
      {recentDone && others}
      {/* À part, sous un nom qui ne change pas : qui a reçu une archive de projet l'ouvre d'ici, avec ou sans Espace de travail. */}
      {recentDone && <WelcomeActionList actions={welcomeActions()} />}
      </div>
      {/* « À l'identique » proposé seulement sur un poste réellement sans espace : liste lue et vide, aucune question en cours. */}
      {restoring && <RestoreBackupDialog freshStation={!hasRecent && !prompting && !recent.failed && !startupDirectory} onClose={() => setRestoring(false)} />}
      {salvaging !== null && (
        <SalvageDialog
          source={salvaging}
          name={nameOf(salvaging) ?? folderName(salvaging)}
          onRestore={() => {
            setSalvaging(null);
            setRestoring(true);
          }}
          onClose={() => setSalvaging(null)}
        />
      )}
      <footer className="welcome-footer muted">
        {info.data && `${info.data.name} ${info.data.version} · fonctionne hors ligne`}
      </footer>
    </main>
  );
}

/** Avis FSE-09 déjà montré pendant ce lancement (l'accueil a été quitté depuis). */
const settingsNotice = { done: false };

/** Phrases de FSE-09 (réglages du poste abîmés au lancement), vérifiées par les essais. */
export const SETTINGS_RESET_TEXT = 'Vos réglages de ce poste étaient abîmés : ils ont été réinitialisés. Vos Espaces de travail ne sont pas touchés : rouvrez le vôtre depuis son dossier.';
export const SETTINGS_FROM_COPY_TEXT = 'Vos réglages de ce poste étaient abîmés : ils ont été repris de leur copie de secours (dernier enregistrement réussi). Vos Espaces de travail ne sont pas touchés.';

/** Avis de l'accueil (FSE-09) : réglages repris de leur copie, ou remis à zéro avec « Rouvrir un espace ». */
function SettingsRepairedNotice({ repaired, canBrowse, busy, onReopen }: { repaired: 'copy' | 'reset'; canBrowse: boolean; busy: boolean; onReopen: () => void }) {
  return (
    <div className="banner banner-warning" role="status" data-settings-repaired={repaired}>
      <p>{repaired === 'reset' ? SETTINGS_RESET_TEXT : SETTINGS_FROM_COPY_TEXT}</p>
      {repaired === 'reset' && canBrowse && (
        <p>
          <Button onClick={onReopen} disabled={busy}>
            Rouvrir un Espace de travail…
          </Button>
        </p>
      )}
    </div>
  );
}
