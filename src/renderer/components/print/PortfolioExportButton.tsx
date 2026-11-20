/**
 * « Exporter… » des indicateurs du portefeuille (BAO-16, étape 2, UC-21) : PDF ou Excel par `documents.exportPortfolio`.
 * L'écran envoie seulement la date, le choix « projets clôturés » et les identifiants des **projets affichés** (même
 * recherche et mêmes filtres que la synthèse) ; le serveur relit le portefeuille sous les droits du compte.
 */
import { call } from '../../api/client';
import { ScreenExportButton } from './ScreenExportDialog';

export function PortfolioExportButton({ today, includeClosed, projectIds }: { today: string; includeClosed: boolean; projectIds: readonly string[] | null }) {
  if (!projectIds || projectIds.length === 0) return null;
  return (
    <ScreenExportButton
      method="documents.exportPortfolio"
      testId="portfolio"
      title="Exporter les indicateurs du portefeuille"
      intro={`Les indicateurs des ${projectIds.length > 1 ? `${projectIds.length} projets affichés` : 'projet affiché'} (recherche et filtres appliqués), puis les synthèses du portefeuille, qui portent sur tous les projets retenus par le filtre.`}
      notes={['Un indicateur sans objet pour la méthode d’un projet est écrit « Sans objet », jamais 0.', 'Chaque montant garde la devise de son projet : des devises différentes ne sont jamais additionnées.', 'Le graphique d’avancement n’est pas dans le fichier : pour l’imprimer, utilisez « Imprimer ».']}
      fileStem={`Portefeuille ${today}`}
      onExport={(format, target) => call('documents.exportPortfolio', { today, includeClosed, projectIds: [...projectIds], format, targetPath: target.path, overwrite: target.replaceConfirmed })}
    />
  );
}
