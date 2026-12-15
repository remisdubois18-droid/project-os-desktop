/**
 * Chantier BAO-12 — « Reprendre des parties prenantes d'un autre projet ». La liste des projets et de leurs parties prenantes
 * ne montre que ce que le compte lit : lectures **sans trace** par `callIfAllowed` (`projects.list`, `projects.get`,
 * `items.list`), jamais un appel « pour voir ». Les éléments choisis sont créés par `items.create` dans le projet courant, un
 * par un. Plan de copie par la règle pure `planStakeholderReuse` : par défaut le titre et la personne seulement ; les
 * appréciations (influence, intérêt, attentes) sont décochées et reprises sur choix explicite ; ce qui ne peut pas être repris
 * est dit avant de valider. La fenêtre ne montre aucune appréciation du projet d'origine.
 *
 * Tous les types de partie prenante du projet d'origine sont proposés (un choix quand il y en a plusieurs) ; les éléments créés
 * le sont dans le type affiché au registre du projet courant, et la fenêtre le dit. Les créations partent épinglées au compte
 * pour lequel le droit de créer a été lu (`callFor`).
 */
import { useMemo, useState } from 'react';
import { buildReuseCreations, planStakeholderReuse, reuseSourceTypes, type ReuseDropped, type StakeholderTypeConfig } from '../../../core/stakeholders';
import { withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, type Decision } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';

interface Outcome {
  created: number;
  wanted: number;
  dropped: ReuseDropped[];
  failure: string | null;
}

export function ReuseDialog({ ctx, config, create, onClose }: { ctx: ProjectContext; config: StakeholderTypeConfig; create: Decision; onClose: () => void }) {
  const projectId = ctx.project.id;
  const [sourceId, setSourceId] = useState('');
  /** Type de partie prenante choisi dans le projet d'origine ; vide : le premier. */
  const [sourceTypeKey, setSourceTypeKey] = useState('');
  /** `null` : choix par défaut du plan (candidats non déjà présents ; champs cochés par défaut). */
  const [itemIds, setItemIds] = useState<string[] | null>(null);
  const [fieldKeys, setFieldKeys] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const projects = useQuery(async () => ((await callIfAllowed('projects.list', undefined)) ?? []).filter((p) => p.id !== projectId && !p.copy && !p.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [projectId]);
  const source = useQuery(
    async () => {
      if (!sourceId) return null;
      const detail = await callIfAllowed('projects.get', { id: sourceId }, sourceId);
      const items = detail ? await callIfAllowed('items.list', { projectId: sourceId }, sourceId) : null;
      if (!detail || !items) return { sourceId, readable: false as const };
      return { sourceId, readable: true as const, definition: detail.method.definition, items };
    },
    [sourceId],
  );
  // `useQuery` garde le dernier résultat pendant un rechargement et après une erreur : seul le résultat du projet CHOISI compte,
  // jamais celui du projet précédent (ses parties prenantes seraient montrées, et copiées, sous le nom d'un autre projet).
  const loaded = source.data && source.data.sourceId === sourceId && !source.loading && !source.error ? source.data : null;
  // Calculés une fois par projet d'origine lu : `sourceConfig` garde la même identité d'un rendu à l'autre, donc le plan
  // n'est refait que si l'origine, le type choisi ou le projet courant change.
  const sourceTypes = useMemo(() => (loaded?.readable ? reuseSourceTypes(loaded.definition) : []), [loaded]);
  const sourceConfig = (sourceTypes.find((t) => t.typeKey === sourceTypeKey) ?? sourceTypes[0])?.config;
  const targetLabel = ctx.method.definition.objectTypes.find((t) => t.key === config.typeKey)?.label ?? config.typeKey;
  const plan = useMemo(
    () => (loaded?.readable && sourceConfig ? planStakeholderReuse({ definition: loaded.definition, config: sourceConfig, items: loaded.items }, { definition: ctx.method.definition, config, items: ctx.items }) : null),
    [loaded, sourceConfig, ctx.method.definition, config, ctx.items],
  );
  const chosenItems = itemIds ?? plan?.candidates.filter((c) => !c.alreadyThere).map((c) => c.id) ?? [];
  const chosenFields = fieldKeys ?? plan?.fields.filter((f) => f.byDefault).map((f) => f.key) ?? [];
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const reusable = plan?.fields.filter((f) => f.reusable) ?? [];
  const notReusable = plan?.fields.filter((f) => !f.reusable) ?? [];
  const taken = reusable.filter((f) => chosenFields.includes(f.key));
  const left = reusable.filter((f) => !chosenFields.includes(f.key));
  const appraisals = taken.filter((f) => f.role === 'appraisal');

  const pick = (id: string) => {
    setSourceId(id);
    setSourceTypeKey('');
    setItemIds(null);
    setFieldKeys(null);
  };

  const run = async () => {
    if (!plan) return;
    const { creations, dropped } = buildReuseCreations(plan, { itemIds: chosenItems, fieldKeys: chosenFields });
    setBusy(true);
    let created = 0;
    let failure: string | null = null;
    try {
      // Un seul lot (DATA-01, D-351) : toutes les parties prenantes sont reprises, ou aucune.
      await withBatch(async (call) => {
        for (const c of creations) await call('items.create', { projectId, typeKey: c.typeKey, title: c.title, fields: c.fields });
      });
      created = creations.length;
    } catch (e) {
      failure = (e as { message?: string }).message ?? 'erreur inconnue';
    }
    setBusy(false);
    setOutcome({ created, wanted: creations.length, dropped, failure });
  };

  if (outcome) {
    return (
      <Modal title="Reprise terminée" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Fermer</Button>}>
        <div data-stk="reprise-resultat" role="status">
          <p>
            <strong>
              {plural(outcome.created, 'partie prenante créée', 'parties prenantes créées')} sur {outcome.wanted}.
            </strong>
          </p>
          {outcome.failure && <p className="banner banner-error">La reprise s’est arrêtée : {outcome.failure} Rien n’a été créé.</p>}
          {outcome.dropped.length > 0 && (
            <>
              <p>Valeurs non reprises :</p>
              <ul>
                {outcome.dropped.map((d, i) => (
                  <li key={i}>
                    {d.title} — {d.label} : {d.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="Reprendre des parties prenantes d’un autre projet"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !plan || chosenItems.length === 0} onClick={() => void run()}>
            {plan && chosenItems.length > 0 ? `Reprendre ${plural(chosenItems.length, 'partie prenante', 'parties prenantes')}` : 'Reprendre'}
          </Button>
        </>
      }
    >
      <div data-stk="reprise">
        <ErrorBanner error={projects.error ?? source.error} />
        <FormField
          label="Projet d’origine"
          htmlFor="stk-reuse-project"
          hint={projects.data && projects.data.length === 0 ? 'Aucun autre projet lisible avec vos droits.' : 'Seuls les projets que vous pouvez lire sont proposés.'}
        >
          <select id="stk-reuse-project" value={sourceId} onChange={(e) => pick(e.target.value)} data-autofocus>
            <option value="">— choisir —</option>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
        {sourceId && source.loading && <Spinner />}
        {sourceId && !source.loading && loaded && !loaded.readable && (
          <p className="banner banner-warning" role="status" data-stk="reprise-non-lisible">
            Vos droits ne permettent pas de lire les éléments de ce projet : rien n’en est montré.
          </p>
        )}
        {sourceId && !source.loading && loaded?.readable && !sourceConfig && (
          <p className="banner banner-warning" role="status" data-stk="reprise-non-configure">
            La méthode de ce projet n’a pas de parties prenantes configurées.
          </p>
        )}
        {sourceTypes.length > 1 && sourceConfig && (
          <FormField label="Type de partie prenante du projet d’origine" htmlFor="stk-reuse-type" hint={`Ce projet en a ${sourceTypes.length}. Les éléments repris sont créés ici dans le type « ${targetLabel} ».`}>
            <select
              id="stk-reuse-type"
              value={sourceConfig.typeKey}
              onChange={(e) => {
                setSourceTypeKey(e.target.value);
                setItemIds(null);
                setFieldKeys(null);
              }}
            >
              {sourceTypes.map((t) => (
                <option key={t.typeKey} value={t.typeKey}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {create.permission === 'partial' && (
          <p className="banner banner-warning" role="status" data-stk="reprise-selon-type">
            Vos droits de création dépendent du type d’élément : la reprise peut être refusée, et un refus est inscrit au Journal.
          </p>
        )}
        {plan && plan.candidates.length === 0 && <p className="muted">Ce projet n’a aucune partie prenante{sourceTypes.length > 1 ? ' de ce type' : ''}.</p>}
        {plan && plan.candidates.length > 0 && (
          <>
            <fieldset className="stk-fieldset">
              <legend>Parties prenantes à reprendre</legend>
              <ul className="stk-list">
                {plan.candidates.map((c) => (
                  <li key={c.id}>
                    <label>
                      <input type="checkbox" checked={chosenItems.includes(c.id)} onChange={() => setItemIds(toggle(chosenItems, c.id))} /> {c.title}
                      {c.person && c.person !== c.title ? ` (${c.person})` : ''}
                      {c.alreadyThere && <span className="stk-mention">déjà présente dans ce projet (même personne ou même titre)</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <fieldset className="stk-fieldset">
              <legend>Ce qui est repris</legend>
              <ul className="stk-list">
                <li>
                  <label>
                    <input type="checkbox" checked disabled /> Titre (toujours repris)
                  </label>
                </li>
                {reusable.map((f) => (
                  <li key={f.key}>
                    <label>
                      <input type="checkbox" checked={chosenFields.includes(f.key)} onChange={() => setFieldKeys(toggle(chosenFields, f.key))} /> {f.label}
                      {f.role === 'appraisal' && <span className="stk-mention">appréciation propre au projet d’origine</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="stk-reuse-summary" role="status" aria-live="polite" data-stk="reprise-resume">
              <p>
                <strong>Repris :</strong> le titre{taken.length > 0 ? `, ${taken.map((f) => f.label.toLowerCase()).join(', ')}` : ''}.
              </p>
              <p>
                <strong>Non repris :</strong> {[...left.map((f) => f.label.toLowerCase()), 'le statut', 'les lettres de la matrice RACI', 'les lignes du plan de communication'].join(', ')}.
              </p>
              {notReusable.length > 0 && (
                <>
                  <p>
                    <strong>Impossible à reprendre :</strong>
                  </p>
                  <ul>
                    {notReusable.map((f) => (
                      <li key={f.key}>
                        {f.label} — {f.reason}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {appraisals.length > 0 && (
                <p className="banner banner-warning" data-stk="reprise-appreciations">
                  Vous reprenez des appréciations sur des personnes ({appraisals.map((f) => f.label.toLowerCase()).join(', ')}) : elles ont été écrites pour un autre projet et
                  seront lues par les personnes qui lisent celui-ci. Vérifiez-les après la reprise.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
