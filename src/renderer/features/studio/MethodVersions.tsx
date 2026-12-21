/**
 * Bloc « Versions (N) » de la page d'une version (SM-12, E12 ; audit du 21/12/2026, DSA-20) : replié, il range dans un
 * tableau les brouillons de la méthode, puis ses versions, la plus récente d'abord, avec une colonne « Action » alignée. Il
 * rend joignable le brouillon d'une méthode qui a déjà une version publiée (l'en-tête de la page le signale : « Brouillon
 * Y »), et les autres versions sans repasser par la galerie. La version affichée garde ses boutons d'en-tête : le tableau ne
 * les double pas.
 *
 * Une seule phrase d'ARB-R-08 par page : quand l'en-tête la porte (`headerNoteId`), le bloc n'en rend aucune et ses
 * « Restaurer » citent celle de l'en-tête ; sinon il en rend une, que tous ses « Restaurer » citent.
 */
import { GALLERY, type CardAction, type VersionRow } from '../../../core/studio/gallery';
import { Button } from '../../components/ui';

const OWN_NOTE_ID = 'versions-restore-note';

/** État d'une ligne sans le numéro : « Publiée », « Brouillon », « Archivée le … par … : … » (le libellé commence par « ‹version› · »). */
const stateOf = (row: VersionRow): string => {
  const prefix = `${row.version} · `;
  return row.label.startsWith(prefix) ? row.label.slice(prefix.length) : row.label;
};

export function MethodVersions({ rows, headerNoteId, onAction }: { rows: VersionRow[]; headerNoteId: string | null; onAction: (row: VersionRow, action: CardAction) => void }) {
  if (rows.length < 2) return null;
  const restores = rows.some((r) => r.actions.some((a) => a.kind === 'restore'));
  const noteId = headerNoteId ?? OWN_NOTE_ID;
  return (
    <details className="studio-gallery-versions studio-lecture-pli" data-gallery-versions>
      <summary>
        <h2>
          {GALLERY.versionsTitle} ({rows.length})
        </h2>
      </summary>
      {restores && headerNoteId === null && (
        <p className="muted small" id={OWN_NOTE_ID}>
          {GALLERY.restoreNote}
        </p>
      )}
      <div className="table-wrap">
        <table className="table studio-lecture-versions">
          <caption className="sr-only">Versions de la méthode</caption>
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">État</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.version} aria-current={row.shown ? 'true' : undefined}>
                <td className="studio-gallery-version-label">{row.version}</td>
                <td>
                  {stateOf(row)}
                  {row.shown && <span className="muted small"> ({GALLERY.shownVersion})</span>}
                </td>
                <td className="studio-lecture-action">
                  {row.actions.map((a) => (
                    <Button key={a.kind} size="sm" aria-label={a.name} aria-describedby={a.kind === 'restore' ? noteId : undefined} onClick={() => onAction(row, a)}>
                      {a.label}
                    </Button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
