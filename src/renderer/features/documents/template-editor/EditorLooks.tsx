/**
 * Zones de l'éditeur rangées autrement (D-757), au choix de la personne : un ruban au-dessus de la page, ou des panneaux qui s'ouvrent au besoin
 * sur une page seule. Une zone cachée reste en place : les blocs et les réglages y sont posés par l'éditeur (`EditorZones`).
 */
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Sign } from '../../../components/icons';
import { Button, useTabNav } from '../../../components/ui';
import './editor-looks.css';

const TABS = [['blocks', 'Insérer'], ['settings', 'Réglages']] as const;
type Tab = (typeof TABS)[number][0];

/** Ruban : blocs à poser et réglages, un onglet chacun. La mise en forme du texte reste au-dessus de la page. `openFor` : un élément choisi montre ses réglages. */
export function RibbonZones({ blocks, settings, inert, openFor }: { blocks: Ref<HTMLDivElement>; settings: Ref<HTMLDivElement>; inert: boolean; openFor: string | null }) {
  const [tab, setTab] = useState<Tab>('blocks');
  const id = useId();
  const nav = useTabNav(TABS.map(([key]) => key), tab, id);
  const refs = { blocks, settings };
  useEffect(() => {
    if (openFor) setTab('settings');
  }, [openFor]);
  return (
    <div className="template-ribbon" inert={inert} data-testid="template-ribbon">
      <div className="tabs" role="tablist" aria-label="Outils du modèle" onKeyDown={nav.onKeyDown} ref={nav.listRef}>
        {TABS.map(([key, label]) => (
          <button key={key} {...nav.tabProps(key)} className={key === tab ? 'tab active' : 'tab'} aria-controls={`${id}-${key}`} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {TABS.map(([key]) => (
        <div key={key} className="template-ribbon-panel" role="tabpanel" id={`${id}-${key}`} aria-labelledby={`${id}-tab-${key}`} hidden={tab !== key} ref={refs[key]} />
      ))}
    </div>
  );
}

/** Zone de côté. Avec `button`, elle flotte sur la page, fermée au départ ; `openFor` : un élément choisi l'ouvre. */
export function SideZone({ className, label, button, zone, openFor = null, children }: { className: string; label: string; button: string | null; zone?: Ref<HTMLDivElement>; openFor?: string | null; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (openFor) setOpen(true);
  }, [openFor]);
  // Écouté dans la page et non par React : les blocs et les réglages arrivent par un portail, leurs touches ne passent pas par cette zone.
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !frame.current?.contains(e.target as Node)) return;
      setOpen(false);
      frame.current.querySelector('button')?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  if (button === null) return <aside className={className} aria-label={label} ref={zone}>{children}</aside>;
  return (
    <div className={`template-float-zone${className.includes('is-settings') ? ' is-right' : ''}`} ref={frame}>
      <div>
        <Button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <Sign kind={open ? 'open' : 'closed'} /> {button}
        </Button>
      </div>
      <aside id={id} className={className} aria-label={label} hidden={!open} ref={zone}>{children}</aside>
    </div>
  );
}
