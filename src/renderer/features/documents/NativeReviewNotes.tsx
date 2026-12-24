/**
 * D-288, tranche Doc-I (S14-a, partie DOCX ; L2.3-k) — commentaires de relecture et révisions suivies d'un document Word, lus par
 * `documents.readNative`, montrés sans Word et en lecture seule : Project OS ne les accepte, ne les refuse ni ne les retire ; les
 * passages qui en portent restent verrouillés (motif dit dans le bloc). En-tête et pied de page lus, imprimés sur chaque page du PDF.
 * Aucune couleur seule : chaque révision est nommée (« Insertion », « Suppression »…).
 */
import { useState } from 'react';
import type { NativeComment, NativeDocument, NativeRevision, NativeRunningText } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, ErrorBanner, formatDateTime, Spinner } from '../../components/ui';
import { concernsDocuments } from './common';
// Relance 2 (R3) : règle unique de refus du PDF natif (celle du service).
import { nativePdfObstacle } from '../../../core/documents/print-html';

/** Nom de chaque sorte de révision (jamais une couleur seule). */
export const REVISION_LABEL: Record<NativeRevision['kind'], string> = {
  insertion: 'Insertion',
  deletion: 'Suppression',
  moveFrom: 'Déplacement (origine)',
  moveTo: 'Déplacement (destination)',
  format: 'Mise en forme modifiée',
};

const who = (author: string, date: string | null) => `${author.trim() ? `de ${author.trim()}` : 'd’un auteur inconnu'}${date && !Number.isNaN(Date.parse(date)) ? `, ${formatDateTime(date)}` : ''}`;
const where = (block: number | null) => (block === null ? '' : ` — bloc ${block + 1}, verrouillé`);

/** Texte d'un en-tête ou d'un pied : lignes séparées par « / », numéros de page nommés. */
export function runningLabel(r: NativeRunningText): string {
  // Relances 3 et 4 : rien d'imprimable, et une révision suivie (texte supprimé, marque de paragraphe, mise en forme, image…).
  if (r.lines.length === 0) return 'aucun texte imprimable : la partie porte une révision suivie sans texte lisible';
  return r.lines.map((line) => line.map((p) => (p.kind === 'text' ? p.text.replace(/\t/g, ' ') : p.kind === 'page' ? '[n° de page]' : '[nombre de pages]')).join('').trim()).join(' / ');
}

function CommentItem({ c }: { c: NativeComment }) {
  return (
    <li data-native-comment={c.id}>
      <strong>Commentaire {who(c.author, c.date)}</strong>
      {c.passage ? <> sur « {c.passage} »</> : <> (posé sur un point)</>}
      {where(c.block)} :<div style={{ whiteSpace: 'pre-wrap' }}>{c.text || '(sans texte)'}</div>
    </li>
  );
}

function RevisionItem({ r }: { r: NativeRevision }) {
  return (
    <li data-native-revision={r.kind}>
      <strong>{REVISION_LABEL[r.kind]}</strong> {who(r.author, r.date)} : {r.text ? <>« {r.text} »</> : <span className="muted">marque de paragraphe ou de ligne, sans texte</span>}
      {where(r.block)}
    </li>
  );
}

/**
 * Relance 1 (m2), relance 2 (R3) : refus à venir de l'export PDF de Project OS, dit d'avance, par la règle unique du noyau
 * (`nativePdfObstacle`, celle du service) ; `null` si l'export imprimera l'en-tête et le pied.
 */
export function pdfRefusal(doc: Pick<NativeDocument, 'header' | 'footer'> & Partial<Pick<NativeDocument, 'blocks'>>): string | null {
  const o = nativePdfObstacle(doc.blocks ?? [], !!(doc.header?.revised || doc.footer?.revised));
  return o ? `L’export PDF de Project OS est refusé : cette version ${o.why}. Utilisez l’export PDF par LibreOffice ou l’éditeur du poste.` : null;
}

/** Bouton de l'export PDF de Project OS, selon l'endroit : l'éditeur a le sien ; la page, celui du menu d'une version. */
const PDF_BUTTONS = {
  editor: '« Exporter », puis « PDF » dans cet éditeur, ou « PDF sans LibreOffice… » dans le menu d’une version',
  page: '« PDF sans LibreOffice… » dans le menu de la version',
} as const;

/** Liste des commentaires et révisions, puis en-tête et pied ; rien si le document n'en porte aucun. */
export function NativeReviewNotes({ doc, place = 'editor' }: { doc: Pick<NativeDocument, 'comments' | 'revisions' | 'reviewOmitted' | 'header' | 'footer'> & Partial<Pick<NativeDocument, 'blocks'>>; place?: 'editor' | 'page' }) {
  const comments = doc.comments ?? [];
  const revisions = doc.revisions ?? [];
  const omitted = doc.reviewOmitted;
  const review = comments.length > 0 || revisions.length > 0;
  if (!review && !doc.header && !doc.footer) return null;
  return (
    <section className="documents-block" data-testid="native-review" aria-label="Commentaires, révisions, en-tête et pied de page du fichier">
      {review && (
        <>
          <h4>Commentaires et révisions du fichier</h4>
          <p className="banner banner-info small" role="note" data-native-review-note="true">
            Lus dans Project OS, sans Word. Project OS ne les accepte, ne les refuse ni ne les retire : traitez-les dans l’éditeur du poste
            (« Ouvrir dans l’éditeur du poste »). Les passages qui en portent restent verrouillés et sont gardés tels quels.
          </p>
          {comments.length > 0 && (
            <section aria-label="Commentaires">
              <h5>{plural(comments.length, 'commentaire', 'commentaires')}</h5>
              <ul data-native-comments={comments.length}>
                {comments.map((c, i) => <CommentItem key={`${c.id}-${i}`} c={c} />)}
              </ul>
              {omitted && omitted.comments > 0 && <p className="muted small">Et {plural(omitted.comments, 'autre commentaire non listé', 'autres commentaires non listés')}.</p>}
            </section>
          )}
          {revisions.length > 0 && (
            <section aria-label="Révisions">
              <h5>{plural(revisions.length, 'révision non acceptée', 'révisions non acceptées')}</h5>
              <ul data-native-revisions={revisions.length}>
                {revisions.map((r, i) => <RevisionItem key={i} r={r} />)}
              </ul>
              {omitted && omitted.revisions > 0 && <p className="muted small">Et {plural(omitted.revisions, 'autre révision non listée', 'autres révisions non listées')}.</p>}
            </section>
          )}
        </>
      )}
      {(doc.header || doc.footer) && (
        <p className="muted small" data-native-running="true">
          {doc.header && <>En-tête : « {runningLabel(doc.header)} ». </>}
          {doc.footer && <>Pied de page : « {runningLabel(doc.footer)} ». </>}
          {pdfRefusal(doc) ?? (
            <>Imprimés sur chaque page par l’export PDF de Project OS ({PDF_BUTTONS[place]}).</>
          )}
        </p>
      )}
    </section>
  );
}

/**
 * Relance 1 (R5) — résultat de la lecture d'une version pour la page du document : refus dit (version non lisible en blocs), rien à
 * lire, ou la liste (`NativeReviewNotes`). Pur : la lecture est faite par `NativeReviewSection`.
 */
export function NativeReviewResult({ doc }: { doc: NativeDocument }) {
  if (!doc.editable) {
    return (
      <p className="banner banner-warning small" role="status" data-native-review-refusal="true">
        Commentaires et révisions non lus : {doc.refusal}
      </p>
    );
  }
  if (!doc.comments && !doc.revisions && !doc.header && !doc.footer) {
    return (
      <p className="muted" data-native-review-empty="true">
        Aucun commentaire ni aucune révision dans ce fichier, ni en-tête ou pied de page.
      </p>
    );
  }
  return <NativeReviewNotes doc={doc} place="page" />;
}

function NativeReviewLoaded({ documentId, versionId, projectId }: { documentId: string; versionId: string; projectId: string }) {
  const read = useQuery(() => call('documents.readNative', { documentId, versionId }), [documentId, versionId], concernsDocuments(projectId));
  if (read.error) return <ErrorBanner error={read.error} />;
  if (!read.data) return <Spinner />;
  return <NativeReviewResult doc={read.data} />;
}

/**
 * Relance 1 (R5) — section « Commentaires et révisions » de la page d'un document, pour la version montrée (`.docx` seulement, choisi
 * par l'appelant) : la version n'est lue (`documents.readNative`, même lecture que l'éditeur, aucune seconde lecture du XML) que
 * lorsque la personne ouvre la section.
 */
export function NativeReviewSection({ documentId, versionId, version, projectId }: { documentId: string; versionId: string; version: number; projectId: string }) {
  // Ouverte pour une version : passer à une autre version referme la section (rien n'est lu d'avance).
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === versionId;
  const titleId = `documents-review-${versionId}`;
  return (
    <section className="documents-block" aria-labelledby={titleId} data-testid="document-review" data-review-version={version}>
      <h3 id={titleId}>Commentaires et révisions (version {version})</h3>
      {open ? (
        <NativeReviewLoaded documentId={documentId} versionId={versionId} projectId={projectId} />
      ) : (
        <Button size="sm" onClick={() => setOpenFor(versionId)} data-testid="document-review-open">
          Lire les commentaires et révisions de la version {version}
        </Button>
      )}
    </section>
  );
}
