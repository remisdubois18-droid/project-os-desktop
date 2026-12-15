/**
 * Modèles de documents fournis face à une méthode (D-356) : pour chaque modèle que « Créer un livrable » propose (note de cadrage,
 * relevé de décisions, procès-verbal de mise en production, dossier d'exploitation), les rubriques que la méthode remplit d'elle-même et celles qui resteront
 * à rédiger à la main, ou à relier. Avertissement seulement : rien n'est bloqué ni écrit. Règle : `deliverableGaps` (noyau).
 */
import { useMemo } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { deliverableGaps, type DeliverableGap } from '../../../core/documents/deliverable-gaps';
import { plural } from '../../components/text';

export const DELIVERABLE_GAPS = {
  title: 'Modèles de documents fournis',
  lead: 'Ce que chaque document proposé par « Créer un livrable » trouve dans cette méthode. Une rubrique sans information correspondante reste « à rédiger » dans le document créé.',
  noDocumentType: 'Cette méthode n’a aucun type d’élément « document » : les modèles de documents fournis (note de cadrage, procès-verbaux, bilan…) ne pourront pas être créés dans ses projets.',
  complete: 'toutes ses rubriques sont remplies par la méthode.',
} as const;

/** Phrase du résumé : nombre de modèles dont une rubrique ne se remplit pas seule. */
export function gapsSummary(templates: readonly DeliverableGap[]): string {
  const incomplete = templates.filter((t) => t.toWrite.length + t.toLink.length > 0).length;
  if (incomplete === 0) return `${DELIVERABLE_GAPS.title} : tous remplis par la méthode`;
  return `${DELIVERABLE_GAPS.title} : ${plural(incomplete, 'modèle attend', 'modèles attendent')} une information que la méthode ne fournit pas`;
}

function TemplateLine({ t }: { t: DeliverableGap }) {
  const filled = t.total - t.toWrite.length - t.toLink.length;
  return (
    <li data-deliverable-gap={t.key}>
      <strong>{t.name}</strong> :{' '}
      {t.toWrite.length + t.toLink.length === 0 ? (
        DELIVERABLE_GAPS.complete
      ) : (
        <>
          {filled} rubrique{filled > 1 ? 's' : ''} sur {t.total} remplie{filled > 1 ? 's' : ''} par la méthode.
          {t.toWrite.length > 0 && <> À rédiger à la main : {t.toWrite.join(', ')}.</>}
          {t.toLink.length > 0 && <> À relier dans « Modèles de documents » avant de créer ce document (l’information existe mais ne se relie pas seule) : {t.toLink.join(', ')}.</>}
        </>
      )}
    </li>
  );
}

/** Panneau replié : le résumé porte l'avertissement, le détail s'ouvre d'un clic (consultation d'une version, contrôles d'un brouillon). */
export function DeliverableGaps({ def }: { def: MethodDefinition }) {
  const report = useMemo(() => {
    try {
      return deliverableGaps(def);
    } catch {
      return null; // définition inattendue : la simulation et la validation en parlent déjà, rien à ajouter ici
    }
  }, [def]);
  if (!report) return null;
  const body =
    report.documentType === false ? (
      <p className="studio-expr-warning" data-deliverable-gaps-none>
        {DELIVERABLE_GAPS.noDocumentType}
      </p>
    ) : (
      <>
        <p className="muted small">{DELIVERABLE_GAPS.lead}</p>
        <ul className="small" aria-label={DELIVERABLE_GAPS.title}>
          {report.templates.map((t) => (
            <TemplateLine key={t.key} t={t} />
          ))}
        </ul>
      </>
    );
  const summary = report.documentType === false ? `${DELIVERABLE_GAPS.title} : aucun type « document »` : gapsSummary(report.templates);
  return (
    <details className="studio-details" data-deliverable-gaps>
      <summary>{summary}</summary>
      {body}
    </details>
  );
}
