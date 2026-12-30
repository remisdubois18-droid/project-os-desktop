/**
 * Action « Exporter le graphe (.vsdx)… » des écrans « Dépendances » (onglet de projet et Portefeuille ; L-13 (2)) :
 * emplacement choisi par la fenêtre du système (`shell.chooseSaveTarget`), remplacement d'un fichier existant seulement
 * s'il a été confirmé (R-41) ; diagramme Visio écrit par Project OS, jamais dans le dossier de l'espace.
 */
import { plural } from '../../components/text';
import { useState } from 'react';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call, toApiError, type ApiError } from '../../api/client';
import { PageExport } from '../../components/page-actions';
import { Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';

export function ExportDependenciesAction({ today, projectId, includeClosed, fileName, disabled }: { today: string; projectId?: string; includeClosed?: boolean; fileName: string; disabled: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const exportTo = async () => {
    setBusy(true);
    setError(null);
    try {
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter le graphe des dépendances',
        defaultPath: `${portableFileName(fileName, 'Dépendances', 120)}.vsdx`,
        filters: [{ name: 'Diagramme Visio (.vsdx)', extensions: ['vsdx'] }],
      });
      if (!target) return;
      const r = await call('portfolio.exportDependenciesVsdx', {
        today,
        ...(projectId ? { projectId } : {}),
        ...(includeClosed ? { includeClosed } : {}),
        targetPath: target.path,
        overwrite: target.replaceConfirmed,
      });
      toast.success(`Graphe exporté : ${plural(r.nodes, 'élément', 'éléments')}, ${plural(r.edges, 'dépendance', 'dépendances')}${r.replaced ? ' ; fichier existant remplacé' : ''} — ${r.path}`);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="portfolio-export">
      <ErrorBanner error={error} title="Graphe non exporté." />
      <PageExport>
      <Button
        disabled={busy || disabled}
        onClick={() => void exportTo()}
        data-portfolio="export-vsdx"
        title={disabled ? 'Aucune dépendance à exporter' : 'Diagramme Visio (.vsdx) des dépendances affichées, écrit par Project OS : une forme par élément, une flèche de l’élément attendu vers celui qui attend'}
      >
        Exporter le graphe (.vsdx)…
      </Button>
      </PageExport>
    </div>
  );
}
