/**
 * Gabarit de page (chantier D1, audit du 18/12/2026 : VIS-01, REG-11) : le bouton bleu de la page a **une seule place** — en haut à
 * droite, à hauteur du titre — et **une seule forme de libellé** : « + Nom de la chose » (« + Réunion », « + Document »,
 * « + Ligne budgétaire »).
 *
 * La page du projet pose un emplacement dans son en-tête (`PageActionSlot`) ; une rubrique qui a sa propre action de création (fenêtre
 * à elle : planifier une réunion, générer un document…) y rend son bouton avec `CreateButton` au lieu de le poser dans sa colonne ou
 * dans une carte. Hors de la page du projet (essais de composants, page sans emplacement), le bouton reste à sa place, en ligne.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './ui';

/** Emplacement de l'en-tête : `present` dit qu'une page le fournit ; `element` est nul tant que l'en-tête n'est pas monté. */
export interface PageActionSlotValue {
  present: true;
  element: HTMLElement | null;
}

export const PageActionSlot = createContext<PageActionSlotValue | null>(null);

/** Libellé d'un bouton de création : « + » et le nom de la chose, toujours sous cette forme. */
export function createLabel(thing: string): string {
  return `+ ${thing.trim()}`;
}

/** Contenu porté dans l'en-tête de la page ; sans emplacement fourni, rendu en ligne. */
export function PageAction({ children }: { children: ReactNode }) {
  const slot = useContext(PageActionSlot);
  if (!slot) return <div className="page-action-inline">{children}</div>;
  return slot.element ? createPortal(children, slot.element) : null;
}

/** Bouton bleu de création de la page : « + Nom », dans l'en-tête. */
export function CreateButton({ thing, onClick, disabled, title, testId }: { thing: string; onClick: () => void; disabled?: boolean; title?: string; testId?: string }) {
  return (
    <PageAction>
      <Button variant="primary" onClick={onClick} disabled={disabled} {...(title ? { title } : {})} {...(testId ? { 'data-testid': testId } : {})} data-page-action="">
        {createLabel(thing)}
      </Button>
    </PageAction>
  );
}

/** Type d'élément créable par la page (clé `typeKey` des modules, ou `key` d'un type de la méthode). */
export type PageCreatableType = { label: string } & ({ typeKey: string } | { key: string });
const typeKeyOf = (t: PageCreatableType): string => ('typeKey' in t ? t.typeKey : t.key);

/**
 * Création d'une page à plusieurs types (budget, marchés, décisions…) : le premier type en bouton bleu dans l'en-tête, les autres
 * en boutons ordinaires à la place de l'appel, tous au même libellé « + Nom ».
 */
export function CreateTypes({ types, onCreate }: { types: readonly PageCreatableType[]; onCreate: (typeKey: string) => void }) {
  const [first, ...others] = types;
  if (!first) return null;
  return (
    <>
      <CreateButton thing={first.label} onClick={() => onCreate(typeKeyOf(first))} />
      {others.map((t) => (
        <Button key={typeKeyOf(t)} onClick={() => onCreate(typeKeyOf(t))}>
          {createLabel(t.label)}
        </Button>
      ))}
    </>
  );
}
