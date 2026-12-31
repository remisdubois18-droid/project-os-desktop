/** Photos qui viennent d'être ajoutées à une visite (D-1078) : un titre sous une photo en fait une réserve ; sans titre, elle reste une photo de la visite. */
import { useState } from 'react';
import { fileLinkId, fileLinkName } from '../../../core/domain/link-fields';
import type { VisitLine } from '../../../core/visits';
import { photoPlaceRemoved } from '../../../core/documents/photo-place';
import { call } from '../../api/client';
import { CoverImage } from '../../components/CoverImage';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { reservesFromPhotos, type PhotoReserves } from './visit-photos';

export function PhotosDialog({ visit, links, failed, unshown, placesRemoved, reserves, onClose }: { visit: VisitLine; links: readonly string[]; failed: readonly string[]; unshown: string | null; placesRemoved: number; /** `null` : la méthode ne garde pas de photo sur une réserve, ou elle ne se crée pas ici. */ reserves: PhotoReserves | null; onClose: (saved: boolean) => void }) {
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [left, setLeft] = useState(links);
  const { run, error, busy } = useRunner({ once: true });
  const named = left.flatMap((link) => (titles[link]?.trim() ? [{ link, title: titles[link]!.trim() }] : []));
  const create = async () => {
    const done = await run(async () => {
      await reservesFromPhotos(call, reserves!, named, (link) => setLeft((now) => now.filter((l) => l !== link)));
      return true;
    }, `${plural(named.length, 'réserve créée', 'réserves créées')} avec sa photo.`);
    if (done) onClose(true);
  };
  return (
    <Modal
      wide
      unsaved={named.length > 0}
      title={`Photos de ${visit.ref}`}
      onClose={() => onClose(true)}
      footer={
        named.length > 0 ? (
          <>
            <Button disabled={busy} onClick={() => onClose(true)}>
              Garder comme photos de la visite
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void create()}>
              Créer {plural(named.length, 'réserve', 'réserves')}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => onClose(true)}>
            Terminer
          </Button>
        )
      }
    >
      <ErrorBanner error={error} title="Toutes les réserves n’ont pas pu être créées." />
      {failed.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>{plural(failed.length, 'photo n’a pas été ajoutée', 'photos n’ont pas été ajoutées')}.</strong>
          <ul>
            {failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {unshown && (
        <div className="banner banner-warning" role="alert">
          <strong>Les photos sont jointes à {visit.ref}, mais sa fiche ne les montre pas encore.</strong> {unshown} Ne les ajoutez pas une seconde fois : elles sont dans les pièces jointes de la visite.
        </div>
      )}
      {links.length > 0 && !unshown && (
        <p role="status">
          {plural(links.length, 'photo est ajoutée', 'photos sont ajoutées')} à la visite.{reserves && ' Donnez un titre à celles qui montrent un défaut : chacune devient une réserve.'}{photoPlaceRemoved(placesRemoved)}
        </p>
      )}
      <ul className="visits-lot">
        {left.map((link) => (
          <li key={link}>
            <CoverImage fileId={fileLinkId(link)} alt={fileLinkName(link)} />
            {reserves ? (
              <FormField label={`Réserve pour ${fileLinkName(link)}`} htmlFor={`visits-lot-${fileLinkId(link)}`}>
                <input id={`visits-lot-${fileLinkId(link)}`} type="text" maxLength={500} disabled={busy} value={titles[link] ?? ''} onChange={(e) => setTitles({ ...titles, [link]: e.target.value })} />
              </FormField>
            ) : (
              <span className="small">{fileLinkName(link)}</span>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
