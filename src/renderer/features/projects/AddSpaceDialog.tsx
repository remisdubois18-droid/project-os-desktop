/**
 * « Ajouter une rubrique » à un projet en cours (D-783) : la personne coche ce qu'elle veut suivre, lit ce qui change, puis accepte.
 * L'aperçu est calculé par le serveur sans rien écrire ; l'ajout prépare la méthode, la publie et y fait passer le projet en une fois.
 */
import { useState } from 'react';
import type { ProjectSpacePlan, SpaceScope } from '../../../core/contracts/api/core';
import type { Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useLockGuard } from '../../components/leave-guard';
import { QueryView } from '../../components/query-state';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { CARRY_FAILED, carryDashboard, dashboardToCarry } from './dashboard-carry';
import { MigrationBlocking, MigrationStops } from './MigrationPanel';

export const ADD_SPACE_TITLE = 'Ajouter une rubrique';

/** Ce que devient la méthode du projet, en une ou deux phrases. */
export function scopeWords(scope: SpaceScope, plan: Pick<ProjectSpacePlan, 'methodName' | 'methodVersion'>, otherProjects: number): string {
  if (scope === 'project') return `Ce projet suivra sa propre méthode, « ${plan.methodName} ». Vos autres projets ne changent pas. Les prochaines versions de la méthode d’origine ne lui seront plus proposées.`;
  const others = otherProjects === 0 ? '' : ` ${plural(otherProjects, 'autre projet la suit : il ne change pas', 'autres projets la suivent : ils ne changent pas')} tant que vous ne les faites pas changer de version.`;
  return `La méthode « ${plan.methodName} » passe à la version ${plan.methodVersion}.${others}`;
}

/** « Fournisseurs » au milieu d'une phrase : « fournisseurs ». */
const lowerFirst = (label: string) => label.charAt(0).toLocaleLowerCase('fr') + label.slice(1);

export function Preview({ preview, scope, otherProjects }: { preview: ProjectSpacePlan; scope: SpaceScope; otherProjects: number }) {
  const { plan, types, fields } = preview;
  return (
    <section aria-labelledby="add-space-changes" data-testid="add-space-preview">
      <h3 id="add-space-changes">Ce qui change</h3>
      <MigrationBlocking blocking={plan.blocking} />
      <ul className="reasons">
        {types.length > 0 && <li>Vous pourrez créer : {types.map(lowerFirst).join(', ')}.</li>}
        {fields.length > 0 && (
          <li>
            {fields.length > 1 ? 'Champs ajoutés' : 'Champ ajouté'} : {fields.join(' ; ')}.
          </li>
        )}
        {(plan.impacts ?? []).map((line) => (
          <li key={line}>{line}</li>
        ))}
        <li>{scopeWords(scope, preview, otherProjects)}</li>
        <li>Vos éléments et leur historique sont gardés.</li>
      </ul>
      <MigrationStops stops={plan.stops ?? []} />
      <p className="small muted">Pour revenir en arrière, ouvrez la « Fiche projet », partie « Version de la méthode ». C’est possible tant que rien d’autre n’a été fait dans le projet.</p>
    </section>
  );
}

export function AddSpaceDialog({ project, initial = [], onClose, onAdded }: { project: Project; /** Rubriques cochées d'emblée. */ initial?: readonly string[]; onClose: () => void; /** Ajout fait : la première des rubriques, dans l'ordre de la liste, et la révision du projet qui la porte. */ onAdded?: (space: string, rev: number) => void }) {
  const toast = useToast();
  const prefs = usePrefs();
  const overview = useQuery(() => call('projects.spaces', { id: project.id }), [project.id, project.rev]);
  /** `null` : rien de touché, les rubriques demandées à l'ouverture sont cochées si le projet peut les recevoir. */
  const [touched, setChosen] = useState<readonly string[] | null>(null);
  const chosen = touched ?? initial.filter((id) => overview.data?.spaces.some((s) => s.id === id && !s.present && !s.refusal));
  const [picked, setPicked] = useState<SpaceScope | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const scopes = overview.data?.scopes ?? [];
  const scope = picked && scopes.includes(picked) ? picked : scopes[0];
  const preview = useQuery(
    () => (chosen.length > 0 && scope ? call('projects.spacePlan', { id: project.id, spaces: [...chosen], scope }) : Promise.resolve(null)),
    [project.id, project.rev, chosen.join(' '), scope],
  );
  useLockGuard(!!touched?.length, 'refuse');
  const ready = chosen.length > 0 && !!preview.data && !preview.loading && !preview.failed && preview.data.plan.blocking.length === 0;

  const add = async () => {
    if (!scope) return;
    setBusy(true);
    setError(null);
    try {
      const { project: moved } = await call('projects.addSpaces', { id: project.id, rev: project.rev, spaces: [...chosen], scope });
      const labels = (preview.data?.spaces ?? []).map((l) => `« ${l} »`).join(', ');
      const first = overview.data?.spaces.find((s) => chosen.includes(s.id));
      onClose();
      if (first) onAdded?.(first.id, moved.rev);
      toast.success(`${chosen.length > 1 ? 'Rubriques ajoutées' : 'Rubrique ajoutée'} au projet : ${labels}`);
      const layout = moved.methodKey === project.methodKey ? null : dashboardToCarry(prefs, project.methodKey, moved.methodKey);
      if (layout && prefs) await carryDashboard(prefs, layout, moved.methodKey).catch((e: Error) => toast.error(CARRY_FAILED.title, [CARRY_FAILED.detail, e.message]));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={ADD_SPACE_TITLE}
      onClose={onClose}
      unsaved={!!touched?.length && !busy}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !ready} onClick={() => void add()}>
            {busy ? 'Ajout en cours…' : chosen.length > 1 ? `Ajouter ces ${chosen.length} rubriques` : 'Ajouter cette rubrique'}
          </Button>
        </>
      }
    >
      <p>Choisissez ce que vous voulez suivre en plus dans « {project.name} ». Rien ne change avant votre accord.</p>
      <ErrorBanner error={error} />
      <QueryView q={overview} what="les rubriques à ajouter" loading={<Spinner />}>
        {({ spaces, otherProjects }) => {
          const open = spaces.filter((s) => !s.present && !s.refusal);
          const refused = spaces.filter((s) => s.refusal);
          return (
            <>
              {open.length === 0 ? (
                <p className="muted">Ce projet a déjà toutes les rubriques qu’il peut recevoir.</p>
              ) : (
                <fieldset className="add-space-list">
                  <legend>Rubriques à ajouter</legend>
                  {open.map((s) => (
                    <label key={s.id} className="checkbox" data-space={s.id}>
                      <input type="checkbox" checked={chosen.includes(s.id)} disabled={busy} onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} />
                      <span>
                        <strong>{s.label}</strong>
                        <span className="small muted">{s.purpose}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}
              {chosen.length > 0 && scopes.length > 1 && (
                <fieldset className="add-space-scope">
                  <legend>Pour quels projets ?</legend>
                  {scopes.map((x) => (
                    <label key={x} className="checkbox">
                      <input type="radio" name="add-space-scope" checked={scope === x} disabled={busy} onChange={() => setPicked(x)} />
                      {x === 'project' ? 'Pour ce projet seulement' : 'Pour la méthode : les autres projets pourront l’avoir ensuite'}
                    </label>
                  ))}
                </fieldset>
              )}
              {!busy && <ErrorBanner error={preview.error} />}
              <p role="status" className={preview.loading ? 'small muted' : 'sr-only'}>
                {chosen.length === 0 ? '' : preview.loading ? 'Calcul de ce qui change…' : preview.data && !preview.error ? '« Ce qui change » est à jour.' : ''}
              </p>
              {chosen.length > 0 && preview.data && !preview.loading && !preview.error && scope && <Preview preview={preview.data} scope={scope} otherProjects={otherProjects} />}
              {refused.length > 0 && (
                <details open={refused.some((s) => initial.includes(s.id)) || undefined}>
                  <summary>{plural(refused.length, 'rubrique ne peut pas être ajoutée', 'rubriques ne peuvent pas être ajoutées')} ici</summary>
                  <ul className="reasons">
                    {refused.map((s) => (
                      <li key={s.id}>
                        <strong>{s.label}</strong> : {s.refusal}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          );
        }}
      </QueryView>
    </Modal>
  );
}
