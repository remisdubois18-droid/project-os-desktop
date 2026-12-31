/** Éléments communs de l'interface du portefeuille : liens vers le projet source, table des dépendances. */
import type { ReactNode } from 'react';
import { codedRef, lineRef } from '../../../core/domain/qualified-ref';
import type { DependencyEdge, DependencyEnd } from '../../../core/contracts/api/portfolio';
import { REPLACEMENT_END_LABEL } from '../../../core/portfolio/dependencies';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { useNavigation } from '../../shell/navigation';
import { Sign } from '../../components/icons';
import { MoreButton, useSlices } from '../../components/slices';

export const todayIso = (): string => toIsoDate(new Date());

/** Ouvre le projet source sur l'onglet indiqué (`cockpit`, `phases`, `history`, `tab:<clé>`…). */
export function useOpenProject(): (projectId: string, tab: string, anchor?: string) => void {
  const nav = useNavigation();
  return (projectId, tab, anchor) => nav.navigate({ kind: 'project', projectId, tab, ...(anchor ? { anchor } : {}) });
}

/** Nom d'un projet dans une vue du portefeuille : le code en gris, puis le nom. Le tiret, caché à l'œil, reste lu : « INTRA — Refonte… ». */
export function ProjectName({ code, name }: { code: string | null; name: string }) {
  return (
    <>
      {code && (
        <>
          <span className="portfolio-name-code">{code}</span>
          <span className="sr-only"> — </span>
        </>
      )}
      {name}
    </>
  );
}

/** Valeur cliquable qui remonte au projet source. */
export function SourceLink({ projectId, tab, anchor, label, title, children, testId }: { projectId: string; tab: string; /** Endroit à montrer dans la rubrique. */ anchor?: string; label: string; title?: string | undefined; children: ReactNode; testId?: string }) {
  const open = useOpenProject();
  return (
    <button type="button" className="link-button portfolio-link" aria-label={label} title={title ?? label} data-portfolio-link={testId} onClick={() => open(projectId, tab, anchor)}>
      {children}
    </button>
  );
}

/** Indicateur sans objet pour la méthode du projet : un seul mot, « Sans objet » (guide du ton ; MC72-R-5). */
export function NotApplicable({ reason }: { reason: string }) {
  const detail = reason.replace(/^\s*(Sans objet|Non applicable)\s*:\s*/i, '');
  return (
    <span className="portfolio-na" title={detail}>
      Sans objet<span className="sr-only"> : {detail}</span>
    </span>
  );
}

export function ConflictFlag({ count }: { count: number }) {
  if (count === 0) return null;
  return <span className="portfolio-flag portfolio-flag-warning"><Sign kind="warning" /> Conflit{count > 1 ? `s (${count})` : ''}</span>;
}

/** Référence d'une extrémité vue depuis un projet : courte dans ce projet, précédée du code du sien sinon (RCD-19). */
export function endRef(end: Pick<DependencyEnd, 'ref' | 'projectId' | 'projectCode'>, currentProjectId: string | null): string {
  return end.projectId === currentProjectId ? end.ref : codedRef(end, end.ref);
}

/** Même référence, seule dans une phrase (aucun nom de projet à côté) : le nom du projet remplace un code absent. */
export function endRefAlone(end: Pick<DependencyEnd, 'ref' | 'projectId' | 'projectName' | 'projectCode'>, currentProjectId: string | null): string {
  return end.projectId === currentProjectId ? end.ref : lineRef(end, end.ref);
}

function EndCell({ end, currentProjectId, onItem }: { end: DependencyEnd; currentProjectId: string | null; onItem?: ((id: string) => void) | undefined }) {
  const open = useOpenProject();
  // Extrémité de remplacement : l'objet lié n'est pas dans cet espace (projet reçu par fichier, lien vers un autre projet) —
  // référence, titre, état, « supprimé » affichés, **non ouvrable** ; jamais de nom ni de statut de projet, de type ni de dates.
  if (end.nature === 'replacement') {
    return (
      <div className="portfolio-end" data-replacement-end="">
        <span>
          <strong>{end.ref}</strong> {end.title}
        </span>
        {end.deleted && <span className="portfolio-flag portfolio-flag-danger">supprimé</span>}
        <div className="muted small">
          {end.stateLabel ? `${end.stateLabel} · ` : ''}
          {REPLACEMENT_END_LABEL}
        </div>
      </div>
    );
  }
  const here = end.projectId === currentProjectId;
  const dates = [end.start ? `début ${formatDateFr(end.start)}` : null, end.due ? `échéance ${formatDateFr(end.due)}` : null].filter(Boolean).join(', ');
  return (
    <div className="portfolio-end">
      <button
        type="button"
        className="link-button"
        onClick={() => (here && onItem ? onItem(end.itemId) : open(end.projectId, 'tab:dependencies'))}
      >
        {/* Nom lu = texte visible d'abord (WCAG 2.5.3, D-380), puis ce que fait le bouton. */}
        <strong>{endRef(end, currentProjectId)}</strong> {end.title}
        <span className="sr-only">{here ? ' : ouvrir la fiche' : ` : ouvrir le projet ${end.projectName} sur ses dépendances`}</span>
      </button>
      {end.deleted && <span className="portfolio-flag portfolio-flag-danger">supprimé</span>}
      <div className="muted small">
        {!here && <span className="portfolio-project-name">Projet {end.projectName}{end.projectStatus !== 'active' ? ` (${end.projectStatus === 'closed' ? 'clôturé' : 'archivé'})` : ''} · </span>}
        {end.typeLabel}
        {end.stateLabel ? ` · ${end.stateLabel}` : ''}
        {dates ? ` · ${dates}` : ''}
      </div>
    </div>
  );
}

/** Table des dépendances : aval « dépend de » amont, avec les conflits expliqués. */
export function DependencyTable({
  edges,
  currentProjectId,
  onItem,
  actions,
  caption,
  testId,
}: {
  edges: DependencyEdge[];
  currentProjectId: string | null;
  onItem?: (id: string) => void;
  actions?: (edge: DependencyEdge) => ReactNode;
  caption: string;
  testId: string;
}) {
  // Des milliers de dépendances bloquaient l'écran : elles s'affichent par tranches, comme les autres longues listes.
  const slices = useSlices();
  const shown = edges.slice(0, slices.limitOf(testId));
  return (
    <div className="table-wrap">
      <table className="table portfolio-deps" data-portfolio={testId}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Élément qui attend</th>
            <th scope="col">Élément attendu</th>
            <th scope="col">Conflits</th>
            {actions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((e) => (
            <tr key={e.linkId} data-link={e.linkId} data-dependency={`${e.downstream.ref}->${e.upstream.ref}`} className={e.conflicts.length ? 'portfolio-conflict-row' : ''}>
              <td>
                <EndCell end={e.downstream} currentProjectId={currentProjectId} onItem={onItem} />
              </td>
              <td>
                <EndCell end={e.upstream} currentProjectId={currentProjectId} onItem={onItem} />
                {e.crossProject && <span className="portfolio-flag">entre projets</span>}
              </td>
              <td>
                {e.conflicts.length === 0 ? (
                  <span className="muted">Aucun</span>
                ) : (
                  <>
                    <ConflictFlag count={e.conflicts.length} />
                    <ul className="portfolio-conflicts">
                      {e.conflicts.map((c) => (
                        <li key={c.kind}>{c.message}</li>
                      ))}
                    </ul>
                  </>
                )}
              </td>
              {actions && <td>{actions(e)}</td>}
            </tr>
          ))}
          {edges.length > shown.length && (
            <tr>
              <td colSpan={actions ? 4 : 3}>
                <MoreButton what="dépendances" rest={edges.length - shown.length} onMore={() => slices.more(testId)} />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Rules({ rules, title = 'Règles de calcul' }: { rules: string[]; title?: string }) {
  return (
    <details className="portfolio-rules">
      <summary>{title}</summary>
      <ul>
        {rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </details>
  );
}
