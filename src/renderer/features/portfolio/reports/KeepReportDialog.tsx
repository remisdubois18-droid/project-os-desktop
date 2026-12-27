/** « Garder comme modèle… » depuis un rapport (D-715) : ses encarts et leur place, sans les filtres qui citent un projet, un programme ou un service. */
import type { ReportDefinition } from '../../../../core/contracts/api/portfolio-reports';
import { reportTemplateFrom } from '../../../../core/work-templates';
import { plural } from '../../../components/text';
import { KeepTemplateDialog } from '../../../components/work-templates/KeepTemplateDialog';

export function KeepReportDialog({ name, definition, onClose }: { name: string; definition: ReportDefinition; onClose: () => void }) {
  const { content, filtersLeft } = reportTemplateFrom(definition);
  const left = [
    ...(filtersLeft > 0 ? [`${plural(filtersLeft, 'filtre n’est pas repris : il cite', 'filtres ne sont pas repris : ils citent')} un projet, un programme ou un service.`] : []),
    'Relisez les titres des encarts : un nom écrit dedans y reste.',
  ];
  return <KeepTemplateDialog kind="report" name={name} content={content} left={left} onClose={onClose} />;
}
