/**
 * Archiver et restaurer (SM-11, UC-13, E11 et E12) : fenêtre d'archivage d'une version (motif obligatoire), fenêtre d'archivage
 * d'un brouillon (motif facultatif), liste « Brouillons archivés » avec la version de restauration annoncée. Rien n'est jamais
 * supprimé. Chaque écriture lit d'abord le droit puis appelle sous le compte qui l'a décidé (D-121) ; sans droit, le bouton est
 * absent (REV-ST-3 (b)), jamais grisé. Les phrases viennent de `core/studio/versions.ts`, le calcul de la version de restauration
 * est celui du serveur.
 */
import { METHOD_DEPRECATION_REASON_MAX } from '../../../core/contracts/api/core';
import { useState } from 'react';
import type { ArchivedDraft, MethodVersionSummary } from '../../../core/contracts/entities';
import { maxSemver } from '../../../core/domain/semver';
import { projectsUsingPhrase, restoreAnnouncement, restoredSentence, restoreTarget, type RestoreTarget } from '../../../core/studio/versions';
import { ApiError, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { callIfAllowed, isAllowed } from '../../components/permissions';

/** Droit lu sans trace (relu à chaque changement de compte ou de rôle) : sans lui, aucun bouton. */
export function useCan(method: Parameters<typeof isAllowed>[0]): boolean {
  return useQuery(() => isAllowed(method), [method], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
}

const NOT_ALLOWED = 'Vous n’avez pas le droit de faire cela : demandez à un administrateur.';
const forbidden = (): ApiError => Object.assign(new Error(NOT_ALLOWED), { code: 'FORBIDDEN' }) as ApiError;

/** Fenêtre « Archiver la version ‹v›… » : motif obligatoire, bouton désactivé tant qu'il est vide. */
export function ArchiveVersionDialog({ summary, onClose }: { summary: MethodVersionSummary; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const done = await callIfAllowed('methods.deprecate', { key: summary.key, version: summary.version, reason: reason.trim() });
      if (!done) {
        setError(forbidden());
        return;
      }
      toast.success(`Version ${summary.version} archivée`);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Archiver « ${summary.name} » v${summary.version}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => void submit()}>
            Archiver la version
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>
        La version ne sera plus proposée pour les nouveaux projets ni comme cible d’un changement de version. Son contenu ne change pas ; {projectsUsingPhrase(summary.projectCount)}. Vous
        pourrez la restaurer.
      </p>
      <FormField label="Motif de l’archivage" htmlFor="archive-reason" required hint="Enregistré avec votre nom et la date dans le journal.">
        <textarea id="archive-reason" rows={3} maxLength={METHOD_DEPRECATION_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/** Fenêtre « Archiver ce brouillon… » de l'éditeur : motif facultatif ; rien n'est effacé. */
export function ArchiveDraftDialog({
  name,
  version,
  busy,
  error,
  unsaved = false,
  onConfirm,
  onSaveAndConfirm,
  onClose,
}: {
  name: string;
  version: string;
  busy: boolean;
  error: ApiError | null;
  /** Le brouillon affiché a des modifications non enregistrées : seule sa dernière version enregistrée est archivée (constat 12). */
  unsaved?: boolean;
  onConfirm: (reason: string) => void;
  /** Enregistre d'abord, puis archive l'état enregistré (proposé seulement avec `unsaved`). */
  onSaveAndConfirm?: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Modal
      title={`Archiver le brouillon « ${name} » v${version}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {unsaved && onSaveAndConfirm && (
            <Button disabled={busy} onClick={() => onSaveAndConfirm(reason.trim())}>
              Enregistrer puis archiver
            </Button>
          )}
          <Button variant="primary" disabled={busy} onClick={() => onConfirm(reason.trim())}>
            Archiver le brouillon
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>
        Le brouillon quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.
      </p>
      {unsaved && (
        <p role="note">
          Les modifications non enregistrées ne seront pas gardées : seule la dernière version enregistrée est archivée. « Enregistrer puis archiver » les garde.
        </p>
      )}
      <FormField label="Motif (facultatif)" htmlFor="archive-draft-reason" hint="Enregistré avec votre nom et la date dans le journal.">
        <textarea id="archive-draft-reason" rows={3} maxLength={METHOD_DEPRECATION_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/** Cible de restauration d'un brouillon archivé, calculée sur le catalogue reçu ; la version annoncée est celle du serveur. */
export function describeRestore(draft: ArchivedDraft, methods: readonly MethodVersionSummary[]): RestoreTarget {
  const ofKey = methods.filter((m) => m.key === draft.key);
  const local = restoreTarget(
    draft.version,
    ofKey.map((m) => m.version),
    ofKey.filter((m) => m.status !== 'draft').map((m) => m.version),
  );
  if (local.version === draft.restoreAs) return local;
  const taken = ofKey.some((m) => m.version === draft.version);
  return { version: draft.restoreAs, kept: draft.restoreAs === draft.version, because: taken ? 'taken' : 'older', blockedBy: taken ? draft.version : (maxSemver(ofKey.filter((m) => m.status !== 'draft').map((m) => m.version)) ?? null) };
}

/** Section repliée « Brouillons archivés (n) » : la version de restauration est annoncée avant le clic et envoyée telle quelle. */
export function ArchivedDraftsSection({
  drafts,
  methods,
  canRestore,
  showName = false,
}: {
  drafts: readonly ArchivedDraft[];
  methods: readonly MethodVersionSummary[];
  canRestore: boolean;
  /** Dans le catalogue, plusieurs méthodes : le nom de la méthode est rappelé. */
  showName?: boolean;
}) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  if (drafts.length === 0) return null;
  const restore = async (d: ArchivedDraft) => {
    setBusy(true);
    setError(null);
    try {
      const target = describeRestore(d, methods);
      const done = await callIfAllowed('methods.restoreDraft', { id: d.id, version: d.restoreAs });
      if (!done) {
        setError(forbidden());
        return;
      }
      toast.success(restoredSentence(d.version, target));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="studio-details studio-archived-drafts" data-archived-drafts>
      <summary>Brouillons archivés ({drafts.length})</summary>
      <ErrorBanner error={error} />
      <ul>
        {drafts.map((d) => (
          <li key={d.id} data-archived-draft={d.id}>
            {showName && <strong>{d.name} </strong>}
            brouillon {d.version} — archivé le {formatDateTime(d.archivedAt)} par {d.archivedBy}
            {d.reason ? ` : ${d.reason}` : ''}
            <div className="muted small" id={`restore-draft-note-${d.id}`}>
              {restoreAnnouncement(d.version, describeRestore(d, methods))}
            </div>
            {canRestore && (
              <Button
                size="sm"
                disabled={busy}
                aria-label={`Restaurer le brouillon ${d.version} de « ${d.name} », archivé le ${formatDateTime(d.archivedAt)}`}
                aria-describedby={`restore-draft-note-${d.id}`}
                onClick={() => void restore(d)}
              >
                Restaurer
              </Button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
