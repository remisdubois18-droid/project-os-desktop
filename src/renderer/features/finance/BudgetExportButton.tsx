/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — « Exporter… » de l'onglet Budget : PDF ou Excel par `finance.exportBudget`,
 * dans la boîte commune des exports d'écran (`ScreenExportButton`, BAO-16 ; montrée seulement si le compte a le droit
 * d'exporter). Case « Inclure les risques » montrée **seulement** si le compte peut exporter **et** lit le registre
 * (`permissionFor('risks.register')` rend `'yes'`) ; le droit est relu au clic, juste avant l'envoi : un droit retiré
 * entre-temps ne fait partir ni la demande des risques ni un appel refusé (piège D-257). Le serveur relit tout sous les
 * droits du compte : l'écran n'envoie que des choix.
 * Étape 4d (D-271, réponses 14 et 20) : l'historique des dépassements (`overrunHistory`) est demandé si l'aperçu du droit
 * `history.list`, relu au clic, est acquis (`'yes'`) ou selon l'élément (`'partial'` : le serveur lit ligne par ligne, une
 * ligne dont le compte ne lit pas l'historique reste à l'état présent) ; à `'no'`, il n'est pas demandé.
 */
import { useState } from 'react';
import type { ScreenExportFormat } from '../../../core/contracts/api/documents-exports';
import type { Permission } from '../../components/permissions';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { permissionFor } from '../../components/permissions';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';

/** Promesses écrites dans la boîte. */
export const BUDGET_EXPORT_NOTES = [
  'Une seule feuille ou un seul document, par blocs : chiffres, prévision, alertes, par année, par nature, par catégorie, par état, lignes et explications.',
  'Dans le classeur Excel, un montant est un nombre au format de la devise du budget : Excel peut l’additionner.',
  'Le fichier ne contient que les lignes et les risques que votre compte lit.',
  'Le tableau « Dépassements » liste les dépassements passés et présents des lignes dont votre compte lit l’historique, avec leurs causes et qui les a traités ; pour une autre ligne, l’état présent seulement.',
  'Le total du coût des ressources y figure seulement si votre compte lit les taux des personnes (jamais une personne ni un taux) : transmettez alors le fichier en connaissance de cause.',
];

/**
 * Détail du format Excel dans la boîte (m5 / D3, option `formatDetails` de BAO-16 relance 7) : le classeur du budget écrit des
 * cellules typées (CH-160), il ne doit pas dire « valeurs en texte » comme les autres écrans.
 */
export const BUDGET_EXPORT_FORMAT_DETAILS: Partial<Record<ScreenExportFormat, string>> = {
  xlsx: 'classeur d’une feuille, cellules typées : montants en nombres au format de la devise, dates en dates, libellés en texte',
};

export interface BudgetExportDeps {
  permissionFor: (method: string, projectId: string) => Promise<Permission>;
  call: typeof call;
}

/**
 * Envoi de l'export : la demande des risques n'est faite que si elle est cochée et que le compte lit le registre au clic ;
 * celle de l'historique des dépassements, que si l'aperçu du droit de lire l'historique n'est pas `'no'` au clic.
 */
export async function sendBudgetExport(
  projectId: string,
  args: { format: ScreenExportFormat; targetPath: string; overwrite: boolean; withRisks: boolean },
  deps: BudgetExportDeps = { permissionFor, call },
) {
  const risks = args.withRisks && (await deps.permissionFor('risks.register', projectId)) === 'yes';
  const overrunHistory = (await deps.permissionFor('history.list', projectId)) !== 'no';
  return deps.call('finance.exportBudget', { projectId, format: args.format, targetPath: args.targetPath, overwrite: args.overwrite, ...(risks ? { risks: true } : {}), ...(overrunHistory ? { overrunHistory: true } : {}) });
}

export function BudgetExportButton({ projectId, projectName, projectCode }: { projectId: string; projectName: string; projectCode: string | null }) {
  const [withRisks, setWithRisks] = useState(false);
  const risksShown = useQuery(
    async () => (await permissionFor('finance.exportBudget', projectId)) === 'yes' && (await permissionFor('risks.register', projectId)) === 'yes',
    [projectId],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  return (
    <>
      {risksShown.data === true && (
        <label className="checkbox">
          <input type="checkbox" checked={withRisks} onChange={(e) => setWithRisks(e.target.checked)} data-finance-export-risks="" />
          Inclure les risques
        </label>
      )}
      <ScreenExportButton
        method="finance.exportBudget"
        projectId={projectId}
        testId="budget"
        title="Exporter le budget"
        intro={`Le budget du projet à la date du jour${risksShown.data === true && withRisks ? ', avec le registre des risques' : ''}.`}
        notes={BUDGET_EXPORT_NOTES}
        formatDetails={BUDGET_EXPORT_FORMAT_DETAILS}
        fileStem={`Budget ${projectCode ? `${projectCode} ` : ''}${projectName}`}
        onExport={(format, target) => sendBudgetExport(projectId, { format, targetPath: target.path, overwrite: target.replaceConfirmed, withRisks: risksShown.data === true && withRisks })}
      />
    </>
  );
}
