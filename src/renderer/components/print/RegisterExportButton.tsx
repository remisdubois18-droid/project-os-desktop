/** « Exporter… » d'un registre du projet (D-572 à D-574) : risques, décisions, changements ou livrables, en PDF ou en Excel. */
import type { RegisterKey } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { ScreenExportButton } from './ScreenExportDialog';

const WORDS: Record<RegisterKey, { title: string; intro: string; stem: string }> = {
  risks: { title: 'Exporter les risques', intro: 'Tous les risques du projet, avec leur niveau et leur traitement.', stem: 'risques' },
  decisions: { title: 'Exporter les décisions', intro: 'Toutes les décisions du projet, avec leur raison et leur suite.', stem: 'decisions' },
  changes: { title: 'Exporter les changements', intro: 'Toutes les demandes du projet et leur effet sur le coût et le délai.', stem: 'changements' },
  deliverables: { title: 'Exporter les livrables', intro: 'Tous les livrables du projet, avec leur statut et leurs réserves.', stem: 'livrables' },
};

export function RegisterExportButton({ register, project }: { register: RegisterKey; project: Pick<Project, 'id' | 'code' | 'name'> }) {
  const w = WORDS[register];
  return (
    <ScreenExportButton
      testId={`register-${register}`}
      title={w.title}
      intro={w.intro}
      notes={['Les filtres de l’écran ne changent pas le fichier.']}
      fileStem={`${project.code ?? project.name}-${w.stem}`}
      onExport={(format, target) => call('documents.exportRegister', { projectId: project.id, register, today: toIsoDate(new Date()), format, targetPath: target.path, overwrite: target.replaceConfirmed })}
    />
  );
}
