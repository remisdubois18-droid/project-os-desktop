/** Responsable d'une carte (Frise, D-514) : ses initiales ; un clic ouvre la liste des personnes et change le responsable sans ouvrir la fiche. */
import { Avatar } from '../../../components/Avatar';
import { MenuButton } from '../../../components/Menu';
import { usePeople } from '../../../components/people-context';
import { Sign } from '../../../components/icons';

export const NO_PERSON = 'Sans responsable';
export const personButtonName = (itemRef: string, name: string | null): string => (name ? `Responsable de ${itemRef} : ${name}. Changer` : `Choisir le responsable de ${itemRef}`);

export function KanbanCardPerson({ itemRef, name, onChoose }: { itemRef: string; name: string | null; onChoose?: ((name: string | null) => void) | undefined }) {
  const people = usePeople();
  if (!onChoose || !people) {
    return name ? (
      <span className="kanban-card-person" title={name}>
        <Avatar name={name} />
        <span className="sr-only">{name}</span>
      </span>
    ) : null;
  }
  const names = [...new Set([...people.map((p) => p.name), ...(name ? [name] : [])])];
  const self = people.find((p) => p.self)?.name;
  const line = (text: string, who: string | null) => (
    <span className="kanban-person-line">
      <Avatar name={who} />
      {text}
      {who === name && <Sign kind="yes" />}
      {who === name && <span className="sr-only"> (choix actuel)</span>}
    </span>
  );
  return (
    <span className="kanban-card-person" title={name ?? NO_PERSON}>
      <MenuButton
        floating
        bare
        testId="kanban-card-person"
        ariaLabel={personButtonName(itemRef, name)}
        label={
          <>
            <Avatar name={name} />
            <span className="sr-only">{name ?? NO_PERSON}</span>
          </>
        }
        entries={[
          ...names.map((n) => ({ key: n, label: line(n === self ? `Moi (${n})` : n, n), onSelect: () => n !== name && onChoose(n) })),
          { key: '\u0000none', label: line(NO_PERSON, null), separatorBefore: true, onSelect: () => name !== null && onChoose(null) },
        ]}
      />
    </span>
  );
}
