/**
 * « Exporter… » du tableau de bord (BAO-16, étape 1, UC-15) : PDF ou Excel par `documents.exportDashboard`. L'écran
 * décide des encarts facultatifs **par le droit du compte** (`permissionFor`, aucun appel refusé, piège D-257) : jalon de
 * l'étape si la méthode a des étapes, Budget si elle a un type budgétaire, Risques si elle a un type de risque (mêmes
 * conditions que les encarts de l'écran), chacun seulement si le compte le lit. Le serveur recalcule le reste.
 */
import type { DashboardExportSection } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { permissionFor } from '../permissions';
import { ScreenExportButton } from './ScreenExportDialog';

const OPTIONAL: { section: DashboardExportSection; method: string; applies: (def: MethodDefinition) => boolean }[] = [
  { section: 'milestone', method: 'phases.overview', applies: (def) => def.phases.length > 0 },
  { section: 'budget', method: 'finance.budget', applies: (def) => typesWithTrait(def, 'cost').length > 0 },
  { section: 'risks', method: 'risks.register', applies: (def) => typesWithTrait(def, 'risk').length > 0 },
];

/** Encarts facultatifs à demander : ceux que la méthode prévoit et que le compte lit. */
export async function dashboardExportSections(def: MethodDefinition, projectId: string): Promise<DashboardExportSection[]> {
  const out: DashboardExportSection[] = [];
  for (const o of OPTIONAL) if (o.applies(def) && (await permissionFor(o.method, projectId)) === 'yes') out.push(o.section);
  return out;
}

export function DashboardExportButton({ project, definition }: { project: Project; definition: MethodDefinition }) {
  return (
    <ScreenExportButton
      method="documents.exportDashboard"
      projectId={project.id}
      testId="dashboard"
      title="Exporter le tableau de bord"
      intro="Le tableau de bord du projet à la date du jour : avancement, prochaine action, prochaine réunion, prochain jalon, retards, blocages et décisions attendues, puis le budget et les risques si votre compte les lit."
      notes={['Les listes sont complètes (l’écran n’en montre que les premières).', 'Les listes de vues ajoutées au tableau de bord et votre disposition personnelle ne sont pas reprises.', 'Les graphiques ne sont pas dans le fichier : pour les imprimer, utilisez « Imprimer ».']}
      fileStem={`Tableau de bord ${project.code ? `${project.code} ` : ''}${project.name}`}
      onExport={async (format, target) =>
        call('documents.exportDashboard', {
          projectId: project.id,
          today: toIsoDate(new Date()),
          sections: await dashboardExportSections(definition, project.id),
          format,
          targetPath: target.path,
          overwrite: target.replaceConfirmed,
        })
      }
    />
  );
}
