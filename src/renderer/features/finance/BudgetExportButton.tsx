/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — « Exporter… » de l'onglet Budget : PDF ou Excel par `finance.exportBudget`,
 * dans la boîte commune des exports d'écran (`ScreenExportButton`, BAO-16). Case « Inclure les risques » : la demande des
 * risques part si elle est cochée. Le serveur relit tout : l'écran n'envoie que des choix.
 * Étape 4d (D-271, réponses 14 et 20) : l'historique des dépassements (`overrunHistory`) est toujours demandé.
 */
import { useState } from 'react';
import { PageExport } from '../../components/page-actions';
import type { ScreenExportFormat } from '../../../core/contracts/api/documents-exports';
import { call } from '../../api/client';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';

/** Promesses écrites dans la boîte. */
export const BUDGET_EXPORT_NOTES = [
  'Une seule feuille ou un seul document, par blocs : chiffres, prévision, alertes, par année, par nature, par catégorie, par statut, lignes et explications.',
  'Les virements entre lignes y sont, avec le prévu d’avant et d’après.',
  'Dans le classeur Excel, un montant est un nombre au format de la devise du budget : Excel peut l’additionner.',
  'Le fichier contient les lignes du budget, et le registre des risques si vous l’incluez.',
  'Le tableau « Payé au-delà du commandé » liste les dépassements passés et présents des lignes, avec leurs causes et qui les a traités.',
  'Le total du coût des ressources y figure si des taux sont saisis, sans nommer une personne ni un taux. Transmettez alors le fichier en connaissance de cause.',
];

/**
 * Détail du format Excel dans la boîte (m5 / D3, option `formatDetails` de BAO-16 relance 7) : le classeur du budget écrit des
 * cellules typées (CH-160), il ne doit pas dire « valeurs en texte » comme les autres écrans.
 */
export const BUDGET_EXPORT_FORMAT_DETAILS: Partial<Record<ScreenExportFormat, string>> = {
  xlsx: 'classeur d’une feuille, cellules typées : montants en nombres au format de la devise, dates en dates, libellés en texte',
};

export interface BudgetExportDeps {
  call: typeof call;
}

/** Envoi de l'export : la demande des risques n'est faite que si elle est cochée ; l'historique des dépassements est toujours demandé. */
export async function sendBudgetExport(
  projectId: string,
  args: { format: ScreenExportFormat; targetPath: string; overwrite: boolean; withRisks: boolean },
  deps: BudgetExportDeps = { call },
) {
  return deps.call('finance.exportBudget', { projectId, format: args.format, targetPath: args.targetPath, overwrite: args.overwrite, ...(args.withRisks ? { risks: true } : {}), overrunHistory: true });
}

export function BudgetExportButton({ projectId, projectName, projectCode }: { projectId: string; projectName: string; projectCode: string | null }) {
  const [withRisks, setWithRisks] = useState(false);
  return (
    <PageExport>
      <ScreenExportButton
        testId="budget"
        title="Exporter le budget"
        intro={`Le budget du projet à la date du jour${withRisks ? ', avec le registre des risques' : ''}.`}
        notes={BUDGET_EXPORT_NOTES}
        formatDetails={BUDGET_EXPORT_FORMAT_DETAILS}
        options={
          <label className="checkbox">
            <input type="checkbox" checked={withRisks} onChange={(e) => setWithRisks(e.target.checked)} data-finance-export-risks="" />
            Inclure les risques
          </label>
        }
        fileStem={`Budget ${projectCode ? `${projectCode} ` : ''}${projectName}`}
        onExport={(format, target) => sendBudgetExport(projectId, { format, targetPath: target.path, overwrite: target.replaceConfirmed, withRisks: withRisks })}
      />
    </PageExport>
  );
}
