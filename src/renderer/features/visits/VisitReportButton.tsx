/**
 * « Compte rendu… » d'une visite (D-792). Le texte est relu par la partie locale ; les photos sont réduites ici, sans leur position ni leur auteur,
 * avant d'entrer dans le fichier. Une photo laissée de côté est nommée dans le compte rendu.
 */
import { useState } from 'react';
import { VISIT_PHOTOS_MAX, VISIT_PHOTOS_MAX_CHARS } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import { reportPhotos, type VisitReport } from '../../../core/documents/visit-report';
import { isCoverImage } from '../../../core/domain/board-look';
import { toIsoDate } from '../../../core/domain/dates';
import { fileLinkId, fileLinkName } from '../../../core/domain/link-fields';
import { call } from '../../api/client';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { preparePicture } from '../../components/rich-editor/page/picture';
import { plural } from '../../components/text';
import { bytesFromBase64 } from '../../components/viewer/viewer-text';

/** Côté le plus long d'une photo du compte rendu : nette sur onze centimètres, et légère. */
const SIDES = [1000, 700];

async function readPhotos(links: readonly string[]): Promise<{ id: string; data: string }[]> {
  const out: { id: string; data: string }[] = [];
  let chars = 0;
  // Une à la fois : quarante photos de téléphone ouvertes ensemble rempliraient la mémoire.
  for (const link of links) {
    const id = fileLinkId(link);
    try {
      const image = await call('cardfile.image', { id });
      const bytes = bytesFromBase64(image.dataBase64);
      const ready = await preparePicture({ size: bytes.byteLength, arrayBuffer: () => Promise.resolve(bytes.slice().buffer) }, undefined, SIDES);
      if (!ready.ok || chars + ready.picture.data.length > VISIT_PHOTOS_MAX_CHARS) continue;
      chars += ready.picture.data.length;
      out.push({ id, data: ready.picture.data });
    } catch {
      // Photo absente de ce poste ou illisible : le compte rendu dit son nom.
    }
  }
  return out;
}

export function VisitReportButton({ project, report }: { project: Pick<Project, 'id' | 'code' | 'name'>; report: VisitReport }) {
  const [withPhotos, setWithPhotos] = useState(true);
  const { visit } = report;
  const photos = reportPhotos(report).filter((l) => isCoverImage(fileLinkName(l)));
  const kept = photos.slice(0, VISIT_PHOTOS_MAX);
  return (
    <ScreenExportButton
      size="sm"
      testId={`visit-${visit.ref}`}
      label="Compte rendu…"
      ariaLabel={`Compte rendu de ${visit.ref}`}
      title={`Compte rendu de ${visit.ref}`}
      intro="La visite, les réserves vues ce jour-là, puis celles qui restaient à lever."
      notes={photos.length > kept.length ? [`Le fichier montre les ${kept.length} premières photos et nomme les autres.`] : []}
      formatDetails={{ pdf: 'texte et photos, à envoyer ou à imprimer', xlsx: 'les réserves en tableau, sans photo' }}
      options={
        photos.length > 0 && (
          <label className="checkbox">
            <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} /> Avec les photos dans le PDF ({plural(kept.length, 'photo', 'photos')})
          </label>
        )
      }
      fileStem={`${project.code ?? project.name}-compte-rendu-${visit.ref}`}
      onExport={async (format, target) =>
        call('documents.exportRegister', {
          projectId: project.id,
          register: 'visits',
          visit: { id: visit.id, ...(format === 'pdf' && withPhotos ? { photos: await readPhotos(kept) } : {}) },
          today: toIsoDate(new Date()),
          format,
          targetPath: target.path,
          overwrite: target.replaceConfirmed,
        })
      }
    />
  );
}
