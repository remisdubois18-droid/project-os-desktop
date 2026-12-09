/**
 * Diagnostic des pièces après une restauration (mandat D-288, tranche x-b1, EXT-B1) : sur l'écran « Espace restauré », ce
 * qui vient de la sauvegarde, ce qui est présent dans le « Dossier des documents » partagé de l'entreprise, et ce qui manque
 * ou diffère, sans ouvrir l'explorateur de fichiers. Informatif : il ne refuse rien. Jamais de chemin interne : projet,
 * document, version et état.
 */
import { useId } from 'react';
import type { RestoredDocumentsDiagnostic, SharedDocumentProblem, SharedDocumentState } from '../../../core/contracts/api/backup';
import { plural } from '../../components/text';
import './restore-diagnostic.css';

/** Libellé d'un état (EXT-B1). */
export const stateLabel = (state: SharedDocumentState): string =>
  state === 'missing' ? 'introuvable' : state === 'altered' ? 'autre contenu que la version enregistrée' : 'non vérifiée, lecture impossible';

/** Ligne lisible : « École des Tilleuls — PV de recette (PV-1), version 2 : introuvable ». */
export function problemLine(p: SharedDocumentProblem): string {
  const what = p.kind === 'template' ? `Modèle « ${p.title} »` : `${p.title}${p.reference ? ` (${p.reference})` : ''}`;
  const where = p.kind === 'template' ? '' : `${p.project ?? 'Projet inconnu'} — `;
  return `${where}${what}, version ${p.version} : ${stateLabel(p.state)}`;
}

/** Les trois lignes du diagnostic ; les deux dernières seulement quand la sauvegarde range des pièces dans le dossier partagé. */
export function diagnosticLines(d: RestoredDocumentsDiagnostic): string[] {
  const lines = [`${plural(d.restored, 'pièce restaurée', 'pièces restaurées')} depuis la sauvegarde`];
  if (d.present + d.problems > 0) {
    lines.push(`${plural(d.present, 'pièce présente', 'pièces présentes')} dans le dossier partagé`);
    lines.push(plural(d.problems, 'pièce manquante ou différente', 'pièces manquantes ou différentes'));
  }
  return lines;
}

/** Conduite pour des pièces non vérifiées (lecture impossible : elles sont peut-être intactes). */
export const UNVERIFIED_ADVICE = 'Rétablissez l’accès au dossier partagé : les pièces non vérifiées n’ont pas pu être lues.';
/** Conduite pour des pièces introuvables ou d'un autre contenu. */
export const MISSING_ADVICE =
  'Demandez au responsable du dossier partagé de restaurer ces pièces. Tant qu’une pièce manque, ouvrir sa version dans Project OS dira qu’elle est introuvable.';

/** Conduites à tenir : une par sorte de problème présente (non vérifiées ; introuvables ou d'un autre contenu ; ou les deux). */
export function diagnosticAdvice(d: RestoredDocumentsDiagnostic): string[] {
  const out: string[] = [];
  if (d.unverified > 0) out.push(UNVERIFIED_ADVICE);
  if (d.missing + d.altered > 0) out.push(MISSING_ADVICE);
  return out;
}

export function RestoreDiagnostic({ diagnostic }: { diagnostic: RestoredDocumentsDiagnostic }) {
  const titleId = useId();
  const more = diagnostic.total - diagnostic.list.length;
  return (
    <section className="restore-diagnostic" aria-labelledby={titleId} data-testid="restore-diagnostic">
      <h3 id={titleId} className="restore-diagnostic-title">
        Pièces des documents
      </h3>
      <ul className="restore-diagnostic-counts">
        {diagnosticLines(diagnostic).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {diagnostic.total > 0 && (
        <>
          <ul className="restore-diagnostic-list" aria-label="Pièces manquantes ou différentes" tabIndex={0}>
            {diagnostic.list.map((p, i) => (
              <li key={i}>{problemLine(p)}</li>
            ))}
          </ul>
          {more > 0 && <p className="muted">… et {plural(more, 'autre', 'autres')}</p>}
          {diagnosticAdvice(diagnostic).map((advice) => (
            <p key={advice} className="hint">
              {advice}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
