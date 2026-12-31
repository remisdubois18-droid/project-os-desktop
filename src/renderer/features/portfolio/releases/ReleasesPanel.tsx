/**
 * Vue « Mises en production » du Portefeuille (D-1062 à D-1064 ; UC-21) : ce qui part bientôt dans tous les projets, ce qui se gêne, et les
 * périodes où l'on ne met rien en production. Tout se signale, rien n'est interdit : la date se change dans la fiche, par une personne.
 */
import { useEffect, useState } from 'react';
import type { PortfolioFreeze, PortfolioRelease, PortfolioReleases, ReleaseType } from '../../../../core/contracts/api/portfolio-releases';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { askConfirm } from '../../../components/confirm-dialog';
import { focusLost } from '../../../components/focus-back';
import { Sign } from '../../../components/icons';
import { OtherActions } from '../../../components/OtherActions';
import { MoreButton, SLICE, sliceWith, useSlices } from '../../../components/slices';
import { plural } from '../../../components/text';
import { Button, ErrorBanner, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { sectionAnchorOf, useNavigation } from '../../../shell/navigation';
import { ProjectName } from '../shared';
import { SharingNote } from '../SharingNote';
import { FreezeDialog, type FreezeProject } from './FreezeDialog';
import { clashText, freezeProjects, freezeWhen, moreClashesText, releaseName, releaseWhen } from './release-text';
import '../demand.css';
import '../programs/programs-frise.css';
import './releases.css';

/** Ce qui gêne une mise en production, une ligne par gêne. */
export function releaseWarnings(r: PortfolioRelease, d: Pick<PortfolioReleases, 'releases' | 'freezes'>): string[] {
  const byId = new Map(d.releases.map((x) => [x.itemId, x]));
  return [
    ...d.freezes.filter((f) => r.freezeIds.includes(f.id)).map((f) => `Pendant « ${f.title} », ${freezeWhen(f)}`),
    ...r.clashes.map((c) => clashText(releaseName(byId.get(c.itemId)!), c.hours)),
    ...moreClashesText(r.moreClashes),
  ];
}

function ReleaseTable({ data }: { data: PortfolioReleases }) {
  const nav = useNavigation();
  const slices = useSlices();
  // Fiche refermée : la page reprend à sa ligne, dessinée d'emblée même loin dans la liste.
  const [back] = useState(() => sectionAnchorOf(nav.route, 'portfolio-releases'));
  const limit = Math.max(slices.limitOf('releases'), sliceWith(data.releases.findIndex((r) => r.itemId === back), SLICE));
  useEffect(() => {
    if (back === null || !focusLost()) return;
    const line = document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(back)}"] .link-button`);
    line?.scrollIntoView({ block: 'center' });
    line?.focus({ preventScroll: true });
  }, [back]);
  const shown = data.releases.slice(0, limit);
  return (
      <div className="table-wrap">
        <table className="table" aria-label="Mises en production à venir">
          <thead>
            <tr>
              <th scope="col">Quand</th>
              <th scope="col">Mise en production</th>
              <th scope="col">Projet</th>
              <th scope="col">À regarder</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const warnings = releaseWarnings(r, data);
              return (
                <tr key={r.itemId} data-item-id={r.itemId} data-mise-en-production={r.ref}>
                  <td className="release-when">{releaseWhen(r)}</td>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => nav.navigate({ kind: 'project', projectId: r.projectId, itemId: r.itemId, returnTo: 'portfolio-releases' })}>
                      {r.title}
                    </button>
                    <span className="demand-from">{`${r.ref} · ${r.typeLabel}`}</span>
                  </th>
                  <td>
                    <ProjectName code={r.projectCode} name={r.projectName} />
                  </td>
                  <td>
                    {warnings.length === 0 ? (
                      <span className="muted">Rien à signaler</span>
                    ) : (
                      <ul className="release-warnings">
                        {warnings.map((w) => (
                          <li key={w}>
                            <Sign kind="warning" /> <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
            {data.releases.length > limit && (
              <tr>
                <td colSpan={4}>
                  <MoreButton what="mises en production" rest={data.releases.length - limit} onMore={() => slices.more('releases', limit)} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
  );
}

function CountedTypes({ types }: { types: readonly ReleaseType[] }) {
  const { run, error, busy } = useRunner({ once: true });
  return (
    <OtherActions label="Ce qui compte comme une mise en production" testId="mises-en-production-types">
      <ErrorBanner error={error} />
      <p className="muted">Cochez les types d’éléments à montrer ici, pour tous les projets.</p>
      <div className="goal-projects">
        {types.map((t) => (
          <label key={t.key}>
            <input type="checkbox" checked={t.counted} disabled={busy} onChange={(e) => void run(() => call('portfolio.setReleaseTypes', { types: [{ key: t.key, counted: e.target.checked }] }))} /> {t.label}
          </label>
        ))}
      </div>
    </OtherActions>
  );
}

export function ReleasesPanel({ today }: { today: string }) {
  const q = useQuery<PortfolioReleases>(() => call('portfolio.releases', { today }), [today]);
  // Tous les projets, clôturés compris : une période déjà réglée sur l'un d'eux doit encore le nommer.
  const all = useQuery(() => call('projects.list'), []);
  const [form, setForm] = useState<{ freeze?: PortfolioFreeze } | null>(null);
  const { run, error, busy } = useRunner({ once: true });
  if (!q.data) return q.error ? <ErrorBanner error={q.error} /> : <Spinner />;
  const d = q.data;
  const projects: FreezeProject[] = (all.data ?? []).map(({ id, name, status }) => ({ id, name, active: status === 'active' }));
  const nameOf = new Map(projects.map((p) => [p.id, p.name]));
  const warned = d.releases.filter((r) => r.freezeIds.length + r.clashes.length > 0).length;
  const past = d.freezes.filter((f) => f.endsOn < today);
  const remove = async (f: PortfolioFreeze) => {
    const ok = await askConfirm({ title: 'Supprimer cette période ?', message: `« ${f.title} », ${freezeWhen(f)}, ne sera plus signalée dans aucun projet. Aucune date ne change.`, confirmLabel: 'Supprimer la période', cancelLabel: 'Garder' });
    if (ok) await run(() => call('portfolio.removeFreeze', { id: f.id, rev: f.rev }));
  };
  const list = (freezes: readonly PortfolioFreeze[]) => (
    <ul className="freeze-list">
      {freezes.map((f) => (
        <li key={f.id} data-periode={f.title}>
          <div>
            <strong>{f.title}</strong>
            <span className="demand-from">{[freezeWhen(f), freezeProjects(f, nameOf), f.reason].filter(Boolean).join(' · ')}</span>
          </div>
          <Button size="sm" aria-label={`Modifier ${f.title}`} onClick={() => setForm({ freeze: f })}>
            Modifier
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} aria-label={`Supprimer ${f.title}`} onClick={() => void remove(f)}>
            Supprimer
          </Button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="portfolio-panel demand-programs">
      <ErrorBanner error={q.error ?? all.error ?? error} />
      <SharingNote />
      <section aria-label="Mises en production à venir">
        <p className="muted" data-portfolio="mises-en-production">
          {plural(d.releases.length, 'mise en production à venir', 'mises en production à venir', 'Aucune mise en production à venir')}
          {warned > 0 && `, dont ${warned} à regarder`}.
          {d.undated > 0 && ` ${plural(d.undated, 'autre n’a pas de date', 'autres n’ont pas de date')}.`}
        </p>
        {d.releases.length > 0 && <ReleaseTable data={d} />}
      </section>
      <section aria-label="Périodes interdites">
        <header className="program-part">
          <h3>Périodes interdites</h3>
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setForm({})}>
            Nouvelle période
          </Button>
        </header>
        {d.freezes.length === past.length ? <p className="muted">Aucune période à venir. Notez ici les jours où rien ne doit être mis en production : clôture des comptes, congés, grand événement.</p> : list(d.freezes.filter((f) => f.endsOn >= today))}
      </section>
      {d.types.length > 0 && <CountedTypes types={d.types} />}
      {past.length > 0 && (
        <OtherActions label={`Périodes passées (${past.length})`} testId="periodes-passees">
          {list(past)}
        </OtherActions>
      )}
      {form && <FreezeDialog {...form} projects={projects} onClose={() => setForm(null)} />}
    </div>
  );
}
