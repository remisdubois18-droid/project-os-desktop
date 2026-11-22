/**
 * ONGLETS-PLUS, étape 2 (D-260) — barre d'onglets de l'écran du projet sur une ligne, avec un menu « Plus ».
 *
 * Mêmes propriétés que `TabGroups` (`label`, `groups`, `active`, `onChange`, `panelClassName`, enfants), qui reste tel quel
 * pour les autres écrans (réunion). Une seule liste `role="tablist"` (onglets visibles, navigation `useTabNav` sur les seules
 * clés visibles), puis le bouton « Plus » **hors** de la liste (`MenuButton`, liste flottante) : Tab passe de la liste au
 * bouton, les flèches ne sortent pas de la liste (W3C APG). Choisir une entrée appelle le même `onChange(clé)` qu'un clic
 * (garde « saisie non enregistrée » UI-02 comprise) ; le focus passe ensuite à l'onglet ouvert, ou reste sur « Plus » si la
 * garde est annulée (le menu rend d'abord le focus au bouton).
 *
 * Place : règle pure `rangerBarre` (`regle.ts`). Les largeurs viennent de **copies de mesure** hors de la liste : sans
 * `id`, sans `data-tab`, sans rôle, `aria-hidden`, `inert`, hors écran, le texte posé par CSS (`::before`, attribut
 * `data-libelle`) pour n'être trouvé ni par `getByRole` ni par `getByText`. On mesure les copies, jamais la barre rendue :
 * aucune boucle mesure → rendu → mesure. La place suit le conteneur (`ResizeObserver`) et la police chargée. Sans mesure
 * (rendu statique, premier rendu) : tous les onglets dans la liste, aucun « Plus ». Le recalcul ne change ni l'onglet
 * ouvert ni la mémoire UI-10 : `active` reste celui de `ProjectPage`, et la priorité (1) le garde visible.
 *
 * Aide d'essai (`tests/e2e/helpers/onglets-projet.ts`) : chaque onglet visible et chaque entrée du menu portent leur famille
 * (`data-famille`) et leur rang d'affichage (`data-rang`) ; le trait porte la famille (`data-group`, `data-famille`).
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MenuButton, type MenuEntry } from '../../../components/Menu';
import { TabPanel, useTabNav } from '../../../components/ui';
import { rangerBarre, sansMesure, type MesuresBarre } from './regle';
import './tab-bar.css';

export interface ProjectTabBarGroup<K extends string> {
  key: string;
  label: string;
  tabs: { key: K; label: string }[];
}

// Le rendu statique n'exécute aucun effet : pas d'avertissement de mise en page côté serveur (comme `Menu.tsx`).
const useLayoutEffectSafe = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Marge de sûreté (px) gardée au bout de la ligne : arrondis de mesure, zoom. */
const MARGE = 4;

/** Texte visible et nom lu du bouton « Plus » (le nom lu contient le texte visible). */
export const plusLabel = (n: number) => `Plus (${n}) ▾`;
export const plusAriaLabel = (n: number) => `Plus (${n}) : onglets rangés`;

type MesuresFixes = Omit<MesuresBarre, 'place'>;

const largeur = (e: Element | null | undefined) => (e ? e.getBoundingClientRect().width : 0);
const nombre = (v: string) => Number.parseFloat(v) || 0;

/** Lit les copies de mesure ; `null` tant qu'elles ne sont pas en page. */
function lireCopies(boite: HTMLElement | null): MesuresFixes | null {
  if (!boite) return null;
  const vue = boite.ownerDocument.defaultView;
  if (!vue) return null;
  const ecart = nombre(vue.getComputedStyle(boite).columnGap);
  const onglets: Record<string, number> = {};
  for (const e of boite.querySelectorAll<HTMLElement>('[data-mesure-onglet]')) onglets[e.dataset.mesureOnglet!] = largeur(e) + ecart;
  const intitules: Record<string, number> = {};
  for (const e of boite.querySelectorAll<HTMLElement>('[data-mesure-intitule]')) intitules[e.dataset.mesureIntitule!] = largeur(e) + ecart;
  const vide = boite.querySelector('[data-mesure="intitule-vide"]');
  const suivant = boite.querySelector<HTMLElement>('[data-mesure="intitule-suivant"]');
  const separateur = suivant ? largeur(suivant) - largeur(vide) + nombre(vue.getComputedStyle(suivant).marginLeft) : 0;
  const trait = boite.querySelector<HTMLElement>('[data-mesure="trait"]');
  const traitStyle = trait ? vue.getComputedStyle(trait) : null;
  const traitLargeur = trait && traitStyle ? largeur(trait) + nombre(traitStyle.marginLeft) + nombre(traitStyle.marginRight) + ecart : 0;
  const plus = boite.querySelector<HTMLElement>('[data-mesure="plus"]');
  const barre = boite.parentElement;
  const ecartBarre = barre ? nombre(vue.getComputedStyle(barre).columnGap) : 0;
  return { onglets, intitules, separateur, trait: traitLargeur, plus: largeur(plus) + ecartBarre };
}

/** Place utile du conteneur de la barre (sans ses marges intérieures). */
function lirePlace(barre: HTMLElement | null): number | null {
  if (!barre) return null;
  const vue = barre.ownerDocument.defaultView;
  if (!vue) return null;
  const s = vue.getComputedStyle(barre);
  return barre.clientWidth - nombre(s.paddingLeft) - nombre(s.paddingRight) - MARGE;
}

const memes = (a: MesuresFixes | null, b: MesuresFixes | null) => JSON.stringify(a) === JSON.stringify(b);

export function ProjectTabBar<K extends string>({
  groups,
  active,
  onChange,
  label,
  panelClassName,
  children,
}: {
  groups: ProjectTabBarGroup<K>[];
  active: K;
  onChange: (key: K) => void;
  label: string;
  panelClassName?: string | undefined;
  children?: ReactNode;
}) {
  const base = useId();
  const barreRef = useRef<HTMLDivElement>(null);
  const copiesRef = useRef<HTMLDivElement>(null);
  const [fixes, setFixes] = useState<MesuresFixes | null>(null);
  const [place, setPlace] = useState<number | null>(null);
  /** Onglet choisi dans « Plus » : le focus lui sera donné une fois ouvert. */
  const focusApresChoix = useRef<K | null>(null);

  const pleins = groups.filter((g) => g.tabs.length > 0);
  const total = pleins.reduce((n, g) => n + g.tabs.length, 0);
  const signature = JSON.stringify(pleins.map((g) => [g.key, g.label, g.tabs.map((t) => [t.key, t.label])]));
  const rang = useMemo(() => new Map<string, number>(pleins.flatMap((g) => g.tabs.map((t) => t.key as string)).map((k, i) => [k, i])), [signature]);

  // Largeurs : relues quand les libellés changent et quand la police est chargée.
  useLayoutEffectSafe(() => {
    const lire = () => {
      const m = lireCopies(copiesRef.current);
      setFixes((avant) => (memes(avant, m) ? avant : m));
    };
    lire();
    let vivant = true;
    void copiesRef.current?.ownerDocument.fonts?.ready.then(() => {
      if (vivant) lire();
    });
    return () => {
      vivant = false;
    };
  }, [signature]);

  // Place : suit le conteneur.
  useLayoutEffectSafe(() => {
    const barre = barreRef.current;
    const lire = () => {
      const p = lirePlace(barreRef.current);
      setPlace((avant) => (avant === p ? avant : p));
      // Zoom ou police changés : les largeurs aussi.
      const m = lireCopies(copiesRef.current);
      setFixes((avant) => (memes(avant, m) ? avant : m));
    };
    lire();
    const Observateur = barre?.ownerDocument.defaultView?.ResizeObserver;
    if (!barre || !Observateur) return;
    const obs = new Observateur(lire);
    obs.observe(barre);
    return () => obs.disconnect();
  }, []);

  const rangement = fixes && place !== null && place > 0 ? rangerBarre(pleins, active, { ...fixes, place }) : sansMesure(pleins);
  const visibles = rangement.barre.flatMap((g) => g.tabs.map((t) => t.key as K));
  const nav = useTabNav(visibles, active, base);
  const labelledBy = `${base}-tab-${visibles.includes(active) ? active : visibles[0]}`;
  const familleDe = new Map<string, string>(pleins.flatMap((g) => g.tabs.map((t) => [t.key as string, g.label] as const)));

  // Après un choix dans « Plus » : focus sur l'onglet ouvert, une fois rendu (le menu a d'abord rendu le focus au bouton).
  // Une valeur en attente ne survit pas à un choix non abouti (garde UI-02 annulée, D-267) : à chaque rendu, elle est
  // consommée ; si `active` n'est pas l'onglet voulu, elle est effacée sans rendre le focus (il ne saute pas plus tard).
  useEffect(() => {
    const voulu = focusApresChoix.current;
    if (voulu === null) return;
    focusApresChoix.current = null;
    if (voulu !== active) return;
    nav.listRef.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(voulu)}"]`)?.focus();
  });

  const entrees: MenuEntry[] = rangement.plus.map((p, i) => ({
    key: p.tab.key,
    // Clé de l'onglet lisible par l'aide d'essai (`ongletProjet(…, { cle })`), pour deux onglets homonymes (D-262).
    testId: `plus:${p.tab.key}`,
    label: (
      <span data-famille={p.familleLabel} data-rang={rang.get(p.tab.key)}>
        {p.tab.label}
      </span>
    ),
    ...(i > 0 && rangement.plus[i - 1]!.familleKey !== p.familleKey ? { separatorBefore: true } : {}),
    onSelect: () => {
      focusApresChoix.current = p.tab.key as K;
      onChange(p.tab.key as K);
    },
  }));

  return (
    <>
      <div className="tab-bar" ref={barreRef} data-entete={rangement.entete}>
        <div className="tabs tab-groups tab-bar-list" role="tablist" aria-label={label} onKeyDown={nav.onKeyDown} ref={nav.listRef}>
          {rangement.barre.flatMap((g, i) => [
            rangement.entete === 'intitule' ? (
              <span key={`label:${g.key}`} className={i === 0 ? 'tab-group-label' : 'tab-group-label tab-group-next'} data-group={g.key} data-famille={g.label} aria-hidden="true">
                {g.label}
              </span>
            ) : i > 0 ? (
              <span key={`trait:${g.key}`} className="tab-bar-trait" data-group={g.key} data-famille={g.label} aria-hidden="true" />
            ) : null,
            ...g.tabs.map((t) => (
              <button
                key={t.key}
                {...nav.tabProps(t.key as K)}
                data-famille={familleDe.get(t.key)}
                data-rang={rang.get(t.key)}
                aria-controls={children !== undefined ? `${base}-panel` : undefined}
                className={t.key === active ? 'tab active' : 'tab'}
                onClick={() => onChange(t.key as K)}
              >
                {t.label}
              </button>
            )),
          ])}
        </div>
        {rangement.plus.length > 0 && (
          <span className="tab-bar-more">
            <MenuButton
              label={plusLabel(rangement.plus.length)}
              ariaLabel={plusAriaLabel(rangement.plus.length)}
              entries={entrees}
              floating
              size="sm"
              testId="tab-bar-more"
              // Appelé à toute fermeture, avant l'action d'un choix : un choix ancien (garde annulée) ne prend plus le focus.
              onClose={() => {
                focusApresChoix.current = null;
              }}
            />
          </span>
        )}
        {/* Copies de mesure : jamais lues comme des onglets (ni rôle, ni texte, ni identifiant). */}
        <div className="tabs tab-groups tab-bar-measure" ref={copiesRef} aria-hidden="true" inert>
          {pleins.map((g) => (
            <span key={`m:${g.key}`} className="tab-group-label" data-mesure-intitule={g.key} data-libelle={g.label} />
          ))}
          <span className="tab-group-label" data-mesure="intitule-vide" data-libelle="" />
          <span className="tab-group-label tab-group-next" data-mesure="intitule-suivant" data-libelle="" />
          <span className="tab-bar-trait" data-mesure="trait" />
          {pleins.flatMap((g) => g.tabs.map((t) => <span key={`m:${t.key}`} className="tab" data-mesure-onglet={t.key} data-libelle={t.label} />))}
          <span className="btn btn-secondary btn-sm" data-mesure="plus" data-libelle={plusLabel(Math.max(10, total))} />
        </div>
      </div>
      {children !== undefined && (
        <TabPanel base={base} labelledBy={labelledBy} className={panelClassName}>
          {children}
        </TabPanel>
      )}
    </>
  );
}
