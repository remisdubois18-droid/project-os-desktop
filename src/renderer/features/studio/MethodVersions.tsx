/**
 * Liste « Versions » de la page d'une version (SM-12, E12) : les brouillons de la méthode, puis ses versions, la plus récente
 * d'abord. Elle rend joignable le brouillon d'une méthode qui a déjà une version publiée, et les autres versions sans repasser
 * par le tableau. La version affichée garde ses boutons d'en-tête : la liste ne les double pas.
 *
 * Une seule phrase d'ARB-R-08 par page : quand l'en-tête la porte (`headerNoteId`), la liste n'en rend aucune et ses
 * « Restaurer » citent celle de l'en-tête ; sinon elle en rend une, que tous ses « Restaurer » citent. Une liste, jamais une
 * table ; aucun attribut lu par les essais existants de la page.
 */
import { GALLERY, type CardAction, type VersionRow } from '../../../core/studio/gallery';
import { Button } from '../../components/ui';

const OWN_NOTE_ID = 'versions-restore-note';

export function MethodVersions({ rows, headerNoteId, onAction }: { rows: VersionRow[]; headerNoteId: string | null; onAction: (row: VersionRow, action: CardAction) => void }) {
  if (rows.length < 2) return null;
  const restores = rows.some((r) => r.actions.some((a) => a.kind === 'restore'));
  const noteId = headerNoteId ?? OWN_NOTE_ID;
  return (
    <section className="studio-gallery-versions" data-gallery-versions>
      <h2>{GALLERY.versionsTitle}</h2>
      {restores && headerNoteId === null && (
        <p className="muted small" id={OWN_NOTE_ID}>
          {GALLERY.restoreNote}
        </p>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.version} aria-current={row.shown ? 'true' : undefined}>
            <span className="studio-gallery-version-label">{row.label}</span>
            {row.shown && <span className="muted small"> ({GALLERY.shownVersion})</span>}
            {row.actions.map((a) => (
              <Button key={a.kind} size="sm" aria-label={a.name} aria-describedby={a.kind === 'restore' ? noteId : undefined} onClick={() => onAction(row, a)}>
                {a.label}
              </Button>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
