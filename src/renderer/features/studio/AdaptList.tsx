/**
 * « Ce que vous pouvez adapter » (NOV-14, point 1) : dans la vue simple de l'éditeur, une liste courte de ce qui se règle dans
 * une méthode, avec ce qu'elle contient aujourd'hui et un bouton qui mène droit à la bonne partie des réglages avancés. Les
 * étapes, elles, se règlent sur place (frise et panneau de l'étape). Aucun nom interne à l'écran.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import { rulesOf } from '../../../core/studio/rule-editing';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import type { EditorTab } from './paths';

export interface AdaptEntry {
  tab: EditorTab;
  title: string;
  /** Ce que la méthode contient aujourd'hui, en quelques mots. */
  content: string;
  /** Texte du bouton et nom accessible (« Ouvrir les champs du projet »). */
  action: string;
}

const count = (n: number, one: string, many: string, none: string): string => (n === 0 ? none : plural(n, one, many));

/** Lignes de la liste, dans l'ordre d'affichage (fonction pure : essayée sans écran). */
export function adaptEntries(def: MethodDefinition): AdaptEntry[] {
  const typeFields = def.objectTypes.reduce((n, t) => n + t.fields.length, 0);
  const names = (labels: string[]): string => `${labels.slice(0, 4).join(', ')}${labels.length > 4 ? '…' : ''}`;
  return [
    {
      tab: 'projectFields',
      title: 'Champs du projet',
      content: count(def.projectFields.length, 'champ sur la fiche du projet', 'champs sur la fiche du projet', 'Aucun champ ajouté à la fiche du projet'),
      action: 'Ouvrir les champs du projet',
    },
    {
      tab: 'types',
      title: 'Types d’éléments et leurs champs',
      content:
        def.objectTypes.length === 0
          ? 'Aucun type d’élément'
          : `${plural(def.objectTypes.length, 'type d’élément', 'types d’éléments')} (${names(def.objectTypes.map((t) => t.pluralLabel))}), ${count(typeFields, 'champ', 'champs', 'aucun champ')}`,
      action: 'Ouvrir les types d’éléments',
    },
    {
      tab: 'workflows',
      title: 'Statuts',
      content: count(def.workflows.length, 'suite de statuts', 'suites de statuts', 'Aucun statut'),
      action: 'Ouvrir les statuts',
    },
    {
      tab: 'views',
      title: 'Vues des projets',
      content: def.views.length === 0 ? 'Aucune vue' : `${plural(def.views.length, 'vue', 'vues')} (${names(def.views.map((v) => v.label))})`,
      action: 'Ouvrir les vues',
    },
    {
      tab: 'rules',
      title: 'Règles de la méthode',
      content: count(rulesOf(def).length, 'règle « Si… alors… »', 'règles « Si… alors… »', 'Aucune règle « Si… alors… »'),
      action: 'Ouvrir les règles de la méthode',
    },
    {
      tab: 'general',
      title: 'Nom et description de la méthode',
      content: def.description.trim() ? 'Description renseignée' : 'Pas encore de description',
      action: 'Ouvrir le nom et la description',
    },
  ];
}

export function AdaptList({ def, onOpen }: { def: MethodDefinition; onOpen: (tab: EditorTab) => void }) {
  return (
    <section className="studio-adapt" aria-labelledby="studio-adapt-title" data-adapt>
      <h2 id="studio-adapt-title">Ce que vous pouvez adapter</h2>
      <p className="muted small">
        Les étapes se règlent ci-dessus : choisissez une étape dans la frise pour voir ses documents, ses réunions et ses points de validation. Le reste se règle dans
        les réglages avancés ; chaque bouton vous y mène au bon endroit.
      </p>
      <ul className="studio-adapt-list">
        {adaptEntries(def).map((e) => (
          <li key={e.tab}>
            <span className="studio-adapt-text">
              <strong>{e.title}</strong>
              <span className="muted small">{e.content}</span>
            </span>
            <Button size="sm" aria-label={e.action} onClick={() => onOpen(e.tab)}>
              Ouvrir
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
