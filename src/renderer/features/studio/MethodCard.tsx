/**
 * Carte d'une méthode dans la galerie (SM-12, E01) : nom, lignes, actions de la version décrite, « Autres choix ▾ ». Audit du 18/12/2026
 * (VIS-16, chantier C8) : le nom de la méthode est le lien « Ouvrir » (même nom accessible que l'ancien bouton) ; un seul bouton
 * reste visible sur la carte, le reste est sous « Autres choix ▾ ». Les textes, les
 * noms accessibles et le choix des actions selon les droits viennent de `core/studio/gallery.ts` : sans droit, un bouton est
 * absent, jamais grisé (REV-ST-3 (b)). Aucun nom court de méthode n'est rendu, ni en texte ni en attribut.
 *
 * Clavier : « Autres choix ▾ » s'ouvre à Entrée ou Espace et pose le focus sur sa première entrée ; Échap le ferme et rend le focus à
 * « Autres choix ▾ » ; une entrée activée rend d'abord le focus à « Autres choix ▾ », pour qu'une fenêtre refermée l'y ramène.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { GALLERY, type CardAction, type GalleryCard } from '../../../core/studio/gallery';
import { Badge, Button } from '../../components/ui';

export function MethodCard({
  card,
  token,
  restoreNoteId,
  addNoteId,
  onAction,
}: {
  card: GalleryCard;
  /** Repère de la carte pour le retour du focus : jamais le nom court de la méthode. */
  token: string;
  /** Phrase de la rubrique que cite chaque « Restaurer ». */
  restoreNoteId: string;
  /** Avertissement de la rubrique que cite chaque « Ajouter … à l’espace ». */
  addNoteId: string;
  onAction: (card: GalleryCard, action: CardAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const opener = card.actions.find((a) => a.kind === 'open' || a.kind === 'openDraft');
  const direct = card.actions.filter((a) => !a.menu && a !== opener);
  const menu = card.actions.filter((a) => a.menu);

  useEffect(() => {
    if (open) menuRef.current?.querySelector('button')?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    moreRef.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    close();
  };
  const describedBy = (a: CardAction) => (a.kind === 'restore' ? restoreNoteId : a.kind === 'add' ? addNoteId : undefined);

  return (
    <li className="studio-gallery-card" data-gallery-card={token} data-gallery-content={card.content}>
      {/* Le titre garde le nom de la méthode comme nom accessible ; le lien qu'il porte se nomme « Ouvrir la version … ». */}
      <h3 aria-label={opener ? card.name : undefined}>
        {opener ? (
          <button type="button" className="link-button studio-gallery-open" aria-label={opener.name} data-gallery-focus={`${opener.kind}:${token}`} onClick={() => onAction(card, opener)}>
            {card.name}
          </button>
        ) : (
          card.name
        )}
      </h3>
      {card.badge && (
        <p>
          <Badge tone="neutral">{card.badge}</Badge>
        </p>
      )}
      {card.lines.map((line, i) => (
        <p key={i} className={i === 0 ? 'studio-gallery-state' : 'studio-gallery-line'}>
          {line}
        </p>
      ))}
      {(direct.length > 0 || menu.length > 0) && (
        <div
          className="studio-gallery-actions"
          onKeyDown={onKeyDown}
          onBlur={(e) => {
            if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
          }}
        >
          {direct.map((a) => (
            <Button
              key={a.kind}
              size="sm"
              // S2 (audit de simplicité) : boutons ordinaires sur chaque carte ; le seul bouton bleu de la page est celui de la création.
              variant="secondary"
              aria-label={a.name}
              aria-describedby={describedBy(a)}
              data-gallery-focus={`${a.kind}:${token}`}
              onClick={() => onAction(card, a)}
            >
              {a.label}
            </Button>
          ))}
          {menu.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" ref={moreRef} aria-expanded={open} aria-label={card.moreName} data-gallery-focus={`more:${token}`} onClick={() => setOpen((o) => !o)}>
              {GALLERY.more}
            </button>
          )}
          {open && (
            <div className="studio-gallery-menu" role="group" aria-label={card.moreName} ref={menuRef}>
              {menu.map((a) => (
                <Button
                  key={a.kind}
                  size="sm"
                  variant="ghost"
                  aria-label={a.name}
                  onClick={() => {
                    close();
                    onAction(card, a);
                  }}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
