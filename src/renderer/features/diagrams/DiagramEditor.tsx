/**
 * Éditeur d'un schéma (chantier SCHEMAS, UC-16 et UC-21) : dessin (canevas), plan du schéma, panneau du nœud choisi.
 *
 * - Le modèle édité est celui du produit ; chaque geste passe par une opération pure (`model-ops.ts`) qui le revalide.
 * - **Clavier seul** : le plan du schéma (liste) porte la sélection ; Alt + N ajoute, F2 renomme, Alt + L relie, Alt + flèches
 *   déplacent, Suppr supprime, Ctrl + Z annule, Ctrl + S enregistre. Chaque changement est annoncé (zone `aria-live`).
 * - Le plan est toujours présent : c'est l'équivalent lisible par un lecteur d'écran.
 * - Enregistrer fait une **nouvelle version** du document (`baseVersion` : la version ouverte) ; un refus (version plus récente,
 *   borne) est affiché tel quel et rien n'est perdu à l'écran.
 * - Tout libellé est du texte : collage ou dépôt d'une image ou d'un contenu mis en forme refusé (le texte simple d'un contenu
 *   mis en forme est seul gardé).
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { DIAGRAM_COLORS, DIAGRAM_LIMITS, displayLabel, isTreeKind, newerDiagramFormat, outlineEntries, PROCEDURE_PROBLEM_LABELS, procedureIssues, SHAPE_NAMES, treeLinksTitle, type DiagramColor, type DiagramModel, type DiagramShape } from '../../../core/diagrams';
import { toApiError, type ApiError } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { DraftNotKept, ownCopy, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { DIAGRAM_COLOR_LABELS, DIAGRAM_KIND_LABELS } from './kinds';
import { CheckPanel, LinkPanel, RouteSelect, SeveralPanel, ShapePalette } from './EditorParts';
import { addBranch, addFree, allElbow, arranged, type LayoutWay, cleanLabel, linkNodes, MOVE_BIG_STEP, MOVE_STEP, moveNode, placeNode, removeNode, renameNode, setAllRoutes, setLinkLabel, setLinkRoute, setNodeColor, setNodeDetail, setNodeItem, unlinkNodes, type OpResult } from './model-ops';
import { addNext, addShape, CLIP_TYPE, clipOf, clipText, duplicateMany, hasNext, moveMany, pasteClip, readClip, removeMany, withBranches } from './several-ops';
import { plainLines } from './whiteboard-ops';
import { placeOf } from './diagram-place';
import { isInDialog } from './in-dialog';
import { KeepAsTemplate } from './KeepAsTemplate';
import { olderOpenSentence, RESTART_LABEL } from './open-latest-valid';
import { linkableTasks, TASK_UNAVAILABLE, taskLabeler } from './task-labels';
import { ShownDataPanel } from './ShownDataPanel';
import { taskFacts } from './task-facts';
import { isWhiteboardImageTransfer } from './whiteboard-image-input';
import type { WhiteboardOpened } from './WhiteboardEditor';
import './diagrams.css';
import { plural } from '../../../core/domain/text';
import { projectWritable } from '../../../core/domain/project-writable';

const DiagramCanvas = lazy(() => import('../../components/diagram/DiagramCanvas'));
// TABLEAU-BLANC (TB-5) : un tableau blanc a son propre éditeur, chargé à la demande (aucun import statique en retour).
const WhiteboardEditor = lazy(() => import('./WhiteboardEditor'));

const KIND_WORDS: Readonly<Record<DiagramModel['kind'], { add: string; newOne: string; addFree: string; freeOne: string; chosen: string; label: string; remove: string }>> = {
  mindmap: { add: 'Ajouter une branche', newOne: 'Nouvelle idée', addFree: 'Ajouter une idée libre', freeOne: 'Idée libre', chosen: 'Idée choisie', label: 'Libellé', remove: 'Supprimer l’idée' },
  procedure: { add: 'Ajouter une étape', newOne: 'Nouvelle étape', addFree: 'Ajouter une étape libre', freeOne: 'Étape libre', chosen: 'Forme choisie', label: 'Libellé', remove: 'Supprimer la forme' },
  orgchart: { add: 'Ajouter une personne', newOne: 'Nouvelle personne', addFree: 'Ajouter une personne en haut', freeOne: 'Nouvelle personne', chosen: 'Personne choisie', label: 'Nom', remove: 'Retirer la personne' },
};
const UNDO_MAX = 50;
const PASTE_REFUSED = 'Collage refusé : une image ou un fichier ne se colle pas dans un schéma. Saisissez du texte.';
const PASTE_PLAIN = 'Mise en forme retirée : seul le texte a été collé.';
const NO_SIDE: readonly ('right' | 'bottom')[] = [];
const DROP_REFUSED = 'Dépôt refusé : un schéma ne reçoit ni image, ni fichier, ni contenu mis en forme.';

interface Loaded {
  title: string;
  /** Dernière version connue : son identifiant dit d'où part l'enregistrement, son numéro la nomme. */
  baseVersion: number;
  baseVersionId: string;
}

/**
 * Version ancienne ouverte (la dernière n'est pas lisible ici). Lecture seule à l'ouverture, jamais « modifié » ; `newerFormat` :
 * la dernière a été écrite par une version plus récente de l'application, rien n'est enregistré ; sinon `restarted` vaut vrai
 * après le geste explicite « Repartir de cette version », seul chemin vers un enregistrement depuis elle.
 */
interface OlderOpen {
  opened: number;
  skipped: number[];
  latest: number;
  newerFormat: number | null;
  restarted: boolean;
}

/** Emplacement de ce que la procédure (T3) et les exports ajoutent à l'éditeur, sans qu'il les connaisse. */
export interface EditorExtras {
  /** Champs propres à la sorte du schéma, dans le panneau du nœud choisi. */
  nodeFields?(p: { model: DiagramModel; selectedId: string; readOnly: boolean; apply(op: OpResult): void }): ReactNode;
  /** Panneaux de plus dans la colonne (couloirs…). */
  panels?(p: { model: DiagramModel; selectedId: string | null; readOnly: boolean; apply(op: OpResult): void }): ReactNode;
  /** Boutons d'export ; `dirty` : des changements ne sont pas enregistrés (l'export part de la version enregistrée). */
  exports?(p: { documentId: string; title: string; version: number; versionId: string; dirty: boolean; model: DiagramModel }): ReactNode;
  /** Actions de plus sur le nœud choisi (créer une tâche depuis la branche…). */
  nodeActions?(p: { ctx: ProjectContext; model: DiagramModel; selectedId: string; readOnly: boolean; dirty: boolean; documentId: string; baseVersion: number; baseVersionId: string; apply(op: OpResult, base?: DiagramModel): void; current(): DiagramModel | null; saved(model: DiagramModel, version: number, versionId: string, base: DiagramModel): void; announce(message: string): void }): ReactNode;
}

/** `ctx` absent : un modèle du Studio (D-687), sans tâche ni export ; `documentId` est alors l'identifiant du modèle. */
export function DiagramEditor({ ctx, documentId, onClose, extras = {} }: { ctx: ProjectContext | null; documentId: string; onClose: () => void; extras?: EditorExtras }) {
  const place = placeOf(ctx);
  const toast = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [model, setModel] = useState<DiagramModel | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  // TABLEAU-BLANC (TB-5) : tableau blanc lu, passé tel quel à son éditeur (renvoi) ; jamais dans `model`.
  const [whiteboard, setWhiteboard] = useState<WhiteboardOpened | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [undo, setUndo] = useState<DiagramModel[]>([]);
  const [redo, setRedo] = useState<DiagramModel[]>([]);
  /** Compte des dispositions automatiques : à chacune, le dessin est recadré. */
  const [laidOut, setLaidOut] = useState(0);
  /** Modifié depuis le dernier enregistrement (ou l'ouverture) ; un libellé en cours de saisie est à part (`draftPending`). */
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Formes choisies, dans l'ordre (D-960) ; `selectedId` : la seule choisie. */
  const [selection, setSelection] = useState<readonly string[]>([]);
  const selectedId = selection.length === 1 ? selection[0]! : null;
  /** Flèche choisie (D-961) : jamais en même temps qu'une forme. */
  const [link, setLink] = useState<{ from: string; to: string } | null>(null);
  const setSelectedId = (id: string | null) => {
    setLink(null);
    setSelection(id === null ? [] : [id]);
  };
  /** Ligne du plan atteinte avec Ctrl + flèches, sans être choisie. */
  const [planAt, setPlanAt] = useState<string | null>(null);
  /** Contrôle de la procédure ouvert (D-962). */
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [mayWrite, setMayWrite] = useState(false);
  // Version ancienne ouverte (dernière version non lisible ici) : la phrase reste affichée jusqu'à un enregistrement.
  const [older, setOlder] = useState<OlderOpen | null>(null);
  // Saisie en cours du libellé, attachée à son nœud : un autre nœud choisi montre aussitôt son propre libellé (même rendu).
  const [labelDraft, setLabelDraft] = useState<{ id: string; text: string } | null>(null);
  // Saisie en cours du libellé d'un lien (champ tenu par le modèle : Ctrl + Z le ramène à l'écran).
  const [linkDraft, setLinkDraft] = useState<{ from: string; to: string; text: string } | null>(null);
  // Saisie en cours de la fonction d'une personne (organigramme), tenue comme le libellé.
  const [detailDraft, setDetailDraft] = useState<{ id: string; text: string } | null>(null);
  // Demande de renommage du nœud choisi (après un ajout, ou F2) : le champ reçoit le focus dès le rendu suivant.
  const [renameAsk, setRenameAsk] = useState(0);
  const [linkTarget, setLinkTarget] = useState('');
  const labelInput = useRef<HTMLInputElement>(null);
  // Échap sur le libellé : la saisie est abandonnée. Le focus quitte alors le champ ; cette perte du focus ne doit pas la valider.
  const labelAbandoned = useRef(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const linkSelect = useRef<HTMLSelectElement>(null);
  const plan = useRef<HTMLUListElement>(null);
  // Modèle et sélection à jour, sans attendre le rendu : lus par ce qui se termine plus tard (enregistrement, disposition).
  const latest = useRef<{ model: DiagramModel | null; selection: readonly string[] }>({ model: null, selection: [] });
  const projectId = ctx?.project.id;

  // Chargement : lecture validée par le service. Un fichier refusé (contenu non valide) donne un message, jamais un écran cassé.
  useEffect(() => {
    let current = true;
    setLoaded(null);
    setModel(null);
    setLoadError(null);
    setWhiteboard(null);
    void (async () => {
      try {
        const { read, skipped, newerFormat, mayWrite: writable } = await place.open(documentId);
        if (!current) return;
        // Renvoi posé avant `setModel` : un tableau blanc va à son éditeur, avec la lecture déjà faite (aucune seconde lecture).
        if (read.content.kind === 'whiteboard') {
          setWhiteboard({ read: read as WhiteboardOpened['read'], skipped, newerFormat, mayWrite: writable });
          return;
        }
        setLoaded({ title: read.title, baseVersion: read.latestVersion, baseVersionId: read.latestVersionId });
        setModel(read.content);
        setSelectedId(read.content.nodes[0]?.id ?? null);
        setMayWrite(writable);
        setUndo([]);
        setRedo([]);
        // Version plus ancienne ouverte : ce que montre l'écran n'est pas la dernière version rangée. Rien n'est « modifié » :
        // l'écran est en lecture seule, les exports sont retirés (ils partent de la dernière version rangée, refusée), fermer ne
        // demande rien. Enregistrer depuis elle demande le geste « Repartir de cette version » ; jamais pour un format plus récent.
        setOlder(skipped.length > 0 ? { opened: read.version, skipped, latest: read.latestVersion, newerFormat, restarted: false } : null);
        setDirty(false);
      } catch (e) {
        if (current) setLoadError(toApiError(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [documentId, projectId, place]);

  latest.current = { model, selection };
  const mayEdit = mayWrite && (!ctx || projectWritable(ctx.project, 'documents'));
  const readOnly = !mayEdit || (older !== null && !older.restarted);
  const items = ctx?.items;
  const definition = ctx?.method.definition;
  const tasks = useMemo(() => (items && definition ? linkableTasks(items, definition) : []), [items, definition]);
  const taskLabelOf = useMemo(() => taskLabeler(tasks), [tasks]);
  const shown = model?.show;
  const taskFactsOf = useMemo(() => (items && definition && shown ? taskFacts(items, definition, shown) : () => []), [items, definition, shown]);
  const selected = model && selectedId ? (model.nodes.find((n) => n.id === selectedId) ?? null) : null;
  const draft = selected && labelDraft?.id === selected.id ? labelDraft.text : (selected?.label ?? '');
  const chosenLink = selection.length === 0 && link ? (model?.edges.find((e) => e.from === link.from && e.to === link.to) ?? null) : null;
  const linkText = (e: { from: string; to: string; label?: string | undefined }) => (linkDraft?.from === e.from && linkDraft.to === e.to ? linkDraft.text : (e.label ?? ''));
  const issues = useMemo(() => (model && checking ? procedureIssues(model) : []), [model, checking]);
  const issueOf = useMemo(() => (checking ? new Map(issues.map((i) => [i.nodeId, PROCEDURE_PROBLEM_LABELS[i.problem]])) : undefined), [issues, checking]);
  const nextOf = useMemo(
    () => (id: string) => {
      const node = model?.nodes.find((n) => n.id === id);
      return model && node ? (['right', 'bottom'] as const).filter((side) => hasNext(model, node, side)) : NO_SIDE;
    },
    [model],
  );
  const setDraft = (text: string) => selected && setLabelDraft({ id: selected.id, text });
  useLayoutEffect(() => {
    if (renameAsk === 0) return;
    // Une seule des deux cases est à l'écran : celle de la forme choisie, ou celle de la flèche.
    for (const field of [labelInput.current, linkInput.current]) {
      field?.focus();
      field?.select();
    }
  }, [renameAsk]);
  useEffect(() => setLinkTarget(''), [selectedId]);

  // L'opération a été calculée sur `base` (par défaut le modèle de ce rendu) : c'est lui qui part dans la pile d'annulation.
  const apply = (op: OpResult, base: DiagramModel | null = model): boolean => {
    if (readOnly) return false;
    setMessage(op.message);
    if (!op.ok) return false;
    if (base) setUndo((stack) => [...stack.slice(-(UNDO_MAX - 1)), base]);
    setRedo([]);
    const chosen = op.selection ?? (op.selected === null ? [] : [op.selected]);
    latest.current = { model: op.model, selection: chosen };
    setModel(op.model);
    setSelection(chosen);
    setPlanAt(null);
    if (chosen.length > 0) setLink(null);
    setDirty(true);
    setError(null);
    return true;
  };

  /**
   * Fond dans le modèle le libellé en cours de saisie (sans attendre Entrée ni la perte du focus) et rend le modèle à jour.
   * Appelée au début de tout geste qui part du modèle : ajouter, enregistrer, créer une tâche depuis la branche. `null` : le
   * libellé saisi est refusé (la raison est annoncée) ; le geste ne se fait pas.
   */
  const flushLabel = (): DiagramModel | null => {
    if (!model) return null;
    let current: DiagramModel = model;
    if (selected && !readOnly && labelDraft?.id === selected.id) {
      const text = labelDraft.text;
      setLabelDraft(null);
      if (cleanLabel(text) !== selected.label) {
        const op = renameNode(current, selected.id, text);
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    if (detailDraft && !readOnly) {
      const { id, text } = detailDraft;
      setDetailDraft(null);
      const person = current.nodes.find((n) => n.id === id);
      if (person && cleanLabel(text) !== (person.detail ?? '')) {
        const op = setNodeDetail(current, id, text);
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    if (linkDraft && !readOnly) {
      const { from, to, text } = linkDraft;
      setLinkDraft(null);
      const edge = current.edges.find((e) => e.from === from && e.to === to);
      if (edge && cleanLabel(text) !== (edge.label ?? '')) {
        const said = setLinkLabel(current, from, to, text);
        // Écrit sur la flèche choisie : elle le reste.
        const op: OpResult = said.ok && chosenLink ? { ...said, selected: null } : said;
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    return current;
  };

  /** Vrai si tout est enregistré : un geste fait pendant l'enregistrement reste à enregistrer (garde de sortie, verrouillage). */
  const save = async (): Promise<boolean> => {
    if (!model || !loaded || readOnly || busy) return false;
    const content = flushLabel();
    if (!content) return false;
    setBusy(true);
    setError(null);
    try {
      const done = await place.save(documentId, { baseVersion: loaded.baseVersion, baseVersionId: loaded.baseVersionId }, content);
      setLoaded({ title: done.title, baseVersion: done.version, baseVersionId: done.versionId });
      setOlder(null);
      const changed = latest.current.model !== content;
      setDirty(changed);
      const said = place.saved(done.version, content);
      setMessage(`${said}.`);
      toast.success(said);
      return !changed;
    } catch (e) {
      const apiError = toApiError(e);
      setError(apiError);
      setMessage(`Enregistrement refusé : ${apiError.message}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Un libellé saisi et pas encore validé compte comme un changement non enregistré.
  const draftPending = !readOnly && ((selected !== null && labelDraft?.id === selected.id && cleanLabel(labelDraft.text) !== selected.label) || linkDraft !== null || detailDraft !== null);
  // En lecture seule (projet non actif, version ancienne), la garde de sortie ne propose pas d'enregistrer.
  /** Fermeture déjà acceptée : changer d'écran ne repose pas la question. */
  const isLeft = useRef(false);
  useDirtyGuard(() => !isLeft.current && (dirty || draftPending), readOnly ? undefined : save, 'save');
  // Un tableau blanc a le sien, dans son éditeur : ici, rien n'est alors modifié.
  const copy = useDraftCopy({ kind: place.draftKind, subjectId: documentId, baseVersion: loaded?.baseVersion ?? 0, dirty: dirty && !readOnly && model !== null, stamp: model, read: () => JSON.stringify(latest.current.model) });
  /** Reprend un brouillon gardé avant un arrêt ; « Annuler » rend la version ouverte. */
  const resume = async (kept: DraftCopy) => {
    if (!(await place.confirmDraft(kept, loaded?.baseVersion ?? 0))) return;
    const next = JSON.parse(kept.content) as DiagramModel;
    if (next.kind !== model?.kind) throw new Error('Ce brouillon n’est pas un schéma de cette sorte.');
    if (!apply({ ok: true, model: next, selected: next.nodes[0]?.id ?? null, message: 'Brouillon repris : il n’est pas encore enregistré.' })) return;
    copy.adopt(kept.id);
  };

  // Geste explicite : enregistrer depuis la version ancienne ouverte (jamais pour un format plus récent).
  const restart = () => {
    if (!older || older.newerFormat !== null || older.restarted || !mayEdit) return;
    setOlder({ ...older, restarted: true });
    setDirty(true);
    setMessage(`Vous repartez de la version ${older.opened} : Enregistrer fera la version ${older.latest + 1}.`);
  };

  /** Rend un état gardé (annuler, rétablir). */
  const restore = (to: DiagramModel, said: string) => {
    latest.current = { ...latest.current, model: to };
    setModel(to);
    setSelection((ids) => {
      const kept = ids.filter((id) => to.nodes.some((n) => n.id === id));
      return kept.length > 0 || !to.nodes[0] ? kept : [to.nodes[0].id];
    });
    setLink(null);
    setDirty(true);
    setMessage(said);
  };
  const undoLast = () => {
    const previous = undo[undo.length - 1];
    if (!previous || !model || readOnly) return;
    setUndo((stack) => stack.slice(0, -1));
    setRedo((stack) => [...stack.slice(-(UNDO_MAX - 1)), model]);
    restore(previous, 'Dernier changement annulé.');
  };
  const redoLast = () => {
    const next = redo[redo.length - 1];
    if (!next || !model || readOnly) return;
    setRedo((stack) => stack.slice(0, -1));
    setUndo((stack) => [...stack.slice(-(UNDO_MAX - 1)), model]);
    restore(next, 'Changement rétabli.');
  };

  /** Ajoute un nœud ; son libellé est aussitôt modifiable : la personne tape son nom, Entrée le valide. */
  const addNode = (make: (base: DiagramModel) => OpResult) => {
    const base = flushLabel();
    if (base && apply(make(base), base)) setRenameAsk((n) => n + 1);
  };
  const add = () => addNode((base) => addBranch(base, selectedId, KIND_WORDS[base.kind].newOne));
  /** Forme de la palette : son nom sert de texte, prêt à être remplacé. */
  const addOfShape = (shape: DiagramShape, at: { x: number; y: number } | null) => addNode((base) => addShape(base, shape, SHAPE_NAMES[shape], at, selectedId));

  /** Clic dans le dessin ou le plan ; Ctrl ajoute une forme au choix ou l'en retire. */
  const choose = (id: string | null, more = false) => {
    setPlanAt(null);
    if (id === null || !more) return setSelectedId(id);
    setLink(null);
    setSelection((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };
  const chooseLink = (from: string, to: string, write: boolean) => {
    setSelection([]);
    setPlanAt(null);
    setLink({ from, to });
    if (write) setRenameAsk((n) => n + 1);
  };
  /** Tracé d'une flèche ; un texte en cours est validé d'abord. La forme choisie, s'il y en a une, le reste. */
  const routeLink = (e: { from: string; to: string }, elbow: boolean) => {
    const base = flushLabel();
    const op = base && setLinkRoute(base, e.from, e.to, elbow);
    if (op) apply(op.ok ? { ...op, selection } : op, base);
  };
  const removeLink = () => {
    if (!model || !chosenLink || readOnly) return;
    setLinkDraft(null);
    const op = unlinkNodes(model, chosenLink.from, chosenLink.to);
    if (apply(op.ok ? { ...op, selected: null } : op)) setLink(null);
    plan.current?.focus();
  };

  const commitLabel = () => {
    flushLabel();
  };

  const removeSeveral = async () => {
    if (!model || readOnly) return;
    const more = withBranches(model, selection).size - selection.length;
    if (more > 0 && !(await askConfirm({ title: 'Supprimer ces branches ?', message: `Les ${selection.length} idées choisies et leurs sous-branches seront supprimées du schéma. Le changement reste annulable tant que le schéma est ouvert.`, confirmLabel: 'Supprimer les branches', cancelLabel: 'Garder' }))) return;
    apply(removeMany(model, selection));
    plan.current?.focus();
  };
  const remove = async () => {
    if (selection.length > 1) return removeSeveral();
    if (!model || !selected || readOnly) return;
    const children = model.kind === 'mindmap' && model.nodes.some((n) => n.parent === selected.id);
    if (children && !(await askConfirm({ title: 'Supprimer la branche ?', message: `« ${displayLabel(selected.label)} » et ses sous-branches seront supprimées du schéma. Le changement reste annulable tant que le schéma est ouvert.`, confirmLabel: 'Supprimer la branche', cancelLabel: 'Garder' }))) return;
    apply(removeNode(model, selected.id));
    plan.current?.focus();
  };

  const close = async () => {
    if (dirty && !(await askConfirm({ title: 'Fermer sans enregistrer ?', message: 'Des changements du schéma ne sont pas enregistrés. Fermer sans les enregistrer ?', confirmLabel: 'Fermer sans enregistrer', cancelLabel: 'Continuer' }))) return;
    isLeft.current = true;
    copy.drop();
    onClose();
  };

  const nodeEntries = useMemo(() => (model ? outlineEntries(model).filter((e) => e.nodeId !== undefined) : []), [model]);
  const linkLines = useMemo(() => (model ? outlineEntries(model).filter((e) => e.nodeId === undefined && e.depth > 0) : []), [model]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!model || isInDialog(e.target)) return;
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
      return;
    }
    if (readOnly) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      undoLast();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'y' && !typing) {
      e.preventDefault();
      redoLast();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
      const key = e.key.toLowerCase();
      if (key === 'd' && selection.length > 0) {
        e.preventDefault();
        apply(duplicateMany(model, selection));
        return;
      }
      if (key === 'a') {
        e.preventDefault();
        setLink(null);
        setSelection(nodeEntries.map((n) => n.nodeId!));
        setMessage(`Tout est choisi : ${nodeEntries.length}.`);
        return;
      }
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const step = e.shiftKey ? MOVE_BIG_STEP : MOVE_STEP;
      const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const move = delta[e.key];
      if (move && selection.length > 0) {
        e.preventDefault();
        apply(selectedId ? moveNode(model, selectedId, move[0], move[1]) : moveMany(model, selection, move[0], move[1]));
        return;
      }
      if (e.code === 'KeyN') {
        e.preventDefault();
        add();
        return;
      }
      if (e.code === 'KeyL' && selectedId) {
        e.preventDefault();
        linkSelect.current?.focus();
        return;
      }
    }
    if (typing) return;
    if (e.key === 'F2' && (selectedId || chosenLink)) {
      e.preventDefault();
      setRenameAsk((n) => n + 1);
    } else if (e.key === 'Delete' && (selection.length > 0 || chosenLink)) {
      e.preventDefault();
      if (chosenLink) removeLink();
      else void remove();
    }
  };

  const onPlanKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.altKey || e.metaKey || nodeEntries.length === 0) return;
    const cursor = planAt ?? selection[selection.length - 1];
    if (e.ctrlKey && e.key === ' ') {
      e.preventDefault();
      setLink(null);
      if (cursor) setSelection(selection.includes(cursor) ? selection.filter((x) => x !== cursor) : [...selection, cursor]);
      return;
    }
    const at = nodeEntries.findIndex((n) => n.nodeId === cursor);
    const next = e.key === 'ArrowDown' ? Math.min(nodeEntries.length - 1, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? nodeEntries.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    const entry = nodeEntries[next]!;
    const id = entry.nodeId!;
    // Maj + flèche étend le choix, ou le réduit en revenant sur ses pas ; Ctrl + flèche passe sans choisir (Ctrl + Espace choisit).
    const here = nodeEntries[at]?.nodeId;
    if (e.ctrlKey) setPlanAt(id);
    else if (!e.shiftKey) choose(id);
    else {
      setPlanAt(null);
      setLink(null);
      if (id !== here) setSelection(selection.includes(id) ? [...selection.filter((x) => x !== here && x !== id), id] : [...selection, id]);
    }
    setMessage(`${entry.text} : forme ${next + 1} sur ${nodeEntries.length}.`);
  };

  /** Copie les formes choisies ; dans un champ, le texte se copie comme partout. */
  const onCopy = (e: ClipboardEvent<HTMLDivElement>, cut = false) => {
    const target = e.target as HTMLElement;
    if (whiteboard || !model || selection.length === 0 || isInDialog(target) || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || (cut && readOnly)) return;
    // Du texte de la page est surligné : c'est lui que la personne copie.
    if (globalThis.getSelection()?.isCollapsed === false) return;
    const clip = clipOf(model, selection, documentId, cut);
    if (!clip) return;
    e.preventDefault();
    e.clipboardData.setData(CLIP_TYPE, JSON.stringify(clip));
    e.clipboardData.setData('text/plain', clipText(clip));
    const n = clip.model.nodes.length;
    if (cut && !apply(removeMany(model, selection))) return;
    setMessage(`${plural(n, 'forme', 'formes')} ${cut ? 'coupée' : 'copiée'}${n > 1 ? 's' : ''}. Ctrl + V pour coller, ici ou dans un autre schéma.`);
  };

  // Aucune image, aucun fichier, aucun HTML n'entre dans un schéma. D'un contenu mis en forme, seul le texte simple est gardé.
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    // TABLEAU-BLANC (TB-7) : un seul fichier, dans un tableau blanc, passe à son éditeur, qui juge les octets (et la lecture seule).
    if (whiteboard && isWhiteboardImageTransfer(e.clipboardData)) return;
    const data = e.clipboardData;
    const types = Array.from(data.types);
    const at = e.target as HTMLElement;
    if (!whiteboard && types.includes(CLIP_TYPE) && !isInDialog(at) && at.tagName !== 'INPUT' && at.tagName !== 'TEXTAREA') {
      e.preventDefault();
      const clip = readClip(data.getData(CLIP_TYPE));
      if (readOnly || !model) return;
      if (clip) apply(pasteClip(model, clip, documentId, selection));
      else setMessage('Collage refusé : ce morceau de schéma n’est pas lisible.');
      return;
    }
    const files = data.files.length > 0 || types.includes('Files');
    if (!files && !types.includes('text/html')) return;
    e.preventDefault();
    const target = e.target as HTMLElement;
    // Un champ de plusieurs lignes garde ses lignes : une liste copiée d'un document reste une liste.
    const plain = files ? '' : target.tagName === 'TEXTAREA' ? plainLines(data.getData('text/plain')) : cleanLabel(data.getData('text/plain'));
    if (plain && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      globalThis.document.execCommand('insertText', false, plain);
      setMessage(PASTE_PLAIN);
    } else setMessage(PASTE_REFUSED);
  };
  const refuseDrop = (e: DragEvent<HTMLDivElement>) => {
    // TABLEAU-BLANC (TB-7) : même passage pour un seul fichier déposé (au survol, `items` et `types` seuls sont lisibles).
    if (whiteboard && isWhiteboardImageTransfer(e.dataTransfer)) return;
    const types = Array.from(e.dataTransfer.types);
    if (!types.includes('Files') && !types.includes('text/html') && !types.includes('text/uri-list')) return;
    e.preventDefault();
    e.stopPropagation();
    // TABLEAU-BLANC (TB-7, relance 1) : plusieurs fichiers, et rien d'autre, déposés sur un tableau blanc — il reçoit une image, une seule à la fois.
    const several = whiteboard && e.dataTransfer.files.length > 1 && !types.includes('text/html') && !types.includes('text/uri-list');
    if (e.type === 'drop') setMessage(several ? 'Dépôt refusé : un seul fichier à la fois.' : DROP_REFUSED);
    else e.dataTransfer.dropEffect = 'none';
  };

  if (loadError) {
    return (
      <div data-testid="diagram-editor-error">
        <div className="diagrams-toolbar">
          <Button onClick={onClose}>{place.isTemplate ? 'Retour aux modèles' : 'Retour aux schémas'}</Button>
        </div>
        <ErrorBanner error={loadError} title={place.isTemplate ? 'Ce modèle ne peut pas être ouvert' : 'Ce schéma ne peut pas être ouvert'} />
        {loadError.code === 'VALIDATION' &&
          (place.isTemplate && newerDiagramFormat(loadError.details) === null ? null : newerDiagramFormat(loadError.details) !== null ? (
            <p className="muted small">Ce schéma a été écrit par une version plus récente de l’application ; ce poste ne sait pas le lire. Rien n’a été modifié. Mettez l’application à jour pour l’ouvrir.</p>
          ) : (
            <p className="muted small">Aucune version récente de ce document n’est un schéma valide ; rien n’a été modifié. Les versions restent dans la rubrique « Documents ».</p>
          ))}
      </div>
    );
  }
  if (whiteboard) {
    // Le refus du collage et du dépôt de cet éditeur vaut aussi pour le tableau blanc (réemploi) ; sa phrase lui est passée.
    // Seule exception (TB-7) : un seul fichier, que l'éditeur du tableau blanc juge lui-même (image PNG ou JPEG bornée).
    return (
      <div data-testid="diagram-whiteboard" onPasteCapture={onPaste} onDropCapture={refuseDrop} onDragOverCapture={refuseDrop}>
        <Suspense fallback={<Spinner label="Ouverture du tableau blanc…" />}>
          <WhiteboardEditor ctx={ctx} documentId={documentId} opened={whiteboard} onClose={onClose} message={message} announce={setMessage} />
        </Suspense>
      </div>
    );
  }
  if (!model || !loaded) return <Spinner label="Ouverture du schéma…" />;

  const outgoing = selected ? model.edges.filter((e) => e.from === selected.id) : [];
  const linkable = selected ? model.nodes.filter((n) => n.id !== selected.id && !outgoing.some((e) => e.to === n.id)) : [];
  const labelOfNode = (id: string) => displayLabel(model.nodes.find((n) => n.id === id)?.label ?? '');
  const shortcuts = 'Alt+N Alt+L F2 Delete Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Control+A Control+C Control+X Control+V Control+D Control+Z Control+Y Control+S';
  const words = KIND_WORDS[model.kind];
  const addLabel = words.add;

  return (
    <div className="diagrams-root" {...ownCopy(copy)} data-testid="diagram-editor" data-diagram-kind={model.kind} data-dirty={dirty ? 'true' : 'false'} data-version={loaded.baseVersion} onKeyDown={onKeyDown} onCopy={onCopy} onCut={(e) => onCopy(e, true)} onPasteCapture={onPaste} onDropCapture={refuseDrop} onDragOverCapture={refuseDrop}>
      <div className="diagrams-toolbar" role="toolbar" aria-label="Actions du schéma">
        <div className="diagrams-toolbar-name">
          <h2 className="diagrams-toolbar-title" data-screen-title>{loaded.title}</h2>
          <span className="muted small" data-testid="diagram-version">
            {DIAGRAM_KIND_LABELS[model.kind]} · {place.isTemplate ? 'modèle' : <>version {older ? `${older.opened} (la dernière est la ${older.latest})` : loaded.baseVersion}</>}
            {dirty ? ' · modifié, non enregistré' : ''}
            {readOnly ? ' · lecture seule' : ''}
          </span>
        </div>
        {!readOnly && (
          <>
            <Button variant="primary" onClick={() => void save()} disabled={!(dirty || draftPending) || busy} aria-keyshortcuts="Control+S" data-testid="diagram-save">
              Enregistrer
            </Button>
            <Button onClick={undoLast} disabled={undo.length === 0} aria-keyshortcuts="Control+Z" data-testid="diagram-undo">
              Annuler
            </Button>
            <Button onClick={redoLast} disabled={redo.length === 0} aria-keyshortcuts="Control+Y" data-testid="diagram-redo">
              Rétablir
            </Button>
          </>
        )}
        {older && older.newerFormat === null && !older.restarted && mayEdit && (
          <Button variant="primary" onClick={restart} data-testid="diagram-restart">
            {RESTART_LABEL}
          </Button>
        )}
        {!older && extras.exports?.({ documentId, title: loaded.title, version: loaded.baseVersion, versionId: loaded.baseVersionId, dirty, model })}
        <KeepAsTemplate title={loaded.title} isCopy={place.isTemplate} current={flushLabel} />
        <Button onClick={() => void close()} data-testid="diagram-close">
          Fermer
        </Button>
      </div>
      {!readOnly && (
        <div className="diagrams-tools" role="group" aria-label="Outils du schéma">
          <Button size="sm" variant="ghost" onClick={add} aria-keyshortcuts="Alt+N" data-testid="diagram-add">
            {addLabel}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => addNode((base) => addFree(base, KIND_WORDS[base.kind].freeOne))} data-testid="diagram-add-free">
            {words.addFree}
          </Button>
          <LayoutButton
            disabled={model.nodes.length === 0}
            other={model.kind !== 'procedure' ? null : (model.lanes ?? []).length === 0 ? 'down' : 'rows'}
            onLayout={(layout, way) => {
              // Le module est chargé à la demande : entre le clic et son arrivée, le schéma a pu changer. On dispose le modèle à jour.
              const base = latest.current.model;
              if (base && apply(arranged(base, layout(base, way), way, latest.current.selection), base)) setLaidOut((n) => n + 1);
            }}
          />
          {model.edges.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={allElbow(model)}
              title="Trace toutes les flèches à angle droit, ou droites. Une seule flèche se change à droite, quand elle est choisie."
              onClick={() => {
                const base = flushLabel();
                if (base) apply(setAllRoutes(base, !allElbow(base), selection), base);
              }}
              data-testid="diagram-elbow"
            >
              Flèches à angle droit
            </Button>
          )}
        </div>
      )}
      {!readOnly && model.kind === 'procedure' && <ShapePalette onAdd={(shape) => addOfShape(shape, null)} />}
      <ErrorBanner error={error} />
      {!readOnly && !dirty && <WaitingDrafts kind={place.draftKind} subjectId={documentId} latestVersion={place.isTemplate ? undefined : loaded.baseVersion} onResume={resume} />}
      <DraftNotKept copy={copy} />
      {older && (
        <p className="small" role="note" data-testid="diagram-open-notice" data-newer-format={older.newerFormat ?? undefined}>
          {olderOpenSentence(older.opened, older.skipped, older.latest, older.newerFormat)}
        </p>
      )}
      <p className="diagrams-live small" role="status" aria-live="polite" data-testid="diagram-announce">
        {message}
      </p>
      <div className="diagrams-editor">
        <Suspense fallback={<Spinner label="Chargement du dessin…" />}>
          <DiagramCanvas
            model={model}
            selection={selection}
            selectedLink={chosenLink}
            issues={issueOf}
            nextOf={nextOf}
            readOnly={readOnly}
            label={loaded.title}
            taskLabelOf={taskLabelOf}
            taskFactsOf={taskFactsOf}
            onSelect={choose}
            onSelectMany={(ids) => {
              setLink(null);
              setPlanAt(null);
              setSelection(ids);
              setMessage(`${plural(ids.length, 'forme choisie', 'formes choisies')}.`);
            }}
            onSelectLink={chooseLink}
            onMove={(ids, dx, dy) => apply(moveMany(model, ids, dx, dy))}
            onNext={(id, where) => addNode((base) => addNext(base, id, where, KIND_WORDS[base.kind].newOne))}
            onDropShape={addOfShape}
            onPlace={(id, x, y) => apply(placeNode(model, id, x, y))}
            onLink={(from, to) => apply(linkNodes(model, from, to))}
            onRename={(id) => {
              setSelectedId(id);
              setRenameAsk((n) => n + 1);
            }}
            fitAgain={laidOut}
          />
        </Suspense>
        <div className="diagrams-side">
          <section className="diagrams-panel" aria-labelledby="diagrams-plan-title">
            <h3 id="diagrams-plan-title">Plan du schéma</h3>
            {nodeEntries.length === 0 ? (
              <p className="muted small">Le schéma est vide. « {addLabel} » (Alt + N) crée la première forme.</p>
            ) : (
              <ul className="diagrams-plan" role="listbox" tabIndex={0} ref={plan} aria-multiselectable="true" aria-labelledby="diagrams-plan-title" aria-activedescendant={planAt || selection.length > 0 ? `diagrams-plan-${planAt ?? selection[selection.length - 1]}` : undefined} aria-keyshortcuts={shortcuts} onKeyDown={onPlanKeyDown} data-testid="diagram-plan">
                {nodeEntries.map((entry) => {
                  const node = model.nodes.find((n) => n.id === entry.nodeId);
                  const task = node?.itemId !== undefined ? taskLabelOf(node.itemId) : null;
                  return (
                    <li key={entry.nodeId} id={`diagrams-plan-${entry.nodeId}`} role="option" aria-selected={selection.includes(entry.nodeId!)} data-plan-at={entry.nodeId === planAt ? 'true' : undefined} style={{ paddingLeft: 6 + Math.min(entry.depth, 12) * 14 }} onClick={(e) => choose(entry.nodeId!, e.ctrlKey || e.metaKey)} data-plan-node={entry.nodeId}>
                      {isTreeKind(model.kind) && entry.depth > 0 ? <span className="diagrams-sr-only">Niveau {entry.depth + 1} : </span> : null}
                      {entry.text}
                      {task !== null ? <span className="muted small"> — tâche : {task}</span> : null}
                      {task !== null && model.show ? <span className="muted small"> ({taskFactsOf(node!.itemId!).map((f) => f.text).join(' ; ') || 'rien à afficher'})</span> : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {linkLines.length > 0 && (
              <>
                <p className="small" style={{ margin: '8px 0 0' }}>
                  {treeLinksTitle(model)}
                </p>
                <ul className="diagrams-plan-links small" data-testid="diagram-plan-links">
                  {linkLines.map((l, k) => (
                    <li key={k}>{l.text}</li>
                  ))}
                </ul>
              </>
            )}
            {!readOnly && (
              <details>
                <summary className="small">Raccourcis clavier</summary>
                <ul className="diagrams-shortcuts small">
                  <li>Flèches haut et bas, dans le plan : choisir une forme</li>
                  <li>Alt + N : {addLabel.toLowerCase()}</li>
                  <li>F2 : renommer ; Entrée valide</li>
                  <li>Alt + L : relier à une autre forme</li>
                  <li>Alt + flèches : déplacer (avec Maj : grand pas)</li>
                  <li>Suppr : supprimer ; Ctrl + D : dupliquer</li>
                  <li>Plusieurs formes : Maj + flèches, ou Ctrl + flèches puis Ctrl + barre d’espacement, ou Ctrl + clic ; dans le dessin, Maj et glisser ; Ctrl + A pour tout</li>
                  <li>Ctrl + C : copier ; Ctrl + X : couper ; Ctrl + V : coller, ici ou dans un autre schéma</li>
                  <li>Ctrl + Z : annuler ; Ctrl + Y : rétablir ; Ctrl + S : enregistrer</li>
                </ul>
              </details>
            )}
          </section>
          {!readOnly && selection.length > 1 && <SeveralPanel model={model} ids={selection} apply={apply} onRemove={() => void remove()} />}
          {chosenLink && (
            <LinkPanel
              from={labelOfNode(chosenLink.from)}
              to={labelOfNode(chosenLink.to)}
              text={linkText(chosenLink)}
              elbow={chosenLink.route === 'elbow'}
              onRoute={(elbow) => routeLink(chosenLink, elbow)}
              readOnly={readOnly}
              input={linkInput}
              onText={(text) => setLinkDraft({ from: chosenLink.from, to: chosenLink.to, text })}
              onCommit={() => void flushLabel()}
              onAbandon={() => setLinkDraft(null)}
              onRemove={removeLink}
            />
          )}
          {selected && (
            <section className="diagrams-panel" aria-labelledby="diagrams-node-title" data-testid="diagram-node-panel">
              <h3 id="diagrams-node-title">{words.chosen}</h3>
              <FormField label={words.label} htmlFor="diagrams-node-label">
                <input
                  id="diagrams-node-label"
                  ref={labelInput}
                  value={draft}
                  maxLength={DIAGRAM_LIMITS.labelChars}
                  readOnly={readOnly}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => {
                    if (labelAbandoned.current) labelAbandoned.current = false;
                    else commitLabel();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitLabel();
                      plan.current?.focus();
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      labelAbandoned.current = true;
                      setLabelDraft(null);
                      plan.current?.focus();
                      labelAbandoned.current = false;
                    }
                  }}
                />
              </FormField>
              {model.kind === 'orgchart' && (
                <FormField label="Fonction" htmlFor="diagrams-node-detail">
                  <input
                    id="diagrams-node-detail"
                    value={detailDraft?.id === selected.id ? detailDraft.text : (selected.detail ?? '')}
                    maxLength={DIAGRAM_LIMITS.labelChars}
                    readOnly={readOnly}
                    onChange={(e) => setDetailDraft({ id: selected.id, text: e.target.value })}
                    onBlur={() => void flushLabel()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        flushLabel();
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        setDetailDraft(null);
                      }
                    }}
                  />
                </FormField>
              )}
              <FormField label="Couleur" htmlFor="diagrams-node-color">
                <select id="diagrams-node-color" value={selected.color ?? 'neutral'} disabled={readOnly} onChange={(e) => apply(setNodeColor(model, selected.id, e.target.value === 'neutral' ? null : (e.target.value as DiagramColor)))}>
                  {DIAGRAM_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {DIAGRAM_COLOR_LABELS[c]}
                    </option>
                  ))}
                </select>
              </FormField>
              {extras.nodeFields?.({ model, selectedId: selected.id, readOnly, apply })}
              {ctx && model.kind !== 'orgchart' && (
              <FormField label="Tâche reliée" htmlFor="diagrams-node-task" hint={`${model.kind === 'mindmap' ? 'La branche' : 'L’étape'} désigne une tâche du projet ; son titre suit la tâche. Seul un lien est rangé dans le schéma.`}>
                <select id="diagrams-node-task" value={selected.itemId ?? ''} disabled={readOnly} onChange={(e) => apply(setNodeItem(model, selected.id, e.target.value === '' ? null : e.target.value))}>
                  <option value="">{model.kind === 'mindmap' ? 'Aucune (branche libre)' : 'Aucune (étape libre)'}</option>
                  {selected.itemId !== undefined && !tasks.some((t) => t.id === selected.itemId) && <option value={selected.itemId}>{TASK_UNAVAILABLE}</option>}
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </FormField>
              )}
              {ctx && selected.itemId !== undefined && tasks.some((t) => t.id === selected.itemId) && (
                <div className="diagrams-row-inline">
                  <Button size="sm" onClick={() => ctx.openItem(selected.itemId!)} data-testid="diagram-open-task">
                    Ouvrir la tâche
                  </Button>
                </div>
              )}
              {ctx && model.kind !== 'orgchart' && extras.nodeActions?.({
                ctx,
                model,
                selectedId: selected.id,
                readOnly,
                dirty,
                documentId,
                baseVersion: loaded.baseVersion,
                baseVersionId: loaded.baseVersionId,
                apply,
                current: flushLabel,
                saved: (next, version, versionId, base) => {
                  // Seul le lien créé est repris : un changement fait pendant l'enregistrement reste, et reste à enregistrer.
                  const now = latest.current.model;
                  const changed = now !== null && now !== base;
                  const itemId = next.nodes.find((n) => n.id === selected.id)?.itemId;
                  setModel(changed ? { ...now, nodes: now.nodes.map((n) => (itemId !== undefined && n.id === selected.id && n.itemId === undefined ? { ...n, itemId } : n)) } : next);
                  // La tâche existe : « Annuler » ne doit pas retirer son lien (même règle que le tableau blanc).
                  setUndo([]);
                  setRedo([]);
                  setLoaded((l) => (l ? { ...l, baseVersion: version, baseVersionId: versionId } : l));
                  setOlder(null);
                  setDirty(changed);
                },
                announce: setMessage,
              })}
              <h3>{model.kind === 'orgchart' ? 'Autres liens de cette personne' : `Liens qui partent de ${model.kind === 'mindmap' ? 'cette idée' : 'cette forme'}`}</h3>
              {outgoing.length === 0 ? (
                <p className="muted small">Aucun lien.</p>
              ) : (
                <ul className="diagrams-links">
                  {outgoing.map((e) => (
                    <li key={e.to} data-link-to={e.to}>
                      <span className="small">vers « {labelOfNode(e.to)} »</span>
                      <span className="diagrams-row-inline">
                        <input
                          aria-label={`Libellé du lien vers ${labelOfNode(e.to)}`}
                          value={linkText(e)}
                          maxLength={DIAGRAM_LIMITS.labelChars}
                          readOnly={readOnly}
                          placeholder="Libellé (facultatif)"
                          onChange={(ev) => setLinkDraft({ from: e.from, to: e.to, text: ev.target.value })}
                          onBlur={() => void flushLabel()}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') {
                              ev.preventDefault();
                              flushLabel();
                            } else if (ev.key === 'Escape') {
                              ev.stopPropagation();
                              setLinkDraft(null);
                            }
                          }}
                        />
                        <RouteSelect aria-label={`Tracé du lien vers ${labelOfNode(e.to)}`} elbow={e.route === 'elbow'} readOnly={readOnly} onRoute={(elbow) => routeLink(e, elbow)} />
                        {!readOnly && (
                          <Button size="sm" onClick={() => apply(unlinkNodes(model, e.from, e.to))} aria-label={`Retirer le lien vers ${labelOfNode(e.to)}`}>
                            Retirer
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <>
                  <FormField label="Relier à" htmlFor="diagrams-node-link">
                    <select id="diagrams-node-link" ref={linkSelect} value={linkTarget} aria-keyshortcuts="Alt+L" onChange={(e) => setLinkTarget(e.target.value)}>
                      <option value="">Choisir une forme…</option>
                      {linkable.map((n) => (
                        <option key={n.id} value={n.id}>
                          {displayLabel(n.label)}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <div className="diagrams-row-inline">
                    <Button
                      size="sm"
                      disabled={linkTarget === ''}
                      onClick={() => {
                        if (apply(linkNodes(model, selected.id, linkTarget))) setLinkTarget('');
                      }}
                      data-testid="diagram-link"
                    >
                      Relier
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void remove()} aria-keyshortcuts="Delete" data-testid="diagram-remove">
                      {words.remove}
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}
          {model.kind === 'procedure' && (
            <CheckPanel model={model} issues={issues} open={checking} onToggle={() => setChecking(!checking)} onChoose={(id) => choose(id)} />
          )}
          {ctx && <ShownDataPanel model={model} selectedId={selectedId} readOnly={readOnly} apply={apply} />}
          {extras.panels?.({ model, selectedId, readOnly, apply })}
        </div>
      </div>
    </div>
  );
}

type Layout = (model: DiagramModel, way: LayoutWay) => { model: DiagramModel; rows: number };
/** « Disposer automatiquement » : la disposition (dagre) est chargée avec le canevas, à la demande. `other` : l'autre sens proposé. */
function LayoutButton({ disabled, other, onLayout }: { disabled: boolean; other: 'down' | 'rows' | null; onLayout: (layout: Layout, way: LayoutWay) => void }) {
  const run = (way: LayoutWay) => void import('../../components/diagram/layout').then(({ layoutRows }) => onLayout(layoutRows, way));
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => run('across')} disabled={disabled} data-testid="diagram-layout">
        Disposer automatiquement
      </Button>
      {other && (
        <Button size="sm" variant="ghost" onClick={() => run(other)} disabled={disabled} data-testid={`diagram-layout-${other}`}>
          {other === 'down' ? 'Disposer de haut en bas' : 'Disposer sur plusieurs rangées'}
        </Button>
      )}
    </>
  );
}
