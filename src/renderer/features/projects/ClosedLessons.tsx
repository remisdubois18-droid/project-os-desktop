/**
 * Encart « Enseignements des projets clos » de « Nouveau projet » (x-e, EXT-E4 ; D-309, puis D-805) : le registre des enseignements des projets
 * clos ou archivés de la même méthode, puis leurs bilans et retours d'expérience. À lire avant de démarrer ; rien n'est recopié.
 */
import { useContext, useEffect, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { plural } from '../../../core/domain/text';
import { call } from '../../api/client';
import { Button, Spinner } from '../../components/ui';
import { requestDocument } from '../../shell/menu/document-request';
import { NavigationContext } from '../../shell/navigation';
import { readClosedLessons, readRegisterLessons, type ClosedLesson, type LessonReads, type RegisterLesson, type RegisterLessons, type RegisterReads } from './closed-lessons';
import './closed-lessons.css';

const LESSON_READS: LessonReads = {
  projects: () => call('projects.list', { status: ['closed', 'archived'] }),
  documents: (projectId) => call('documents.list', { projectId }),
};

/** Une version de méthode ne se lit qu'une fois, même si plusieurs projets clos la suivent. */
function registerReads(projects: LessonReads['projects']): RegisterReads {
  const methods = new Map<string, Promise<MethodDefinition>>();
  return {
    projects,
    method: ({ methodKey: key, methodVersion: version }) => {
      const id = `${key}@${version}`;
      const read = methods.get(id) ?? call('methods.get', { key, version }).then((m) => m.definition);
      methods.set(id, read);
      return read;
    },
    items: (projectId, typeKeys) => call('items.list', { projectId, typeKeys }),
  };
}

export const LESSONS_TITLE = 'Enseignements des projets clos de cette méthode';
export const LESSONS_NONE = 'Aucun enseignement, bilan ni retour d’expérience dans les projets clos de cette méthode.';
export const LESSONS_FAILED = 'Les enseignements des projets clos n’ont pas pu être lus. Rouvrez « Nouveau projet » pour réessayer.';
export const LESSONS_PARTIAL = 'Une partie des enseignements n’a pas pu être lue. Rouvrez « Nouveau projet » pour réessayer.';

const NO_REGISTER: RegisterLessons = { lessons: [], more: [] };

export interface ClosedLessonsViewProps {
  lessons: ClosedLesson[] | null;
  register?: RegisterLessons | undefined;
  failed: boolean;
  /** Une des deux lectures a échoué : l'autre reste montrée. */
  partial?: boolean | undefined;
  /** Absents : aucune navigation possible, les boutons ne sont pas proposés. */
  onOpen?: ((l: ClosedLesson) => void) | undefined;
  onOpenItem?: ((l: RegisterLesson) => void) | undefined;
  onOpenRegister?: ((m: RegisterLessons['more'][number]) => void) | undefined;
}

/** Vue de l'encart (sans état propre). */
export function ClosedLessonsView({ lessons, register = NO_REGISTER, failed, partial, onOpen, onOpenItem, onOpenRegister }: ClosedLessonsViewProps) {
  return (
    <section className="closed-lessons" aria-label={LESSONS_TITLE} data-testid="closed-lessons">
      <h3>{LESSONS_TITLE}</h3>
      {failed ? (
        <p className="muted small">{LESSONS_FAILED}</p>
      ) : lessons === null ? (
        <Spinner />
      ) : lessons.length + register.lessons.length === 0 && !partial ? (
        <p className="muted small">{LESSONS_NONE}</p>
      ) : (
        <>
          {partial && <p className="muted small">{LESSONS_PARTIAL}</p>}
          <p className="muted small">À lire avant de démarrer : rien n’est recopié dans le nouveau projet.</p>
          {register.lessons.length > 0 && (
            <ul className="closed-lessons-list" data-testid="closed-lessons-register">
              {register.lessons.map((l) => (
                <li key={l.itemId} data-lesson-item={l.ref}>
                  <span>
                    <strong>{l.title}</strong> <span className="muted small">({l.projectName}, <span className="ref">{l.ref}</span>)</span>
                    {l.description && <span className="closed-lessons-text">{l.description}</span>}
                    {l.advice.map((a) => (
                      <span key={a.label} className="closed-lessons-text">
                        {a.label} : {a.text}
                      </span>
                    ))}
                  </span>{' '}
                  {onOpenItem && (
                    <Button size="sm" onClick={() => onOpenItem(l)} aria-label={`Ouvrir l’enseignement « ${l.title} » du projet ${l.projectName}`}>
                      Ouvrir
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {register.more.map((m) => (
            <p key={m.projectId} className="muted small" data-lesson-more={m.projectId}>
              {plural(m.count, 'autre enseignement', 'autres enseignements')} dans « {m.projectName} ».{' '}
              {onOpenRegister && (
                <button type="button" className="link-button" aria-label={`${m.viewKey ? 'Ouvrir son registre' : 'Ouvrir ce projet'} : ${m.projectName}`} onClick={() => onOpenRegister(m)}>
                  {m.viewKey ? 'Ouvrir son registre' : 'Ouvrir ce projet'}
                </button>
              )}
            </p>
          ))}
          {lessons.length > 0 && (
            <ul className="closed-lessons-list">
              {lessons.map((l) => (
                <li key={l.documentId} data-lesson={l.ref}>
                  <span>
                    {l.projectName} — <span className="ref">{l.ref}</span> {l.title} <span className="muted small">(version {l.version})</span>
                  </span>{' '}
                  {onOpen && (
                    <Button size="sm" onClick={() => onOpen(l)} aria-label={`Ouvrir « ${l.title} » du projet ${l.projectName}`}>
                      Ouvrir
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Encart des enseignements pour la méthode choisie. « Ouvrir » mène à la fiche de l'enseignement, ou à l'onglet « Documents » du projet clos,
 * document et dernière version choisis (demande `requestDocument`, la même que la recherche globale) ; la garde de sortie du formulaire s'applique.
 */
export function ClosedLessons({ methodKey }: { methodKey: string }) {
  const nav = useContext(NavigationContext);
  const [state, setState] = useState<{ key: string; lessons: ClosedLesson[] | null; register: RegisterLessons; failed: boolean; partial: boolean }>({ key: methodKey, lessons: null, register: NO_REGISTER, failed: false, partial: false });
  useEffect(() => {
    let live = true;
    setState({ key: methodKey, lessons: null, register: NO_REGISTER, failed: false, partial: false });
    const closed = LESSON_READS.projects();
    const projects = () => closed;
    void Promise.allSettled([readClosedLessons(methodKey, { ...LESSON_READS, projects }), readRegisterLessons(methodKey, registerReads(projects))]).then(
      ([docs, items]) => {
        const missed = [docs, items].filter((r) => r.status === 'rejected').length;
        if (!live) return;
        setState({ key: methodKey, lessons: docs.status === 'fulfilled' ? docs.value : [], register: items.status === 'fulfilled' ? items.value : NO_REGISTER, failed: missed === 2, partial: missed === 1 });
      },
    );
    return () => {
      live = false;
    };
  }, [methodKey]);
  const open = async (l: ClosedLesson) => {
    if (!nav) return;
    // Dernière version ; si elle n'est pas lue, l'onglet « Documents » s'ouvre sans document choisi.
    let versionId: string | null = null;
    try {
      const d = await call('documents.get', { documentId: l.documentId });
      versionId = (d.versions.find((x) => x.version === d.currentVersion) ?? d.versions.at(-1))?.id ?? null;
    } catch {
      versionId = null;
    }
    // Même demande que la recherche globale (`requestDocument`, consommée une fois par l'onglet « Documents » de ce projet) ;
    // `requestOpening` de la recherche n'est pas importable ici (frontière des modules d'interface).
    if (versionId) requestDocument(l.projectId, l.documentId, versionId);
    nav.navigate({ kind: 'project', projectId: l.projectId, tab: 'tab:documents' });
  };
  const current = state.key === methodKey;
  const lessons = current ? state.lessons : null;
  // NOV-09 : rien à lire (aucun projet clos, cas du premier projet) : l'encart ne s'affiche pas.
  if (lessons !== null && lessons.length + state.register.lessons.length === 0 && !state.failed && !state.partial) return null;
  return (
    <ClosedLessonsView
      lessons={lessons}
      register={current ? state.register : undefined}
      failed={current && state.failed}
      partial={current && state.partial}
      onOpen={nav ? (l) => void open(l) : undefined}
      onOpenItem={nav ? (l) => nav.navigate({ kind: 'project', projectId: l.projectId, itemId: l.itemId }) : undefined}
      onOpenRegister={nav ? (m) => nav.navigate({ kind: 'project', projectId: m.projectId, ...(m.viewKey ? { tab: `view:${m.viewKey}` } : {}) }) : undefined}
    />
  );
}
