/**
 * Onglet « Raccourcis » de l'Aide (ERG-18, audit du 21/12/2026) : les touches de l'application, écran par écran. Une touche
 * ajoutée ou changée dans le code se met à jour ici ; `raccourcis-complets` échoue si une touche annoncée par un écran manque.
 * D-601 : Ctrl + / montre la même liste dans une fenêtre, depuis n'importe quel écran, avec un champ pour y chercher.
 */
import { useState } from 'react';
import { searchFold } from '../../../core/domain/search-text';
import { SPACES } from '../../../core/ui/spaces';
import { Modal } from '../../components/ui';

interface Shortcut {
  keys: string;
  does: string;
}

/** Une seule case du filtre pour ces cinq touches (D-554). */
const CARD_KEYS_ON = ', quand la case « Touches f, x, e, d et l » de la fenêtre « Filtrer » est cochée.';

export const SHORTCUT_GROUPS: readonly { title: string; rows: readonly Shortcut[] }[] = [
  {
    title: 'Partout',
    rows: [
      { keys: 'Ctrl + K', does: 'Rechercher, aller à un écran ou demander à l’assistant.' },
      { keys: 'Ctrl + Alt + T', does: 'Ajouter une tâche, même depuis un autre logiciel. Ces touches se changent dans Paramètres, rubrique « Raccourci d’ajout ».' },
      { keys: 'Ctrl + N', does: 'Créer avec le bouton de l’écran : un projet, un élément, une réunion, un document, un sondage, un automatisme…' },
      { keys: 'Ctrl + S', does: 'Enregistrer la saisie en cours. Une décision, un visa ou un vote se valide toujours avec son bouton.' },
      ...SPACES.map((s, i) => ({ keys: `Ctrl + ${i + 1}`, does: `Ouvrir la partie « ${s.label} ».` })),
      { keys: 'Ctrl + Maj + 1 à 8', does: 'Dans un projet : ouvrir un des huit volets de son menu, dans l’ordre.' },
      { keys: 'Ctrl + /', does: 'Voir tous les raccourcis. Sur un clavier français : Ctrl + Maj + : ou la touche / du pavé numérique.' },
      { keys: 'F8', does: 'Aller au dernier avis affiché, par exemple pour choisir « Annuler ».' },
      { keys: 'Clic droit, Maj + F10', does: 'Dans un texte : couper, copier, coller, ou corriger un mot souligné en rouge. Sur une tâche : le menu de ses gestes.' },
      { keys: 'Alt + Page suivante ou précédente', does: 'Dans la fiche d’un élément : passer à la fiche suivante ou précédente de l’écran.' },
      { keys: 'Alt + flèche gauche ou droite', does: 'Revenir à la page précédente, ou aller à la suivante. Les boutons de côté de la souris font de même.' },
      { keys: 'Tab, Maj + Tab', does: 'Passer à la commande suivante ou précédente.' },
      { keys: 'Échap', does: 'Fermer la fenêtre ou le menu ouvert.' },
    ],
  },
  {
    title: 'Agrandir l’affichage',
    rows: [
      { keys: 'Ctrl et +', does: 'Agrandir toute la fenêtre.' },
      { keys: 'Ctrl et -', does: 'Réduire toute la fenêtre.' },
      { keys: 'Ctrl + 0', does: 'Revenir à la taille réelle.' },
      { keys: 'F11', does: 'Passer en plein écran, ou en sortir.' },
    ],
  },
  {
    title: 'Kanban',
    rows: [
      { keys: 'Flèches', does: 'Passer d’une carte à l’autre.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Monter ou descendre la carte.' },
      { keys: 'Alt + flèche gauche ou droite', does: 'Passer la carte dans la colonne voisine.' },
      { keys: 'Alt + Maj + flèche haut ou bas', does: 'Passer la carte dans la ligne voisine, quand le tableau est coupé en lignes.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Sur le titre d’une colonne : la déplacer.' },
      { keys: 'E', does: `Modifier la carte${CARD_KEYS_ON}` },
      { keys: 'D', does: `Déplacer la carte${CARD_KEYS_ON}` },
      { keys: 'L', does: `Ouvrir ses étiquettes${CARD_KEYS_ON}` },
      { keys: 'Ctrl + Z', does: 'Annuler le dernier déplacement.' },
      { keys: 'Échap', does: 'Quitter « Choisir des cartes ».' },
    ],
  },
  {
    title: 'Listes, Kanban, calendrier et planning',
    rows: [
      { keys: 'F', does: 'Ouvrir le filtre, quand la case « Touches f, x, e, d et l » de la fenêtre « Filtrer » est cochée. Cliquez d’abord dans la liste ou le tableau.' },
      { keys: 'X', does: 'Effacer le filtre, avec la même case cochée.' },
      { keys: 'Ctrl + Z', does: 'Annuler le dernier geste, puis les précédents.' },
    ],
  },
  {
    title: 'Liste',
    rows: [
      { keys: 'Flèches', does: 'Passer d’une case à l’autre.' },
      { keys: 'Entrée', does: 'Ouvrir la case, puis garder ce qui est écrit.' },
      { keys: 'Échap', does: 'Quitter la case sans rien changer.' },
      { keys: 'Maj + clic, Maj + Entrée', does: 'Sur le titre d’une colonne : ajouter un tri, qui départage les lignes à égalité.' },
      { keys: 'Alt + flèche gauche ou droite', does: 'Sur le titre d’une colonne : la déplacer.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Sur le titre d’une colonne : la rendre plus étroite ou plus large.' },
    ],
  },
  {
    title: 'Liste, affichage « Arbre » (découpage)',
    rows: [
      { keys: 'Flèche haut ou bas', does: 'Passer d’une ligne à l’autre.' },
      { keys: 'Flèche droite ou gauche', does: 'Déplier ou replier la ligne.' },
      { keys: 'Début, Fin', does: 'Aller à la première ou à la dernière ligne.' },
      { keys: 'Entrée', does: 'Ouvrir la fiche.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Monter ou descendre la ligne de l’élément.' },
      { keys: 'Alt + Maj + flèche droite', does: 'Ranger l’élément sous la ligne au-dessus : il devient son sous-élément.' },
      { keys: 'Alt + Maj + flèche gauche', does: 'Remonter l’élément d’un niveau.' },
    ],
  },
  {
    title: 'Planning (Gantt), dans la liste sous le diagramme',
    rows: [
      { keys: 'Alt + flèche gauche ou droite', does: 'Déplacer l’élément d’un jour de travail.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Monter ou descendre la ligne de l’élément.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Raccourcir ou allonger l’élément d’un jour de travail.' },
      { keys: 'Ctrl + Z, Ctrl + Y', does: 'Annuler, rétablir. Dans tout le Gantt.' },
    ],
  },
  {
    title: 'Planning, affichage « Équipe »',
    rows: [
      { keys: 'Alt + flèche gauche ou droite', does: 'Déplacer la tâche d’un jour.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Donner la tâche à une autre personne.' },
    ],
  },
  {
    title: 'Planning d’un modèle de projet',
    rows: [
      { keys: 'Flèche gauche ou droite', does: 'Déplacer la barre d’un jour.' },
      { keys: 'Maj + flèche gauche ou droite', does: 'Raccourcir ou allonger la barre d’un jour.' },
      { keys: 'Entrée', does: 'Ouvrir l’élément.' },
    ],
  },
  {
    title: 'Calendrier',
    rows: [
      { keys: 'Alt + flèche gauche ou droite', does: 'Déplacer l’élément d’un jour.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Déplacer l’élément d’une semaine.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Raccourcir ou allonger l’élément d’un jour.' },
      { keys: 'Alt + Maj + flèche haut ou bas', does: 'Raccourcir ou allonger l’élément d’une semaine.' },
    ],
  },
  {
    title: 'Ma journée, affichage « Heures »',
    rows: [
      { keys: 'Flèche haut ou bas', does: 'Sur le titre d’une tâche : la placer un quart d’heure plus tôt ou plus tard.' },
      { keys: 'Maj + flèche haut ou bas', does: 'Raccourcir ou allonger la tâche d’un quart d’heure.' },
      { keys: 'Ctrl + Z', does: 'Annuler le dernier geste, puis les précédents.' },
    ],
  },
  {
    title: 'Tableau blanc et schémas',
    rows: [
      { keys: 'Flèche haut ou bas', does: 'Dans le plan : choisir un élément.' },
      { keys: 'Alt + N', does: 'Ajouter un élément, après un clic dans le dessin ou dans le plan.' },
      { keys: 'F2', does: 'Modifier le texte de l’élément.' },
      { keys: 'Entrée', does: 'Garder le texte écrit.' },
      { keys: 'Alt + L', does: 'Relier l’élément à un autre.' },
      { keys: 'Alt + flèches', does: 'Déplacer l’élément. Avec Maj, il va plus loin.' },
      { keys: 'Suppr', does: 'Supprimer l’élément.' },
      { keys: 'Ctrl + D', does: 'Dupliquer les éléments choisis.' },
      { keys: 'Ctrl + A', does: 'Choisir tous les éléments.' },
      { keys: 'Maj + flèches', does: 'Dans le plan : choisir plusieurs éléments à la suite.' },
      { keys: 'Ctrl + flèches, puis Ctrl + Espace', does: 'Dans le plan : choisir des éléments séparés.' },
      { keys: 'Ctrl + Z', does: 'Annuler la dernière modification.' },
      { keys: 'Ctrl + Y', does: 'Rétablir ce qui vient d’être annulé.' },
    ],
  },
  {
    title: 'Schémas (carte d’idées, procédure, organigramme)',
    rows: [
      { keys: 'Ctrl + C', does: 'Copier les formes choisies.' },
      { keys: 'Ctrl + X', does: 'Couper les formes choisies.' },
      { keys: 'Ctrl + V', does: 'Coller les formes, dans ce schéma ou un autre de la même sorte.' },
    ],
  },
  {
    title: 'Tableau blanc',
    rows: [
      { keys: 'Flèche gauche ou droite', does: 'Après Alt + N : passer d’un choix à l’autre. Entrée l’ajoute.' },
      { keys: 'Ctrl + Entrée', does: 'Garder le texte d’un élément du tableau blanc, où Entrée passe à la ligne.' },
      { keys: 'Ctrl + V', does: 'Coller une image PNG ou JPEG.' },
    ],
  },
  {
    title: 'Page d’un document',
    rows: [
      { keys: '/', does: 'Ajouter un titre, une liste, un tableau ou une image.' },
      { keys: '@', does: 'Citer une fiche du projet : tapez ensuite sa référence ou le début de son titre.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Déplacer le bloc.' },
      { keys: 'F8', does: 'Aller au dernier avis affiché, par exemple pour choisir « Annuler ».' },
      { keys: 'Tab, Maj + Tab', does: 'Décaler un élément de liste.' },
      { keys: 'Ctrl + Entrée', does: 'Cocher ou décocher une case.' },
      { keys: 'Ctrl + Z, Ctrl + Y', does: 'Annuler, rétablir.' },
    ],
  },
  {
    title: 'Diapositives en réunion',
    rows: [
      { keys: 'Flèche droite, Page suivante', does: 'Passer à la diapositive suivante.' },
      { keys: 'Flèche gauche, Page précédente', does: 'Revenir à la diapositive précédente.' },
      { keys: 'Début, Fin', does: 'Aller à la première ou à la dernière.' },
      { keys: 'B', does: 'Mettre l’écran noir, ou revenir à la diapositive.' },
    ],
  },
  {
    title: 'Méthode en préparation',
    rows: [{ keys: 'Ctrl + Z, Ctrl + Y', does: 'Annuler ou rétablir la dernière modification.' }],
  },
  {
    title: 'Textes mis en forme et commentaires',
    rows: [
      { keys: 'Ctrl + B, Ctrl + I, Ctrl + U', does: 'Gras, italique, souligné.' },
      { keys: 'Ctrl + K', does: 'Dans un texte : ajouter ou changer un lien.' },
      { keys: 'Ctrl + Entrée', does: 'Publier le commentaire, ou poser la question à l’assistant.' },
      { keys: '@', does: 'Dans un commentaire : citer une personne.' },
    ],
  },
];

/** Groupes dont une touche ou un effet contient tous les mots cherchés ; le nom d'un groupe le montre en entier. */
export function findShortcuts(query: string): typeof SHORTCUT_GROUPS {
  const words = searchFold(query).split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => searchFold(text).includes(w));
  return SHORTCUT_GROUPS.flatMap((g) => {
    const rows = has(g.title) ? g.rows : g.rows.filter((r) => has(`${r.keys} ${r.does}`));
    return rows.length > 0 ? [{ title: g.title, rows }] : [];
  });
}

function ShortcutTables({ groups, level: Heading }: { groups: typeof SHORTCUT_GROUPS; level: 'h2' | 'h3' }) {
  return groups.map((g) => (
    <section key={g.title}>
      <Heading>{g.title}</Heading>
      <div className="table-wrap">
        <table className="table" aria-label={`Raccourcis : ${g.title}`}>
          <thead>
            <tr>
              <th scope="col">Touches</th>
              <th scope="col">Effet</th>
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r) => (
              <tr key={r.keys}>
                <th scope="row">{r.keys}</th>
                <td>{r.does}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  ));
}

export function ShortcutsHelp() {
  return (
    <section data-testid="help-shortcuts">
      <p>
        Les touches ci-dessous évitent la souris. Vous pouvez aussi agrandir le texte seul dans Paramètres, rubrique « Apparence ».
      </p>
      <ShortcutTables groups={SHORTCUT_GROUPS} level="h2" />
    </section>
  );
}

/** Fenêtre ouverte par Ctrl + /, par-dessus l'écran affiché. */
export function ShortcutsWindow({ onClose }: { onClose(): void }) {
  const [query, setQuery] = useState('');
  const groups = findShortcuts(query);
  return (
    <Modal title="Raccourcis clavier" onClose={onClose} wide>
      <label className="field">
        <span className="field-label">Rechercher un raccourci</span>
        <input type="text" data-autofocus value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p role="status">{groups.length === 0 ? 'Aucun raccourci ne correspond.' : ''}</p>
      <ShortcutTables groups={groups} level="h3" />
    </Modal>
  );
}
