/** Écran « Sauvegarde et restauration » (UC-03) : sauvegarder, vérifier, restaurer, exporter. */
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AutomaticBackup, BackupInfo, BackupInspection, ScheduleRhythmView, ScheduleStatus, ScheduleView } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { RETENTION_RULES } from '../../../core/retention/rules';
import { Badge, Button, EmptyState, ErrorBanner, Modal, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { RestoreBackupDialog } from './RestoreBackupDialog';
import { VerifyFilesCard } from './FilesToCheck';
import { SetAsideLine } from './SetAsideLine';
import { UncitedFilesLine } from './UncitedFilesLine';
import { ProjectDossierExport } from './ProjectDossierExport';
import { ProjectDossierOpenCard } from './ProjectDossierOpen';
import { EncryptedExportOpenCard } from './EncryptedExportOpen';
import { DamagedOriginals, FolderReport, HeldCopies, LeftOutPieces } from './FolderReport';
import { DocumentsReplayCard } from './RestoreDiagnostic';
import { FILE_PASSWORD_RULE, passwordBlocker, passwordOk } from './password';
import { formatSize } from '../../../core/domain/text';
import { BACKUP_FILTERS, EXPORT_EXTENSION, InspectionSummary, OperationProgress, SummaryLine, cancelledMessage, defaultBackupName, isCancelled, useBackupProgress, useMarkBackupPageShown } from './common';
import { BACKUP_ANCHORS } from './ReminderBanner';
import { useAnchorFocus } from '../../components/anchor-focus';
import { ENCRYPTED_EXPORT_ANCHOR, NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import './backup.css';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { OtherActions } from '../../components/OtherActions';

type Result =
  | { kind: 'created'; info: BackupInfo }
  | { kind: 'inspected'; info: BackupInspection }
  | { kind: 'exported'; path: string; size: number; replaced: boolean; encrypted: boolean };

/** Erreur « mot de passe requis » d'un fichier chiffré (details.passwordRequired, module backup). */
const asksPassword = (e: unknown) => !!(e as { details?: { passwordRequired?: unknown } } | null)?.details?.passwordRequired;

/* ------------------------------------------------------------------ sauvegarde programmée (REV-DE-1, P8b) */

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
/** Rythme proposé au premier réglage : chaque vendredi à 12:00. */
const DEFAULT_RHYTHM: ScheduleRhythmView = { kind: 'weekly', day: 5, time: '12:00' };
/**
 * Nombre de sauvegardes programmées gardées proposé à un **nouveau** réglage (décision du propriétaire du 21/12/2026, audit
 * FSE-02, option b : change le défaut « tout garder » de D-30 et REV-DE-1 pour les nouveaux réglages seulement). Un réglage
 * existant garde son choix, « tout garder » compris.
 */
export const DEFAULT_KEEP = 10;
const FAILURE_TITLES = {
  destination: 'Le dossier des sauvegardes est inaccessible',
  disk: 'Le support est plein ou refuse l’écriture',
  vault: 'Le mot de passe est introuvable dans le coffre',
  access: 'Le système refuse l’écriture dans ce dossier',
  other: 'La dernière sauvegarde programmée a échoué',
} as const;

const describeRhythm = (r: ScheduleRhythmView) => (r.kind === 'daily' ? `chaque jour à ${r.time}` : `chaque ${DAY_NAMES[r.day - 1]} à ${r.time}`);

/** Effacements au plus par passage de la rotation (`ROTATION_MAX_DELETIONS` du module de sauvegarde) : le reste suit aux passages suivants. */
const ROTATION_MAX_DELETIONS = 20;

/** Baisse du nombre de sauvegardes programmées gardées, à confirmer (SAV-5b). `tracked`, `toDelete` : `null` si inconnus. */
export interface KeepLowering {
  from: number | null;
  to: number;
  tracked: number | null;
  toDelete: number | null;
}

/**
 * Baisser N (ou passer de « tout garder » à « garder N ») efface des sauvegardes à la prochaine réussite : confirmation
 * demandée (R-14 : rien n'est effacé sans choix explicite). Le nombre vient de `trackedCount` (gelées, lecture seule,
 * effacées à la main non comptées par le noyau), ou d'`erasedByKeep` quand des sauvegardes sont retenues pour les fichiers d'un projet ; la sauvegarde suivante compte parmi les N gardées. Aucune confirmation en
 * montant N, en gardant tout, au premier réglage, ni quand rien ne serait effacé ; nombre inconnu : confirmation sans nombre.
 */
export function keepLowering(view: ScheduleView | null | undefined, keep: number | null): KeepLowering | null {
  if (keep === null || !view?.settings) return null;
  const from = view.settings.keep;
  if (from !== null && keep >= from) return null;
  const tracked = typeof view.trackedCount === 'number' ? view.trackedCount : null;
  const toDelete = tracked === null ? null : (view.erasedByKeep?.[keep - 1] ?? Math.max(0, tracked - (keep - 1)));
  if (toDelete === 0) return null;
  return { from, to: keep, tracked, toDelete };
}

/** Fenêtre de confirmation de la baisse de N : annonce le nombre effacé ; « Annuler » ne fait que fermer. */
export function KeepLoweringConfirm({ lowering, busy, onCancel, onConfirm }: { lowering: KeepLowering; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { to, tracked, toDelete } = lowering;
  const kept = to === 1 ? 'la plus récente' : `les ${to} plus récentes`;
  return (
    <Modal
      title={to === 1 ? 'Garder seulement la dernière sauvegarde ?' : `Garder seulement les ${to} dernières sauvegardes ?`}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Annuler</Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            Enregistrer et effacer les plus anciennes
          </Button>
        </>
      }
    >
      <p data-testid="backup-keep-lowering">
        {toDelete === null
          ? 'Les plus anciennes sauvegardes programmées seront effacées définitivement à la prochaine sauvegarde programmée réussie (leur nombre n’a pas pu être lu).'
          : `${toDelete === 1 ? '1 sauvegarde programmée sera effacée définitivement' : `${toDelete} sauvegardes programmées seront effacées définitivement`} à la prochaine sauvegarde programmée réussie : les plus anciennes des ${tracked} présentes dans le dossier.`}{' '}
        Seules {kept} sont gardées, la nouvelle comprise.
      </p>
      {toDelete !== null && toDelete > ROTATION_MAX_DELETIONS && <p>Au plus {ROTATION_MAX_DELETIONS} sont effacées à chaque sauvegarde : les autres le sont aux suivantes.</p>}
      <p>Vos sauvegardes manuelles, les sauvegardes mises en lecture seule, les anciennes sauvegardes signalées comme non effacées automatiquement et les autres fichiers du dossier ne sont jamais effacés.</p>
    </Modal>
  );
}

/** Carte de la sauvegarde programmée ; exportée pour que les essais actionnent ses vrais gestionnaires (SAV-5b, T-C r1). */
export function ScheduleCard({ busy, onRunning }: { busy: boolean; onRunning: (label: string | null) => void }) {
  const toast = useToast();
  const view = useQuery(() => call('backup.scheduleGet'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const [error, setError] = useState<ApiError | null>(null);
  const [destination, setDestination] = useState('');
  const [rhythm, setRhythm] = useState<ScheduleRhythmView>(DEFAULT_RHYTHM);
  const [keepAll, setKeepAll] = useState(false);
  const [keepN, setKeepN] = useState(DEFAULT_KEEP);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  // Baisse de N en attente de confirmation (SAV-5b) : rien n'est envoyé tant qu'elle n'est pas confirmée.
  const [lowering, setLowering] = useState<KeepLowering | null>(null);
  const data = view.data;
  const settings = data?.settings ?? null;

  const loaded = data !== undefined;
  // Le formulaire reprend le réglage enregistré quand il change (chargement, enregistrement, retrait), avant que les champs ne
  // s'ouvrent à la saisie : un `useEffect` passerait après elle et l'effacerait.
  const savedKey = settings ? JSON.stringify([settings.destination, settings.rhythm, settings.keep]) : 'aucun';
  useLayoutEffect(() => {
    if (!data) return;
    setDestination(settings?.destination ?? '');
    setRhythm(settings?.rhythm ?? DEFAULT_RHYTHM);
    // Nouveau réglage : « garder les 10 dernières » proposé ; réglage existant : son choix, « tout garder » compris.
    setKeepAll(settings !== null && settings.keep == null);
    setKeepN(settings?.keep ?? DEFAULT_KEEP);
  }, [savedKey, loaded]);
  // L'état évolue sans geste de la personne (minuteur) : relu chaque minute tant que l'écran est ouvert.
  useEffect(() => {
    const t = setInterval(view.reload, 60_000);
    return () => clearInterval(t);
  }, [view.reload]);

  const needsPassword = data?.passwordSet !== true;
  const pwOk = pw.length === 0 ? !needsPassword : passwordOk(pw, pw2);
  const pwBlocker = pw.length === 0 && !needsPassword ? null : passwordBlocker(pw, pw2);
  // Réglage existant pas encore lu (lecture en échec) : rien ne s'enregistre, un « tout garder » ne passerait pas à 10 sans le dire.
  const canSave = !!data && destination.trim() !== '' && pwOk && !busy && data.status !== 'newer';

  const act = async (label: string, fn: () => Promise<void>) => {
    onRunning(label);
    setError(null);
    try {
      await fn();
      view.reload();
    } catch (e) {
      setError(toApiError(e));
      view.reload();
    } finally {
      onRunning(null);
    }
  };

  const choose = () =>
    act('Choix du dossier…', async () => {
      const dir = await call('shell.chooseDirectory', { title: 'Dossier des sauvegardes programmées (clé USB, disque externe…)', defaultPath: destination || '', purpose: 'backupDestination' });
      if (dir) setDestination(dir);
    });
  const send = () =>
    act('Enregistrement de la programmation…', async () => {
      await call('backup.scheduleSet', { destination: destination.trim(), rhythm, keep: keepAll ? null : keepN, ...(pw ? { password: pw } : {}) });
      setPw('');
      setPw2('');
      toast.success('Sauvegarde programmée enregistrée');
    });
  // Baisser N efface des sauvegardes : confirmation d'abord, avec le nombre (SAV-5b, R-14).
  const save = () => {
    const lowering = keepLowering(data, keepAll ? null : keepN);
    if (lowering) setLowering(lowering);
    else void send();
  };
  const runNow = () =>
    act('Sauvegarde programmée en cours…', async () => {
      const v = await call('backup.scheduleRunNow');
      if (v.lastError) toast.error('La sauvegarde a échoué : voir le détail dans la carte');
      else toast.success('Sauvegarde programmée créée et vérifiée');
    });
  const clear = () =>
    act('Retrait de la programmation…', async () => {
      await call('backup.scheduleClear');
      setConfirmClear(false);
      toast.success('Programmation retirée ; les sauvegardes déjà écrites sont conservées');
    });

  return (
    <section className="card backup-schedule" aria-labelledby="backup-schedule-title" data-testid="backup-schedule" data-anchor={BACKUP_ANCHORS.schedule}>
      <h2 id="backup-schedule-title">Sauvegarde programmée</h2>
      <p className="muted small">
        Une copie chiffrée de l’Espace de travail est écrite d’elle-même dans le dossier choisi (clé USB, disque externe), tant que l’application est ouverte. Le réglage et le mot de passe restent
        sur ce PC : ils ne figurent ni dans les sauvegardes, ni dans les exports.
      </p>
      <p className="muted small" data-testid="backup-schedule-station-data">
        Chaque sauvegarde programmée est complète. Elle contient aussi les réponses brutes d’un sondage anonyme encore ouvert, les notes privées
        des réunions, vos tâches personnelles et votre plan du jour. Un export n’en contient pas.
      </p>
      <ErrorBanner error={view.error} />
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />
      {data && <ScheduleState data={data} />}
      {/* Rien ne se saisit avant la fin de la lecture du réglage (lente si le dossier ne répond pas) : son arrivée remplirait les champs par-dessus la saisie. */}
      <fieldset className="backup-schedule-form" disabled={!loaded}>
        <div className="form-field">
          <label htmlFor="backup-schedule-dir">Dossier des sauvegardes</label>
          <div className="input-row">
            <input id="backup-schedule-dir" type="text" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="E:\Sauvegardes Project OS" autoComplete="off" />
            <Button onClick={() => void choose()} disabled={busy}>
              Parcourir…
            </Button>
          </div>
        </div>
        <fieldset className="form-field">
          <legend>Rythme</legend>
          <div className="input-row">
            <label className="sr-only" htmlFor="backup-schedule-kind">
              Fréquence
            </label>
            <select
              id="backup-schedule-kind"
              value={rhythm.kind}
              onChange={(e) => setRhythm(e.target.value === 'daily' ? { kind: 'daily', time: rhythm.time } : { kind: 'weekly', day: rhythm.kind === 'weekly' ? rhythm.day : 5, time: rhythm.time })}
            >
              <option value="daily">Chaque jour</option>
              <option value="weekly">Chaque semaine</option>
            </select>
            {rhythm.kind === 'weekly' && (
              <>
                <label className="sr-only" htmlFor="backup-schedule-day">
                  Jour de la semaine
                </label>
                <select id="backup-schedule-day" value={rhythm.day} onChange={(e) => setRhythm({ ...rhythm, day: Number(e.target.value) })}>
                  {DAY_NAMES.map((n, i) => (
                    <option key={n} value={i + 1}>
                      {n}
                    </option>
                  ))}
                </select>
              </>
            )}
            <label htmlFor="backup-schedule-time">à</label>
            <input id="backup-schedule-time" type="time" aria-label="Heure de la sauvegarde" value={rhythm.time} onChange={(e) => e.target.value && setRhythm({ ...rhythm, time: e.target.value })} />
          </div>
          <p className="muted small">Heure de ce PC. Si le PC était éteint ou l’Espace de travail fermé à l’heure prévue, une seule sauvegarde est faite à la reprise, même si plusieurs échéances ont été manquées.</p>
        </fieldset>
        <fieldset className="form-field">
          <legend>Anciennes sauvegardes</legend>
          <label className="checkbox">
            <input type="radio" name="backup-schedule-keep" checked={keepAll} onChange={() => setKeepAll(true)} /> Tout garder (rien n’est jamais effacé)
          </label>
          <label className="checkbox">
            <input type="radio" name="backup-schedule-keep" checked={!keepAll} onChange={() => setKeepAll(false)} /> Garder seulement les
            <input
              type="number"
              min={1}
              max={99}
              value={keepN}
              aria-label="Nombre de sauvegardes programmées à garder"
              onChange={(e) => setKeepN(Math.min(99, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
              disabled={keepAll}
              className="backup-keep-n"
            />{' '}
            dernières
          </label>
          <p className="muted small" data-testid="backup-schedule-keep-rule">
            {keepAll
              ? 'Toutes les sauvegardes programmées restent dans le dossier : il grossit à chaque sauvegarde.'
              : `Dès que ${keepN === 1 ? 'une sauvegarde est' : `${keepN} sauvegardes sont`} dans le dossier, la plus ancienne est effacée à chaque nouvelle sauvegarde.`}{' '}
            Seules les sauvegardes écrites par cette programmation peuvent être retirées. Vos sauvegardes manuelles et tout autre fichier du dossier ne sont jamais touchés.
          </p>
        </fieldset>
        <div className="form-field">
          <label htmlFor="backup-schedule-pw">{needsPassword ? 'Mot de passe de la programmation' : 'Nouveau mot de passe (laisser vide pour garder l’actuel)'}</label>
          <input id="backup-schedule-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="backup-schedule-pw2">Confirmer le mot de passe de la programmation</label>
          <input id="backup-schedule-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
        {pw2.length > 0 && pw !== pw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
        <p className="muted small">
          {FILE_PASSWORD_RULE} Gardé dans le coffre de ce PC (jamais dans le réglage). Sans ce mot de passe ni clé de secours imprimée, les fichiers sont illisibles : aucune récupération possible. Notez-le ailleurs.
        </p>
        <div className="input-row">
          {/* S2 (audit de simplicité) : le bouton bleu de la page est celui de la création d'une sauvegarde. */}
          <Button data-shortcut="save" disabled={!canSave} onClick={save} aria-describedby={pwBlocker ? 'backup-schedule-pw-why' : undefined}>
            Enregistrer la programmation
          </Button>
          <Button disabled={busy || !settings || data?.status !== 'ready'} onClick={() => void runNow()}>
            Sauvegarder maintenant
          </Button>
          {settings && (
            <Button disabled={busy} onClick={() => setConfirmClear(true)}>
              Retirer la programmation…
            </Button>
          )}
        </div>
        {pwBlocker && (
          <p className="muted small" id="backup-schedule-pw-why" data-testid="backup-schedule-pw-why">
            {pwBlocker}
          </p>
        )}
      </fieldset>
      {lowering && (
        <KeepLoweringConfirm
          lowering={lowering}
          busy={busy}
          onCancel={() => setLowering(null)}
          onConfirm={() => {
            setLowering(null);
            void send();
          }}
        />
      )}
      {confirmClear && (
        <Modal
          title="Retirer la sauvegarde programmée ?"
          onClose={() => setConfirmClear(false)}
          footer={
            <>
              <Button onClick={() => setConfirmClear(false)}>Annuler</Button>
              <Button variant="danger" disabled={busy} onClick={() => void clear()}>
                Retirer
              </Button>
            </>
          }
        >
          <p>Les sauvegardes ne se feront plus d’elles-mêmes et le mot de passe sera retiré du coffre de ce PC.</p>
          <p>Les fichiers déjà écrits dans le dossier ne sont pas touchés : conservez le mot de passe pour pouvoir les relire.</p>
        </Modal>
      )}
    </section>
  );
}

/** Âge d'une sauvegarde, en mots (FSE-02) : « il y a 3 jours », « il y a moins d'un jour ». */
export function sinceWords(iso: string, now: number = Date.now()): string {
  const days = Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));
  return days === 0 ? 'il y a moins d’un jour' : `il y a ${plural(days, 'jour', 'jours')}`;
}

/** État lisible de la programmation : réglage, dernière réussite (avec son âge), échec, coffre, dossier synchronisé. */
function ScheduleState({ data }: { data: ScheduleView }) {
  const { settings } = data;
  return (
    <div className="backup-schedule-state" role="status" data-testid="backup-schedule-state">
      {data.statusMessage && (
        <div className="banner banner-warning" data-testid="backup-schedule-warning">
          {data.statusMessage}
        </div>
      )}
      {data.synced && (
        <div className="banner banner-info" data-testid="backup-schedule-synced">
          Ce dossier est synchronisé par {data.synced.service}. Une sauvegarde chiffrée y reste utilisable, mais elle est envoyée dans le nuage
          {data.localAlternative ? ` ; vous pouvez choisir plutôt un dossier du PC, par exemple ${data.localAlternative}` : ''}.
        </div>
      )}
      {!data.automatic && settings && <p className="muted small">Hors de l’application de bureau, rien ne se lance seul : utilisez « Sauvegarder maintenant ».</p>}
      {!settings && data.status === 'off' && <p className="muted">Aucune sauvegarde programmée sur ce PC.</p>}
      {settings && (
        <dl className="backup-facts">
          <dt>Programmée</dt>
          <dd>
            {describeRhythm(settings.rhythm)} · {settings.keep == null ? 'tout est gardé' : settings.keep === 1 ? 'la dernière est gardée' : `les ${settings.keep} dernières sont gardées`}
          </dd>
          <dt>Dernière réussite</dt>
          <dd data-testid="backup-schedule-last">
            {data.lastSuccessAt ? `${formatDateTime(data.lastSuccessAt)} (${sinceWords(data.lastSuccessAt)})${data.lastFileName ? ` — ${data.lastFileName}` : ''}` : 'aucune pour le moment'}
          </dd>
          <dt>Prochaine échéance</dt>
          <dd>{data.nextSlotAt ? formatDateTime(data.nextSlotAt) : '—'}</dd>
        </dl>
      )}
      <LeftOutPieces names={data.lastLeftOut ?? []} when="scheduled" />
      {data.lastFolders && (
        <>
          <p className="small">Dernière sauvegarde programmée, projet par projet :</p>
          <FolderReport folders={data.lastFolders} others={data.lastOthers ?? 0} />
        </>
      )}
      {data.heldCopies && <HeldCopies copies={data.heldCopies} />}
      {!!data.frozenCount && (
        <div className="banner banner-info backup-rotation-note" data-testid="backup-schedule-frozen">
          {data.frozenCount === 1 ? '1 ancienne sauvegarde ne sera pas effacée automatiquement' : `${data.frozenCount} anciennes sauvegardes ne seront pas effacées automatiquement`} :
          vous pouvez {data.frozenCount === 1 ? 'la' : 'les'} supprimer vous-même.
        </div>
      )}
      {!!data.listFullCount && (
        <div className="banner banner-info backup-rotation-note" data-testid="backup-schedule-list-full">
          Le logiciel ne suit que les {data.listFullCount} dernières sauvegardes programmées. Les plus anciennes sortent de cette liste : il ne les efface jamais, vous pouvez les supprimer vous-même.
        </div>
      )}
      {data.lastError && (
        <div className="banner banner-error" role="alert" data-testid="backup-schedule-error">
          <strong>{FAILURE_TITLES[data.lastError.kind]}</strong> ({formatDateTime(data.lastError.at)}, {data.failureStreak > 1 ? `${data.failureStreak} tentatives` : '1 tentative'})
          <div>{data.lastError.message}</div>
          <div className="small">Une nouvelle tentative a lieu d’elle-même ; « Sauvegarder maintenant » réessaie tout de suite.</div>
        </div>
      )}
    </div>
  );
}

/** La question qu'on vient poser à cette page, répondue en tête (D-518) : de quand date la dernière sauvegarde, et la prochaine est-elle programmée ? */
export function LastBackupLine({ lastSuccessAt, stale, schedule }: { lastSuccessAt: string | null; stale: boolean; schedule: ScheduleStatus | null }) {
  // Réglée, mais arrêtée (coffre verrouillé, espace déplacé, réglage d'un autre poste…) : ne jamais la dire active.
  const stopped = schedule !== null && schedule !== 'off' && schedule !== 'ready';
  const words = stopped
    ? 'La sauvegarde programmée ne se fait pas : la raison est donnée plus bas'
    : schedule && (schedule === 'ready' ? 'Sauvegarde programmée active' : 'Aucune sauvegarde programmée');
  return (
    <p className={lastSuccessAt === null || stale || stopped ? 'backup-last is-due' : 'backup-last'} data-testid="backup-last">
      <strong>{lastSuccessAt === null ? 'Aucune sauvegarde pour le moment' : `Dernière sauvegarde ${sinceWords(lastSuccessAt)}`}</strong>
      <span>
        {[lastSuccessAt && formatDateTime(lastSuccessAt), words].filter(Boolean).join(' · ')}
      </span>
    </p>
  );
}

function LastBackup() {
  const freshness = useQuery(() => call('backup.freshness'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  // Un dossier lent à répondre ne retarde que la fin de la ligne.
  const schedule = useQuery(() => call('backup.scheduleGet'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  if (freshness.failed) return <ErrorBanner error={freshness.error} title="La date de la dernière sauvegarde n’a pas pu être lue" />;
  const { data } = freshness;
  return data ? <LastBackupLine lastSuccessAt={data.lastSuccessAt} stale={data.stale || data.unscheduled !== null} schedule={schedule.failed ? null : (schedule.data?.status ?? null)} /> : null;
}

/** Copies de sécurité d'avant mise à jour gardées après une mise à jour réussie (`BEFORE_UPDATE_KEEP` du module de sauvegarde). */
const BEFORE_UPDATE_KEEP = 3;

/** Confirmation de la suppression d'une sauvegarde de sécurité d'avant mise à jour (RCD-09) : « Annuler » ne fait que fermer. */
export function DeleteAutomaticConfirm({ backup, busy, onCancel, onConfirm }: { backup: AutomaticBackup; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal
      title="Supprimer cette sauvegarde de sécurité ?"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Annuler</Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            Supprimer définitivement
          </Button>
        </>
      }
    >
      <p data-testid="backup-auto-delete-text">
        La sauvegarde du {formatDateTime(backup.createdAt)} ({formatSize(backup.size)}) sera effacée de ce PC, sans corbeille. Elle permettait de revenir à l’état de
        l’Espace de travail d’avant {backup.reason === 'erasure' ? 'l’effacement de projets clos : sans elle, ces projets ne pourront plus être retrouvés sur ce PC' : 'cette mise à jour'}.
      </p>
      <p>Vos autres sauvegardes ne sont pas touchées.</p>
    </Modal>
  );
}

/** Projets dont la dernière sauvegarde, programmée ou non, n'a pas pris le dossier (D-485). */
function FoldersNotSaved() {
  const names = useQuery(async () => {
    const without = (await call('projectfolder.list')).filter((f) => f.lastBackup?.taken === false).map((f) => f.projectId);
    if (without.length === 0) return [];
    return (await call('projects.list', {})).filter((p) => without.includes(p.id)).map((p) => p.name);
  }, []);
  if (!names.data?.length) return null;
  return (
    <p className="banner banner-warning" role="status">
      La dernière sauvegarde n’a pas pris les fichiers du dossier de : {names.data.join(', ')}. Rétablissez l’accès au dossier, puis refaites une sauvegarde.
    </p>
  );
}

/** Résultat de la dernière opération ; après une vérification, « Restaurer cette sauvegarde… » est proposé. */
export function BackupResult({ result, onRestore }: { result: Result; onRestore: (path: string) => void }) {
  return (
    <section className="card backup-result" aria-labelledby="backup-result-title" role="status">
      {result.kind === 'created' && (
        <>
          <h2 id="backup-result-title">{result.info.leftOut ? 'Sauvegarde créée, incomplète' : 'Sauvegarde créée et vérifiée'}</h2>
          <p className="backup-path">{result.info.path}</p>
          <p>
            {formatSize(result.info.size)} · <SummaryLine summary={result.info.summary} />
            {result.info.encrypted ? ' · chiffrée' : ''}
          </p>
          <LeftOutPieces names={result.info.leftOut ?? []} when="made" />
          <FolderReport folders={result.info.projectFolders ?? []} others={result.info.otherProjects ?? 0} />
          <DamagedOriginals names={result.info.damagedOriginals ?? []} />
        </>
      )}
      {result.kind === 'inspected' && (
        <>
          <h2 id="backup-result-title">{result.info.leftOut ? 'Sauvegarde valide, incomplète' : 'Sauvegarde valide'}</h2>
          <InspectionSummary info={result.info} />
          <Button size="sm" variant="primary" onClick={() => onRestore(result.info.path)}>
            Restaurer cette sauvegarde…
          </Button>
        </>
      )}
      {result.kind === 'exported' && (
        <>
          <h2 id="backup-result-title">Données exportées</h2>
          <p className="backup-path">{result.path}</p>
          <p>
            {formatSize(result.size)} · {result.encrypted ? 'Export chiffré : « Ouvrir un export chiffré » le rouvre avec son mot de passe' : 'fichier lisible, non chiffré'}
            {result.replaced ? ' · fichier existant remplacé' : ''}
          </p>
        </>
      )}
    </section>
  );
}

export function BackupPage() {
  const ws = useQuery(() => call('workspace.current'), [], exceptProjectContent);
  const autos = useQuery(() => call('backup.listAutomatic'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [restore, setRestore] = useState<{ path: string | null } | null>(null);
  // EC-61 bis : anonymisation des autres personnes à l'export (décochée par défaut = export complet).
  const [anonymize, setAnonymize] = useState(false);
  // SEC-01 : mot de passe + confirmation pour la sauvegarde et l'export (jamais affiché, jamais conservé).
  const [createPw, setCreatePw] = useState('');
  const [createPw2, setCreatePw2] = useState('');
  const [exportPw, setExportPw] = useState('');
  const [exportPw2, setExportPw2] = useState('');
  // REV-DE-2 (SAV-1) : export chiffré par défaut ; « en clair » seulement après l'avertissement confirmé.
  const [exportPlain, setExportPlain] = useState(false);
  const [plainWarning, setPlainWarning] = useState(false);
  /** Fichier en attente d'un mot de passe avant vérification (enveloppe chiffrée). */
  const [inspectPending, setInspectPending] = useState<string | null>(null);
  const [inspectPw, setInspectPw] = useState('');
  /** RCD-09 : sauvegarde de sécurité dont la suppression attend la confirmation de la personne. */
  const [deleteAuto, setDeleteAuto] = useState<AutomaticBackup | null>(null);
  // Suivi permanent : une opération lancée avant l'affichage de l'écran (navigation) reste visible et annulable.
  const progress = useBackupProgress(true);
  // La barre de tête d'un passage programmé se tait sur cet écran, qui a la sienne (§ 4.A 6).
  useMarkBackupPageShown();
  // D-371 : arrivée depuis le rappel de sauvegarde (« Sauvegarder maintenant », « Programmer ») sur la carte demandée.
  const nav = useContext(NavigationContext);
  const anchor = nav ? sectionAnchorOf(nav.route, 'backup') : null;
  useAnchorFocus(anchor, true, nav?.route);
  const running = !!busy || !!progress;
  /** L'écran quitté pendant une opération : son échec est dit par une notification, sinon personne ne le verrait. */
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => void (shown.current = false);
  }, []);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) toast.info(cancelledMessage(e));
      else if (shown.current) setError(toApiError(e));
      else toast.error(toApiError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const create = () =>
    run('Sauvegarde en cours…', async () => {
      const destination = await call('shell.chooseSaveFile', {
        title: 'Enregistrer la sauvegarde de l’Espace de travail',
        defaultPath: defaultBackupName(ws.data?.name ?? 'Espace'),
        filters: BACKUP_FILTERS,
      });
      if (!destination) return;
      const info = await call('backup.create', { destination, password: createPw });
      setCreatePw('');
      setCreatePw2('');
      setResult({ kind: 'created', info });
      toast.success('Sauvegarde chiffrée créée et vérifiée');
    });

  const inspect = (path?: string, password?: string) =>
    run('Vérification en cours…', async () => {
      const chosen = path ?? (await call('shell.chooseFile', { title: 'Choisir une sauvegarde à vérifier', filters: BACKUP_FILTERS }));
      if (!chosen) return;
      setResult(null);
      try {
        const info = await call('backup.inspect', password !== undefined ? { path: chosen, password } : { path: chosen });
        setInspectPending(null);
        setInspectPw('');
        setResult({ kind: 'inspected', info });
      } catch (e) {
        // Enveloppe chiffrée sans mot de passe : le demander, puis réessayer ; clé de poste absente ou
        // mot de passe faux : l'erreur s'affiche telle quelle.
        if (password === undefined && asksPassword(e)) setInspectPending(chosen);
        else throw e;
      }
    });

  const exportData = (plain: boolean) =>
    run('Export en cours…', async () => {
      // Destination choisie par la fenêtre du système (R-41) : `replaceConfirmed` dit si la personne a confirmé le
      // remplacement d'un fichier existant ; il est passé en `overwrite` au service, qui seul écrit.
      const target = await call('shell.chooseSaveTarget', plain
        ? {
            title: 'Exporter les données de l’Espace de travail (fichier lisible, non chiffré)',
            defaultPath: defaultBackupName(ws.data?.name ?? 'Espace', 'json', 'export'),
            filters: [{ name: 'Export lisible, non chiffré', extensions: ['json'] }],
          }
        : {
            title: 'Exporter les données de l’Espace de travail (chiffré)',
            defaultPath: defaultBackupName(ws.data?.name ?? 'Espace', EXPORT_EXTENSION, 'export'),
            filters: [{ name: 'Export chiffré Project OS', extensions: [EXPORT_EXTENSION] }],
          });
      if (!target) return;
      // EC-61 bis : case d'anonymisation décochée par défaut (export complet) ; cochée, les autres personnes
      // sont remplacés par des pseudonymes stables « Personne N » dans le fichier produit.
      const privacy = { anonymizeOthers: anonymize };
      const r = await call(
        'backup.exportData',
        plain
          ? { destination: target.path, plain: true, overwrite: target.replaceConfirmed, privacy }
          : { destination: target.path, password: exportPw, overwrite: target.replaceConfirmed, privacy },
      );
      setExportPw('');
      setExportPw2('');
      setResult({ kind: 'exported', path: r.path, size: r.size, replaced: r.replaced, encrypted: r.encrypted });
      toast.success(`Données exportées (${r.encrypted ? 'chiffrées' : 'en clair'})${r.anonymized ? ' (autres personnes anonymisées)' : ''}${r.replaced ? ' : fichier existant remplacé' : ''}`);
    });

  return (
    <div className="page backup-page">
      <header className="page-header">
        <div>
          <h1>Sauvegarde et restauration</h1>
          <p className="muted">Une sauvegarde est un fichier chiffré qui garde tout l’Espace de travail.</p>
          <MoreHelp>
            <p>
              Le fichier (.posbackup) contient la base, les fichiers de l’Espace de travail et leurs empreintes de contrôle. Une restauration crée
              toujours un nouvel Espace de travail : elle ne remplace jamais un Espace de travail existant.
            </p>
          </MoreHelp>
        </div>
      </header>

      <LastBackup />
      {running && <OperationProgress key={busy ?? progress?.startedAt} label={busy ?? progress?.phase ?? 'Opération en cours'} progress={progress} />}
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />

      {!(result?.kind === 'created') && <FoldersNotSaved />}
      {result && <BackupResult result={result} onRestore={(path) => setRestore({ path })} />}

      {inspectPending && (
        <section className="card" aria-labelledby="backup-pw-title">
          <h2 id="backup-pw-title">Mot de passe requis</h2>
          <p className="muted small">
            Le fichier <span className="backup-path">{inspectPending}</span> est chiffré : saisissez son mot de passe pour le vérifier.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (inspectPending) void inspect(inspectPending, inspectPw);
            }}
          >
            <div className="input-row">
              <input
                type="password"
                autoComplete="off"
                required
                value={inspectPw}
                onChange={(e) => setInspectPw(e.target.value)}
                aria-label="Mot de passe du fichier chiffré"
                autoFocus
              />
              <Button variant="primary" type="submit" disabled={running || inspectPw.length === 0}>
                Vérifier
              </Button>
              <Button onClick={() => setInspectPending(null)} disabled={running}>
                Annuler
              </Button>
            </div>
          </form>
        </section>
      )}

      <section className="card backup-card backup-main" aria-labelledby="backup-save" data-anchor={BACKUP_ANCHORS.save}>
        <h2 id="backup-save">Sauvegarder cet Espace de travail</h2>
        <p className="muted">Toutes les données, relues et vérifiées avant d’être enregistrées.</p>
        <div className="form-field">
          <label htmlFor="backup-create-pw">Mot de passe de la sauvegarde</label>
          <input id="backup-create-pw" type="password" autoComplete="off" value={createPw} onChange={(e) => setCreatePw(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="backup-create-pw2">Confirmation</label>
          <input id="backup-create-pw2" type="password" autoComplete="off" value={createPw2} onChange={(e) => setCreatePw2(e.target.value)} />
        </div>
        {createPw2.length > 0 && createPw !== createPw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
        <p className="muted small">{FILE_PASSWORD_RULE} Sans ce mot de passe ni clé de secours imprimée, le fichier est illisible, aucune récupération possible.</p>
        <Button
          variant="primary"
          disabled={running || !passwordOk(createPw, createPw2)}
          onClick={() => void create()}
          aria-describedby={passwordBlocker(createPw, createPw2) ? 'backup-create-pw-why' : undefined}
        >
          Créer une sauvegarde…
        </Button>
        {passwordBlocker(createPw, createPw2) && (
          <p className="muted small" id="backup-create-pw-why" data-testid="backup-create-pw-why">
            {passwordBlocker(createPw, createPw2)}
          </p>
        )}
        {/* F1 (UX-R01) : précaution de remise dépliée à la demande, après le geste. */}
        <MoreHelp label="Ce qu’elle contient">
          <p>La sauvegarde contient toutes les données de l’Espace de travail : à remettre seulement à une personne qui peut tout lire.</p>
          <p data-testid="backup-save-station-data">
            Elle contient aussi les réponses brutes d’un sondage anonyme encore ouvert, les notes privées des réunions, vos tâches personnelles et
            votre plan du jour. Un export n’en contient pas.
          </p>
        </MoreHelp>
      </section>

      {/* Audit de simplicité (S5) : un seul geste en tête, « Sauvegarder » ; les autres sont repliés dessous. */}
      <OtherActions what="Vérifier, restaurer, exporter, ouvrir une archive, programmer" openWhen={anchor === BACKUP_ANCHORS.schedule || anchor === BACKUP_ANCHORS.autos || anchor === ENCRYPTED_EXPORT_ANCHOR} testId="backup-other-actions">
      <div className="backup-grid">
        <section className="card backup-card" aria-labelledby="backup-check">
          <h2 id="backup-check">Vérifier une sauvegarde</h2>
          <p className="muted">Contrôle le format, les empreintes, la base et la compatibilité, sans rien modifier. Les sauvegardes chiffrées demandent leur mot de passe.</p>
          <Button disabled={running} onClick={() => void inspect()}>
            Vérifier une sauvegarde…
          </Button>
        </section>
        <VerifyFilesCard disabled={running} />
        {/* D-461 : fichiers mis de côté (D-420), vidés seulement par ce geste ; rien quand il n'y en a pas. */}
        <SetAsideLine busy={running} />
        <UncitedFilesLine busy={running} />
        <section className="card backup-card" aria-labelledby="backup-restore">
          <h2 id="backup-restore">Restaurer une sauvegarde</h2>
          <p className="muted">Crée un nouvel Espace de travail dans un dossier vide. L’Espace de travail ouvert n’est pas modifié.</p>
          <Button disabled={running} onClick={() => setRestore({ path: null })}>
            Restaurer une sauvegarde…
          </Button>
        </section>
        <section className="card backup-card" aria-labelledby="backup-export">
          <h2 id="backup-export">Exporter les données</h2>
          <p className="muted">Un seul fichier : méthodes, projets, éléments, liens, propositions et historique.</p>
          <p className="muted small">
            L’export contient les données de l’Espace de travail, y compris celles des autres personnes (historique, transcriptions). À remettre
            seulement à une personne qui peut tout lire. Vos notes privées de réunion, vos tâches personnelles et votre plan du jour n’y sont pas.
          </p>
          <label className="checkbox">
            <input type="checkbox" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} disabled={running} /> Anonymiser les
            données des autres personnes (recommandé pour transmettre l’export)
          </label>
          <p className="muted small">Cochée : noms et identifiants des autres personnes remplacés par « Personne 1 », « Personne 2 »… ; votre nom reste. Décochée : export complet.</p>
          <fieldset className="form-field">
            <legend>Forme de l’export</legend>
            <label className="checkbox">
              <input type="radio" name="backup-export-form" checked={!exportPlain} onChange={() => setExportPlain(false)} disabled={running} /> Chiffré
              par un mot de passe (recommandé)
            </label>
            <label className="checkbox">
              <input
                type="radio"
                name="backup-export-form"
                checked={exportPlain}
                onChange={() => {
                  // Mot de passe jamais conservé : effacé en passant à l'export en clair.
                  setExportPw('');
                  setExportPw2('');
                  setExportPlain(true);
                }}
                disabled={running}
              /> En
              clair, lisible par un autre logiciel
            </label>
          </fieldset>
          {!exportPlain && (
            <>
              <div className="form-field">
                <label htmlFor="backup-export-pw">Mot de passe de l’export</label>
                <input id="backup-export-pw" type="password" autoComplete="off" value={exportPw} onChange={(e) => setExportPw(e.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="backup-export-pw2">Confirmation</label>
                <input id="backup-export-pw2" type="password" autoComplete="off" value={exportPw2} onChange={(e) => setExportPw2(e.target.value)} />
              </div>
              {exportPw2.length > 0 && exportPw !== exportPw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
              <p className="muted small">{FILE_PASSWORD_RULE} Sans ce mot de passe le fichier est illisible, aucune récupération possible.</p>
              <p className="muted small">Seul Project OS le rouvre : « Ouvrir un export chiffré », plus bas.</p>
              <Button
                disabled={running || !passwordOk(exportPw, exportPw2)}
                onClick={() => void exportData(false)}
                aria-describedby={passwordBlocker(exportPw, exportPw2) ? 'backup-export-pw-why' : undefined}
              >
                Exporter les données (chiffré)…
              </Button>
              {passwordBlocker(exportPw, exportPw2) && (
                <p className="muted small" id="backup-export-pw-why" data-testid="backup-export-pw-why">
                  {passwordBlocker(exportPw, exportPw2)}
                </p>
              )}
            </>
          )}
          {exportPlain && (
            <Button disabled={running} onClick={() => setPlainWarning(true)}>
              Exporter les données en clair…
            </Button>
          )}
        </section>
        {/* Mandat D-288, s36a1 : dossier complet d'un projet, sous « Exporter les données ». */}
        <ProjectDossierExport busy={running} />
        {/* Mandat D-288, s36a2 : ouvrir et vérifier un dossier exporté (lecture d'un fichier hors de l'espace, sans trace). */}
        <ProjectDossierOpenCard busy={running} />
        <EncryptedExportOpenCard busy={running} />
        <DocumentsReplayCard busy={running} />
      </div>

      {/* F1 (UX-R01) : la sauvegarde programmée vient après les gestes de la page (« Créer une sauvegarde… » d'abord). */}
      <ScheduleCard busy={running} onRunning={setBusy} />

      <section className="card backup-autos" aria-labelledby="backup-autos-title" data-anchor={BACKUP_ANCHORS.autos}>
        <h2 id="backup-autos-title">Sauvegardes automatiques</h2>
        <p className="muted small">
          Créées avant chaque mise à jour de structure de l’Espace de travail, dans le dossier <code>files/backup/auto</code> de l’Espace de travail
          (exclues des sauvegardes manuelles). Les {BEFORE_UPDATE_KEEP} plus récentes sont gardées : les plus anciennes sont effacées après une mise à jour réussie. Une copie est aussi faite juste avant l’effacement de projets clos
          (« Durées de conservation ») et gardée {RETENTION_RULES.safetyCopyDays} jours.
        </p>
        <p className="muted small" data-testid="backup-autos-local">
          Elles restent sur ce PC et ne s’ouvrent qu’ici : elles ne remplacent pas une sauvegarde gardée hors du PC (clé USB, disque externe, lecteur réseau).
        </p>
        <ErrorBanner error={autos.error} />
        {autos.loading && !autos.data && !autos.error && (
          <p className="muted small" role="status" data-testid="backup-autos-loading">
            Vérification des sauvegardes automatiques en cours… Chaque archive est lue en entier : cela peut durer plusieurs secondes.
          </p>
        )}
        {autos.data && autos.data.length === 0 && <EmptyState title="Aucune sauvegarde automatique">Aucune mise à jour de structure n’a encore eu lieu.</EmptyState>}
        {autos.data && autos.data.length > 0 && (
          <div className="table-wrap">
            <table aria-label="Sauvegardes automatiques" className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Version du logiciel</th>
                  <th scope="col">Mises à jour prévues</th>
                  <th scope="col">Taille</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {autos.data.map((a) => (
                  <tr key={a.path}>
                    <td className="nowrap">{formatDateTime(a.createdAt)}</td>
                    <td>{a.valid ? a.appVersion : <Badge tone="warning">Illisible</Badge>}</td>
                    <td>{!a.valid ? a.error : a.reason === 'erasure' ? 'Aucune : faite avant l’effacement de projets clos' : a.pendingMigrations.join(', ')}</td>
                    <td className="nowrap">{formatSize(a.size)}</td>
                    <td className="nowrap">
                      <Button size="sm" onClick={() => void inspect(a.path)} aria-label={`Vérifier la sauvegarde automatique du ${formatDateTime(a.createdAt)}`}>
                        Vérifier
                      </Button>{' '}
                      <Button size="sm" onClick={() => setRestore({ path: a.path })} aria-label={`Restaurer la sauvegarde automatique du ${formatDateTime(a.createdAt)}`}>
                        Restaurer…
                      </Button>{' '}
                      <Button size="sm" variant="ghost" disabled={running} onClick={() => setDeleteAuto(a)} aria-label={`Supprimer la sauvegarde automatique du ${formatDateTime(a.createdAt)}`}>
                        Supprimer…
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </OtherActions>

      {restore && <RestoreBackupDialog initialPath={restore.path} onClose={() => setRestore(null)} />}
      {deleteAuto && (
        <DeleteAutomaticConfirm
          backup={deleteAuto}
          busy={running}
          onCancel={() => setDeleteAuto(null)}
          onConfirm={() => {
            const target = deleteAuto;
            setDeleteAuto(null);
            void run('Suppression de la sauvegarde de sécurité…', async () => {
              try {
                await call('backup.deleteAutomatic', { copyName: target.fileName });
                toast.success('Sauvegarde de sécurité supprimée');
              } finally {
                autos.reload();
              }
            });
          }}
        />
      )}
      {plainWarning && (
        <Modal
          title="Exporter en clair ?"
          onClose={() => setPlainWarning(false)}
          footer={
            <>
              <Button onClick={() => setPlainWarning(false)}>Annuler</Button>
              <Button
                variant="danger"
                disabled={running}
                onClick={() => {
                  setPlainWarning(false);
                  void exportData(true);
                }}
              >
                Exporter en clair
              </Button>
            </>
          }
        >
          <p>Le fichier sera lisible par quiconque l’obtient : aucun mot de passe ne le protège.</p>
          <p>
            Il contient les données de l’Espace de travail, y compris celles des autres personnes
            {anonymize ? ' (leurs noms seront remplacés par des pseudonymes)' : ' (cochez l’anonymisation pour remplacer leurs noms)'}, et les
            journaux de ce PC (envois aux assistants et aux connecteurs).
          </p>
          <p className="muted small">
            Si l’application s’arrête brutalement pendant l’écriture, un fichier temporaire en clair dont le nom finit par
            « .project-os-tmp » peut rester dans le dossier choisi : supprimez-le.
          </p>
        </Modal>
      )}
    </div>
  );
}
