/**
 * Éditeur riche (EDITEUR, E2) : Lexical branché sur une zone de saisie, barre en français, gardes de sécurité. Chargé à la demande
 * (`RichEditor.tsx`). La valeur est le texte avec ses marques de T7c : l'éditeur n'est qu'une façon de l'écrire.
 */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { MoreHelp } from '../MoreHelp';
import {
  $createParagraphNode, $getRoot, $getSelection, $isRangeSelection, COMMAND_PRIORITY_HIGH, FORMAT_TEXT_COMMAND, KEY_DOWN_COMMAND, createEditor, mergeRegister,
  type ElementNode, type LexicalEditor, type TextFormatType,
} from 'lexical';
import { createEmptyHistoryState, registerHistory } from '@lexical/history';
import { $isListNode, INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, REMOVE_LIST_COMMAND, registerList } from '@lexical/list';
import { $createHeadingNode, $isHeadingNode, registerRichText } from '@lexical/rich-text';
import { RICH_LINK_REFUSAL, safeRichLink } from '../../../core/domain/rich-text-links';
import { Button, FormField, Modal } from '../ui';
import { registerRichGuards } from './guards';
import {
  RICH_EDITOR_BOLD, RICH_EDITOR_BULLETS, RICH_EDITOR_HEADING, RICH_EDITOR_HINT, RICH_EDITOR_HINT_TOGGLE, RICH_EDITOR_ITALIC, RICH_EDITOR_LINK, RICH_EDITOR_MARKS_MODE, RICH_EDITOR_NUMBERS,
  RICH_EDITOR_UNDERLINE, RICH_LINK_ADDRESS_HINT, RICH_LINK_ADDRESS_LABEL, RICH_LINK_APPLY, RICH_LINK_CANCEL, RICH_LINK_DIALOG_TITLE, RICH_LINK_OPEN_CURRENT,
  RICH_LINK_REMOVE, RICH_LINK_TEXT_LABEL, RICH_LINK_TEXT_REFUSAL,
} from './labels';
import { RichLinkButton } from './RichLinkButton';
import { $applyLink, $linkDraft, $removeLink, $selectedLink, linkTextAllowed } from './link-edit';
import { RICH_EDITOR_NODES, RICH_FORMATS, RICH_HEADING_TAG, bindMarks, type MarksBinding } from './marks-lexical';
import './rich-editor.css';
import './rich-editor-icons.css';

export interface RichEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Nom de la barre d'outils, donné par l'écran qui emploie l'éditeur. */
  toolbarLabel: string;
  /** Passe à la zone de texte « avec ses marques » ; le bouton n'est rendu que si la fonction est donnée. */
  onMarksMode?: (() => void) | undefined;
  'aria-describedby'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
}

type BlockKind = 'paragraph' | 'heading' | 'bullet' | 'number';
interface BarState {
  formats: ReadonlySet<TextFormatType>;
  block: BlockKind;
  link: boolean;
}
const NO_STATE: BarState = { formats: new Set(), block: 'paragraph', link: false };
const FORMAT_LABELS: Partial<Record<TextFormatType, string>> = { bold: RICH_EDITOR_BOLD, italic: RICH_EDITOR_ITALIC, underline: RICH_EDITOR_UNDERLINE };

function $barState(): BarState {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return NO_STATE;
  const block = selection.anchor.getNode().getTopLevelElement();
  const kind: BlockKind = $isHeadingNode(block) ? 'heading' : $isListNode(block) ? (block.getListType() === 'number' ? 'number' : 'bullet') : 'paragraph';
  return { formats: new Set(RICH_FORMATS.map(([f]) => f).filter((f) => selection.hasFormat(f))), block: kind, link: $selectedLink() !== null };
}
const sameState = (a: BarState, b: BarState): boolean =>
  a.block === b.block && a.link === b.link && a.formats.size === b.formats.size && [...a.formats].every((f) => b.formats.has(f));

/** Le ou les blocs de la sélection deviennent des titres ; s'ils le sont tous déjà, ils redeviennent des paragraphes. */
function $toggleHeading(): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;
  const blocks = new Map<string, ElementNode>();
  for (const node of selection.getNodes()) {
    const top = node.getTopLevelElement();
    if (top && !$isListNode(top)) blocks.set(top.getKey(), top as ElementNode);
  }
  const allHeadings = [...blocks.values()].every($isHeadingNode);
  for (const block of blocks.values()) {
    if (allHeadings) block.replace($createParagraphNode(), true);
    else if (!$isHeadingNode(block)) block.replace($createHeadingNode(RICH_HEADING_TAG), true);
  }
}

interface BarItem {
  key: string;
  label: string;
  pressed: boolean;
  run: () => void;
}

const svg = (path: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" focusable="false">
    {path}
  </svg>
);
/**
 * Petites icônes de la barre (audit du 18/12/2026, VIS-11) : le nom du geste reste le nom accessible du bouton et sa bulle d'aide
 * (texte réservé au lecteur d'écran, `title`), les lettres suivent l'usage des traitements de texte en français (G gras, I italique, S souligné).
 */
const BAR_ICONS: Record<string, ReactNode> = {
  bold: <b className="rich-icon-letter">G</b>,
  italic: <i className="rich-icon-letter">I</i>,
  underline: <u className="rich-icon-letter">S</u>,
  heading: <b className="rich-icon-letter rich-icon-heading">T</b>,
  bullets: svg(
    <>
      <circle cx="3" cy="4" r="0.9" fill="currentColor" />
      <circle cx="3" cy="8" r="0.9" fill="currentColor" />
      <circle cx="3" cy="12" r="0.9" fill="currentColor" />
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
    </>,
  ),
  numbers: svg(
    <>
      <path d="M2.5 2.8l1-.6v3.4M2.3 9.2c.3-.6 1.9-.8 1.9.3 0 .8-1.9 1.4-1.9 2h2M6.5 4h7M6.5 8h7M6.5 12h7" />
    </>,
  ),
  link: svg(<path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9" />),
  marks: <span className="rich-icon-letter">¶</span>,
};
/** Groupes de la barre : un petit écart les sépare (mise en forme, titre et listes, lien, signes). */
const BAR_GROUP_START = new Set(['heading', 'link', 'marks']);

/** Barre d'outils : un seul arrêt de tabulation, flèches pour passer d'un bouton à l'autre. */
export function RichEditorBar({ label, items }: { label: string; items: readonly BarItem[] }) {
  const [current, setCurrent] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const move = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : step ? (current + step + items.length) % items.length : -1;
    if (next < 0) return;
    e.preventDefault();
    setCurrent(next);
    bar.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };
  return (
    <div ref={bar} className="rich-editor-bar" role="toolbar" aria-label={label} onKeyDown={move}>
      {items.map((item, i) => (
        <Button
          key={item.key}
          size="sm"
          type="button"
          tabIndex={i === current ? 0 : -1}
          aria-pressed={item.pressed}
          title={item.label}
          className={['rich-icon-button', BAR_GROUP_START.has(item.key) && i > 0 ? 'rich-group-start' : ''].join(' ').trim()}
          data-rich-action={item.key}
          // La sélection de la zone de saisie reste en place quand on clique un bouton à la souris.
          onMouseDown={(e) => e.preventDefault()}
          onFocus={() => setCurrent(i)}
          onClick={item.run}
        >
          {BAR_ICONS[item.key] ? (
            <>
              <span aria-hidden="true" className="rich-icon">
                {BAR_ICONS[item.key]}
              </span>
              {/* Nom du geste lu par le lecteur d'écran (texte du bouton, pas une étiquette de champ : « Titre » ne se confond pas avec le champ Titre). */}
              <span className="sr-only">{item.label}</span>
            </>
          ) : (
            item.label
          )}
        </Button>
      ))}
    </div>
  );
}

function barItems(editor: LexicalEditor, state: BarState, onLink: () => void, onMarksMode: (() => void) | undefined): BarItem[] {
  /** Un geste de la barre : sélection posée en fin de texte si la zone n'a jamais eu le curseur, puis retour à la saisie. */
  const act = (fn: () => void) => (): void => {
    editor.update(() => {
      if ($getSelection() === null) $getRoot().selectEnd();
      fn();
    });
    editor.focus();
  };
  const list = (kind: 'bullet' | 'number') =>
    act(() => {
      if (state.block === kind) editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
      else editor.dispatchCommand(kind === 'bullet' ? INSERT_UNORDERED_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND, undefined);
    });
  const items: BarItem[] = RICH_FORMATS.map(([format]) => ({
    key: format,
    label: FORMAT_LABELS[format] ?? format,
    pressed: state.formats.has(format),
    run: act(() => void editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)),
  }));
  items.push(
    { key: 'heading', label: RICH_EDITOR_HEADING, pressed: state.block === 'heading', run: act($toggleHeading) },
    { key: 'bullets', label: RICH_EDITOR_BULLETS, pressed: state.block === 'bullet', run: list('bullet') },
    { key: 'numbers', label: RICH_EDITOR_NUMBERS, pressed: state.block === 'number', run: list('number') },
    { key: 'link', label: RICH_EDITOR_LINK, pressed: state.link, run: onLink },
  );
  if (onMarksMode) items.push({ key: 'marks', label: RICH_EDITOR_MARKS_MODE, pressed: false, run: onMarksMode });
  return items;
}

interface LinkDraft {
  text: string;
  address: string;
  existing: boolean;
}

/**
 * Petite fenêtre du lien : le texte et l'adresse. L'adresse est jugée par la règle du noyau avant d'être posée ; un refus est dit en
 * clair, dans la fenêtre. Rien n'est ouvert ici : poser un lien n'ouvre jamais son adresse.
 */
function LinkDialog({ draft, onApply, onRemove, onClose }: { draft: LinkDraft; onApply: (text: string, address: string) => boolean; onRemove: () => void; onClose: () => void }) {
  const [text, setText] = useState(draft.text);
  const [address, setAddress] = useState(draft.address);
  const [errors, setErrors] = useState<{ text?: string; address?: string }>({});
  const submit = (): void => {
    const cleaned = address.trim();
    const next = {
      ...(linkTextAllowed(text) ? {} : { text: RICH_LINK_TEXT_REFUSAL }),
      ...(safeRichLink(cleaned) ? {} : { address: RICH_LINK_REFUSAL }),
    };
    setErrors(next);
    if (next.text || next.address) {
      document.getElementById(next.text ? 'rich-link-text' : 'rich-link-address')?.focus();
      return;
    }
    if (!onApply(text, cleaned)) setErrors({ address: RICH_LINK_REFUSAL });
  };
  const onEnter = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submit();
  };
  return (
    <Modal
      title={RICH_LINK_DIALOG_TITLE}
      onClose={onClose}
      footer={
        <>
          {draft.existing && (
            <Button type="button" onClick={onRemove}>
              {RICH_LINK_REMOVE}
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            {RICH_LINK_CANCEL}
          </Button>
          <Button type="button" variant="primary" onClick={submit}>
            {RICH_LINK_APPLY}
          </Button>
        </>
      }
    >
      <FormField label={RICH_LINK_TEXT_LABEL} htmlFor="rich-link-text" required error={errors.text}>
        <input id="rich-link-text" type="text" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} onKeyDown={onEnter} />
      </FormField>
      <FormField label={RICH_LINK_ADDRESS_LABEL} htmlFor="rich-link-address" required hint={RICH_LINK_ADDRESS_HINT} error={errors.address}>
        <input
          id="rich-link-address"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={address}
          maxLength={2048}
          data-autofocus={draft.text ? '' : undefined}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={onEnter}
        />
      </FormField>
      {draft.existing && (
        // Dans la zone de saisie, un clic sur un lien n'ouvre rien ; d'ici, il s'ouvre par le même chemin qu'en lecture : le processus
        // principal rejuge l'adresse ENREGISTRÉE (pas celle en cours de saisie) et pose la confirmation.
        <p className="muted small" data-testid="rich-link-open-current">
          {RICH_LINK_OPEN_CURRENT} <RichLinkButton text={draft.address} address={draft.address} />
        </p>
      )}
    </Modal>
  );
}

export function RichEditorCore({ id, value, onChange, toolbarLabel, onMarksMode, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy, 'aria-invalid': invalid }: RichEditorProps) {
  const [editor] = useState(() =>
    createEditor({
      namespace: 'project-os-rich-editor',
      nodes: [...RICH_EDITOR_NODES],
      theme: { text: { underline: 'rich-editor-u' } },
      onError: (error) => console.error('Éditeur riche :', error),
    }),
  );
  const input = useRef<HTMLDivElement>(null);
  const binding = useRef<MarksBinding | null>(null);
  const latestValue = useRef(value);
  latestValue.current = value;
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;
  // Textes écrits par la personne que l'écran n'a pas encore rendus en `value` : un écho en retard n'est pas une valeur venue d'ailleurs.
  const sent = useRef<string[]>([]);
  const [state, setState] = useState<BarState>(NO_STATE);
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null);
  // D-386 (FUN-N28) : zone figée dans un cadre désactivé (voir l'effet de montage).
  const [locked, setLocked] = useState(false);
  const openLink = (): void => {
    editor.update(() => {
      if ($getSelection() === null) $getRoot().selectEnd();
    }, { discrete: true });
    setLinkDraft(editor.getEditorState().read($linkDraft));
  };
  const latestOpenLink = useRef(openLink);
  latestOpenLink.current = openLink;
  const closeLink = (): void => {
    setLinkDraft(null);
    // Le curseur revient dans la zone de saisie, là où il était.
    window.setTimeout(() => editor.focus(), 0);
  };

  useEffect(() => {
    const root = input.current;
    if (!root) return undefined;
    const bound = bindMarks(editor, (text) => {
      sent.current.push(text);
      if (sent.current.length > 64) sent.current.shift();
      latestOnChange.current(text);
    });
    const unregister = mergeRegister(
      registerRichText(editor),
      registerList(editor),
      registerHistory(editor, createEmptyHistoryState(), 400),
      registerRichGuards(editor),
      // Ctrl+K : la fenêtre du lien. (La recherche globale ne prend pas ce raccourci dans une zone de saisie.)
      editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return false;
        event.preventDefault();
        event.stopPropagation();
        latestOpenLink.current();
        return true;
      }, COMMAND_PRIORITY_HIGH),
      editor.registerUpdateListener(({ editorState }) => {
        const next = editorState.read($barState);
        setState((prev) => (sameState(prev, next) ? prev : next));
      }),
    );
    bound.load(latestValue.current);
    // D-386 (FUN-N28) : dans un cadre désactivé (fiche d'un projet clôturé, « Consultation seule ») la zone ne s'écrit pas, comme les
    // autres champs.
    editor.setRootElement(root);
    // Le cadre peut changer pendant que la fiche est ouverte : on suit l'attribut `disabled` des cadres qui l'entourent.
    const follow = (): void => {
      const frozen = !!root.closest('fieldset:disabled');
      editor.setEditable(!frozen);
      setLocked(frozen);
    };
    follow();
    const frames = new MutationObserver(follow);
    for (let f = root.parentElement?.closest('fieldset'); f; f = f.parentElement?.closest('fieldset')) frames.observe(f, { attributes: true, attributeFilter: ['disabled'] });
    binding.current = bound;
    return () => {
      frames.disconnect();
      binding.current = null;
      unregister();
      bound.dispose();
      editor.setRootElement(null);
    };
  }, [editor]);

  // Valeur changée de l'extérieur (fiche rechargée, remplissage) : l'éditeur se recharge sans écrire et sans pas d'annulation.
  useEffect(() => {
    const bound = binding.current;
    if (!bound) return;
    if (value === bound.text()) {
      sent.current = [];
      return;
    }
    const echo = sent.current.lastIndexOf(value);
    if (echo >= 0) {
      sent.current.splice(0, echo + 1);
      return;
    }
    sent.current = [];
    bound.load(value);
  }, [value]);

  return (
    <div className="rich-editor">
      <RichEditorBar label={toolbarLabel} items={barItems(editor, state, openLink, onMarksMode)} />
      <div id={id} className="rich-editor-zone" data-invalid={invalid ? 'true' : undefined}>
        <div
          ref={input}
          className="rich-editor-input"
          data-testid="rich-editor-input"
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          tabIndex={0}
          spellCheck
          aria-readonly={locked || undefined}
          // Lexical gère seul le contenu de cette zone : React n'y rend aucun enfant.
          contentEditable={!locked}
          suppressContentEditableWarning
        />
      </div>
      <div className="rich-editor-note">
        <MoreHelp label={RICH_EDITOR_HINT_TOGGLE}>
          <p>{RICH_EDITOR_HINT}</p>
        </MoreHelp>
      </div>
      {linkDraft && (
        <LinkDialog
          draft={linkDraft}
          onApply={(text, address) => {
            let done = false;
            editor.update(() => {
              done = $applyLink(text, address);
            }, { discrete: true });
            if (done) closeLink();
            return done;
          }}
          onRemove={() => {
            editor.update($removeLink, { discrete: true });
            closeLink();
          }}
          onClose={closeLink}
        />
      )}
    </div>
  );
}
