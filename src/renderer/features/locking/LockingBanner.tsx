/** Saisies retrouvées après un verrouillage, et message d'un verrouillage qui n'a pas pu se faire (FDP-04, D-465). */
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { newFormProject, type DraftKind, type UnsavedAbout, type UnsavedCopy, type UnsavedWaiting, type WaitingDraft } from '../../../core/contracts/api/ui';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { afterLeaveGuards, confirmLeaveGuards } from '../../components/leave-guard';
import { onOldNoteRemoved, removeOldNote, takeOldNotes, type OldNote } from '../../components/old-meeting-notes';
import { confirmDropDraft, dropWaitingDraft, useWaitingDrafts } from '../../components/draft-copy';
import { keptCommentText, readKeptComment } from '../../components/kept-comment';
import { useToast } from '../../components/toast';
import { heldByNet } from '../../components/typing-net';
import { installTypingShelter, lockNotice, onCopyLeft, type TypingPlace } from '../../components/typing-shelter';
import { CopyButton } from '../../components/CopyButton';
import { Button } from '../../components/ui';
import { requestDocument, takeRequestedDocument } from '../../shell/menu/document-request';
import { requestMeeting, takeRequestedMeeting } from '../../shell/menu/meeting-request';
import { FORMS_ANCHOR, NavigationContext, type Route } from '../../shell/navigation';
import { formatDateTime } from '../../components/dates';
import './locking.css';

/**
 * Écran affiché : son titre de fenêtre (« Rubrique — Projet — Espace — Project OS », sans les deux derniers) et sa route, réduite à ses
 * mots. Une fiche ou un repère ouverts par un lien n'en font pas partie : la fiche où l'on écrit est notée à part (V-13). L'onglet du projet est celui montré, pas celui du lien.
 */
function placeOf(route: Route | undefined): TypingPlace {
  const tab = route?.kind === 'project' ? document.querySelector<HTMLElement>('[data-project-panel]')?.dataset.projectPanel : undefined;
  const screen = { ...route, itemId: undefined, returnTo: undefined, anchor: undefined, ...(tab ? { tab } : {}) };
  // Nom de l'espace lu dans le menu : il peut contenir « — ». Menu absent : les deux derniers morceaux du titre.
  const end = ` — ${document.querySelector('.sidebar-ws-name')?.textContent?.trim()} — Project OS`;
  const name = document.title.endsWith(end) ? document.title.slice(0, -end.length) : document.title.split(' — ').slice(0, -2).join(' — ');
  const words = Object.entries(screen).filter((x): x is [string, string] => typeof x[1] === 'string' && x[1].length <= 200);
  return {
    name: (name || 'Project OS').slice(0, 300),
    route: route ? Object.fromEntries(words) : null,
    projectId: route?.kind === 'project' ? route.projectId : null,
  };
}

const asText = (c: UnsavedCopy): string => c.fields.map((f) => `${f.label}\n${f.value ?? '(non gardé : à retaper)'}`).join('\n\n');

/** Numéro d'ouverture : une même page demandée deux fois est rouverte à chaque fois. */
let openings = 0;

/** Écran de la fiche où la saisie était en cours ; sans fiche, ou si elle n'existe plus, l'écran d'où elle vient. */
function openingScreen(copy: UnsavedCopy): Route | null {
  const a = copy.about;
  if (!a || a.state === 'gone') return copy.route as Route | null;
  if (a.kind === 'method') return { kind: 'section', key: 'studio', anchor: a.id };
  if (a.projectId === null) return copy.route as Route | null;
  // Supprimé : sa fiche s'ouvre en lecture, avec « Restaurer » ; les listes de réunions et de documents ne le montrent plus.
  if (a.kind === 'item' || a.state === 'trashed') return { kind: 'project', projectId: a.projectId, itemId: a.id };
  return { kind: 'project', projectId: a.projectId, tab: a.kind === 'meeting' ? 'tab:meetings' : 'tab:documents' };
}

/** Dépose la demande de la réunion ou du document, que l'onglet prend à son ouverture, et rend l'écran où aller. */
function openingOf(copy: UnsavedCopy): Route | null {
  const route = openingScreen(copy);
  const a = copy.about;
  if (route?.kind !== 'project' || route.itemId || !a || a.state !== 'present' || a.projectId === null) return route;
  if (a.kind === 'meeting') requestMeeting(a.projectId, a.id);
  if (a.kind === 'document') requestDocument(a.projectId, a.id, '');
  return { ...route, anchor: `saisie-retrouvee-${++openings}` };
}

const nameOf = (a: UnsavedAbout | null): string | null => (a?.title ? (a.kind === 'method' ? `${a.title} v${a.ref}` : `${a.ref} ${a.title}`) : null);

const REMOVED: Record<UnsavedAbout['kind'], string> = {
  item: 'Cet élément a été supprimé depuis.',
  meeting: 'Cette réunion a été supprimée depuis.',
  document: 'Ce document a été supprimé depuis.',
  method: 'Ce brouillon de méthode n’existe plus.',
};

/**
 * `person` : texte d'une autre personne, lu après confirmation ; sans elle, la saisie est à la personne de ce poste. `old` : ancienne note
 * de réunion, gardée sur le poste et non dans l'espace.
 */
function Recovered({ copy, person, old, onGone }: { copy: UnsavedCopy; person?: string; old?: OldNote; onGone: () => void }) {
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const put = (text: string) =>
    call('shell.copyText', { text }).then(
      () => toast.success('Copié : collez-le dans la page.'),
      () => toast.error('Copie impossible', ['Sélectionnez le texte ci-dessus et copiez-le avec Ctrl + C.']),
    );
  const name = nameOf(copy.about);
  const open = () => {
    const go = () => {
      const route = openingOf(copy);
      if (route) nav?.navigate(route);
    };
    // Autre onglet du projet affiché : personne d'autre ne demande avant de quitter une saisie. Une fiche et un autre écran le font eux-mêmes.
    const target = openingScreen(copy);
    if (target?.kind === 'project' && !target.itemId && nav?.route.kind === 'project' && nav.route.projectId === target.projectId) afterLeaveGuards(go);
    else {
      go();
      // L'écran quitté pose sa question : cette demande-ci reçoit la même réponse. Refusée, la fiche n'est plus à ouvrir plus tard.
      const projectId = target?.kind === 'project' ? target.projectId : null;
      if (projectId !== null) void confirmLeaveGuards().then((left) => void (left || (takeRequestedMeeting(projectId), takeRequestedDocument(projectId))));
    }
  };
  const discard = async () => {
    const question = person
      ? { title: `Supprimer le texte de « ${person} » ?`, message: 'Il sera effacé pour de bon : cette personne ne le retrouvera pas. Le Journal notera la suppression, sans le texte.' }
      : old
        ? { title: 'Supprimer cette ancienne note ?', message: `Elle sera effacée pour de bon : copiez d’abord ce que vous voulez garder. ${old.why}` }
        : { title: 'Supprimer cette saisie ?', message: 'Le texte retrouvé sera effacé pour de bon. Vérifiez que vous l’avez repris.' };
    if (!(await askConfirm({ ...question, confirmLabel: 'Supprimer', cancelLabel: 'Garder' }))) return;
    if (old) {
      removeOldNote(old.key);
      onGone();
      return;
    }
    setBusy(true);
    call('ui.discardUnsaved', { id: copy.id, ...(person ? { confirmedOther: true as const } : {}) })
      .then(onGone)
      .catch((e: unknown) => toast.error('Suppression impossible', [String((e as Error).message)]))
      .finally(() => setBusy(false));
  };
  return (
    <section className="banner banner-info unsaved-copy" aria-label={old ? copy.place : `${person ? `Texte de ${person}` : 'Saisie retrouvée'}, ${name ?? copy.place}`} data-unsaved-copy={person ? 'other' : old ? 'old' : 'own'}>
      <p>
        <strong>
          {old
            ? `${copy.place}.`
            : `${person ? `Texte non enregistré de « ${person} »` : 'Saisie retrouvée'} : « ${name ?? copy.place} »${name && copy.place !== copy.about?.title && copy.about?.kind !== 'method' ? ` (${copy.place})` : ''}.`}
        </strong>{' '}
        {copy.about && copy.about.state !== 'present' && `${REMOVED[copy.about.kind]} Vous pouvez encore copier votre texte. `}
        {old
          ? `${old.at ? 'Jamais enregistrée. ' : ''}${old.why}`
          : person
            ? `Écrit le ${formatDateTime(copy.at)}, jamais enregistré. Il attend toujours cette personne sur son poste, sauf si vous le supprimez.`
            : copy.running
              ? `L’application s’est arrêtée pendant que vous écriviez, le ${formatDateTime(copy.at)}. Rien n’a été enregistré à votre place : recopiez ce que vous voulez garder.`
              : copy.authorKnown
                ? `Vous étiez en train d’écrire quand l’Espace de travail s’est verrouillé, le ${formatDateTime(copy.at)}. Rien n’a été enregistré à votre place : recopiez ce que vous voulez garder.`
                : `Quelqu’un était en train d’écrire quand l’Espace de travail s’est verrouillé, le ${formatDateTime(copy.at)}. La version d’alors ne notait pas qui : si ce texte n’est pas à vous, laissez-le.`}
      </p>
      <details className="unsaved-copy-fields" open={copy.fields.length <= 3}>
        <summary>{copy.fields.length > 1 ? `Voir les ${copy.fields.length} champs` : 'Voir le texte'}</summary>
        <dl>
          {copy.fields.map((f, i) => (
            <div key={i}>
              <dt>{f.label}</dt>
              {f.value === null ? (
                <dd className="muted">Mot de passe ou clé : jamais gardé, à retaper.</dd>
              ) : (
                <dd>
                  <span className="unsaved-copy-value">{f.value || '(vidé)'}</span>
                  {f.value && (
                    <Button size="sm" variant="ghost" aria-label={`Copier : ${f.label}`} onClick={() => void put(f.value!)}>
                      Copier
                    </Button>
                  )}
                </dd>
              )}
            </div>
          ))}
        </dl>
      </details>
      <p className="unsaved-copy-actions">
        {copy.route && nav && (
          <Button size="sm" onClick={open}>
            Ouvrir la page
          </Button>
        )}
        {copy.fields.length > 1 && (
          <Button size="sm" onClick={() => void put(asText(copy))}>
            Tout copier
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void discard()}>
          {person ? 'Supprimer ce texte…' : old ? 'Supprimer cette note…' : 'Supprimer cette saisie…'}
        </Button>
      </p>
    </section>
  );
}

/** Annonces déjà fermées depuis le lancement : l'espace se verrouille souvent, la même phrase ne revient pas à chaque réouverture. */
const closedNotices = new Set<string>();

/** Textes non enregistrés d'une autre personne, ou laissés par celle-ci sur un autre poste (V-08) : dits ; celui d'une autre personne n'est montré qu'après confirmation. */
function Waiting({ items, onChange }: { items: readonly UnsavedWaiting[]; onChange: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, redraw] = useState(0);
  const [read, setRead] = useState<readonly UnsavedCopy[]>([]);
  const shown = items.filter((w) => !closedNotices.has(w.id));
  const unread = shown.filter((w) => !w.mine && !read.some((c) => c.id === w.id));
  const close = (list: readonly UnsavedWaiting[]) => {
    for (const w of list) closedNotices.add(w.id);
    redraw((n) => n + 1);
  };
  const claim = (id: string) => {
    setBusy(true);
    call('ui.claimUnsaved', { id })
      .then(onChange)
      .catch((e: unknown) => toast.error('Reprise impossible', [String((e as Error).message)]))
      .finally(() => setBusy(false));
  };
  const readTexts = async (list: readonly UnsavedWaiting[]) => {
    const many = list.length > 1;
    const confirmed = await askConfirm({
      title: `Lire ${many ? 'les textes' : 'le texte'} de « ${list[0]!.person} » ?`,
      message: many
        ? 'Cette personne ne les a pas encore enregistrés. Lire ne change rien : elle les retrouvera sur son poste.'
        : 'Cette personne ne l’a pas encore enregistré. Lire ne change rien : elle le retrouvera sur son poste.',
      confirmLabel: 'Lire',
      cancelLabel: 'Ne pas lire',
      danger: false,
    });
    if (!confirmed) return;
    setBusy(true);
    Promise.all(list.map((w) => call('ui.readOtherUnsaved', { id: w.id, confirmed: true })))
      .then((texts) => setRead((known) => [...known, ...texts]))
      .catch((e: unknown) => {
        toast.error('Lecture impossible', [String((e as Error).message)]);
        onChange();
      })
      .finally(() => setBusy(false));
  };
  const people = [...new Set(unread.map((w) => w.by))].map((by) => unread.filter((w) => w.by === by));
  return (
    <>
      {shown
        .filter((w) => w.mine)
        .map((w) => (
          <section key={w.id} className="banner banner-info unsaved-copy" aria-label="Texte laissé sur un autre ordinateur" data-unsaved-waiting="mine">
            <p>
              <strong>Vous avez laissé un texte non enregistré sur un autre ordinateur</strong>, le {formatDateTime(w.at)}. Reprenez-le ici, ou retrouvez-le là-bas.
            </p>
            <p className="unsaved-copy-actions">
              <Button size="sm" disabled={busy} onClick={() => claim(w.id)}>
                Le reprendre ici
              </Button>
              <Button size="sm" variant="ghost" onClick={() => close([w])}>
                Plus tard
              </Button>
            </p>
          </section>
        ))}
      {read.flatMap((copy) => {
        const waiting = items.find((w) => w.id === copy.id);
        return waiting ? [<Recovered key={copy.id} copy={copy} person={waiting.person} onGone={onChange} />] : [];
      })}
      {people.map((list) => (
        <section key={list[0]!.id} className="banner banner-info unsaved-copy" aria-label={`Texte non enregistré de ${list[0]!.person}`} data-unsaved-waiting="other">
          <p>
            <strong>
              {list.length > 1 ? `${list.length} textes non enregistrés de « ${list[0]!.person} » attendent` : `Un texte non enregistré de « ${list[0]!.person} » attend`} dans cet Espace de travail
            </strong>
            , depuis le {formatDateTime(list[list.length - 1]!.at)}. Cette personne {list.length > 1 ? 'les' : 'le'} retrouvera sur son poste. Rien n’est perdu.
          </p>
          <p className="unsaved-copy-actions">
            <Button size="sm" disabled={busy} onClick={() => void readTexts(list)}>
              {list.length > 1 ? 'Lire ces textes…' : 'Lire ce texte…'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => close(list)}>
              J’ai compris
            </Button>
          </p>
        </section>
      ))}
    </>
  );
}

/**
 * Anciennes notes de réunion que l'espace ouvert ne peut pas reprendre (V-01) : dites en une ligne, montrées à la demande. Tant qu'il en
 * reste une, le poste garde lisible le texte de toutes ; seule la personne les supprime, une à une.
 */
function OldNotes() {
  const toast = useToast();
  const [notes, setNotes] = useState<readonly OldNote[]>([]);
  const [open, setOpen] = useState(false);
  const [, redraw] = useState(0);
  useEffect(() => {
    let live = true;
    // Une note reprise depuis par l'écran de sa réunion ne se dit plus en attente.
    const stop = onOldNoteRemoved((key) => setNotes((list) => list.filter((n) => n.key !== key)));
    void takeOldNotes().then((left) => live && setNotes(left));
    return () => {
      live = false;
      stop();
    };
  }, []);
  const shown = notes.filter((n) => !closedNotices.has(n.key));
  if (shown.length === 0) return null;
  const many = shown.length > 1;
  const gone = (key: string) => {
    if (notes.every((n) => n.key === key)) toast.success('Plus aucune ancienne note n’attend ici.');
  };
  return (
    <>
      <section className="banner banner-info unsaved-copy" aria-label="Anciennes notes de réunion" data-old-notes>
        <p>
          <strong>{many ? `${shown.length} anciennes notes de réunion attendent sur ce poste.` : 'Une ancienne note de réunion attend sur ce poste.'}</strong>{' '}
          {many
            ? 'Gardées en clair par une version précédente, elles ne peuvent pas être reprises ici pour l’instant. Copiez ce qui vous sert, et supprimez celles dont vous n’avez plus besoin.'
            : 'Gardée en clair par une version précédente, elle ne peut pas être reprise ici pour l’instant. Copiez ce qui vous sert, et supprimez-la si vous n’en avez plus besoin.'}{' '}
          Tant qu’il en reste une, le texte des anciennes notes reste lisible dans les fichiers de l’application.
        </p>
        <p className="unsaved-copy-actions">
          {!open && (
            <Button size="sm" onClick={() => setOpen(true)}>
              {many ? 'Voir ces notes' : 'Voir cette note'}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              for (const n of shown) closedNotices.add(n.key);
              redraw((x) => x + 1);
            }}
          >
            Plus tard
          </Button>
        </p>
      </section>
      {open &&
        shown.map((n) => (
          <Recovered
            key={n.key}
            old={n}
            copy={{ id: n.key, place: `Ancienne note de réunion${n.at ? `, écrite le ${formatDateTime(n.at)}` : ''}`, route: null, about: null, fields: n.fields, at: n.at ?? '', authorKnown: true, running: false }}
            onGone={() => gone(n.key)}
          />
        ))}
    </>
  );
}

const DRAFT_TABS = { form: 'tab:forms', survey: 'tab:surveys', analysis: 'tab:analyses' } as const;
const OPEN_LABELS: Partial<Record<DraftKind, string>> = { document: 'Ouvrir le document', comment: 'Ouvrir la fiche', method: 'Ouvrir la méthode', form: 'Voir les formulaires', survey: 'Ouvrir le sondage', analysis: 'Ouvrir l’analyse' };
const titled = (d: Pick<WaitingDraft, 'ref' | 'title'>): string => [d.ref, d.title].filter(Boolean).join(' ');
/** Ce qui s'écrivait, dit avec son nom (D-1401). */
const HELD_NAMES: Partial<Record<DraftKind, string>> = { form: 'le formulaire', survey: 'le sondage', analysis: 'l’analyse', 'project-template': 'le modèle de projet', 'work-template': 'le modèle' };

/** Texte d'un commentaire dont l'élément a été supprimé depuis : aucune fiche où le reprendre, il se lit et se copie ici. */
function LostComment({ id }: { id: string }) {
  const kept = useQuery(() => call('ui.readDraft', { id }), [id], () => false);
  if (!kept.data) return null;
  const text = keptCommentText(readKeptComment(kept.data.content));
  return (
    <p className="unsaved-copy-lost">
      <span className="unsaved-copy-value">{text}</span>
      <CopyButton text={text} label="Copier" name="Copier : votre commentaire" />
    </p>
  );
}

/**
 * Documents dont l'écriture a été coupée par un arrêt de l'application : dits à la réouverture. La reprise elle-même se fait dans le
 * document, où la personne voit ce qu'elle reprend. Un brouillon de méthode se retrouve en ouvrant la méthode dans le Studio, un commentaire
 * dans la fiche, un formulaire dans la liste des formulaires.
 */
function InterruptedDrafts() {
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const [, redraw] = useState(0);
  const shown = useWaitingDrafts().drafts.filter((d) => !closedNotices.has(d.id));
  const open = (d: (typeof shown)[number]) =>
    afterLeaveGuards(() => {
      if (d.kind === 'template') {
        nav?.navigate({ kind: 'section', key: 'documents', anchor: `modele-${d.subjectId}` });
        return;
      }
      if (d.kind === 'message') {
        nav?.navigate({ kind: 'section', key: 'documents', anchor: `message-${d.subjectId}` });
        return;
      }
      if (d.kind === 'diagram') {
        nav?.navigate({ kind: 'section', key: 'diagram-templates', anchor: `modele-${d.subjectId}` });
        return;
      }
      if (d.kind === 'project-template' || d.kind === 'work-template') {
        nav?.navigate({ kind: 'section', key: `${d.kind}s`, anchor: `modele-${d.subjectId}` });
        return;
      }
      if (d.kind === 'form' && d.projectId === null) {
        nav?.navigate({ kind: 'section', key: 'requests', anchor: FORMS_ANCHOR });
        return;
      }
      if (d.projectId === null) {
        nav?.navigate({ kind: 'section', key: 'studio', anchor: d.subjectId });
        return;
      }
      if (d.kind === 'form' || d.kind === 'survey' || d.kind === 'analysis') {
        nav?.navigate({ kind: 'project', projectId: d.projectId, tab: DRAFT_TABS[d.kind], anchor: d.subjectId });
        return;
      }
      if (d.kind === 'comment') {
        nav?.navigate({ kind: 'project', projectId: d.projectId, itemId: d.subjectId });
        return;
      }
      requestDocument(d.projectId, d.subjectId, '');
      nav?.navigate({ kind: 'project', projectId: d.projectId, tab: 'tab:documents', anchor: `brouillon-${++openings}` });
    });
  const discard = async (d: (typeof shown)[number]) => {
    if (!(await confirmDropDraft(d))) return;
    await dropWaitingDraft(d.id).catch((e: unknown) => toast.error('Suppression impossible', [String((e as Error).message)]));
  };
  const said = (d: (typeof shown)[number]) => {
    if (d.kind === 'comment') return { what: `Vous étiez en train d’écrire un commentaire sur « ${titled(d)} ».`, rest: 'est gardé, il n’est pas publié.' };
    // Gardé aussi quand l'Espace de travail se verrouille : la phrase vaut pour les deux.
    if (d.kind in HELD_NAMES) return { what: `Vous étiez en train d’écrire ${newFormProject(d.subjectId) === undefined ? `${HELD_NAMES[d.kind]} « ${d.title} »` : 'un nouveau formulaire'}.`, rest: 'est gardé, il n’est pas enregistré.' };
    return { what: `L’application s’est arrêtée pendant que vous écriviez « ${titled(d)} ».`, rest: 'est gardé.' };
  };
  return (
    <>
      {shown.map((d) => (
        <section key={d.id} className="banner banner-info unsaved-copy" aria-label={`Brouillon de ${titled(d)}`} data-interrupted-draft={d.subjectId}>
          <p>
            <strong>{said(d).what}</strong> {d.gone && `${REMOVED.item} Vous pouvez encore copier votre texte. `}Votre texte du {formatDateTime(d.at)} {said(d).rest}
          </p>
          {d.gone && <LostComment id={d.id} />}
          <p className="unsaved-copy-actions">
            {nav && !d.gone && (
              <Button size="sm" onClick={() => open(d)}>
                {OPEN_LABELS[d.kind] ?? 'Ouvrir le modèle'}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                closedNotices.add(d.id);
                redraw((x) => x + 1);
              }}
            >
              Plus tard
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void discard(d)}>
              Supprimer…
            </Button>
          </p>
        </section>
      ))}
    </>
  );
}

export function LockingBanner() {
  const route = useContext(NavigationContext)?.route;
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => installTypingShelter(() => placeOf(routeRef.current)), []);
  const notice = useSyncExternalStore(lockNotice.subscribe, lockNotice.get, lockNotice.get);
  const copies = useQuery(() => call('ui.unsaved'), [], () => false);
  const waiting = useQuery(() => call('ui.unsavedWaiting'), [], () => false);
  const reloadAll = () => {
    copies.reload();
    waiting.reload();
  };
  const reload = useRef(reloadAll);
  reload.current = reloadAll;
  useEffect(() => onCopyLeft(() => reload.current()), []);
  return (
    <>
      {notice !== null && (
        <div className="banner banner-warning" role="alert" data-lock-failed>
          <strong>L’Espace de travail ne s’est pas verrouillé.</strong>{' '}
          {notice.why === 'later'
            ? 'Un enregistrement, une projection, une sauvegarde ou un autre travail est en cours. Attendez sa fin ou arrêtez-le, puis cliquez de nouveau sur le cadenas.'
            : `Une saisie en cours (« ${notice.at} ») n’a pas pu être mise à l’abri : l’Espace de travail est resté ouvert pour ne pas la perdre. Enregistrez-la ou fermez-la ; l’Espace de travail se verrouillera la prochaine fois.`}{' '}
          <Button size="sm" variant="ghost" onClick={lockNotice.close}>
            J’ai compris
          </Button>
        </div>
      )}
      {(copies.data ?? []).filter((c) => !heldByNet(c.id)).map((c) => (
        <Recovered key={c.id} copy={c} onGone={copies.reload} />
      ))}
      <InterruptedDrafts />
      <Waiting items={waiting.data ?? []} onChange={reloadAll} />
      <OldNotes />
    </>
  );
}
