/**
 * Action « Exporter en XML de projet… » d'une version de planning importée comme pièce (`.mpx`, XML de projet en `.xml` ;
 * mission 4 de L, FMT-6) : fichier MSPDI écrit par Project OS à l'emplacement choisi (fenêtre commune R-41 : un fichier
 * existant n'est remplacé que si la personne l'a confirmé), jamais une nouvelle version ; un
 * fichier qui n'est pas un planning ou un planning coupé à la lecture : refus du module affiché tel quel.
 */
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import type { useRunner } from './common';

/** Versions pour lesquelles l'action est proposée (un `.xml` qui n'est pas un XML de projet est refusé par le module). */
export function isPlanningFile(fileName: string): boolean {
  return /\.(mpx|xml)$/i.test(fileName);
}

export function ExportProjectXmlAction({ documentId, versionId, version, title, runner }: { documentId: string; versionId: string; version: number; title: string; runner: ReturnType<typeof useRunner> }) {
  const { run, busy } = runner;
  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter en XML de projet la version ${version}`, defaultPath: `${portableFileName(title, 'Planning', 120)} v${version}.xml`, filters: [{ name: 'XML de projet (.xml)', extensions: ['xml'] }] }),
    );
    if (!target) return;
    await run(
      () => call('documents.exportProjectXml', { documentId, versionId, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Version ${r.version} exportée en XML de projet (${plural(r.tasks, 'tâche', 'tâches')}, ${plural(r.resources, 'ressource', 'ressources')}${r.replaced ? ', fichier existant remplacé' : ''}) — ${r.path}`,
    );
  };
  return (
    <Button size="sm" disabled={busy} onClick={() => void exportTo()} data-export-project-xml={version} title="Fichier XML de projet (MSPDI) écrit par Project OS, lisible par les outils de planification ; ce n’est pas une nouvelle version">
      Exporter en XML de projet…
    </Button>
  );
}

/**
 * Action « Exporter le planning en PDF… » d'une version de planning (décision Q-23 ; libellé distinct de « Exporter en
 * PDF… », la conversion du fichier par le convertisseur facultatif) : document imprimé par Project OS (impression
 * intégrée, aucun convertisseur), à l'emplacement choisi (fenêtre commune R-41) ; jamais une nouvelle version.
 */
export function ExportPlanningPdfAction({ documentId, versionId, version, title, runner }: { documentId: string; versionId: string; version: number; title: string; runner: ReturnType<typeof useRunner> }) {
  const { run, busy } = runner;
  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter en PDF le planning de la version ${version}`, defaultPath: `${portableFileName(title, 'Planning', 120)} v${version}.pdf`, filters: [{ name: 'Document PDF (.pdf)', extensions: ['pdf'] }] }),
    );
    if (!target) return;
    await run(
      () => call('documents.exportPlanningPdf', { documentId, versionId, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Planning de la version ${r.version} exporté en PDF (${plural(r.tasks, 'tâche', 'tâches')}, ${plural(r.resources, 'ressource', 'ressources')}${r.replaced ? ', fichier existant remplacé' : ''}) — ${r.path}`,
    );
  };
  return (
    <Button size="sm" disabled={busy} onClick={() => void exportTo()} data-export-planning-pdf={version} title="Tâches et ressources du planning, imprimées en PDF par Project OS ; ce n’est pas une nouvelle version">
      Exporter le planning en PDF…
    </Button>
  );
}
