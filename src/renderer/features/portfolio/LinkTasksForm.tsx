/**
 * « Lier deux tâches » (C1 de l'audit du 18/12/2026, PIL-09) : le seul formulaire du produit qui ajoute une dépendance au clavier, dans la rubrique
 * « Dépendances » (UC-21) ; le Gantt y renvoie par son lien « Lier deux tâches » (`opening.anchor`). Deux champs en mots simples : « Cette tâche »
 * et « attend la fin de » ; la façon d'attendre (les quatre types) et les jours d'écart sont sous « Options avancées », fermées par défaut.
 * Une cible d'un autre projet n'admet que « attend la fin de », sans écart (règle du service `links.create`) : les options le disent.
 * Écrit par `links.create` (`depends_on`) ; type et écart envoyés seulement s'ils diffèrent du défaut. Les dates ne bougent pas : un lien qui
 * contredit les dates apparaît en conflit ici et en retard dans le Gantt (« Recalculer le planning… »).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { DependencyTarget } from '../../../core/contracts/api/portfolio';
import { DEPENDENCY_TYPES, isValidLag, type DependencyType } from '../../../core/domain/link-timing';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { LINK_FORM_ANCHOR } from '../projects/gantt/gantt-messages';

/** Façon d'attendre, dite en mots simples (le second champ prend le même verbe). */
export const WAIT_LABELS: Readonly<Record<DependencyType, string>> = {
  fs: 'attend la fin de',
  ss: 'attend le début de',
  ff: 'finit après la fin de',
  sf: 'finit après le début de',
};
export const LINK_TASKS_TITLE = 'Lier deux tâches';
export const THIS_TASK = 'Cette tâche';
export const ADVANCED = 'Options avancées';
export const WAIT_HOW = 'Façon d’attendre';
export const GAP_LABEL = 'Jours d’écart';
export const GAP_HINT = 'Positif : jours de travail d’attente ; négatif : les deux tâches se chevauchent ; de −365 à 365.';
export const GAP_INVALID = 'Jours d’écart : un nombre entier, de −365 à 365.';
export const OTHER_PROJECT_ONLY = 'Vers une tâche d’un autre projet, seul « attend la fin de », sans écart, est possible.';
export const LINK_SUBMIT = 'Lier les deux tâches';

/** Texte des jours d'écart → nombre (vide : 0), ou `null` s'il n'est pas un entier de −365 à 365. */
export function parseGap(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '').replace(/^−/, '-');
  if (t === '') return 0;
  if (!/^[+-]?\d+$/.test(t)) return null;
  const n = Number(t);
  return isValidLag(n) ? n : null;
}

/** Phrase de la notification : « A-3 attend la fin de A-1 », complétée par l'écart s'il y en a un. */
export function linkedSentence(from: string, to: string, type: DependencyType, gap: number): string {
  const tail = gap === 0 ? '' : gap > 0 ? `, ${gap} ${gap > 1 ? 'jours' : 'jour'} d’attente` : `, ${-gap} ${gap < -1 ? 'jours' : 'jour'} de chevauchement`;
  return `Tâches liées : ${from} ${WAIT_LABELS[type]} ${to}${tail}.`;
}

export function LinkTasksForm({ ctx }: { ctx: ProjectContext }) {
  const toast = useToast();
  const sources = ctx.items.filter((i) => !i.deletedAt);
  const [fromId, setFromId] = useState('');
  const [query, setQuery] = useState('');
  const [toId, setToId] = useState('');
  const [type, setType] = useState<DependencyType>('fs');
  const [gapText, setGapText] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [gapError, setGapError] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const first = useRef<HTMLSelectElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const targets = useQuery<DependencyTarget[]>(
    () => call('portfolio.targets', { projectId: ctx.project.id, ...(fromId ? { fromId } : {}), ...(query.trim() ? { query: query.trim() } : {}), limit: 100 }),
    [ctx.project.id, fromId, query],
  );
  const list = targets.data ?? [];
  const selected = list.some((t) => t.itemId === toId) ? toId : '';
  const target = list.find((t) => t.itemId === selected);
  const otherProject = target !== undefined && target.projectId !== ctx.project.id;
  const wanted = ctx.opening?.anchor === LINK_FORM_ANCHOR;

  // Arrivée depuis « Lier deux tâches » du Gantt : le formulaire est montré et le premier champ reçoit le focus.
  useEffect(() => {
    if (!wanted) return;
    form.current?.scrollIntoView?.({ block: 'center' });
    first.current?.focus();
  }, [wanted]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fromId || !selected) return;
    // L'écart ne compte que vers une tâche du même projet ; faux, il est dit hors du bloc replié (alerte) et le bloc s'ouvre.
    const gap = otherProject ? 0 : parseGap(gapText);
    if (gap === null) {
      setGapError(GAP_INVALID);
      setAdvancedOpen(true);
      return;
    }
    setGapError(null);
    const timed = !otherProject && (type !== 'fs' || gap !== 0);
    setBusy(true);
    setError(null);
    try {
      await call('links.create', { projectId: ctx.project.id, fromId, toId: selected, kind: 'depends_on', ...(timed ? { dependencyType: type, lagDays: gap } : {}) });
      const from = sources.find((s) => s.id === fromId);
      toast.success(linkedSentence(from?.ref ?? '', target?.ref ?? '', timed ? type : 'fs', timed ? gap : 0));
      setToId('');
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} className="portfolio-block portfolio-add" onSubmit={submit} aria-labelledby="portfolio-add-title" data-testid="link-tasks-form">
      <h3 id="portfolio-add-title">{LINK_TASKS_TITLE}</h3>
      <ErrorBanner error={error} title="Tâches non liées." />
      <div className="portfolio-add-grid">
        <div>
          <label htmlFor="portfolio-dep-from">{THIS_TASK}</label>
          <select id="portfolio-dep-from" ref={first} value={fromId} onChange={(e) => setFromId(e.target.value)}>
            <option value="">— Choisir —</option>
            {sources.map((i) => (
              <option key={i.id} value={i.id}>
                {i.ref} — {i.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="portfolio-dep-to">{otherProject ? WAIT_LABELS.fs : WAIT_LABELS[type]}</label>
          <select id="portfolio-dep-to" value={selected} onChange={(e) => setToId(e.target.value)}>
            <option value="">{list.length ? '— Choisir —' : 'Aucune tâche trouvée'}</option>
            {list.map((t) => (
              <option key={t.itemId} value={t.itemId}>
                {t.projectId === ctx.project.id ? '' : `${t.projectName} — `}
                {t.ref} {t.title} ({t.typeLabel}
                {t.stateLabel ? `, ${t.stateLabel}` : ''})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="portfolio-dep-search">Chercher une tâche (référence, titre, projet)</label>
          <input id="portfolio-dep-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <details className="link-tasks-advanced" data-testid="link-tasks-advanced" open={advancedOpen} onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}>
        <summary>{ADVANCED}</summary>
        {otherProject ? (
          <p className="muted small">{OTHER_PROJECT_ONLY}</p>
        ) : (
          <div className="portfolio-add-grid">
            <div>
              <label htmlFor="portfolio-dep-type">{WAIT_HOW}</label>
              <select id="portfolio-dep-type" value={type} onChange={(e) => setType(e.target.value as DependencyType)} data-testid="link-tasks-type">
                {DEPENDENCY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {THIS_TASK.toLowerCase()} {WAIT_LABELS[t]}…
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="portfolio-dep-gap">{GAP_LABEL}</label>
              <input
                id="portfolio-dep-gap"
                type="text"
                inputMode="numeric"
                size={5}
                value={gapText}
                onChange={(e) => setGapText(e.target.value)}
                aria-describedby="portfolio-dep-gap-hint"
                aria-invalid={gapError ? true : undefined}
                data-testid="link-tasks-gap"
              />
              <p id="portfolio-dep-gap-hint" className="muted small">
                {GAP_HINT}
              </p>
            </div>
          </div>
        )}
      </details>
      {gapError && !otherProject && (
        <p className="small" role="alert" data-testid="link-tasks-gap-error">
          {gapError}
        </p>
      )}
      <p className="muted small">Une tâche ne peut pas attendre une tâche qui l’attend déjà. Les dates ne bougent pas : un lien qui les contredit est signalé ici, et le Gantt propose de recalculer le planning.</p>
      <Button type="submit" variant="primary" disabled={busy || !fromId || !selected}>
        {LINK_SUBMIT}
      </Button>
    </form>
  );
}
