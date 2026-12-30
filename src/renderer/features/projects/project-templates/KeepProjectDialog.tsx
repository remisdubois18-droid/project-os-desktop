/**
 * « Garder comme modèle » (D-695) : le projet choisi devient un modèle. Chaque personne devient un rôle, à nommer ici ; son nom n'est jamais
 * gardé. Le projet ne change pas.
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { ProjectSummary } from '../../../../core/contracts/entities';
import { copyableTypes } from '../../../../core/domain/project-copy';
import { plural } from '../../../../core/domain/text';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import { flowRoles, nameRoles, PROJECT_TEMPLATE_ROLE_LABEL_MAX, PROJECT_TEMPLATE_TITLE_MAX, templateFromProject } from '../../../../core/project-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useInTeam } from '../../../components/message-templates';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import type { CopyCall } from '../project-copy/project-copy-run';
import { readTemplateSource } from './project-template-run';
import { contentCounts, keptOutSentences } from './template-texts';
import './project-templates.css';

const TAKEN_FIRST = ['action', 'milestone', 'deliverable'] as const;

export function KeepProjectDialog({ project, projects = [], onClose, onKept }: {
  /** Projet déjà choisi ; sinon il se choisit dans `projects`. */
  project?: { id: string; name: string } | undefined;
  projects?: readonly ProjectSummary[];
  onClose: () => void;
  onKept?: ((t: ProjectTemplate) => void) | undefined;
}) {
  const [sourceId, setSourceId] = useState(project?.id ?? '');
  // Le nom proposé suit le projet choisi tant que la personne n'en a pas tapé un autre.
  const [typed, setTyped] = useState<string | null>(null);
  const title = typed ?? (project?.name ?? projects.find((p) => p.id === sourceId)?.name ?? '').slice(0, PROJECT_TEMPLATE_TITLE_MAX);
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const [withSheet, setWithSheet] = useState(false);
  const [withMeetings, setWithMeetings] = useState(true);
  const [withFlows, setWithFlows] = useState(true);
  // Par personne : les clés des rôles changent quand on décoche un type.
  const [typedLabels, setTypedLabels] = useState<ReadonlyMap<string, string>>(new Map());
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  // Lue une fois par projet : une relecture pendant la saisie déplacerait les rôles.
  const source = useQuery(async () => (sourceId ? { id: sourceId, ...(await readTemplateSource(call as unknown as CopyCall, sourceId)) } : null), [sourceId], () => false);
  const read = source.data?.id === sourceId ? source.data : null;
  // Seulement les types que ce projet emploie : une méthode en a parfois vingt.
  const present = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of read?.read?.source.items ?? []) if (i.deletedAt === null) count.set(i.typeKey, (count.get(i.typeKey) ?? 0) + 1);
    return count;
  }, [read]);
  const types = useMemo(() => (read?.read ? copyableTypes(read.read.source.types, read.read.source.factTypes).filter((t) => present.has(t.key)) : []), [read, present]);
  const typeKeys = useMemo(() => {
    if (chosen) return [...chosen];
    const usual = types.filter((t) => TAKEN_FIRST.some((k) => t.traits.includes(k)));
    return (usual.length > 0 ? usual : types).map((t) => t.key);
  }, [chosen, types]);
  const made = useMemo(() => (read?.read ? templateFromProject({ ...read.read, typeKeys, withSheet, meetings: withMeetings ? read.read.meetings : [], flows: withFlows ? read.read.flows : [] }) : null), [read, typeKeys, withSheet, withMeetings, withFlows]);
  const meetings = read?.read?.meetings.reduce((n, m) => n + (m.repeat?.count ?? 1), 0) ?? 0;
  const flows = read?.read?.flows.length ?? 0;
  const labels = new Map(made?.ok ? made.roles.map((r) => [r.key, typedLabels.get(r.person) ?? r.label] as const) : []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!made?.ok) return;
    const content = nameRoles(made.content, labels);
    const kept = await run(() => call('projecttemplate.create', { title: title.trim(), content }), 'Modèle gardé dans le Studio');
    if (!kept) return;
    onClose();
    onKept?.(kept);
  };
  const problem = read?.refusal ?? (made && !made.ok ? made.message : null);
  const left = made?.ok ? keptOutSentences(made.lost) : [];
  return (
    <Modal
      title="Garder un projet comme modèle"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="project-template-keep-form" disabled={busy || !made?.ok || !title.trim()}>
            Garder le modèle
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? source.error} />
      <form id="project-template-keep-form" onSubmit={submit}>
        {!project && (
          <FormField label="Projet" htmlFor="ptk-project" required>
            <select
              id="ptk-project"
              value={sourceId}
              data-autofocus
              onChange={(e) => {
                setSourceId(e.target.value);
                setChosen(null);
                setTypedLabels(new Map());
              }}
            >
              <option value="">Choisir…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{`${p.name}${p.status === 'closed' ? ' (clôturé)' : p.status === 'archived' ? ' (archivé)' : ''}`}</option>)}
            </select>
          </FormField>
        )}
        {sourceId && !read && !source.error && <Spinner label="Lecture du projet…" />}
        {problem && <p className="rule rule-warning" role="alert">{problem}</p>}
        {read?.read && (
          <>
            <FormField label="Nom du modèle" htmlFor="ptk-title" required>
              <input id="ptk-title" value={title} maxLength={PROJECT_TEMPLATE_TITLE_MAX} onChange={(e) => setTyped(e.target.value)} />
            </FormField>
            <fieldset className="project-template-choices">
              <legend>Que garder ?</legend>
              <div className="project-template-types">
              {types.map((t) => (
                <label className="checkbox" key={t.key}>
                  <input
                    type="checkbox"
                    checked={typeKeys.includes(t.key)}
                    onChange={(e) => setChosen(new Set(e.target.checked ? [...typeKeys, t.key] : typeKeys.filter((k) => k !== t.key)))}
                  />{' '}
                  {t.pluralLabel} <span className="small muted">({present.get(t.key)})</span>
                </label>
              ))}
              {meetings > 0 && (
                <label className="checkbox">
                  <input type="checkbox" checked={withMeetings} onChange={(e) => setWithMeetings(e.target.checked)} /> Réunions <span className="small muted">({meetings})</span>
                </label>
              )}
              {flows > 0 && (
                <label className="checkbox">
                  <input type="checkbox" checked={withFlows} onChange={(e) => setWithFlows(e.target.checked)} /> Automatismes <span className="small muted">({flows})</span>
                </label>
              )}
              </div>
              <label className="checkbox">
                <input type="checkbox" checked={withSheet} onChange={(e) => setWithSheet(e.target.checked)} /> Description et réponses de la fiche du projet
              </label>
            </fieldset>
          </>
        )}
        {made?.ok && (
          <>
            {made.roles.length > 0 && (
              <fieldset className="project-template-choices">
                <legend>Rôles</legend>
                <p className="small muted">Le modèle garde le rôle, jamais le nom de la personne. Donnez le même nom à deux rôles pour les réunir.{(made.content.flows ?? []).some((f) => flowRoles(f.spec).length > 0) && ' Un automatisme qui nomme une personne laissée sans rôle n’est pas gardé.'}</p>
                <ul className="project-template-roles">
                  {made.roles.map((r) => (
                    <li key={r.key}>
                      <label htmlFor={`ptk-role-${r.key}`}>
                        {r.person} {r.profile && <span className="small muted">(profil à pourvoir)</span>} {r.held > 0 && <span className="small muted">({plural(r.held, 'usage', 'usages')})</span>}
                      </label>
                      <input id={`ptk-role-${r.key}`} value={labels.get(r.key)} maxLength={PROJECT_TEMPLATE_ROLE_LABEL_MAX} placeholder="Sans rôle" onChange={(e) => setTypedLabels(new Map(typedLabels).set(r.person, e.target.value))} />
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
            <p role="status" data-testid="project-template-counts">Le modèle aura {contentCounts(nameRoles(made.content, labels))}.</p>
            {made.named.length > 0 && (
              <p className="rule rule-warning" role="status" data-testid="project-template-named">
                <strong>Un texte cite peut-être une personne :</strong> {made.named.slice(0, 5).map((t) => `« ${t} »`).join(', ')}{made.named.length > 5 && ` et ${made.named.length - 5} de plus`}. Corrigez-le ensuite dans le modèle, avant de le donner à d’autres.
              </p>
            )}
            {left.length > 0 && <p className="small muted">Ne sera pas pris : {left.join(' ')}</p>}
            <p className="small muted">
              Les statuts, commentaires, fichiers, réservations, temps passés, formulaires et variantes du planning ne sont pas gardés{meetings > 0 && ', ni les notes, les liens d’accès et les adresses des réunions'}. Relisez ensuite les titres et les textes dans le modèle.
              {inTeam && ' Le modèle reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.'}
            </p>
          </>
        )}
      </form>
    </Modal>
  );
}
