/**
 * Chantier BAO-12 — onglet « Parties prenantes » d'un projet : registre et carte influence × intérêt, calculés par la règle
 * pure `computeStakeholderRegister` sur les éléments du projet (`ctx.items`) : même sélection, mêmes
 * identifiants. La carte est une grille lisible sans couleur, au clavier et au lecteur d'écran : chaque case écrit son
 * libellé, son effectif et la liste de ses parties prenantes (boutons vers la fiche). Une partie prenante sans influence ou
 * sans intérêt est listée à part, avec la raison.
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { MoreHelp } from '../../components/MoreHelp';
import { useMemo, useState } from 'react';
import { findWorkflow } from '../../../core/domain/method-model';
import { typesWritable } from '../../../core/domain/project-writable';
import { computeStakeholderRegister, resolveStakeholdersConfig, type StakeholderRegister, type StakeholderRow } from '../../../core/stakeholders';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { plural } from '../../components/text';
import { Button, EmptyState, FormField, Tabs } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { NewStakeholderDialog, UNMASKED_EXPLANATION, UNMASKED_MENTION } from './NewStakeholderDialog';
import { RaciMatrixView } from './RaciMatrix';
import { ReuseDialog } from './ReuseDialog';

/** Audit US-020 : le plan de communication est dans l'onglet « Communications » (un seul lieu pour communiquer). */
type SubTab = 'registre' | 'raci';

function OpenButton({ row, ctx }: { row: StakeholderRow; ctx: ProjectContext }) {
  return (
    <button type="button" className="link-button" aria-label={`${row.title} (${row.ref}) — ouvrir la fiche`} onClick={() => ctx.openItem(row.id)}>
      {row.title}
    </button>
  );
}

function MapGrid({ reg, rowsById, ctx }: { reg: StakeholderRegister; rowsById: Map<string, StakeholderRow>; ctx: ProjectContext }) {
  const { map } = reg;
  const cellOf = (i: string, n: string) => map.cells.find((c) => c.influence === i && c.interest === n)!;
  return (
    <section className="stk-block" aria-labelledby="stk-map-title" data-stk="carte">
      <h2 id="stk-map-title">
        Carte {map.influenceLabel.toLowerCase()} × {map.interestLabel.toLowerCase()}
      </h2>
      <div className="table-wrap">
        <table className="stk-map">
          <caption className="sr-only">
            Parties prenantes par case : lignes = {map.influenceLabel}, de la plus forte à la plus faible ; colonnes = {map.interestLabel}, du plus faible au
            plus fort. Chaque case donne son nombre de parties prenantes et leur liste.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="stk-corner">
                {map.influenceLabel} ↓ / {map.interestLabel} →
              </th>
              {map.interests.map((n) => (
                <th scope="col" key={n.key}>
                  {map.interestLabel} : {n.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {map.influences.map((i) => (
              <tr key={i.key}>
                <th scope="row">
                  {map.influenceLabel} : {i.label}
                </th>
                {map.interests.map((n) => {
                  const c = cellOf(i.key, n.key);
                  const rows = c.itemIds.map((id) => rowsById.get(id)!).filter(Boolean);
                  return (
                    <td key={n.key} className={rows.length ? 'stk-cell stk-cell-filled' : 'stk-cell'} data-influence={i.key} data-interest={n.key} data-count={rows.length}>
                      {c.label && <div className="stk-cell-label">{c.label}</div>}
                      <div className="stk-cell-count">{rows.length === 0 ? 'Aucune partie prenante' : plural(rows.length, 'partie prenante', 'parties prenantes')}</div>
                      {rows.length > 0 && (
                        <ul className="stk-list" aria-label={`${map.influenceLabel} ${i.label}, ${map.interestLabel.toLowerCase()} ${n.label}`}>
                          {rows.map((r) => (
                            <li key={r.id}>
                              <OpenButton row={r} ctx={ctx} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="stk-unplaced" data-stk="non-placees">
        <strong>Non placées sur la carte : {map.unplaced.length}</strong>
        {map.unplaced.length > 0 && (
          <ul className="stk-list">
            {map.unplaced.map((u) => {
              const r = rowsById.get(u.id)!;
              return (
                <li key={u.id}>
                  <OpenButton row={r} ctx={ctx} /> <span className="small muted">— {u.reason}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Ce que compare chaque titre (D-1544) : influence et intérêt, le plus fort d'abord, dans l'ordre de la carte. */
const registerSorts = (def: ProjectContext['method']['definition'], reg: StakeholderRegister): SortColumns<StakeholderRow> => {
  const { influences, interests } = reg.map;
  const level = (at: number) => (at < 0 ? null : at);
  return {
    ref: { value: (r) => r.ref },
    title: { value: (r) => r.title },
    person: { value: (r) => r.person },
    influence: { value: (r) => level([...influences].reverse().findIndex((o) => o.key === r.influence?.key)), first: -1 },
    interest: { value: (r) => level(interests.findIndex((o) => o.key === r.interest?.key)), first: -1 },
    state: { value: (r) => stateOrder(def, reg.typeKey, r.state) },
  };
};

function Register({ reg, ctx }: { reg: StakeholderRegister; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const workflow = findWorkflow(def, reg.typeKey);
  const sorts = useMemo(() => registerSorts(def, reg), [def, reg]);
  const sort = useTableSort(`stakeholders ${ctx.project.id} ${reg.typeKey}`, reg.rows, sorts);
  return (
    <section className="stk-block" aria-labelledby="stk-register-title" data-stk="registre">
      <h2 id="stk-register-title">Registre ({reg.rows.length})</h2>
      {reg.personLabel && reg.rows.some((r) => !r.person) && (
        <p className="small muted" data-stk="non-masque-explication">
          « {UNMASKED_MENTION} » : {UNMASKED_EXPLANATION}
        </p>
      )}
      {reg.rows.length === 0 ? (
        <EmptyState title="Aucune partie prenante pour l’instant" />
      ) : (
        <div className="table-wrap">
          <table aria-label="Registre des parties prenantes" className="table stk-register">
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Réf.</SortTh>
                <SortTh by={sort} id="title">Nom</SortTh>
                {reg.personLabel && <SortTh by={sort} id="person">{reg.personLabel}</SortTh>}
                <SortTh by={sort} id="influence">{reg.map.influenceLabel}</SortTh>
                <SortTh by={sort} id="interest">{reg.map.interestLabel}</SortTh>
                {reg.expectationsLabel && <th scope="col">{reg.expectationsLabel}</th>}
                <SortTh by={sort} id="state">Statut</SortTh>
              </tr>
            </thead>
            <tbody>
              {sort.rows.map((r) => (
                <tr key={r.id} data-item-ref={r.ref}>
                  <td className="ref">{r.ref}</td>
                  <td>
                    <OpenButton row={r} ctx={ctx} />
                  </td>
                  {reg.personLabel && (
                    <td>
                      {r.person ?? (
                        <>
                          <span className="muted">—</span>
                          <span className="stk-mention" data-stk="non-masque">
                            {UNMASKED_MENTION}
                          </span>
                        </>
                      )}
                    </td>
                  )}
                  <td>{r.influence?.label ?? <span className="muted">—</span>}</td>
                  <td>{r.interest?.label ?? <span className="muted">—</span>}</td>
                  {reg.expectationsLabel && <td className="stk-expectations">{r.expectations ?? <span className="muted">—</span>}</td>}
                  <td>
                    <StateBadge workflow={workflow} state={r.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function StakeholdersTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveStakeholdersConfig(def), [def]);
  const [typeKey, setTypeKey] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [reusing, setReusing] = useState(false);
  const [tab, setTab] = useState<SubTab>('registre');
  const cfg = state.config?.types.find((t) => t.typeKey === typeKey) ?? state.config?.types[0];
  const reg = useMemo(() => (cfg ? computeStakeholderRegister(def, cfg, ctx.items) : null), [def, cfg, ctx.items]);
  const rowsById = useMemo(() => new Map((reg?.rows ?? []).map((r) => [r.id, r])), [reg]);

  if (!state.config || !cfg || !reg) {
    return (
      <div data-stk="non-configure">
        <EmptyState title="Les parties prenantes ne sont pas configurées pour cette méthode">
          <p>
            La méthode de ce projet ne porte pas de configuration « Parties prenantes » valide. Elle s’ajoute dans Méthodes, onglet « Types d’éléments » : dépliez
            « Ajouts prêts à l’emploi et réglages des modules », puis allez au bloc « Parties prenantes ».
          </p>
          {state.issues.length > 0 && (
            <ul>
              {state.issues.map((i, k) => (
                <li key={k}>{i.message}</li>
              ))}
            </ul>
          )}
          {ctx.moduleData.stakeholders === true && <p>Ce projet porte des lettres de matrice RACI : rien n’est perdu, elles reviendront à l’écran quand la méthode sera de nouveau configurée.</p>}
        </EmptyState>
      </div>
    );
  }
  const type = def.objectTypes.find((t) => t.key === cfg.typeKey)!;
  const personField = cfg.personField ? type.fields.find((f) => f.key === cfg.personField) : undefined;
  const writable = typesWritable(ctx.project, ctx.method.definition, [cfg.typeKey]);

  const tabs: { key: SubTab; label: string }[] = [
    { key: 'registre', label: 'Registre et carte' },
    ...(state.config.raci ? [{ key: 'raci' as const, label: 'Matrice RACI' }] : []),
  ];
  const active = tabs.some((t) => t.key === tab) ? tab : 'registre';

  return (
    <div className="stk">
      {state.config.plan && (
        <p className="small muted" data-stk="plan-ailleurs">
          Le plan de communication se trouve dans la rubrique « Communications », avec les textes à préparer.{' '}
          <button type="button" className="link-button" onClick={() => ctx.showTab('communications')}>
            Ouvrir les communications
          </button>
        </p>
      )}
      {tabs.length > 1 && <Tabs tabs={tabs} active={active} onChange={setTab} label="Parties prenantes" />}
      {active === 'raci' && <RaciMatrixView ctx={ctx} config={state.config} />}
      {active === 'registre' && (
        <>
          <div className="stk-toolbar">
            {state.config.types.length > 1 && (
              <FormField label="Type de partie prenante" htmlFor="stk-type">
                <select id="stk-type" value={cfg.typeKey} onChange={(e) => setTypeKey(e.target.value)}>
                  {state.config.types.map((t) => (
                    <option key={t.typeKey} value={t.typeKey}>
                      {def.objectTypes.find((x) => x.key === t.typeKey)?.label ?? t.typeKey}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            {writable && (
              <PageActions>
                <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
                  + {type.label}
                </Button>
                <Button onClick={() => setReusing(true)}>Reprendre d’un autre projet…</Button>
              </PageActions>
            )}
            {reg.rows.length > 0 && <RegisterExportButton register="stakeholders" project={ctx.project} />}
          </div>
          <MoreHelp lead="N’écrivez que ce qui sert le projet." testId="stk-avis">
            <p data-stk="avis">
              L’influence, l’intérêt et les attentes sont des appréciations sur des personnes : n’écrivez que ce qui sert le projet. Toute personne qui ouvre
              ce projet les lit.
            </p>
          </MoreHelp>
          {!personField && (
            <p className="banner banner-warning" role="status" data-stk="sans-personne">
              Ce type n’a pas de champ « personne » : un nom écrit dans le titre n’est masqué ni dans les envois à une IA en ligne, ni dans l’export anonymisé.
            </p>
          )}
          {/* Audit de simplicité (S3, « rien de vide ») : la carte paraît dès la première partie prenante. */}
          {reg.rows.length > 0 && <MapGrid reg={reg} rowsById={rowsById} ctx={ctx} />}
          <Register reg={reg} ctx={ctx} />
        </>
      )}
      {reusing && <ReuseDialog ctx={ctx} config={cfg} onClose={() => setReusing(false)} />}
      {creating && (
        <NewStakeholderDialog
          type={type}
          personField={personField}
          onClose={() => setCreating(false)}
          onContinue={(preset) => {
            setCreating(false);
            ctx.createItem(type.key, preset);
          }}
        />
      )}
    </div>
  );
}
