/**
 * Onglet « Raccourcis » de l'Aide (ERG-18, audit du 21/12/2026) : les touches de l'application, écran par écran. Une touche
 * ajoutée ou changée dans le code se met à jour ici ; l'essai `audit2112-accessibilite` compare les touches générales au code.
 */
import { SPACES } from '../../../core/ui/spaces';

interface Shortcut {
  keys: string;
  does: string;
}

export const SHORTCUT_GROUPS: readonly { title: string; rows: readonly Shortcut[] }[] = [
  {
    title: 'Partout',
    rows: [
      { keys: 'Ctrl + K', does: 'Rechercher, aller à un écran ou demander à l’assistant.' },
      { keys: 'Ctrl + N', does: 'Créer un projet dans « Projets », ou l’élément du bouton « + » dans un projet ouvert.' },
      { keys: 'Ctrl + S', does: 'Enregistrer la saisie en cours. Une décision, un visa ou un vote se valide toujours avec son bouton.' },
      ...SPACES.map((s, i) => ({ keys: `Ctrl + ${i + 1}`, does: `Ouvrir la partie « ${s.label} ».` })),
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
    ],
  },
  {
    title: 'Kanban',
    rows: [
      { keys: 'Flèches', does: 'Passer d’une carte à l’autre.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Monter ou descendre la carte.' },
      { keys: 'Alt + flèche gauche ou droite', does: 'Passer la carte dans la colonne voisine.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Sur le titre d’une colonne : la déplacer.' },
    ],
  },
  {
    title: 'Listes, Kanban, calendrier et planning',
    rows: [
      { keys: 'F', does: 'Ouvrir le filtre, quand la case « Touches f et x » de la fenêtre « Filtrer » est cochée.' },
      { keys: 'X', does: 'Effacer le filtre, avec la même case cochée.' },
    ],
  },
  {
    title: 'Planning (Gantt), dans la liste sous le diagramme',
    rows: [
      { keys: 'Alt + flèche gauche ou droite', does: 'Déplacer l’élément d’un jour de travail.' },
      { keys: 'Alt + Maj + flèche gauche ou droite', does: 'Raccourcir ou allonger l’élément d’un jour de travail.' },
    ],
  },
  {
    title: 'Calendrier',
    rows: [
      { keys: 'Alt + flèche gauche ou droite', does: 'Déplacer l’élément d’un jour.' },
      { keys: 'Alt + flèche haut ou bas', does: 'Déplacer l’élément d’une semaine.' },
    ],
  },
  {
    title: 'Textes mis en forme et commentaires',
    rows: [
      { keys: 'Ctrl + B, Ctrl + I, Ctrl + U', does: 'Gras, italique, souligné.' },
      { keys: 'Ctrl + K', does: 'Dans un texte : ajouter ou changer un lien.' },
      { keys: 'Ctrl + Entrée', does: 'Publier le commentaire.' },
    ],
  },
];

export function ShortcutsHelp() {
  return (
    <section data-testid="help-shortcuts">
      <p>
        Les touches ci-dessous évitent la souris. Vous pouvez aussi agrandir le texte seul dans Paramètres, rubrique « Apparence ».
      </p>
      {SHORTCUT_GROUPS.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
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
      ))}
    </section>
  );
}
