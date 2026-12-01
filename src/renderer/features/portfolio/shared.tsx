/** Éléments communs de l'interface du portefeuille : liens vers le projet source, table des dépendances. */
import type { ReactNode } from 'react';
import type { DependencyEdge, DependencyEnd } from '../../../core/contracts/api/portfolio';
import { isMaskedEnd } from '../../../core/access/masking';
import { REPLACEMENT_END_LABEL } from '../../../core/portfolio/dependencies';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { useNavigation } from '../../shell/navigation';

export const todayIso = (): string => toIsoDate(new Date());

/** Ouvre le projet source sur l'onglet indiqué (`cockpit`, `phases`, `history`, `tab:<clé>`…). */
export function useOpenProject(): (projectId: string, tab: string) => void {
  const nav = useNavigation();
  return (projectId, tab) => nav.navigate({ kind: 'project', projectId, tab });
}

/** Valeur cliquable qui remonte au projet source. */
export function SourceLink({ projectId, tab, label, title, children, testId }: { projectId: string; tab: string; label: string; title?: string | undefined; children: ReactNode; testId?: string }) {
  const open = useOpenProject();
  return (
    <button type="button" className="link-button portfolio-link" aria-label={label} title={title ?? label} data-portfolio-link={testId} onClick={() => open(projectId, tab)}>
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
  return <span className="portfolio-flag portfolio-flag-danger">⚠ Conflit{count > 1 ? `s (${count})` : ''}</span>;
}

function EndCell({ end, currentProjectId, onItem }: { end: DependencyEnd; currentProjectId: string | null; onItem?: ((id: string) => void) | undefined }) {
  const open = useOpenProject();
  // Extrémité masquée (projet que le compte ne lit pas, MC19-K-8, MC20-K-2) : le seul libellé neutre, sans bouton (il
  // mènerait au refus), sans projet, statut du projet, type, état, dates ni indicateur « supprimé ».
  if (isMaskedEnd(end)) {
    return (
      <div className="portfolio-end" data-masked-end="">
        <span className="muted">{end.title}</span>
      </div>
    );
  }
  // Extrémité de remplacement (lot L5-4, arbitrage REP-20261009-1030 §3) : la charge servie par le lien — référence,
  // titre, état, « supprimé » — affichée mais **non ouvrable** (l'objet n'est pas consultable ici : absent de la copie
  // détenue, ou, depuis l'étape 1b d'EQUIPE-DROITS, objet d'un autre projet que le compte ne lit pas — extrémité réduite,
  // même forme) ; jamais de nom ni de statut de projet cible, de type ni de dates. Visuellement distincte de l'extrémité masquée.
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
        aria-label={here ? `Ouvrir ${end.ref} ${end.title}` : `Ouvrir le projet ${end.projectName} sur ses dépendances (${end.ref} ${end.title})`}
      >
        <strong>{end.ref}</strong> {end.title}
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
  return (
    <div className="table-wrap">
      <table className="table portfolio-deps" data-portfolio={testId}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Élément aval</th>
            <th scope="col">dépend de (amont)</th>
            <th scope="col">Conflits</th>
            {actions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {edges.map((e) => (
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
