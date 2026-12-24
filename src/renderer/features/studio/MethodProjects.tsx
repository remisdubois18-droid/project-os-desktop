/**
 * Projets d'une méthode (D-598), sur la page d'une version : la version de chacun, et le passage groupé à la dernière version publiée.
 * Le passage groupé ne tranche rien : un projet qui demande un choix s'examine chez lui. Chaque projet change de version par
 * `projects.migrate`, un par un ; un échec ne touche pas les autres, et chaque passage s'annule dans son projet.
 */
import { useContext, useMemo, useState } from 'react';
import type { MethodVersionSummary, MigrationPlan, ProjectSummary } from '../../../core/contracts/entities';
import { brokenTemplates, latestPublished, methodUses, moveNotes, moveObstacles, moveTogether, type MoveOutcome } from '../../../core/studio/method-projects';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, Modal, Spinner } from '../../components/ui';
import { QueryView } from '../../components/query-state';
import { plural } from '../../components/text';
import { useLockGuard } from '../../components/leave-guard';
import { NavigationContext } from '../../shell/navigation';

type Check = { state: 'ready'; notes: string[] } | { state: 'examine'; reasons: string[] } | { state: 'failed'; reason: string };

const checkOf = (plan: MigrationPlan): Check => {
  const reasons = moveObstacles(plan);
  return reasons.length === 0 ? { state: 'ready', notes: moveNotes(plan) } : { state: 'examine', reasons };
};

const STATUS_WORDS = { active: '', closed: 'Projet clôturé', archived: 'Projet archivé' } as const;

export function MethodProjects({ methodKey, methodName, methods }: { methodKey: string; methodName: string; methods: readonly MethodVersionSummary[] }) {
  const nav = useContext(NavigationContext);
  const projects = useQuery(() => call('projects.list', {}), [], (n) => n.some((x) => x.entityKind === 'project'));
  const [moving, setMoving] = useState(false);
  const latest = latestPublished(methods, methodKey);
  const uses = methodUses(projects.data ?? [], methodKey, latest);
  const behind = uses.filter((u) => u.newer !== null).map((u) => u.project);
  const open = (projectId: string) => nav?.navigate({ kind: 'project', projectId, tab: 'sheet' });
  if (uses.length === 0 && !projects.failed) return null;
  return (
    <details className="studio-lecture-pli" data-method-projects>
      <summary>
        <h2>Projets ({uses.length})</h2>
        {behind.length > 0 && <span className="muted small"> · {plural(behind.length, 'projet suit', 'projets suivent')} une version plus ancienne</span>}
      </summary>
      <QueryView q={projects} what="les projets de cette méthode">
        {() => (
          <>
            {behind.length > 0 && latest && (
              <p>
                <Button onClick={() => setMoving(true)}>Passer des projets à la version {latest}…</Button>
              </p>
            )}
            <div className="table-wrap">
              <table className="table studio-lecture-versions">
                <caption className="sr-only">Projets qui suivent la méthode {methodName}</caption>
                <thead>
                  <tr>
                    <th scope="col">Projet</th>
                    <th scope="col">Version suivie</th>
                    <th scope="col">Situation</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {uses.map(({ project: p, newer }) => (
                    <tr key={p.id} data-project={p.id}>
                      <td>{p.name}</td>
                      <td>{p.methodVersion}</td>
                      <td>{STATUS_WORDS[p.status] || (newer ? <Badge tone="info">Version {newer} disponible</Badge> : 'À jour')}</td>
                      <td className="studio-lecture-action">
                        <Button size="sm" aria-label={`Ouvrir le projet ${p.name}`} onClick={() => open(p.id)}>
                          Ouvrir
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </QueryView>
      {moving && latest && <MoveProjectsDialog methodKey={methodKey} imported={methods.some((m) => m.key === methodKey && m.version === latest && m.origin === 'imported')} projects={behind} version={latest} onOpen={open} onClose={() => setMoving(false)} />}
    </details>
  );
}

function MoveProjectsDialog({ methodKey, imported, projects, version: latest, onOpen, onClose }: { methodKey: string; imported: boolean; projects: ProjectSummary[]; version: string; onOpen: (id: string) => void; onClose: () => void }) {
  // Liste et version figées à l'ouverture : un projet passé quitte la liste de la page, pas celle de la fenêtre.
  const [list] = useState(projects);
  const [version] = useState(latest);
  const templates = useQuery(() => call('documents.checkMethodVersion', { methodKey, version }).then(brokenTemplates), [methodKey, version], () => false);
  const checks = useQuery(
    async () => {
      const out = new Map<string, Check>();
      // Un à la fois : chaque plan relit tout un projet.
      for (const p of list) {
        out.set(p.id, await call('projects.migrationPlan', { id: p.id, toVersion: version }).then(checkOf, (e): Check => ({ state: 'failed', reason: toApiError(e).message.replace(/\.$/, '') })));
      }
      return out;
    },
    [version],
    () => false,
  );
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set());
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, MoveOutcome>>(new Map());
  const [running, setRunning] = useState(false);
  useLockGuard(running, 'refuse');
  const ready = useMemo(() => list.filter((p) => checks.data?.get(p.id)?.state === 'ready'), [list, checks.data]);
  const chosen = ready.filter((p) => !unchecked.has(p.id) && !outcomes.get(p.id)?.ok);
  const done = outcomes.size > 0 && !running;

  const run = async () => {
    setRunning(true);
    await moveTogether(
      chosen.map((p) => p.id),
      {
        rev: async (id) => (await call('projects.get', { id })).project.rev,
        plan: (id) => call('projects.migrationPlan', { id, toVersion: version }),
        migrate: (id, rev) => call('projects.migrate', { id, rev, toVersion: version }),
        reason: (e) => toApiError(e).message,
      },
      (id, outcome) => setOutcomes((o) => new Map([...o, [id, outcome]])),
    );
    setRunning(false);
  };
  const passed = [...outcomes.values()].filter((o) => o.ok).length;
  const failed = outcomes.size - passed;
  const openButton = (p: ProjectSummary) => (
    <Button size="sm" aria-label={`Ouvrir le projet ${p.name}`} disabled={running} onClick={() => onOpen(p.id)}>
      Ouvrir
    </Button>
  );

  return (
    <Modal
      title={`Passer des projets à la version ${version}`}
      onClose={() => { if (!running) onClose(); }}
      footer={
        <>
          <Button disabled={running} onClick={onClose}>
            {done ? 'Fermer' : 'Annuler'}
          </Button>
          <Button variant="primary" disabled={running || chosen.length === 0} aria-busy={running} onClick={() => void run()}>
            {chosen.length === 0 ? 'Passer les projets' : `Passer ${plural(chosen.length, 'projet', 'projets')}`}
          </Button>
        </>
      }
    >
      <p className="muted">
        Seuls les projets sans aucun choix à faire passent ensemble. Un projet garde ses éléments et ses valeurs ; chaque passage s’annule depuis sa fiche.
      </p>
      {imported && <p className="banner banner-warning small">Cette version vient d’un fichier : vérifiez d’où il vient avant de continuer.</p>}
      <QueryView q={templates} what="les modèles de documents de cette version" loading={null}>
        {(broken) =>
          broken.length > 0 ? (
            <p className="banner banner-warning small">
              {plural(broken.length, 'modèle de document est à revoir', 'modèles de documents sont à revoir')} avec cette version : {broken.map((t) => t.templateName).join(', ')}.
            </p>
          ) : null
        }
      </QueryView>
      {checks.loading && !checks.data && <Spinner label="Examen des projets…" />}
      <QueryView q={checks} what="l’examen des projets" loading={null}>
        {(data) => (
          <ul className="studio-move-list" aria-label="Projets à passer">
            {list.map((p) => {
              const c = data.get(p.id);
              const o = outcomes.get(p.id);
              return (
                <li key={p.id} data-move={p.id}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      disabled={c?.state !== 'ready' || running || o?.ok === true}
                      checked={c?.state === 'ready' && !unchecked.has(p.id)}
                      onChange={(e) => {
                        const next = new Set(unchecked);
                        if (e.target.checked) next.delete(p.id);
                        else next.add(p.id);
                        setUnchecked(next);
                      }}
                    />{' '}
                    {p.name} <span className="muted small">version {p.methodVersion}</span>
                  </label>
                  <div className="small">
                    {o?.ok ? (
                      <Badge tone="success">Passé à la version {version}</Badge>
                    ) : o ? (
                      <>
                        <span role="alert">Non passé : {o.reason}.</span> {openButton(p)}
                      </>
                    ) : c?.state === 'ready' ? (
                      <>
                        Prêt à passer
                        {c.notes.length > 0 && (
                          <ul className="muted">
                            {c.notes.map((n, i) => (
                              <li key={i}>{n}</li>
                            ))}
                          </ul>
                        )}
                      </>
                    ) : (
                      <>
                        À voir dans le projet : {c?.state === 'examine' ? c.reasons.join(' ; ') : c?.reason}. {openButton(p)}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryView>
      <p role="status" aria-live="polite">
        {done && `${plural(passed, 'projet passé', 'projets passés', 'Aucun projet passé')}${failed > 0 ? `, ${plural(failed, 'non passé', 'non passés')}` : ''}.`}
      </p>
    </Modal>
  );
}
