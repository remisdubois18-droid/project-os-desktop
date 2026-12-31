/**
 * Clic droit sur un élément (D-1389), le même menu dans tous les affichages : liste, arbre, galerie, Gantt, frise, calendrier, équipe. Le
 * Kanban garde le sien (D-554). La touche Menu et Maj + F10 l'ouvrent aussi : Chromium les traduit en clic droit sur ce qui a le clavier.
 * Dans un champ ou sur un texte choisi, le menu du texte garde sa place (D-1297). Les gestes sont ceux des listes : mêmes règles, même « Annuler ».
 */
import { useEffect, useRef, useState } from 'react';
import type { Item, Project } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findWorkflow } from '../../../../core/domain/method-model';
import { itemReadOnlyReason, itemRightNote } from '../../../../core/domain/project-writable';
import { itemLink } from '../../../../core/ui/launch-request';
import { besideBridge } from '../../../api/beside';
import { call } from '../../../api/client';
import { ContextMenu } from '../../../components/ContextMenu';
import type { MenuEntry } from '../../../components/Menu';
import { useToast } from '../../../components/toast';
import { roleKey } from '../tasks/list-edit';
import { BulkDialog, type BulkKind } from '../tasks/ListBulkBar';
import { canCheck, isChecked } from '../tasks/task-gestures';
import { useTaskGestures } from '../tasks/use-task-gestures';

/** Projet d'un élément cliqué. */
export interface ItemMenuOwner {
  project: Project;
  def: MethodDefinition;
  items: readonly Item[];
}

/** Ce qui porte un élément à l'écran : ligne, carte, pastille, jour d'une barre du calendrier, ligne et barre du Gantt (SVAR écrit `:<id>`). */
const CARRIER = '[data-item-id], [data-item-ref], [data-span-of], [data-plan-row], .wx-bar[data-task-id]';
/** Affichages qui ont le menu. */
const PLACE = '.view, .all-tasks';
/** Là où le clavier revient : le titre, qui est le bouton de l'élément. */
const TITLE = '.link-button, .calendar-chip, .plan-table-title, .timeline-bar, .calendar-list button, button:not([tabindex="-1"])';
const TEXT_FIELD = 'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"], [role="menu"]';

export interface Carrier {
  id: string | undefined;
  ref: string | undefined;
}
export function carrierOf({ itemId, itemRef, spanOf, planRow, taskId }: DOMStringMap): Carrier {
  return { id: itemId ?? spanOf ?? planRow ?? taskId?.replace(/^:/, ''), ref: itemRef };
}

const textChosenAt = (target: Node): boolean => {
  const chosen = window.getSelection();
  return !!chosen && !chosen.isCollapsed && chosen.toString().trim() !== '' && chosen.containsNode(target, true);
};

interface Spot {
  projectId: string;
  itemId: string;
  at: { x: number; y: number };
  back: HTMLElement | null;
}

/** À poser dans l'écran, à côté de l'affichage : le menu vaut pour ce que contient leur parent. */
export function ItemMenu({ owners, onOpen }: { owners: readonly ItemMenuOwner[]; onOpen: (item: Item) => void }) {
  const here = useRef<HTMLSpanElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  /** Projets déjà touchés : leurs gestes restent annulables tant que l'écran est ouvert. */
  const [used, setUsed] = useState<readonly string[]>([]);
  const latest = useRef(owners);
  latest.current = owners;
  useEffect(() => {
    const area = here.current?.parentElement;
    if (!area) return;
    // Le texte choisi se lit quand le bouton s'enfonce : sous Windows, le clic droit choisit parfois lui-même le mot qu'il vise.
    let chosen: boolean | null = null;
    const onPress = (e: MouseEvent) => {
      chosen = e.button === 2 && e.target instanceof Node ? textChosenAt(e.target) : null;
    };
    const onMenu = (e: MouseEvent) => {
      const target = e.target;
      // Écouté sur le document, après React : une carte du Kanban a déjà pris le clic pour son menu.
      if (e.defaultPrevented || !(target instanceof Element) || !area.contains(target) || !target.closest(PLACE) || target.closest('[role="dialog"]')) return;
      const onText = chosen ?? textChosenAt(target);
      chosen = null;
      if (target.closest(TEXT_FIELD) || onText) return;
      const el = target.closest<HTMLElement>(CARRIER);
      if (!el) return;
      const { id, ref } = carrierOf(el.dataset);
      // Une référence seule ne vaut que dans un projet : « Toutes les tâches » écrit l'identifiant.
      if (!id && latest.current.length > 1) return;
      const is = (i: Item) => (id ? i.id === id : i.ref === ref);
      const own = latest.current.find((o) => o.items.some(is));
      const item = own?.items.find(is);
      if (!own || !item) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const inBox = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      const active = document.activeElement;
      // Un jour au milieu d'une barre n'a pas de bouton : le clavier revient sur la pastille de l'élément.
      const holder = el.dataset.spanOf === undefined ? el : (area.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(item.id)}"]`) ?? el);
      const back = active instanceof HTMLElement && el.contains(active) ? active : holder.hasAttribute('tabindex') ? holder : holder.querySelector<HTMLElement>(TITLE);
      setUsed((list) => (list.includes(own.project.id) ? list : [...list, own.project.id]));
      setSpot({ projectId: own.project.id, itemId: item.id, at: inBox ? { x: e.clientX, y: e.clientY } : { x: box.left + 12, y: box.bottom }, back });
    };
    document.addEventListener('mousedown', onPress, true);
    document.addEventListener('contextmenu', onMenu);
    return () => {
      document.removeEventListener('mousedown', onPress, true);
      document.removeEventListener('contextmenu', onMenu);
    };
  }, []);
  return (
    <>
      <span ref={here} hidden />
      {used.map((id) => {
        const own = owners.find((o) => o.project.id === id);
        return own && <OwnerMenu key={id} own={own} spot={spot?.projectId === id ? spot : null} onOpen={onOpen} onClose={() => setSpot(null)} />;
      })}
    </>
  );
}

function OwnerMenu({ own: { project, def, items }, spot, onOpen, onClose }: { own: ItemMenuOwner; spot: Spot | null; onOpen: (item: Item) => void; onClose: () => void }) {
  const toast = useToast();
  const gestures = useTaskGestures(project.id, def);
  const [asked, setAsked] = useState<{ kind: BulkKind; item: Item } | null>(null);
  const item = spot && items.find((i) => i.id === spot.itemId);
  const copyLink = (of: Item) =>
    void call('shell.copyText', { text: itemLink(of.projectId, of.id) }).then(
      () => toast.success(`Lien de ${of.ref} copié.`),
      () => toast.error('Le lien n’a pas été copié', []),
    );
  return (
    <>
      {spot && item && <ContextMenu key={`${item.id} ${spot.at.x} ${spot.at.y}`} at={spot.at} back={spot.back} label={`Menu de ${item.ref}`} entries={entriesOf(item)} onClose={onClose} />}
      {asked && <BulkDialog key={`${asked.kind} ${asked.item.id}`} named kind={asked.kind} def={def} items={[asked.item]} all={items} labels={[]} gestures={gestures} canDelete onClear={() => undefined} onClose={() => setAsked(null)} />}
      {gestures.dialog}
    </>
  );

  function entriesOf(of: Item): MenuEntry[] {
    return itemMenuEntries(project, def, of, {
      open: () => onOpen(of),
      // La fenêtre « à côté » (D-1393) ne touche pas au presse-papiers de l'application.
      copyLink: besideBridge() ? null : () => copyLink(of),
      check: (done) => void gestures.check([of], done),
      ask: (kind) => setAsked({ kind, item: of }),
    });
  }
}

export interface ItemMenuActs {
  open(): void;
  copyLink: (() => void) | null;
  check(done: boolean): void;
  ask(kind: BulkKind): void;
}
/** Les gestes d'un élément. Celui qui n'est pas permis reste écrit, éteint, avec sa raison. */
export function itemMenuEntries(project: Project, def: MethodDefinition, of: Item, acts: ItemMenuActs): MenuEntry[] {
  const why = itemReadOnlyReason(project, def, of.typeKey);
  const locked = why === null ? {} : { disabled: why };
  const kept = why ?? itemRightNote(project, def, of.typeKey, 'delete');
  const ask = (kind: BulkKind) => () => acts.ask(kind);
  const done = isChecked(def, of);
  return [
    { key: 'open', label: 'Ouvrir la fiche', onSelect: acts.open },
    ...(acts.copyLink ? [{ key: 'link', label: 'Copier le lien', onSelect: acts.copyLink }] : []),
    ...(canCheck(def, of) ? [{ key: 'done', label: done ? 'Rouvrir' : 'Terminer', separatorBefore: true, onSelect: () => acts.check(!done), ...locked }] : []),
    ...(findWorkflow(def, of.typeKey) ? [{ key: 'state', label: 'Changer le statut…', onSelect: ask('state'), ...locked }] : []),
    ...(roleKey(def, of.typeKey, 'assignee') ? [{ key: 'assignee', label: 'Changer le responsable…', onSelect: ask('assignee'), ...locked }] : []),
    ...(roleKey(def, of.typeKey, 'due') ? [{ key: 'due', label: 'Changer l’échéance…', onSelect: ask('due'), ...locked }] : []),
    { key: 'parent', label: 'Ranger sous…', onSelect: ask('parent'), ...locked },
    { key: 'delete', label: 'Mettre à la corbeille…', separatorBefore: true, onSelect: ask('delete'), ...(kept === null ? {} : { disabled: kept }) },
  ];
}
