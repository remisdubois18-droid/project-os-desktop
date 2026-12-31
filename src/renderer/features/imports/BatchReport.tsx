/** Compte rendu d'un lot d'import (UC-06) : résultat de chaque ligne, export CSV, annulation expliquée. */
import { useState } from 'react';
import type { ImportBatch, ImportBatchDetail, ImportOutcome } from '../../../core/contracts/api/imports';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { ImportLinksSummaryView } from '../projects/wbs/ImportLinksField';
// Libellés des résultats : table unique du module (`src/core/imports/report.ts`, aussi utilisée par le compte rendu CSV).
import { OUTCOME_LABELS, externalMatchCount } from '../../../core/imports/report';

const OUTCOME_TONES: Record<ImportOutcome, string> = { created: 'success', updated: 'info', unchanged: 'neutral', skipped: 'neutral', error: 'warning' };

export function countsText(b: ImportBatch): string {
  const c = b.counts;
  return b.kind === 'documents'
    ? `${plural(c.created, 'document importé', 'documents importés')}, ${c.updated > 0 ? `${plural(c.updated, 'version ajoutée', 'versions ajoutées')}, ` : ''}${plural(c.skipped, 'ignoré', 'ignorés')}, ${plural(c.error, 'en erreur', 'en erreur')}`
    : `${plural(c.created, 'créé', 'créés')}, ${plural(c.updated, 'mis à jour', 'mis à jour')}, ${plural(c.unchanged, 'inchangé', 'inchangés')}, ${plural(c.skipped, 'ignoré', 'ignorés')}, ${plural(c.error, 'en erreur', 'en erreur')}`;
}

/** Tableau des lignes d'un lot et bouton d'export du compte rendu. */
export function BatchReport({ batch }: { batch: ImportBatchDetail }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const exportReport = async () => {
    setError(null);
    try {
      // Destination choisie par la fenêtre du système (R-41) : `replaceConfirmed` dit si la personne a confirmé le
      // remplacement d'un fichier existant ; il est passé en `overwrite` au service, qui seul écrit.
      const target = await call('shell.chooseSaveTarget', {
        title: 'Enregistrer le compte rendu d’import',
        defaultPath: `compte-rendu-import-${batch.fileName.replace(/\.[^.]+$/, '')}.csv`,
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      });
      if (!target) return;
      const r = await call('imports.exportReport', { id: batch.id, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Compte rendu enregistré${r.replaced ? ' : fichier existant remplacé' : ''}.`);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <div className="imports-report">
      <ErrorBanner error={error} />
      {batch.decisionConfirmation && (
        <p className="small" data-decision-confirmation>
          {plural(batch.decisionConfirmation.count, 'décision importée comme prise', 'décisions importées comme prises')}, confirmation distincte de {batch.decisionConfirmation.confirmedBy} le{' '}
          {formatDateTime(batch.decisionConfirmation.confirmedAt)}.
        </p>
      )}
      {batch.links && <ImportLinksSummaryView links={batch.links} done />}
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Résultat de chaque ligne</caption>
          <thead>
            <tr>
              <th scope="col">{batch.kind === 'documents' ? 'Fichier n°' : 'Ligne'}</th>
              <th scope="col">Résultat</th>
              <th scope="col">Élément</th>
              <th scope="col">Message</th>
            </tr>
          </thead>
          <tbody>
            {batch.rows.map((r) => (
              <tr key={r.index} data-line={r.line} data-outcome={r.outcome}>
                <td>{r.line}</td>
                <td>
                  {/* S06 : dans un lot de documents, « mis à jour » est une version ajoutée au document créé plus haut. */}
                  <Badge tone={OUTCOME_TONES[r.outcome]}>{batch.kind === 'documents' && r.outcome === 'updated' ? 'Version ajoutée' : OUTCOME_LABELS[r.outcome]}</Badge>
                </td>
                <td>
                  {r.ref && <span className="ref">{r.ref}</span>} {r.title}
                </td>
                <td className="small">{r.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {externalMatchCount(batch) > 0 && (
        <p className="small muted" data-imports="cle-externe-lot">
          {plural(externalMatchCount(batch), 'ligne retrouvée', 'lignes retrouvées')} par le numéro de ticket de l’outil d’origine (titre modifié ou non).
        </p>
      )}
      {batch.fileSha256 && (
        <details className="small muted">
          <summary>Détails techniques</summary>
          Empreinte SHA-256 du fichier : <code>{batch.fileSha256.slice(0, 16)}…</code>
        </details>
      )}
      <div className="imports-actions">
        <Button onClick={() => void exportReport()}>Exporter le compte rendu…</Button>
      </div>
    </div>
  );
}

/** Lot d'import dans la liste d'un projet : résumé, détail dépliable, annulation. */
export function BatchEntry({ batch, writable }: { batch: ImportBatch; writable: boolean }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ImportBatchDetail | null>(null);
  const [reverting, setReverting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toggle = async () => {
    if (!open && !detail) {
      try {
        setDetail(await call('imports.get', { id: batch.id }));
      } catch (e) {
        setError(toApiError(e));
      }
    }
    setOpen(!open);
  };
  return (
    <li className="imports-batch" data-batch={batch.fileName}>
      <div className="imports-batch-head">
        <div>
          <strong>{batch.fileName}</strong> — {batch.kind === 'documents' ? 'documents' : batch.typeLabel} — {formatDateTime(batch.createdAt)} par {batch.createdBy}
          <div className="small">{countsText(batch)}</div>
          {batch.revertedAt && (
            <div className="small">
              <Badge tone="muted">Annulé</Badge> le {formatDateTime(batch.revertedAt)} par {batch.revertedBy} — motif : « {batch.revertReason} »
            </div>
          )}
        </div>
        <div className="imports-batch-actions">
          <Button size="sm" onClick={() => void toggle()} aria-expanded={open}>
            {open ? 'Masquer le détail' : 'Voir le détail'}
          </Button>
          {/* S06 : un lot de documents s'annule aussi (documents créés retirés). */}
          {writable && !batch.revertedAt && (
            <Button size="sm" variant="danger" disabled={!batch.revertible.ok} onClick={() => setReverting(true)}>
              Annuler ce lot…
            </Button>
          )}
        </div>
      </div>
      {!batch.revertedAt && !batch.revertible.ok && writable && (
        <details className="small imports-revert-reasons">
          <summary>Pourquoi ce lot ne peut-il plus être annulé ?</summary>
          <ul>
            {batch.revertible.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      )}
      <ErrorBanner error={error} />
      {open && detail && <BatchReport batch={detail} />}
      {reverting && (
        <RevertDialog
          batch={batch}
          onClose={() => setReverting(false)}
          onDone={(d) => {
            setDetail(d);
            setReverting(false);
          }}
        />
      )}
    </li>
  );
}

/** Ce que fait l'annulation d'un lot (`ImportService.revert`), une phrase simple à la fois. */
export function revertText(batch: ImportBatch): string[] {
  const { created, updated } = batch.counts;
  const documents = batch.kind === 'documents';
  const kept = batch.revertible.kept ?? [];
  const out: string[] = [];
  if (created > 0) {
    const removed = documents
      ? plural(created, 'document créé par ce lot sera supprimé avec ses versions', 'documents créés par ce lot seront supprimés avec leurs versions')
      : plural(created, 'élément créé par ce lot sera supprimé', 'éléments créés par ce lot seront supprimés');
    out.push(`${removed}. La rubrique « Éléments supprimés » de la Fiche projet permet de tout restaurer.`);
    // Annoncé à part, en tête de la fenêtre (`RevertDialog`) : ici, ce que deviennent les sous-éléments ajoutés à la main.
    const detached = batch.revertible.detached ?? 0;
    if (detached > 0) out.push(`${plural(detached, 'sous-élément ajouté depuis restera, sans son élément parent', 'sous-éléments ajoutés depuis resteront, sans leur élément parent')}.`);
  }
  if (batch.board) out.push(`Le tableau « ${batch.board.name} » quittera le menu, et les étiquettes venues avec lui seront retirées, sauf ce qui sert encore à d’autres éléments.`);
  else if (!documents) {
    if (updated > 0) {
      out.push(
        kept.length > 0
          ? `${plural(updated, 'élément mis à jour retrouvera ses autres valeurs d’avant l’import', 'éléments mis à jour retrouveront leurs autres valeurs d’avant l’import')}.`
          : `${plural(updated, 'élément mis à jour retrouvera ses valeurs d’avant l’import', 'éléments mis à jour retrouveront leurs valeurs d’avant l’import')}, avancement et dates imposées compris.`,
      );
    }
    out.push(
      'Les liens entre tâches et la référence de planning créés par ce lot, s’il y en a, seront retirés.',
      ...(updated > 0 ? ['Sur un élément mis à jour, un avancement, une date imposée ou un lien que quelqu’un a changé depuis l’import reste tel quel.'] : []),
      ...kept,
    );
  }
  return [...out, 'L’annulation est tracée dans l’historique.'];
}

/** Travail ajouté depuis l'import, emporté avec les éléments créés (D-1442) ; `null` : rien. */
export const addedSentence = (batch: Pick<ImportBatch, 'revertible'>): string | null => {
  const added = batch.revertible.added ?? [];
  return added.length > 0 ? `Du travail a été ajouté depuis sur ces éléments et partira avec eux : ${added.join(', ')}.` : null;
};

function RevertDialog({ batch: listed, onClose, onDone }: { batch: ImportBatch; onClose: () => void; onDone: (d: ImportBatchDetail) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // Relu à l'ouverture de la fenêtre : la liste peut dater d'avant un commentaire ou un temps saisi.
  const fresh = useQuery(() => call('imports.get', { id: listed.id }), [listed.id]);
  const batch = fresh.data ?? listed;
  const added = addedSentence(batch);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const d = await call('imports.revert', { id: batch.id, reason, ...(batch.revertible.added ? { added: batch.revertible.added } : {}), ...(batch.revertible.detached ? { detached: batch.revertible.detached } : {}) });
      toast.success('Lot d’import annulé.');
      onDone(d);
    } catch (e) {
      setError(toApiError(e));
      fresh.reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Annuler l’import « ${batch.fileName} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          <Button variant="danger" disabled={busy || fresh.loading || !reason.trim()} onClick={() => void submit()}>
            Annuler le lot
          </Button>
        </>
      }
    >
      {added && (
        <p className="banner banner-warning" role="status" data-imports="travail-ajoute">
          {added}
        </p>
      )}
      {revertText(batch).map((text) => (
        <p key={text}>{text}</p>
      ))}
      <ErrorBanner error={error} />
      <FormField label="Motif de l’annulation" htmlFor="imports-revert-reason" required>
        <textarea id="imports-revert-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={2000} />
      </FormField>
    </Modal>
  );
}
