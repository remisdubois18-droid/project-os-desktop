/** Aperçu d'une version de modèle, avec des données d'exemple, un projet que le modèle sert ou une réunion : sur sa fiche et dans l'éditeur. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TemplateVersion } from '../../../core/contracts/api/documents';
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { servedProjects } from '../../../core/documents/template-serving';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { ViewerContentView } from '../../components/viewer/DocumentViewer';
import { helpNeeded, LibreOfficeHelp } from '../../components/viewer/LibreOfficeHelp';
import { isPresentationName, VIEWER_WAIT, VIEWER_WAIT_CONVERTED } from '../../components/viewer/viewer-text';
import { MOTS } from './mots-modeles';

export interface MeetingsRead {
  rows: (MeetingSummary & { projectName: string })[];
  /** Projets non lus : dits sous la liste. */
  failed: number;
}

/** Réunions de tous les projets, pour un modèle de compte rendu : réunion d'exemple des données à relier, réunion de l'aperçu. */
export function useMeetings(enabled: boolean) {
  return useQuery<MeetingsRead>(
    async () => {
      if (!enabled) return { rows: [], failed: 0 };
      const projects = await call('projects.list');
      const lists = await Promise.all(projects.map((pr) => call('meetings.list', { projectId: pr.id }).then((l) => l.map((m) => ({ ...m, projectName: pr.name })), () => null)));
      return { rows: lists.flatMap((l) => l ?? []), failed: lists.filter((l) => l === null).length };
    },
    [enabled],
  );
}

export const unreadProjects = (failed: number) => `Réunions non lues dans ${plural(failed, 'projet', 'projets')} : elles manquent dans cette liste.`;

interface Source {
  versionId: string;
  projectId?: string;
  meetingId?: string;
}

/** Pages du document rempli, telles qu'il s'imprimera (D-675) ; `onMissing` : elles ne peuvent pas être montrées, le texte prend leur place. */
function TemplatePages({ source, bindings, onMissing }: { source: Source; bindings: TemplateVersion['bindings']; onMissing: (missing: boolean) => void }) {
  const [unreadable, setUnreadable] = useState<string | null>(null);
  const view = useQuery(() => call('documents.viewTemplate', source), [source, bindings], () => false, { long: true });
  const { error } = view;
  const help = helpNeeded(error);
  const missing = error !== null || unreadable !== null;
  useEffect(() => onMissing(missing), [missing, onMissing]);
  if (help) return <LibreOfficeHelp state={help.state} family={help.family} onFound={view.reload} />;
  if (missing) return <ErrorBanner error={error ?? { message: unreadable! }} />;
  if (view.loading || !view.data) {
    return (
      <div role="status" aria-live="polite" data-template-pages-loading>
        <p>{VIEWER_WAIT}</p>
        <p className="small muted">{VIEWER_WAIT_CONVERTED}</p>
      </div>
    );
  }
  return (
    <div className="template-pages" data-testid="template-pages">
      <ViewerContentView content={{ kind: 'pdf', ...view.data }} presentation={isPresentationName(view.data.fileName)} alt="Aperçu du modèle" onError={setUnreadable} />
    </div>
  );
}

/**
 * `version` : ses correspondances suffisent ; une autre valeur relit l'aperçu. `pages` : les pages se montrent d'elles-mêmes ; sinon un
 * bouton les demande, leur préparation prenant quelques secondes.
 */
export function PreviewPanel({ version, methodKey, minutes = false, pages = false, real = false, meetings }: { pages?: boolean; /** Montre d'abord un vrai projet, s'il y en a un. */ real?: boolean; version: Pick<TemplateVersion, 'id' | 'bindings'>; methodKey: string | null; minutes?: boolean; meetings: { data: MeetingsRead | undefined; loading: boolean } }) {
  const [projectId, setProjectId] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const [asPages, setAsPages] = useState(pages);
  const [noPages, setNoPages] = useState(false);
  // Seulement les projets que ce modèle sert (sa méthode et ses copies) : les autres seraient refusés à l'aperçu (D-672).
  const projects = useQuery(async () => {
    if (!methodKey) return [];
    const [all, methods] = await Promise.all([call('projects.list'), call('methods.list')]);
    return servedProjects(methodKey, all, methods);
  }, [methodKey]);
  const offered = useRef(!real);
  useEffect(() => {
    if (offered.current || !projects.data) return;
    offered.current = true;
    if (projects.data[0]) setProjectId(projects.data[0].id);
  }, [projects.data]);
  const published = (meetings.data?.rows ?? []).filter((m) => m.minutesVersion !== null);
  const source = useMemo(
    (): Source | null => (minutes ? (meetingId ? { versionId: version.id, meetingId } : null) : { versionId: version.id, ...(projectId ? { projectId } : {}) }),
    [version.id, projectId, meetingId, minutes],
  );
  // Modèle de compte rendu : aperçu sur une réunion dont le compte rendu est publié (jamais sur un projet ni des données d'exemple).
  const preview = useQuery(
    () => (source ? call('documents.previewTemplate', source) : Promise.resolve(null)),
    [source, version.bindings],
  );
  const p = preview.data;
  return (
    <section className="documents-block" aria-labelledby={`documents-preview-${version.id}`}>
      <h3 id={`documents-preview-${version.id}`}>Aperçu</h3>
      {minutes ? (
        <FormField label="Réunion de l’aperçu" htmlFor={`documents-preview-meeting-${version.id}`} hint={meetings.data?.failed ? unreadProjects(meetings.data.failed) : 'Dernière version publiée du compte rendu de la réunion choisie.'}>
          <select id={`documents-preview-meeting-${version.id}`} value={meetingId} onChange={(e) => setMeetingId(e.target.value)}>
            <option value="">{meetings.loading ? 'Chargement…' : meetings.data && published.length + meetings.data.failed === 0 ? 'Aucune réunion avec un compte rendu publié' : 'Choisir une réunion…'}</option>
            {published.map((m) => (
              <option key={m.item.id} value={m.item.id}>
                {m.item.ref} — {m.item.title} ({m.projectName}, v{m.minutesVersion})
              </option>
            ))}
          </select>
        </FormField>
      ) : (
        <FormField label="Données de l’aperçu" htmlFor={`documents-preview-source-${version.id}`}>
          <select id={`documents-preview-source-${version.id}`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{MOTS.donneesExemple}</option>
            {(projects.data ?? []).map((pr) => (
              <option key={pr.id} value={pr.id}>
                Projet « {pr.name} »
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ErrorBanner error={preview.error} />
      {!p && preview.loading && !(minutes && !meetingId) && <Spinner />}
      {p && (
        <>
          {p.report.missing.length > 0 && (
            <div className="banner banner-warning" role="status">
              {MOTS.valeursAbsentes(p.report.missing.length)} dans le document : {p.report.missing.map((m) => m.label).join(', ')}.
            </div>
          )}
          {MOTS.partiesCachees(p.report.parts ?? []) && <p className="small" data-hidden-parts>{MOTS.partiesCachees(p.report.parts ?? [])}</p>}
          {asPages && source && <TemplatePages key={JSON.stringify(source)} source={source} bindings={version.bindings} onMissing={setNoPages} />}
          {!asPages && <Button size="sm" onClick={() => setAsPages(true)} data-testid="template-see-pages">Voir la mise en page</Button>}
          {asPages && noPages && <p className="small muted">En attendant, voici le texte du document rempli.</p>}
          {(!asPages || noPages) && (
            <div className="documents-preview" aria-label="Texte du document rendu">
              {p.paragraphs.map((t, i) => (
                <p key={i}>{t || ' '}</p>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
