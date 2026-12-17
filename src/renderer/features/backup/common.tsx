/** Éléments partagés des écrans de sauvegarde. */
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { BackupInspection, BackupProgress } from '../../../core/contracts/api/backup';
import type { BackupSummary } from '../../../core/backup/format';
import { formatBytesFr } from '../../../core/backup/errors';
import { call, toApiError, type AccountPin } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor } from '../../components/permissions';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';

/**
 * Droit de lire la sauvegarde programmée (`backup.scheduleGet`) ou sa fraîcheur (`backup.freshness`) : méthodes
 * d'administration du groupe « backup » (fiche SAV § 4.D). Lu **méthode par méthode** dans l'aperçu des droits du compte
 * (`decisionFor` : `access.status` puis `access.myPermissions`, toujours permises et sans trace) **avant** tout appel :
 * un compte sans ce droit (Observateur, ou rôle qui gère les comptes sans le groupe « backup ») ne déclenche aucun refus,
 * donc aucun `access.denied` au Journal ; un rôle qui a le groupe « backup » sans gérer les comptes voit le réglage et le
 * bandeau (revue D-250 : le droit de gérer les comptes, `access.assign`, n'est pas celui de la sauvegarde). « Selon
 * l'élément » compte pour « non ». `account` : compte de la décision, auquel l'appel est épinglé (D-116). `known` : droit lu.
 */
export function useScheduleAccess(method: 'backup.scheduleGet' | 'backup.freshness'): { known: boolean; allowed: boolean; account: AccountPin } {
  return useBackupAccess(method);
}

/**
 * Même lecture, sans trace, pour les cartes de l'écran (EQUIPE-DROITS étape 3a, SAV-8) : `backup.create` (« Sauvegarder »),
 * `backup.restore` (« Restaurer », partout où il est proposé), `backup.exportData` (« Exporter »). Une carte n'est montrée que si
 * la décision est « oui » ; « selon l'élément » compte pour « non » ; tant que le droit n'est pas lu (`known` faux), rien n'est
 * montré. Ce n'est pas une protection : le noyau contrôle chaque appel. « Vérifier » (`backup.inspect`, une lecture) n'en
 * dépend pas : elle reste montrée, et un refus éventuel est dit par le bandeau d'erreur de l'écran.
 */
export function useBackupAccess(method: 'backup.scheduleGet' | 'backup.freshness' | 'backup.create' | 'backup.restore' | 'backup.exportData' | 'backup.diagnoseDocuments'): { known: boolean; allowed: boolean; account: AccountPin } {
  const access = useQuery(() => decisionFor(method), [method], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const d = access.data;
  return { known: !!d, allowed: d?.permission === 'yes', account: d?.account };
}

/** Phrase qui dit pourquoi des cartes manquent (sans nom de méthode) ; `null` si aucune ne manque ou si les droits ne sont pas lus. */
export function missingBackupActionsText(missing: { save: boolean; restore: boolean; exportData: boolean }): string | null {
  const parts = [missing.save && 'de sauvegarder cet espace', missing.restore && 'de restaurer une sauvegarde', missing.exportData && 'd’exporter les données'].filter((x): x is string => !!x);
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} ni ${parts[parts.length - 1]}`;
  return `Votre compte n’a pas le droit ${list}.`;
}

export const BACKUP_FILTERS = [{ name: 'Sauvegarde Project OS', extensions: ['posbackup'] }];

/** Extension proposée pour l'export **chiffré** (enveloppe POSENC, pas du JSON lisible ; REV-DE-2, SAV-1). */
export const EXPORT_EXTENSION = 'posexport';

export const formatBytes = formatBytesFr;

const pad = (n: number) => String(n).padStart(2, '0');

/** Nom de fichier proposé : « <espace> <AAAA-MM-JJ HHhMM>.<ext> », sans caractère interdit. */
export function defaultBackupName(workspaceName: string, ext = 'posbackup', label = 'sauvegarde'): string {
  const d = new Date();
  const safe = workspaceName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Espace';
  return `${safe} - ${label} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}h${pad(d.getMinutes())}.${ext}`;
}

export function SummaryLine({ summary }: { summary: BackupSummary }) {
  return (
    <span>
      {plural(summary.projects, 'projet', 'projets')}, {plural(summary.items, 'élément', 'éléments')}, {plural(summary.links, 'lien', 'liens')},{' '}
      {plural(summary.proposals, 'proposition', 'propositions')}, {plural(summary.methods, 'version de méthode', 'versions de méthodes')},{' '}
      {plural(summary.events, 'événement', 'événements')}, {plural(summary.files, 'fichier', 'fichiers')}
    </span>
  );
}

/** Phrase d'usage des contrôles d'une sauvegarde lue (UX-N09). */
export function checksSentence(n: number): string {
  return `Fichier vérifié : ${plural(n, 'contrôle réussi', 'contrôles réussis')}, la sauvegarde peut être restaurée.`;
}

export function InspectionSummary({ info }: { info: BackupInspection }) {
  return (
    <div className="backup-inspection">
      <dl className="backup-facts">
        <dt>Espace</dt>
        <dd>{info.workspace.name}</dd>
        <dt>Sauvegardé le</dt>
        <dd>
          {formatDateTime(info.createdAt)}
          {info.createdBy ? ` par ${info.createdBy.name}` : ' (sauvegarde automatique)'}
        </dd>
        <dt>Version du logiciel</dt>
        <dd>{info.appVersion}</dd>
        <dt>Contenu</dt>
        <dd>
          <SummaryLine summary={info.summary} />
        </dd>
        <dt>Fichier</dt>
        <dd className="backup-path">{info.path}</dd>
      </dl>
      {/* UX-N09 : le détail technique des contrôles est replié derrière « Détails » ; la phrase d'usage reste visible. */}
      <MoreHelp lead={checksSentence(info.checks.length)} label="Détails des contrôles" testId="backup-checks-details">
        <ul className="backup-checks" aria-label="Contrôles réalisés">
          {info.checks.map((c) => (
            <li key={c}>
              <span aria-hidden="true">✓ </span>
              {c}
            </li>
          ))}
        </ul>
      </MoreHelp>
    </div>
  );
}

/** Délai de la première lecture de `backup.progress` après le montage (ms). */
const PROGRESS_FIRST_MS = 150;
/** Rythme rapide : une lecture de `backup.progress` toutes les 250 ms pendant une opération suivie (ms). */
export const PROGRESS_FAST_MS = 250;
/** Rythme lent de la détection d'un passage de la sauvegarde programmée quand rien ne tourne (ms). */
export const PROGRESS_IDLE_MS = 5000;

/**
 * Suivi de l'opération longue en cours (corps de l'effet de `useBackupProgress`) : lit `backup.progress` peu après le départ,
 * puis au rythme rapide. `onChange` reçoit chaque réponse (l'opération en cours, ou `null`). Une lecture en échec ne rend
 * rien (la dernière valeur reste affichée) et la suivante part au rythme rapide : le suivi ne s'arrête jamais de lui-même.
 * Rend l'arrêt : plus aucune lecture ni réponse rendue ensuite.
 */
export function watchBackupProgress(onChange: (progress: BackupProgress | null) => void): () => void {
  let stop = false;
  const again = () => {
    if (!stop) timer = setTimeout(tick, PROGRESS_FAST_MS);
  };
  const tick = () =>
    void call('backup.progress').then(
      (p) => {
        if (stop) return;
        onChange(p);
        again();
      },
      again,
    );
  let timer = setTimeout(tick, PROGRESS_FIRST_MS);
  return () => {
    stop = true;
    clearTimeout(timer);
  };
}

/** Suit l'opération longue en cours (sauvegarde, vérification, restauration, export) tant que `active`. */
export function useBackupProgress(active: boolean): BackupProgress | null {
  const [progress, setProgress] = useState<BackupProgress | null>(null);
  useEffect(() => {
    if (!active) {
      setProgress(null);
      return;
    }
    return watchBackupProgress(setProgress);
  }, [active]);
  return progress;
}

/**
 * Détection économe d'un passage de la sauvegarde programmée (barre de tête, fiche SAV § 4.A 6) : lit `backup.progress`
 * (toujours permise, sans trace au Journal) peu après le départ, puis toutes les 5 s tant que rien ne tourne ; dès qu'un
 * passage programmé est vu, au rythme rapide jusqu'à sa fin, puis de nouveau toutes les 5 s. `onChange` reçoit le passage
 * programmé en cours, sinon `null` : une opération lancée à la main n'est jamais rendue. Lecture en échec : pendant un
 * passage déjà vu, rien n'est rendu (la barre garde la dernière valeur) et la suivante part au rythme rapide ; rien vu,
 * `null` est rendu et la suivante part au rythme lent. Rend l'arrêt : plus aucune lecture ni réponse rendue ensuite.
 */
export function watchScheduledProgress(onChange: (progress: BackupProgress | null) => void): () => void {
  let stop = false;
  let seen: BackupProgress | null = null;
  const next = (p: BackupProgress | null) => {
    if (stop) return;
    seen = p;
    onChange(p);
    timer = setTimeout(tick, p ? PROGRESS_FAST_MS : PROGRESS_IDLE_MS);
  };
  const tick = () =>
    void call('backup.progress').then(
      (p) => next(p?.scheduled ? p : null),
      () => {
        if (stop) return;
        if (seen) timer = setTimeout(tick, PROGRESS_FAST_MS);
        else next(null);
      },
    );
  let timer = setTimeout(tick, PROGRESS_FIRST_MS);
  return () => {
    stop = true;
    clearTimeout(timer);
  };
}

/** Passage de la sauvegarde programmée en cours, suivi par `watchScheduledProgress` tant que `active` ; `null` sinon. */
export function useScheduledProgress(active: boolean): BackupProgress | null {
  const [progress, setProgress] = useState<BackupProgress | null>(null);
  useEffect(() => {
    if (!active) {
      setProgress(null);
      return;
    }
    return watchScheduledProgress(setProgress);
  }, [active]);
  return progress;
}

/*
 * Écran « Sauvegarde et restauration » affiché : un compteur (montages superposés, double montage du mode strict), sans
 * toucher au contrat des modules. Posé par `BackupPage` à son montage, retiré à son démontage ; lu par la barre de tête, qui
 * se tait pendant ce temps (l'écran a sa propre barre : jamais deux barres ni deux « Annuler » sur un même écran).
 */
let backupPageMounts = 0;
const backupPageListeners = new Set<() => void>();
const backupPageShown = () => backupPageMounts > 0;
const notifyBackupPage = () => {
  for (const l of backupPageListeners) l();
};
const subscribeBackupPage = (l: () => void) => {
  backupPageListeners.add(l);
  return () => void backupPageListeners.delete(l);
};

/** Signale l'écran de sauvegarde affiché ; rend le retrait (à appeler une fois, au démontage). */
export function markBackupPageShown(): () => void {
  backupPageMounts++;
  notifyBackupPage();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    backupPageMounts--;
    notifyBackupPage();
  };
}

/**
 * Appelée par `BackupPage` : signale l'écran pendant qu'il est monté. Effet de mise en page : la barre de tête se tait dans
 * le même passage de rendu que l'arrivée de l'écran, avant l'affichage (jamais deux barres, même un instant).
 */
export function useMarkBackupPageShown(): void {
  useLayoutEffect(markBackupPageShown, []);
}

/** Vrai tant que l'écran « Sauvegarde et restauration » est affiché. */
export function useBackupPageShown(): boolean {
  return useSyncExternalStore(subscribeBackupPage, backupPageShown, backupPageShown);
}

/** Vrai si l'erreur correspond à une annulation demandée par la personne (code `CANCELLED`, réponse A-8). */
export function isCancelled(e: unknown): boolean {
  const err = e as { code?: unknown; details?: { cancelled?: unknown } } | null;
  return err?.code === 'CANCELLED' || !!err?.details?.cancelled;
}

/**
 * Message d'une annulation : la phrase habituelle, sauf si le dossier de travail n'a pas pu être retiré (verrou durable :
 * `details.leftoverDirectory`, voir `backup/archive.ts`) — le message du poste, qui nomme le dossier à supprimer, est alors
 * rendu tel quel (il contient une copie des données) ; jamais « aucun fichier partiel » quand un dossier reste.
 */
export function cancelledMessage(e: unknown): string {
  const err = e as { message?: unknown; details?: { leftoverDirectory?: unknown } } | null;
  if (typeof err?.details?.leftoverDirectory === 'string' && typeof err.message === 'string' && err.message) return err.message;
  return 'Opération annulée : aucun fichier partiel n’a été conservé.';
}

/**
 * Demande l'annulation de l'opération en cours. Rend le message du refus, sinon `null` : un passage de la sauvegarde
 * programmée ne s'annule qu'avec le droit de sauvegarder l'espace (fiche SAV § 4.A 6) ; le refus est dit à la personne,
 * jamais avalé (revue D-250).
 */
export async function askCancel(): Promise<string | null> {
  try {
    await call('backup.cancel');
    return null;
  } catch (e) {
    return toApiError(e).message;
  }
}

/**
 * Barre de progression accessible et bouton d'annulation ; un refus d'annuler est affiché et le bouton redevient actif.
 * `groupLabel` : nom du groupe pour les lecteurs d'écran (« Opération en cours » par défaut ; la barre de tête des autres
 * écrans dit « Sauvegarde programmée en cours »). `variant="head"` (barre de tête des autres écrans, § 4.A 6) : l'étape
 * n'est pas une région vivante (la barre de tête annonce elle-même le début et la fin du passage, sans parler à chaque
 * étape sur tous les écrans) et le chemin du fichier en cours de copie n'est pas affiché (choix d'ORCH) ; l'écran
 * « Sauvegarde et restauration » garde les deux. `onCancelAccepted` : appelé quand le noyau a accepté l'annulation.
 */
export function OperationProgress({
  label,
  progress,
  groupLabel = 'Opération en cours',
  variant = 'page',
  onCancelAccepted,
}: {
  label: string;
  progress: BackupProgress | null;
  groupLabel?: string;
  variant?: 'page' | 'head';
  onCancelAccepted?: () => void;
}) {
  const [asked, setAsked] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pct = progress && progress.totalBytes > 0 ? Math.min(100, Math.round((progress.doneBytes / progress.totalBytes) * 100)) : null;
  const phase = progress?.phase ?? label;
  const head = variant === 'head';
  return (
    <div className="backup-progress" role="group" aria-label={groupLabel}>
      <div className="backup-progress-head">
        {/* Étape et mention groupées : la mention ne change pas de place quand le pourcentage paraît (D-252). */}
        <span className="backup-progress-title">
          <strong aria-live={head ? undefined : 'polite'}>{phase}</strong>
          {progress?.scheduled && (
            <span className="badge badge-info" data-testid="backup-progress-scheduled">
              Sauvegarde programmée
            </span>
          )}
        </span>
        {pct !== null && <span>{pct} %</span>}
      </div>
      <progress max={100} value={pct ?? undefined} aria-label={progress?.scheduled ? `${phase} (sauvegarde programmée)` : phase} />
      <div className="backup-progress-foot">
        <span className="muted small">
          {progress && progress.totalBytes > 0 ? `${formatBytes(progress.doneBytes)} sur ${formatBytes(progress.totalBytes)}` : 'Préparation…'}
          {!head && progress?.currentEntry ? ` · ${progress.currentEntry}` : ''}
        </span>
        <Button
          size="sm"
          disabled={asked || progress?.cancelling || !progress}
          onClick={() => {
            setAsked(true);
            setRefusal(null);
            void askCancel().then((refus) => {
              if (refus === null) return onCancelAccepted?.();
              setAsked(false);
              setRefusal(refus);
            });
          }}
        >
          {asked || progress?.cancelling ? 'Annulation…' : 'Annuler'}
        </Button>
      </div>
      {refusal && (
        <p className="banner banner-error small" role="alert" data-testid="backup-cancel-refused">
          {refusal}
        </p>
      )}
    </div>
  );
}
