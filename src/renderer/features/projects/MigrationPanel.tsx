/**
 * Version de méthode du projet et migration (UC-14) : impacts présentés avant toute modification,
 * correspondances d'états, pertes de valeurs à confirmer, retour arrière tant que rien n'a changé.
 * Changement de méthode vers une copie (stu-T4, REV-ST-1) : les copies qui descendent de la méthode du projet (filiation
 * `derivedFromKey`) sont proposées comme les autres versions ; jamais le retour vers un ancêtre. La disposition personnelle
 * du tableau de bord (rangée par clé de méthode) est reprise pour la copie si aucun projet ne l'utilise encore (stu-T4-c).
 */
import { useMemo, useState } from 'react';
import type { MethodVersionSummary, MigrationPlan, Project } from '../../../core/contracts/entities';
import { TRAIT_LABELS } from '../../../core/domain/method-model';
import { uiScopeSchema } from '../../../core/ui/layout';
import { compareSemver } from '../../../core/domain/semver';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { usePrefs } from '../../shell/menu/usePreferences';

const CHANGE_LABELS: Record<MigrationPlan['fields'][number]['change'], string> = {
  added: 'Nouveau champ',
  removed: 'Champ supprimé',
  type_changed: 'Type modifié',
  options_removed: 'Options retirées',
  became_required: 'Devient obligatoire',
  became_computed: 'Devient calculé',
  formula_changed: 'Formule modifiée',
};

/** Clés qui descendent de `key` par copies successives, d'après la filiation des méthodes de l'espace. */
export function descendantKeys(methods: readonly MethodVersionSummary[], key: string): Set<string> {
  const parent = new Map<string, string>();
  for (const m of methods) if (m.derivedFromKey) parent.set(m.key, m.derivedFromKey);
  const out = new Set<string>();
  for (const k of parent.keys()) {
    const seen = new Set<string>();
    for (let p = parent.get(k); p && !seen.has(p); p = parent.get(p)) {
      if (p === key) {
        out.add(k);
        break;
      }
      seen.add(p);
    }
  }
  return out;
}

/** Méthode cible d'une migration : même clé (nouvelle version) ou copie descendante. */
interface Target {
  key: string;
  version: string;
  name: string;
}

function MigrationDialog({ project, target, targetInUse, onClose }: { project: Project; target: Target; targetInUse: boolean; onClose: () => void }) {
  const toast = useToast();
  const prefs = usePrefs();
  const toVersion = target.version;
  const switching = target.key !== project.methodKey;
  // Disposition personnelle du tableau de bord : copiée (jamais déplacée : l'ancienne sert encore aux autres projets de la
  // méthode actuelle) vers la clé de la copie, seulement si aucun projet de l'espace n'utilise encore la copie (la portée vaut
  // pour tous les projets du compte sur une méthode : elle changerait leur tableau de bord) et si la portée est enregistrable
  // (clé longue : non personnalisable, comme au tableau de bord). La version vue est marquée « reprise » : jamais égale à
  // une version, la mention « La méthode a changé… » invite donc à revoir la disposition.
  const carryScope = `dashboard:${target.key}`;
  const dashboardToCarry =
    switching && !targetInUse && prefs?.canSave && uiScopeSchema.safeParse(carryScope).success && !prefs.dashboard(target.key)
      ? prefs.dashboard(project.methodKey)
      : null;
  const keyParam = switching ? { toKey: target.key } : {};
  const plan = useQuery(() => call('projects.migrationPlan', { id: project.id, toVersion, ...keyParam }), [project.id, toVersion, target.key]);
  // Impact documentaire (demande D-3) : modèles publiés dont une correspondance casse dans la version cible. Après un
  // changement de méthode, les modèles de l'ancienne méthode ne servent plus à ce projet (limite, demande STU-5 b à SD).
  const documents = useQuery(
    () => (switching ? Promise.resolve([]) : call('documents.checkMethodVersion', { methodKey: project.methodKey, version: toVersion })),
    [project.methodKey, toVersion, switching],
  );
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
      await call('projects.migrate', { id: project.id, rev: project.rev, toVersion, ...keyParam, stateMappings: effective, acceptDataLoss: acceptLoss });
      toast.success(switching ? `Projet passé à « ${target.name} » v${toVersion}` : `Projet migré vers la version ${toVersion}`);
      if (dashboardToCarry && prefs) {
        // Le passage est fait : un échec ici ne l'annule pas, il est seulement signalé.
        const seen = `${dashboardToCarry.seenMethodVersion}+reprise`.slice(0, 40);
        await prefs.save(carryScope, { ...dashboardToCarry, methodKey: target.key, seenMethodVersion: seen }).catch((e: Error) =>
          toast.error('Votre disposition du tableau de bord n’a pas pu être reprise', [
            'Le projet a bien changé de méthode ; refaites la disposition depuis son tableau de bord.',
            e.message,
          ]),
        );
      }
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={switching ? `Changement de méthode vers « ${target.name} » v${toVersion}` : `Migration vers la version ${toVersion}`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !p || p.blocking.length > 0 || (p.dataLoss.length > 0 && !acceptLoss)} onClick={() => void migrate()}>
            {switching ? `Passer à « ${target.name} » v${toVersion}` : `Migrer vers la version ${toVersion}`}
          </Button>
        </>
      }
    >
      {plan.loading && !p && <Spinner />}
      <ErrorBanner error={plan.error ?? error} />
      {p && (
        <div className="migration-plan">
          <p>
            {switching ? (
              <>
                Le projet change de méthode : de la version <strong>{p.fromVersion}</strong> de sa méthode actuelle à la version{' '}
                <strong>{p.toVersion}</strong> de « {target.name} », une copie de sa méthode ({plural(p.itemCount, 'élément', 'éléments')}).
              </>
            ) : (
              <>
                Le projet passe de la version <strong>{p.fromVersion}</strong> à la version <strong>{p.toVersion}</strong> ({plural(p.itemCount, 'élément', 'éléments')}).
              </>
            )}{' '}
            Rien n’est modifié tant que vous ne confirmez pas ; un retour arrière reste possible tant que le projet n’a pas été modifié.
          </p>
          {switching && (
            <p className="banner banner-warning" role="note" data-migration="modeles">
              Les modèles de documents de la méthode actuelle ne pourront plus servir à ce projet après le changement (les documents
              déjà générés ne changent pas). Les éléments du projet, leurs valeurs et leur historique sont gardés.
            </p>
          )}
          {dashboardToCarry && (
            <p className="muted" data-migration="tableau-de-bord">
              Votre disposition du tableau de bord de la méthode actuelle sera reprise pour « {target.name} » ; vos projets de la
              méthode actuelle gardent la leur. Une annulation du passage ne la retire pas.
            </p>
          )}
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

/**
 * La copie cible sert-elle déjà un projet de l'espace, corbeille comprise ? « Utilisée par » ne compte plus la corbeille (SM-07) ; un projet
 * à la corbeille garde sa disposition du tableau de bord et la retrouve à sa restauration : la copie est donc « en service » s'il en existe un
 * (intégration de SM-07, D-160).
 */
export function targetInUseOf(methods: readonly { key: string; projectCount: number }[], trashed: readonly { methodKey: string }[], key: string): boolean {
  return methods.some((m) => m.key === key && m.projectCount > 0) || trashed.some((p) => p.methodKey === key);
}

export function MigrationPanel({ project, methodName }: { project: Project; methodName: string }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null; entityKind: string }[]) => n.some((x) => x.projectId === project.id || x.entityKind === 'method');
  // Brouillons compris : une copie faite depuis un brouillon garde sa filiation (même règle que le noyau, `ancestorsOf`).
  const versions = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method'));
  const migrations = useQuery(() => call('projects.migrations', { id: project.id }), [project.id], concerns);
  const trashed = useQuery(() => call('projects.list', { deleted: 'only' }), [], (n) => n.some((x) => x.entityKind === 'project'));
  const [target, setTarget] = useState<Target | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const others = (versions.data ?? [])
    .filter((m) => m.key === project.methodKey && m.status === 'published' && m.version !== project.methodVersion)
    .sort((a, b) => compareSemver(b.version, a.version));
  const newer = others.filter((m) => compareSemver(m.version, project.methodVersion) > 0);
  // Copies descendantes (stu-T4) : la version publiée la plus récente de chacune qui porte elle-même la filiation (une version
  // importée sous la clé d'une copie n'en a pas : jamais proposée, comme au noyau).
  const descendants = descendantKeys(versions.data ?? [], project.methodKey);
  const copies = [...descendants]
    .map((key) =>
      (versions.data ?? []).filter((m) => m.key === key && m.status === 'published' && m.derivedFromKey).sort((a, b) => compareSemver(b.version, a.version))[0],
    )
    .filter((m): m is MethodVersionSummary => m !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const nameOf = (key: string) => (versions.data ?? []).find((m) => m.key === key)?.name ?? key;

  const revert = async (migrationId: string, from: string, fromName: string | null) => {
    const what = fromName ? `à « ${fromName} » v${from}` : `à la version ${from} de la méthode`;
    if (!window.confirm(`Revenir ${what} ? Les éléments reprendront leurs valeurs d’avant la migration.`)) return;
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
              <Button size="sm" onClick={() => setTarget({ key: m.key, version: m.version, name: m.name })}>
                Examiner la migration vers {m.version}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {project.status === 'active' && copies.length > 0 && (
        <>
          <h3>Changer pour une copie de cette méthode</h3>
          <p className="small muted">
            Copies faites dans cet espace à partir de la méthode du projet, éventuellement retouchées : le projet peut y passer en gardant ses
            éléments. Le retour vers la méthode d’origine se fait seulement par « Annuler la migration », tant que rien n’a changé.
          </p>
          <ul className="migration-targets" aria-label="Copies de la méthode du projet">
            {copies.map((m) => (
              <li key={m.key} data-copy={m.key}>
                {m.name} <Badge>v{m.version}</Badge>
                <Button size="sm" onClick={() => setTarget({ key: m.key, version: m.version, name: m.name })}>
                  Examiner le passage à « {m.name} »
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {migrations.data && migrations.data.length > 0 && (
        <>
          <h3>Migrations</h3>
          <ul className="migration-history">
            {migrations.data.map((m) => (
              <li key={m.id}>
                {formatDateTime(m.at)} ·{' '}
                {m.fromKey !== m.toKey ? `« ${nameOf(m.fromKey)} » v${m.fromVersion} → « ${nameOf(m.toKey)} » v${m.toVersion}` : `${m.fromVersion} → ${m.toVersion}`} · {m.by}
                {m.revertedAt && <span className="muted"> · annulée le {formatDateTime(m.revertedAt)} par {m.revertedBy}</span>}
                {m.revertible && (
                  <Button size="sm" variant="ghost" onClick={() => void revert(m.id, m.fromVersion, m.fromKey !== m.toKey ? nameOf(m.fromKey) : null)}>
                    Annuler la migration
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {target && (
        <MigrationDialog
          project={project}
          target={target}
          targetInUse={targetInUseOf(versions.data ?? [], trashed.data ?? [], target.key)}
          onClose={() => setTarget(null)}
        />
      )}
    </section>
  );
}
