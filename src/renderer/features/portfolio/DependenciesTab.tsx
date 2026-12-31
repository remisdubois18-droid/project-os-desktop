/**
 * Onglet de projet « Dépendances » (UC-21) : ce dont les éléments du projet dépendent et ce à quoi ils sont
 * nécessaires, y compris entre projets ; ajout (cible choisie parmi les objets des projets actifs) et retrait ;
 * conflits expliqués. Les dépendances sont des liens `depends_on` du noyau (`links.create` / `links.delete`).
 */
import { useState, type FormEvent } from 'react';
import type { DependencyEnd, DependencyOverview, DependencyTarget } from '../../../core/contracts/api/portfolio';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { ItemMenu } from '../projects/item-menu/ItemMenu';
import { ExportDependenciesAction } from './ExportDependenciesAction';
import { DependencyTable, endRef, endRefAlone, Rules, todayIso } from './shared';
import { plural } from '../../components/text';
import { UncountedNotice } from '../../components/UncountedNotice';
import { hasItemRight, projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import { isDefaultTiming, timingShort } from '../../../core/domain/link-timing';
import { DependencySlipDialog } from './DependencySlipDialog';

function AddDependency({ ctx }: { ctx: ProjectContext }) {
  const toast = useToast();
  const sources = ctx.items.filter((i) => !i.deletedAt && hasItemRight(ctx.project, ctx.method.definition, i.typeKey));
  const [fromId, setFromId] = useState('');
  const [query, setQuery] = useState('');
  const [toId, setToId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const targets = useQuery<DependencyTarget[]>(
    () => call('portfolio.targets', { projectId: ctx.project.id, ...(fromId ? { fromId } : {}), ...(query.trim() ? { query: query.trim() } : {}), limit: 100 }),
    [ctx.project.id, fromId, query],
  );
  const list = targets.data ?? [];
  const selected = list.some((t) => t.itemId === toId) ? toId : '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fromId || !selected) return;
    setBusy(true);
    setError(null);
    try {
      await call('links.create', { projectId: ctx.project.id, fromId, toId: selected, kind: 'depends_on' });
      const from = sources.find((s) => s.id === fromId);
      const to = list.find((t) => t.itemId === selected);
      toast.success(`Dépendance ajoutée : ${from?.ref ?? ''} dépend de ${to ? endRefAlone(to, ctx.project.id) : ''}`);
      setToId('');
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="portfolio-block portfolio-add" onSubmit={submit} aria-labelledby="portfolio-add-title">
      <h3 id="portfolio-add-title">Ajouter une dépendance</h3>
      <ErrorBanner error={error} title="Dépendance non ajoutée." />
      <div className="portfolio-add-grid">
        <div>
          <label htmlFor="portfolio-dep-from">Élément du projet qui attend</label>
          <select id="portfolio-dep-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            <option value="">— Choisir —</option>
            {sources.map((i) => (
              <option key={i.id} value={i.id}>
                {i.ref} — {i.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="portfolio-dep-search">Rechercher la cible (référence, titre, projet)</label>
          <input id="portfolio-dep-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div>
          <label htmlFor="portfolio-dep-to">Élément attendu</label>
          <select id="portfolio-dep-to" value={selected} onChange={(e) => setToId(e.target.value)}>
            <option value="">{list.length || !targets.data ? '— Choisir —' : 'Aucun élément trouvé'}</option>
            {list.map((t) => (
              <option key={t.itemId} value={t.itemId}>
                {t.projectId === ctx.project.id ? '' : `${t.projectName} — `}
                {endRef(t, ctx.project.id)} {t.title} ({t.typeLabel}
                {t.stateLabel ? `, ${t.stateLabel}` : ''})
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="muted small">Cibles : éléments non supprimés des projets actifs. Une dépendance circulaire est refusée.</p>
      <Button type="submit" variant="primary" disabled={busy || !fromId || !selected}>
        Ajouter la dépendance
      </Button>
    </form>
  );
}

/** La méthode déclare-t-elle des dates lisibles par les dépendances (rôles `start`, `due` ou `date`) ? */
const declaresDates = (ctx: ProjectContext): boolean =>
  ctx.method.definition.objectTypes.some((t) => !!(t.roles?.start || t.roles?.due || t.roles?.date));

export function DependenciesTab({ ctx }: { ctx: ProjectContext }) {
  const toast = useToast();
  const today = todayIso();
  const q = useQuery<DependencyOverview>(() => call('portfolio.dependencies', { today, projectId: ctx.project.id }), [ctx.project.id, today]);
  const [error, setError] = useState<ApiError | null>(null);
  // Mandat D-288, l4-4 : élément amont dont on simule le glissement (lecture seule).
  const [slip, setSlip] = useState<DependencyEnd | null>(null);
  const writable = projectWritable(ctx.project);
  const pid = ctx.project.id;
  // GANTT-LIENS (D-258, question 2) : type et décalage des liens du projet, lus sans trace ; un lien typé porte une mention (dates contrôlées dans le Gantt).
  const typed = useQuery(() => call('links.list', { projectId: ctx.project.id, kind: 'depends_on' }), [ctx.project.id]);

  const remove = async (linkId: string, label: string) => {
    setError(null);
    try {
      await call('links.delete', { id: linkId });
      toast.success(`Dépendance retirée : ${label}`);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  const outgoing = q.data.edges.filter((e) => e.downstream.projectId === pid);
  const incoming = q.data.edges.filter((e) => e.upstream.projectId === pid && e.downstream.projectId !== pid);
  const conflicts = outgoing.filter((e) => e.conflicts.length > 0).length;
  const links = new Map((typed.data ?? []).map((l) => [l.id, l]));
  const timed = outgoing.flatMap((e) => {
    const l = links.get(e.linkId);
    return l && !isDefaultTiming({ type: l.dependencyType, lag: l.lagDays }) ? [{ e, l }] : [];
  });

  return (
    <div className="portfolio portfolio-tab">
      <ErrorBanner error={error} title="Dépendance non retirée." />
      <UncountedNotice counts={q.data.unreadable} />
      <p className="portfolio-summary" data-portfolio="conflits-projet">
        {plural(outgoing.length, 'dépendance', 'dépendances')} de ce projet, dont <strong>{conflicts} en conflit</strong> ;{' '}
        {incoming.length === 0 ? 'aucun élément d’un autre projet ne dépend de ce projet.' : `${plural(incoming.length, 'élément d’un autre projet dépend', 'éléments d’autres projets dépendent')} de ce projet.`}
      </p>
      <ExportDependenciesAction today={today} projectId={pid} fileName={`Dépendances ${ctx.project.name}`} disabled={q.data.edges.length === 0} />
      {declaresDates(ctx) ? null : (
        <p className="muted small" data-portfolio="sans-dates">
          La méthode de ce projet ne déclare pas de dates (début, échéance) : seuls les conflits d’état (élément attendu
          supprimé ou annulé) sont détectés. Une nouvelle version de la méthode peut ajouter ces dates dans le Studio.
        </p>
      )}
      <section className="portfolio-block" aria-labelledby="portfolio-out-title">
        <h3 id="portfolio-out-title">Dépend de</h3>
        {outgoing.length === 0 ? (
          <p className="muted small">Aucun élément de ce projet ne dépend d’un autre élément.</p>
        ) : (
          <DependencyTable
            edges={outgoing}
            currentProjectId={pid}
            onItem={ctx.openItem}
            caption="Dépendances des éléments de ce projet"
            testId="depend-de"
            actions={
              writable
                ? (e) => (
                    <Button size="sm" variant="ghost" onClick={() => remove(e.linkId, `${e.downstream.ref} → ${endRefAlone(e.upstream, ctx.project.id)}`)} aria-label={`Retirer la dépendance ${e.downstream.ref} dépend de ${endRefAlone(e.upstream, ctx.project.id)}`}>
                      Retirer
                    </Button>
                  )
                : undefined
            }
          />
        )}
        {timed.length > 0 && (
          <ul className="muted small" data-portfolio="liens-types">
            {timed.map(({ e, l }) => (
              <li key={e.linkId}>
                {e.downstream.ref} dépend de {endRefAlone(e.upstream, ctx.project.id)} ({timingShort(l.dependencyType ?? 'fs', l.lagDays ?? 0)} : dates contrôlées dans le Gantt)
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="portfolio-block" aria-labelledby="portfolio-in-title">
        <h3 id="portfolio-in-title">Bloque (autres projets)</h3>
        {incoming.length === 0 ? (
          <p className="muted small">Aucun élément d’un autre projet ne dépend de ce projet.</p>
        ) : (
          <>
            <DependencyTable
              edges={incoming}
              currentProjectId={pid}
              onItem={ctx.openItem}
              caption="Éléments d’autres projets qui dépendent de ce projet"
              testId="necessaire-a"
              actions={(e) =>
                e.upstream.nature !== 'replacement' ? (
                  <Button size="sm" variant="ghost" data-portfolio="simuler-glissement" onClick={() => setSlip(e.upstream)} aria-label={`Simuler un glissement de ${e.upstream.ref} ${e.upstream.title}`}>
                    Simuler un glissement
                  </Button>
                ) : null
              }
            />
            <p className="muted small">Ces dépendances appartiennent au projet de l’élément qui attend : elles se retirent depuis ce projet.</p>
          </>
        )}
      </section>
      <ItemMenu owners={[{ project: ctx.project, def: ctx.method.definition, items: ctx.items }]} onOpen={(i) => ctx.openItem(i.id)} />
      {slip && <DependencySlipDialog projectId={pid} item={{ itemId: slip.itemId, ref: slip.ref, title: slip.title }} onClose={() => setSlip(null)} />}
      {writable ? <AddDependency ctx={ctx} /> : <p className="muted">{readOnlyNote(ctx.project) ?? 'Projet clôturé ou archivé : ses dépendances sont consultables mais plus modifiables.'}</p>}
      <Rules rules={q.data.rules} />
    </div>
  );
}
