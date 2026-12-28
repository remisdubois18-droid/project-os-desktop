/**
 * D-363 — Onglets internes d'un écran de module qui reprend les vues liste de ses éléments (« Réunions » et « Registre des
 * réunions », « Marchés et achats » et « Registre des marchés ») : un seul écran dans le menu du projet, la liste de la méthode
 * rendue telle quelle dans un onglet (recherche, tri, colonnes, Liste | Arbre, impression, export). Sans vue reprise, l'écran est
 * rendu seul, sans onglets. La règle de reprise est celle du menu (`registerViewsOf`, core/ui/register-views.ts).
 *
 * L'onglet de la vue est choisi à l'arrivée quand l'écran est ouvert pour elle (paramètre d'ouverture `view`, posé par la page du
 * projet pour un lien `view:<clé>`) ; sinon l'écran du module d'abord.
 */
import { useState, type ReactNode } from 'react';
import { registerViewsOf, type RegisterHolder } from '../../../core/ui/register-views';
import { afterLeaveGuards } from '../../components/leave-guard';
import { Tabs } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ListTreeSwitch } from './wbs/ListTreeSwitch';

const MAIN = 'ecran';

export function RegisterTabs({ ctx, holder, mainLabel, label, extra = [], children }: { ctx: ProjectContext; holder: RegisterHolder; mainLabel: string; label: string; /** Onglets propres au module, entre son écran et les listes de la méthode. */ extra?: readonly { key: string; label: string; render: () => ReactNode }[]; children: ReactNode }) {
  const views = registerViewsOf(ctx.method.definition, holder);
  const requested = ctx.opening?.view;
  const [tab, setTab] = useState<string>(() => (requested && views.some((v) => v.key === requested) ? `view:${requested}` : MAIN));
  if (views.length + extra.length === 0) return <>{children}</>;
  const tabs = [{ key: MAIN, label: mainLabel }, ...extra.map((x) => ({ key: x.key, label: x.label })), ...views.map((v) => ({ key: `view:${v.key}`, label: v.label }))];
  const shown = tabs.some((t) => t.key === tab) ? tab : MAIN;
  const own = extra.find((x) => x.key === shown);
  const view = views.find((v) => `view:${v.key}` === shown);
  return (
    <div className="register-tabs" data-register-tabs={holder}>
      <Tabs tabs={tabs} active={shown} onChange={(key) => afterLeaveGuards(() => setTab(key))} label={label}>
        {view ? <ListTreeSwitch view={view} ctx={ctx} /> : own ? own.render() : children}
      </Tabs>
    </div>
  );
}
