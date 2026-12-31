/** Réglages « Présentation des écrans » (D-757) : un choix par écran, dessiné en petit, appliqué tout de suite. */
import type { ReactNode } from 'react';
import { LOOKS, setLook, useLook, type Look, type LookKey } from './looks';
import './looks-panel.css';

interface LookText {
  title: string;
  where: string;
  names: { [L in string]: string };
}
const TEXTS: { [K in LookKey]: LookText & { names: Record<Look<K>, string> } } = {
  menu: { title: 'Menu de gauche', where: 'Partout dans l’application. Sauf dans « Complet », les rubriques qui se ressemblent n’en font plus qu’une. « Deux colonnes » demande une grande fenêtre.', names: { full: 'Complet', short: 'Liste courte', groups: 'Groupes à ouvrir', columns: 'Deux colonnes' } },
  item: { title: 'Fiche d’un élément', where: 'Dans un projet. « À côté de la page » laisse la liste ou le tableau visible : un clic sur une autre ligne change la fiche. Le bouton de la fiche fait le même choix.', names: { center: 'Au centre', side: 'À côté de la page' } },
  rows: { title: 'Lignes des listes', where: 'Dans tous les tableaux. « Serrées » en montre plus à la fois, utile dans une petite fenêtre.', names: { normal: 'Normales', tight: 'Serrées' } },
  network: { title: 'Cases du réseau des tâches', where: 'Dans un projet, Planning, affichage « Réseau ».', names: { card: 'Carte', compact: 'Compacte', detail: 'Détaillée, avec les marges' } },
  templates: { title: 'Page « Modèles »', where: 'Dans le Studio.', names: { cards: 'Créer en haut, liste dessous', kinds: 'Rangée par sorte', gallery: 'Vitrine' } },
  editor: { title: 'Éditeur de modèles', where: 'Pour les modèles Word, Excel et PowerPoint. Un éditeur déjà ouvert garde sa présentation.', names: { zones: 'Blocs, page, réglages', ribbon: 'Outils en haut', page: 'Page seule' } },
  comments: { title: 'Commentaires sur un PDF ou une image', where: 'Dans les documents d’un projet.', names: { side: 'À côté de la page', bubble: 'En bulle, sur la page' } },
  form: { title: 'Page d’un formulaire à remplir', where: 'Ce que verra la personne qui répond. Un fichier déjà enregistré ne change pas.', names: { sheet: 'Feuille', cards: 'Cartes', columns: 'Deux colonnes' } },
};

/** Nom d'une présentation, pour la rappeler ailleurs que dans les réglages. */
export const lookName = <K extends LookKey>(key: K, look: Look<K>): string => (TEXTS[key].names as Record<string, string>)[look]!;

/* Dessins sur 120 × 72. `b` : cadre, `t` : texte, `a` : ce qui ressort. */
const b = (x: number, y: number, width: number, height: number) => <rect key={`b${x}-${y}-${width}`} className="look-box" x={x} y={y} width={width} height={height} rx={3} />;
const t = (x: number, y: number, width: number) => <rect key={`t${x}-${y}`} className="look-text" x={x} y={y} width={width} height={3} rx={1.5} />;
const a = (x: number, y: number, width: number, height: number) => <rect key={`a${x}-${y}`} className="look-accent" x={x} y={y} width={width} height={height} rx={2} />;
const many = <T,>(of: readonly T[], draw: (at: T) => ReactNode): ReactNode => of.map(draw);

const SKETCHES: { [K in LookKey]: Record<Look<K>, ReactNode> } = {
  menu: {
    full: <>{b(4, 4, 44, 64)}{a(8, 9, 36, 5)}{many([18, 32, 60], (y) => t(8, y, 28))}{many([25, 39, 46, 53], (y) => t(14, y, 22))}{b(54, 4, 62, 64)}{t(60, 12, 30)}</>,
    short: <>{b(4, 4, 44, 64)}{a(8, 9, 36, 5)}{many([20, 30, 40, 50], (y) => t(8, y, 28))}{b(54, 4, 62, 64)}{t(60, 12, 30)}</>,
    groups: <>{b(4, 4, 44, 64)}{a(8, 9, 36, 5)}{many([19, 40, 50, 60], (y) => <g key={y}>{t(8, y, 24)}{a(40, y - 1, 4, 4)}</g>)}{many([26, 33], (y) => t(14, y, 22))}{b(54, 4, 62, 64)}{t(60, 12, 30)}</>,
    columns: <>{b(4, 4, 16, 64)}{many([9, 20, 31, 58], (y) => a(9, y, 6, 6))}{b(22, 4, 36, 64)}{many([12, 21, 30, 39, 48], (y) => t(27, y, 24))}{b(64, 4, 52, 64)}{t(70, 12, 26)}</>,
  },
  item: {
    center: <>{many([10, 20, 30, 40, 50, 60], (y) => t(6, y, 108))}{b(26, 8, 68, 56)}{t(32, 15, 30)}{many([25, 33, 41], (y) => t(32, y, 50))}{a(76, 54, 12, 5)}</>,
    side: <>{many([10, 20, 40, 50, 60], (y) => t(6, y, 52))}{a(4, 28, 56, 7)}{b(66, 4, 50, 64)}{t(72, 11, 24)}{many([21, 29, 37], (y) => t(72, y, 38))}</>,
  },
  rows: {
    normal: <>{b(8, 5, 104, 62)}{a(14, 11, 40, 4)}{many([23, 37, 51], (y) => <g key={y}>{t(14, y, 44)}{t(74, y, 28)}{t(8, y + 8, 104)}</g>)}</>,
    tight: <>{b(8, 5, 104, 62)}{a(14, 11, 40, 4)}{many([20, 28, 36, 44, 52, 60], (y) => <g key={y}>{t(14, y, 44)}{t(74, y, 28)}</g>)}</>,
  },
  network: {
    card: <>{b(8, 20, 44, 32)}{t(13, 26, 14)}{t(13, 33, 32)}{t(13, 43, 20)}{a(38, 41, 7, 7)}{b(68, 20, 44, 32)}{t(73, 26, 14)}{t(73, 33, 30)}{t(73, 43, 20)}{a(98, 41, 7, 7)}{t(53, 35, 14)}</>,
    compact: <>{many([8, 30, 52], (y) => <g key={y}>{b(8, y, 44, 14)}{t(13, y + 5, 30)}{b(68, y, 44, 14)}{t(73, y + 5, 28)}{t(53, y + 5, 14)}</g>)}</>,
    detail: <>{many([8, 68], (x) => <g key={x}>{b(x, 14, 44, 44)}{many([0, 14, 28], (d) => <g key={d}>{t(x + 4 + d, 19, 8)}{t(x + 4 + d, 50, 8)}</g>)}{t(x + 6, 35, 32)}</g>)}{t(53, 35, 14)}</>,
  },
  templates: {
    cards: <>{many([8, 35, 62, 89], (x) => <g key={x}>{b(x, 8, 23, 16)}{a(x + 4, 13, 5, 5)}</g>)}{many([34, 44, 54, 64], (y) => t(8, y, 104))}</>,
    kinds: <>{many([10, 20, 30, 40, 50, 60], (y) => t(8, y, 22))}{a(6, 27, 28, 9)}{many([12, 24, 36], (y) => t(44, y, 68))}</>,
    gallery: <>{many([8, 42], (y) => many([8, 44, 80], (x) => <g key={`${x}-${y}`}>{b(x, y, 32, 26)}{a(x + 10, y + 4, 12, 10)}{t(x + 5, y + 19, 20)}</g>))}</>,
  },
  editor: {
    zones: <>{b(4, 8, 24, 56)}{b(92, 8, 24, 56)}{b(36, 8, 48, 56)}{a(9, 14, 6, 6)}{a(18, 14, 6, 6)}{t(9, 28, 14)}{t(97, 14, 14)}{t(97, 22, 14)}{t(42, 16, 26)}{t(42, 26, 36)}{t(42, 33, 36)}</>,
    ribbon: <>{b(4, 5, 112, 16)}{many([9, 20, 31, 42], (x) => a(x, 10, 6, 6))}{t(56, 11, 20)}{b(28, 27, 48, 42)}{t(34, 34, 26)}{t(34, 43, 36)}{t(34, 50, 36)}{b(90, 27, 26, 42)}{t(95, 34, 16)}{t(95, 41, 16)}</>,
    page: <>{b(34, 5, 52, 64)}{t(40, 13, 28)}{t(40, 23, 40)}{t(40, 30, 40)}{t(40, 37, 32)}{a(6, 8, 18, 7)}{a(96, 8, 18, 7)}</>,
  },
  comments: {
    side: <>{b(8, 6, 58, 60)}{t(14, 14, 36)}{t(14, 22, 42)}{a(48, 34, 8, 8)}{b(74, 6, 38, 26)}{t(79, 13, 26)}{t(79, 21, 20)}</>,
    bubble: <>{b(20, 6, 80, 60)}{t(26, 13, 44)}{t(26, 21, 60)}{a(36, 28, 8, 8)}{b(44, 40, 48, 22)}{t(50, 46, 34)}{t(50, 53, 24)}</>,
  },
  form: {
    sheet: <>{t(26, 7, 36)}{b(24, 16, 72, 52)}{many([22, 38, 54], (y) => <g key={y}>{t(30, y, 26)}{b(30, y + 5, 60, 7)}</g>)}</>,
    cards: <>{a(24, 5, 72, 13)}{many([22, 45], (y) => <g key={y}>{b(24, y, 72, 20)}{t(30, y + 4, 26)}{b(30, y + 9, 60, 7)}</g>)}</>,
    columns: <>{t(10, 8, 40)}{many([22, 38, 54], (y) => <g key={y}>{t(10, y + 3, 28)}{b(48, y, 62, 9)}</g>)}</>,
  },
};

function LookPanel<K extends LookKey>({ of }: { of: K }) {
  const chosen = useLook(of);
  const { title, where } = TEXTS[of];
  return (
    <fieldset className="form-section theme-choice look-choice" data-look-choice={of} aria-describedby={`look-${of}-where`}>
      <legend>{title}</legend>
      <p className="muted small" id={`look-${of}-where`}>{where}</p>
      <div className="checkbox-group theme-cards">
        {(LOOKS[of] as readonly Look<K>[]).map((look) => (
          <label key={look} className={`checkbox theme-card${chosen === look ? ' is-chosen' : ''}`}>
            <svg className="look-sketch" viewBox="0 0 120 72" aria-hidden="true">{SKETCHES[of][look]}</svg>
            <span className="theme-card-label">
              <input type="radio" name={`ui-look-${of}`} value={look} checked={chosen === look} onChange={() => setLook(of, look)} />
              {lookName(of, look)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function LooksPanel() {
  return (
    <section aria-labelledby="looks-title" className="looks-panel">
      <h2 id="looks-title">Présentation des écrans</h2>
      <p className="muted">Certains écrans ont plusieurs présentations. Choisissez la vôtre : votre choix reste sur ce poste.</p>
      {(Object.keys(LOOKS) as LookKey[]).map((key) => <LookPanel key={key} of={key} />)}
    </section>
  );
}
