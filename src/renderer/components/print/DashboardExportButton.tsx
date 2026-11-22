/**
 * « Exporter… » du tableau de bord (BAO-16, UC-15) : PDF ou Excel par `documents.exportDashboard`, selon **la disposition
 * choisie** (relance D-264). La boîte dit les encarts que le fichier reprend, calculés par la règle unique
 * `dashboardExportPlan` (disposition lue par `usePrefs`, la même que l'écran) ; le serveur la relit lui-même
 * (`ui.getPreferences`) : l'écran n'envoie aucune disposition. L'écran décide des lectures facultatives **par le droit du
 * compte** (`permissionFor`, aucun appel refusé, piège D-257) : seulement celles des encarts **affichés** (un encart masqué
 * n'est jamais demandé), chacune seulement si le compte la lit.
 */
import { useEffect, useState } from 'react';
import type { DashboardExportSection, ScreenExportFormat } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { dashboardExportPlan, type DashboardExportPlan } from '../../../core/documents/dashboard-print';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePrefs } from '../../shell/menu/usePreferences';
import { permissionFor } from '../permissions';
import { ScreenExportButton } from './ScreenExportDialog';

/** Méthode lue par chaque lecture facultative (droit vérifié avant de la demander). */
export const DASHBOARD_SECTION_METHODS: Record<DashboardExportSection, string> = {
  milestone: 'phases.overview',
  budget: 'finance.budget',
  risks: 'risks.register',
  proposals: 'proposals.list',
  activity: 'history.list',
  documents: 'documents.list',
  weather: 'report.latest',
  procurement: 'procurement.summary',
  budgetChart: 'finance.budget',
};

/** Lectures facultatives à demander : celles des encarts affichés (`plan.sections`) que le compte lit. */
export async function dashboardExportSections(plan: Pick<DashboardExportPlan, 'sections'>, projectId: string): Promise<DashboardExportSection[]> {
  const out: DashboardExportSection[] = [];
  for (const s of plan.sections) if ((await permissionFor(DASHBOARD_SECTION_METHODS[s], projectId)) === 'yes') out.push(s);
  return out;
}

/** Note du graphique du budget (étape E5), seul graphique du tableau de bord. */
export const DASHBOARD_CHART_NOTE = 'Le graphique du budget est dans le PDF, suivi de son tableau de valeurs ; dans le classeur Excel, ses valeurs sont un tableau.';

/**
 * Texte de la boîte : les encarts repris, dans l'ordre. « Non repris » n'apparaît que pour un encart de module inconnu,
 * ajouté plus tard sans lecture pour l'export (`omitted` non vide) ; tout encart connu est repris (D-265, m5). Le graphique
 * du budget n'est annoncé que si sa lecture fait partie des `sections` **envoyées** au serveur (`dashboardExportSections`,
 * même plan, mêmes droits : relance 3, m3) : un compte qui ne lit pas le budget ne le voit pas promis.
 */
export function dashboardExportText(plan: DashboardExportPlan, sections: readonly DashboardExportSection[]): { intro: string; notes: string[] } {
  return {
    intro: `Le tableau de bord du projet à la date du jour, tel que vous le voyez : ${plan.cards.map((c) => c.label).join(', ')}.`,
    notes: [
      'Les listes sont complètes (l’écran n’en montre que les premières), sauf les dernières modifications (8 au plus, comme l’écran).',
      'Un encart que votre compte ne lit pas le dit dans le fichier.',
      ...(plan.omitted.length > 0 ? [`Non repris dans le fichier : ${plan.omitted.map((o) => o.label).join(', ')}.`] : []),
      ...(sections.includes('budgetChart') ? [DASHBOARD_CHART_NOTE] : []),
    ],
  };
}

/**
 * Envoi de l'export (relance 4, m6) : les lectures facultatives sont **relues au clic**, juste avant l'envoi, avec les droits
 * du compte à cet instant ; les `sections` envoyées sont celles qu'on rend à la boîte (`onSections`), qui dit donc ce qui part
 * réellement. Un droit retiré après l'affichage ne fait partir ni la section ni un appel refusé (piège D-257).
 */
export async function sendDashboardExport(
  plan: Pick<DashboardExportPlan, 'sections'>,
  project: Pick<Project, 'id'>,
  args: { format: ScreenExportFormat; targetPath: string; overwrite: boolean },
  onSections: (sections: readonly DashboardExportSection[]) => void = () => undefined,
) {
  const sections = await dashboardExportSections(plan, project.id);
  onSections(sections);
  return call('documents.exportDashboard', { projectId: project.id, today: toIsoDate(new Date()), sections, ...args });
}

/** Sections que la boîte décrit : celles réellement envoyées au dernier clic, sinon la lecture anticipée. */
export function shownSections(sent: readonly DashboardExportSection[] | null, ahead: readonly DashboardExportSection[] | null | undefined): readonly DashboardExportSection[] {
  return sent ?? ahead ?? [];
}

export function DashboardExportButton({ project, definition, moduleData }: { project: Project; definition: MethodDefinition; moduleData: Readonly<Record<string, boolean>> }) {
  const prefs = usePrefs();
  const plan = dashboardExportPlan({ def: definition, moduleData, overlay: prefs?.dashboard(project.methodKey) ?? null, methodVersion: project.methodVersion });
  const sectionsKey = plan.sections.join(',');
  // Lecture anticipée, pour la phrase de la boîte seulement : relue quand l'encart, le projet, le compte ou les droits
  // changent (même filtre que le compte actif des panneaux : `access_*` et espace). L'envoi relit tout au clic.
  const ahead = useQuery(
    () => dashboardExportSections(plan, project.id),
    [sectionsKey, project.id],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const [sent, setSent] = useState<readonly DashboardExportSection[] | null>(null);
  useEffect(() => setSent(null), [ahead.data]);
  const text = dashboardExportText(plan, shownSections(sent, ahead.data));
  return (
    <ScreenExportButton
      method="documents.exportDashboard"
      projectId={project.id}
      testId="dashboard"
      title="Exporter le tableau de bord"
      intro={text.intro}
      notes={text.notes}
      fileStem={`Tableau de bord ${project.code ? `${project.code} ` : ''}${project.name}`}
      onExport={(format, target) => sendDashboardExport(plan, project, { format, targetPath: target.path, overwrite: target.replaceConfirmed }, setSent)}
    />
  );
}
