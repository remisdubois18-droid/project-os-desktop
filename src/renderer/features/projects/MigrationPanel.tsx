/**
 * Version de méthode du projet et migration (UC-14) : impacts présentés avant toute modification,
 * correspondances d'états, pertes de valeurs à confirmer, retour arrière tant que rien n'a changé.
 */
import { useMemo, useState } from 'react';
import type { MigrationPlan, Project } from '../../../core/contracts/entities';
import { TRAIT_LABELS } from '../../../core/domain/method-model';
import { compareSemver } from '../../../core/domain/semver';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';

const CHANGE_LABELS: Record<MigrationPlan['fields'][number]['change'], string> = {
  added: 'Nouveau champ',
  removed: 'Champ supprimé',
  type_changed: 'Type modifié',
  options_removed: 'Options retirées',
  became_required: 'Devient obligatoire',
  became_computed: 'Devient calculé',
  formula_changed: 'Formule modifiée',
};

function MigrationDialog({ project, toVersion, onClose }: { project: Project; toVersion: string; onClose: () => void }) {
  const toast = useToast();
  const plan = useQuery(() => call('projects.migrationPlan', { id: project.id, toVersion }), [project.id, toVersion]);
  // Impact documentaire (demande D-3) : modèles publiés dont une correspondance casse dans la version cible.
  const documents = useQuery(() => call('documents.checkMethodVersion', { methodKey: project.methodKey, version: toVersion }), [project.methodKey, toVersion]);
  const [mappings, setMappings] = useState<Record<string, Record<string, string>>>({});
  const [acceptLoss, setAcceptLoss] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const p = plan.data;
  const effective = useMemo(() => {
    const m: Record<string, Record<string, string>> = {};
    for (const sm of p?.stateMappings ?? []) m[sm.typeKey] = { ...(m[sm.typeKey] ?? {}), [sm.fromState]: mappings[sm.typeKey]?.[sm.fromState] ?? sm.suggested };
    return m;
  }, [p, mappings]);
  const typeLabel = (key: string | null) => (key === null ? 'Fiche projet' : p?.types.find((t) => t.typeKey === key)?.label ?? key);

  const migrate = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('projects.migrate', { id: project.id, rev: project.rev, toVersion, stateMappings: effective, acceptDataLoss: acceptLoss });
      toast.success(`Projet migré vers la version ${toVersion}`);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Migration vers la version ${toVersion}`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !p || p.blocking.length > 0 || (p.dataLoss.length > 0 && !acceptLoss)} onClick={() => void migrate()}>
            Migrer vers la version {toVersion}
          </Button>
        </>
      }
    >
      {plan.loading && !p && <Spinner />}
      <ErrorBanner error={plan.error ?? error} />
      {p && (
        <div className="migration-plan">
          <p>
            Le projet passe de la version <strong>{p.fromVersion}</strong> à la version <strong>{p.toVersion}</strong> ({plural(p.itemCount, 'élément', 'éléments')}). Rien n’est modifié
            tant que vous ne confirmez pas ; un retour arrière reste possible tant que le projet n’a pas été modifié.
          </p>
          {p.blocking.length > 0 && <ErrorBanner error={{ message: 'Migration impossible en l’état :' }} />}
          {p.blocking.length > 0 && (
            <ul className="reasons">
              {p.blocking.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
          {documents.data && documents.data.length > 0 && (
            <section data-migration="documents" aria-labelledby="migration-documents-title">
              <h3 id="migration-documents-title">Modèles de documents à revoir</h3>
              <p className="small muted">
                Ces modèles publiés utilisent des données modifiées ou supprimées dans la version {toVersion} : à revoir dans « Modèles de documents »
                avant de générer de nouveaux documents. Les documents déjà générés ne changent pas.
              </p>
              <ul className="reasons">
                {documents.data.map((t) => (
                  <li key={t.templateId}>
                    <strong>{t.templateName}</strong> (version {t.version}) :{' '}
                    {t.issues.map((i) => `${i.message}${i.suggestion ? ` (suggestion : ${i.suggestion.label})` : ''}`).join(' ; ')}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <h3>Changements de configuration</h3>
          {p.fields.length === 0 && p.lostTraits.length === 0 && p.types.every((t) => t.change === 'kept') ? (
            <p className="muted">Aucun changement de type ni de champ.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Champ</th>
                  <th scope="col">Changement</th>
                  <th scope="col">Éléments concernés</th>
                </tr>
              </thead>
              <tbody>
                {p.types
                  .filter((t) => t.change !== 'kept')
                  .map((t) => (
                    <tr key={`t-${t.typeKey}`}>
                      <td>{t.label}</td>
                      <td>—</td>
                      <td>{t.change === 'added' ? 'Nouveau type' : 'Type supprimé'}</td>
                      <td>{t.itemCount}</td>
                    </tr>
                  ))}
                {p.lostTraits.map((t) => (
                  <tr key={`u-${t.typeKey}-${t.trait}`} data-migration="trait">
                    <td>{t.label}</td>
                    <td>—</td>
                    <td>Usage retiré : {TRAIT_LABELS[t.trait]}</td>
                    <td>{t.itemCount}</td>
                  </tr>
                ))}
                {p.fields.map((f) => (
                  <tr key={`${f.typeKey}-${f.fieldKey}-${f.change}`}>
                    <td>{typeLabel(f.typeKey)}</td>
                    <td>{f.label}</td>
                    <td>{CHANGE_LABELS[f.change]}</td>
                    <td>{f.affectedItems}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {p.lostTraits.some((t) => t.itemCount > 0) && (
            <p className="small muted" data-migration="traits">
              Un type perd un usage alors que des éléments l’utilisent : ces éléments et leurs données sont conservés et restent visibles dans les vues du
              projet, mais les fonctions liées à cet usage (registre, onglet ou encart dédié) ne les présentent plus comme tels. Une version ultérieure de la
              méthode peut rétablir l’usage.
            </p>
          )}
          {p.stateMappings.length > 0 && (
            <>
              <h3>États qui disparaissent</h3>
              {p.stateMappings.map((m) => (
                <FormField
                  key={`${m.typeKey}-${m.fromState}`}
                  label={`${typeLabel(m.typeKey)} — « ${m.fromLabel} » (${plural(m.itemCount, 'élément', 'éléments')}) devient :`}
                  htmlFor={`map-${m.typeKey}-${m.fromState}`}
                  required
                >
                  <select
                    id={`map-${m.typeKey}-${m.fromState}`}
                    value={effective[m.typeKey]?.[m.fromState] ?? m.suggested}
                    onChange={(e) => setMappings({ ...mappings, [m.typeKey]: { ...(mappings[m.typeKey] ?? {}), [m.fromState]: e.target.value } })}
                  >
                    {m.candidates.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              ))}
            </>
          )}
          {p.ruleViolations.length > 0 && (
            <>
              <h3>Éléments à corriger après migration</h3>
              <p className="muted small">Ils ne respecteront pas un contrôle bloquant de la nouvelle version : leur prochaine modification exigera une correction.</p>
              <ul className="reasons">
                {p.ruleViolations.map((v) => (
                  <li key={v.itemId}>
                    {v.ref} : {v.messages.join(' ; ')}
                  </li>
                ))}
              </ul>
            </>
          )}
          {p.dataLoss.length > 0 && (
            <>
              <h3>Valeurs qui seront retirées</h3>
              <ul className="reasons">
                {p.dataLoss.map((d, i) => (
                  <li key={i}>
                    {d.ref} — {d.field} : {Array.isArray(d.value) ? d.value.join(', ') : String(d.value)}
                  </li>
                ))}
              </ul>
              <label className="checkbox">
                <input type="checkbox" checked={acceptLoss} onChange={(e) => setAcceptLoss(e.target.checked)} />
                J’accepte le retrait de {p.dataLoss.length > 1 ? `ces ${p.dataLoss.length} valeurs` : 'cette valeur'} (elles restent consultables dans l’historique)
              </label>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export function MigrationPanel({ project, methodName }: { project: Project; methodName: string }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null; entityKind: string }[]) => n.some((x) => x.projectId === project.id || x.entityKind === 'method');
  const versions = useQuery(() => call('methods.list'), [], (n) => n.some((x) => x.entityKind === 'method'));
  const migrations = useQuery(() => call('projects.migrations', { id: project.id }), [project.id], concerns);
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const others = (versions.data ?? [])
    .filter((m) => m.key === project.methodKey && m.status === 'published' && m.version !== project.methodVersion)
    .sort((a, b) => compareSemver(b.version, a.version));
  const newer = others.filter((m) => compareSemver(m.version, project.methodVersion) > 0);

  const revert = async (migrationId: string, from: string) => {
    if (!window.confirm(`Revenir à la version ${from} de la méthode ? Les éléments reprendront leurs valeurs d’avant la migration.`)) return;
    setError(null);
    try {
      await call('projects.revertMigration', { id: project.id, rev: project.rev, migrationId });
      toast.success(`Retour à la version ${from}`);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  return (
    <section className="card migration-panel" aria-labelledby="method-version-title">
      <h2 id="method-version-title">Version de la méthode</h2>
      <ErrorBanner error={error} />
      <p>
        {methodName} <Badge>v{project.methodVersion}</Badge>
        {newer.length === 0 && <span className="muted small"> · aucune version plus récente publiée</span>}
      </p>
      {project.status === 'active' && others.length > 0 && (
        <ul className="migration-targets">
          {others.map((m) => (
            <li key={m.version}>
              Version {m.version}
              {compareSemver(m.version, project.methodVersion) > 0 ? <Badge tone="info">plus récente</Badge> : <Badge>antérieure</Badge>}
              <Button size="sm" onClick={() => setTarget(m.version)}>
                Examiner la migration vers {m.version}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {migrations.data && migrations.data.length > 0 && (
        <>
          <h3>Migrations</h3>
          <ul className="migration-history">
            {migrations.data.map((m) => (
              <li key={m.id}>
                {formatDateTime(m.at)} · {m.fromVersion} → {m.toVersion} · {m.by}
                {m.revertedAt && <span className="muted"> · annulée le {formatDateTime(m.revertedAt)} par {m.revertedBy}</span>}
                {m.revertible && (
                  <Button size="sm" variant="ghost" onClick={() => void revert(m.id, m.fromVersion)}>
                    Annuler la migration
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {target && <MigrationDialog project={project} toVersion={target} onClose={() => setTarget(null)} />}
    </section>
  );
}
