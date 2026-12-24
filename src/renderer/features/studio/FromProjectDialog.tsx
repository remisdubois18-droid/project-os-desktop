/**
 * « Partir d’un projet » (D-598) : brouillon fait de la méthode d'un projet et de ses éléments, qui deviennent ses éléments de départ.
 * Le projet n'est jamais modifié ; tout est écrit d'un coup par `methods.createDraft`.
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { sameNameWarning } from '../../../core/studio/gallery';
import { methodFromProject } from '../../../core/studio/from-project';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { QueryView } from '../../components/query-state';
import { plural } from '../../components/text';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { uniqueMethodKey } from './CreateDialogs';

export function FromProjectDialog({ methods, archivedKeys, onClose, onCreated }: { methods: MethodVersionSummary[]; archivedKeys: readonly string[]; onClose: () => void; onCreated: (r: MethodVersionRecord) => void }) {
  const projects = useQuery(() => call('projects.list', {}), [], (n) => n.some((x) => x.entityKind === 'project'));
  const [projectId, setProjectId] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [withValues, setWithValues] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useDirtyGuard(() => projectId !== '' || name.trim() !== '');
  const source = useQuery(
    async () => {
      if (!projectId) return null;
      const [detail, items] = await Promise.all([call('projects.get', { id: projectId }), call('items.list', { projectId })]);
      return { projectId, method: detail.method, items: items.filter((i) => !i.deletedAt) };
    },
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const data = source.data?.projectId === projectId ? source.data : null;
  const types = useMemo(() => (data ? data.method.definition.objectTypes.map((t) => ({ type: t, count: data.items.filter((i) => i.typeKey === t.key).length })).filter((t) => t.count > 0) : []), [data]);
  const result = useMemo(
    () => (data ? methodFromProject(data.method.definition, data.items, { typeKeys: types.map((t) => t.type.key).filter((k) => !excluded.has(k)), withValues }) : null),
    [data, types, excluded, withValues],
  );
  const homonym = sameNameWarning(name, methods);
  const close = () => { if (!busy) afterLeaveGuards(onClose); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !result) return;
    setBusy(true);
    setError(null);
    try {
      const record = await call('methods.createDraft', {
        from: { key: data.method.key, version: data.method.version },
        key: uniqueMethodKey(name, methods, archivedKeys),
        version: '1.0.0',
        name: name.trim(),
        definition: result.definition,
      });
      onCreated(record);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Partir d’un projet"
      onClose={close}
      ownQuestion
      footer={
        <>
          <Button disabled={busy} onClick={close}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form="studio-from-project" disabled={busy || !result || !name.trim()}>
            Créer le brouillon
          </Button>
        </>
      }
    >
      <form id="studio-from-project" onSubmit={submit}>
        <ErrorBanner error={error} />
        <p className="muted">Le projet ne change pas. Ses éléments seront proposés à la création de chaque nouveau projet de cette méthode.</p>
        <QueryView q={projects} what="la liste des projets">
          {(list) => (
            <FormField label="Projet" htmlFor="from-project" required {...(list.length === 0 ? { hint: 'Aucun projet pour l’instant.' } : {})}>
              <select
                id="from-project"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setExcluded(new Set());
                  const p = list.find((x) => x.id === e.target.value);
                  if (!nameTouched) setName(p ? `${p.methodName} — ${p.name}`.slice(0, 120) : '');
                }}
              >
                <option value="">Choisir un projet…</option>
                {[...list].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </QueryView>
        <FormField label="Nom de la méthode" htmlFor="from-project-name" required>
          <input
            id="from-project-name"
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
          />
        </FormField>
        {homonym && (
          <p className="banner banner-warning small" role="status">
            Une méthode {homonym.origin} s’appelle déjà « {homonym.taken} ».{' '}
            <Button size="sm" onClick={() => { setName(homonym.suggestion); setNameTouched(true); }}>
              Nommer « {homonym.suggestion} »
            </Button>
          </p>
        )}
        {projectId && (
          <QueryView q={source} what="le contenu du projet">
            {() =>
              data && result ? (
                <>
                  <fieldset className="studio-from-types">
                    <legend>Éléments à reprendre</legend>
                    {types.length === 0 && <p className="muted">Ce projet n’a pas encore d’élément.</p>}
                    {types.map(({ type, count }) => (
                      <label key={type.key} className="checkbox">
                        <input
                          type="checkbox"
                          checked={!excluded.has(type.key)}
                          onChange={(e) => {
                            const next = new Set(excluded);
                            if (e.target.checked) next.delete(type.key);
                            else next.add(type.key);
                            setExcluded(next);
                          }}
                        />{' '}
                        {type.pluralLabel} ({count})
                      </label>
                    ))}
                  </fieldset>
                  {types.length > 0 && (
                    <>
                      <label className="checkbox">
                        <input type="checkbox" checked={withValues} onChange={(e) => setWithValues(e.target.checked)} /> Reprendre aussi les textes, les choix et les nombres des fiches
                      </label>
                      <p className="muted small">Les personnes, les adresses, les téléphones, les dates et les liens ne sont jamais repris. Sans cette case, seuls les champs obligatoires le sont. Relisez les titres et les textes : ils peuvent citer quelqu’un.</p>
                    </>
                  )}
                  <p role="status" data-from-project-result>
                    {plural(result.kept.length, 'élément repris', 'éléments repris', 'Aucun élément repris')}
                    {result.left.length > 0 && `, ${plural(result.left.length, 'laissé de côté', 'laissés de côté')}`}.
                    {result.already > 0 && ` ${plural(result.already, 'élément déjà proposé par la méthode est gardé', 'éléments déjà proposés par la méthode sont gardés')}.`}
                  </p>
                  {result.left.length > 0 && (
                    <details>
                      <summary>Voir les éléments laissés de côté</summary>
                      <ul className="small">
                        {result.left.map((l, i) => (
                          <li key={i}>
                            {l.title} : {l.reason}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              ) : null
            }
          </QueryView>
        )}
      </form>
    </Modal>
  );
}
