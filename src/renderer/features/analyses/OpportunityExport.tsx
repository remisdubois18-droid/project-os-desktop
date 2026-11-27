/**
 * Bouton « Exporter en PDF… » d'un dossier d'opportunité (BAO-22, étape 3) : montré seulement si l'aperçu des droits rend
 * `yes` pour `analysis.exportPdf` (`canExportOpportunityPdf`, sans trace ; aucun appel « pour voir »). Emplacement choisi par
 * `shell.chooseSaveTarget` (PDF seul), puis `analysis.exportPdf` sur la version **enregistrée** (désactivé pendant une saisie
 * non enregistrée). Une lecture : offert aussi en lecture seule (projet clos, copie, analyse archivée).
 */
import { useState } from 'react';
import { portableFileName } from '../../../core/domain/archive-paths';
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { OPPORTUNITY_EXPORT_DIRTY, OPPORTUNITY_EXPORT_EXISTS, OPPORTUNITY_EXPORT_TITLE, opportunityExportDone } from './analyses-text';
import { canExportOpportunityPdf } from './data';

export function OpportunityExport({ record, dirty }: { record: AnalysisRecord; dirty: boolean }) {
  const allowed = useQuery(() => canExportOpportunityPdf(record.projectId), [record.projectId, 'export'], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace')).data === true;
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!allowed) return null;

  const exportPdf = async () => {
    setBusy(true);
    setDone(null);
    setError(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: OPPORTUNITY_EXPORT_TITLE, defaultPath: `${portableFileName(record.title, 'Dossier', 120)}.pdf`, filters: [{ name: 'Document PDF', extensions: ['pdf'] }] });
      if (!target) return;
      const r = await call('analysis.exportPdf', { projectId: record.projectId, id: record.id, targetPath: target.path, overwrite: target.replaceConfirmed });
      setDone(opportunityExportDone(r.path));
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? OPPORTUNITY_EXPORT_EXISTS : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="analyses-row" data-analyses="export-pdf">
      <Button size="sm" disabled={busy || dirty} title={dirty ? OPPORTUNITY_EXPORT_DIRTY : undefined} aria-busy={busy} onClick={() => void exportPdf()}>
        Exporter en PDF…
      </Button>
      {dirty && <span className="small muted">{OPPORTUNITY_EXPORT_DIRTY}</span>}
      {done && (
        <span className="small" role="status" data-analyses="export-fait">
          {done}
        </span>
      )}
      {error && (
        <span className="small" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
