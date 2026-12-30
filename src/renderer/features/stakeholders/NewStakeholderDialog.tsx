/**
 * Chantier BAO-12 — « Nouvelle partie prenante » : la personne se choisit **d'abord**, dans la liste des personnes existante
 * (`PersonInput`, contexte `people-context` : aucune autre liste de noms), et son nom est proposé comme titre. Le formulaire
 * ordinaire de l'élément s'ouvre ensuite, pré-rempli (`ctx.createItem`). Un nom saisi seulement dans le titre n'est reconnu ni
 * par le masquage des envois à l'IA ni par l'export anonymisé : l'écran le dit avant de continuer.
 */
import { useState } from 'react';
import type { FieldDef, ObjectTypeDef } from '../../../core/contracts/method';
import { createTitle } from '../../components/create-words';
import { PersonInput } from '../../components/PersonInput';
import { usePeople } from '../../components/people-context';
import { Button, FormField, Modal } from '../../components/ui';

export const UNMASKED_MENTION = 'nom non reconnu : il ne sera pas masqué';
export const UNMASKED_EXPLANATION =
  'Sans personne choisie, un nom écrit dans le titre n’est pas reconnu : il n’est masqué ni dans les envois à une IA en ligne, ni dans l’export anonymisé.';

export function NewStakeholderDialog({
  type,
  personField,
  onClose,
  onContinue,
}: {
  type: ObjectTypeDef;
  /** Champ « personne » du type ; `undefined` : le type n'en désigne pas. */
  personField: FieldDef | undefined;
  onClose: () => void;
  onContinue: (preset: { title: string; fields: Record<string, unknown> }) => void;
}) {
  const people = usePeople();
  const [person, setPerson] = useState('');
  /** `null` : le titre suit la personne choisie ; sinon le titre saisi. */
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const title = typedTitle ?? person;
  const titleLabel = type.titleLabel || 'Titre';
  const ready = title.trim() !== '';
  const withoutPerson = person.trim() === '';

  const submit = () => {
    if (!ready) return;
    onContinue({ title: title.trim(), fields: personField && !withoutPerson ? { [personField.key]: person.trim() } : {} });
  };

  return (
    <Modal
      title={createTitle(type.label)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!ready} onClick={submit}>
            Continuer
          </Button>
        </>
      }
    >
      <form
        data-stk="nouvelle"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {personField && (
          <FormField
            label={personField.label}
            htmlFor="stk-new-person"
            hint="Choisissez d’abord la personne dans la liste des personnes : son nom sera reconnu, donc masqué quand il le faut. Laissez vide pour un groupe."
          >
            <PersonInput id="stk-new-person" value={person} onChange={setPerson} choices={people} data-autofocus />
          </FormField>
        )}
        <FormField label={titleLabel} htmlFor="stk-new-title" required hint={personField ? 'Proposé : le nom de la personne choisie. Modifiable.' : undefined}>
          <input id="stk-new-title" type="text" value={title} maxLength={300} onChange={(e) => setTypedTitle(e.target.value)} />
        </FormField>
        {withoutPerson && ready && (
          <p className="banner banner-warning" role="status" data-stk="non-masque">
            <strong>{UNMASKED_MENTION.charAt(0).toUpperCase() + UNMASKED_MENTION.slice(1)}.</strong> {UNMASKED_EXPLANATION}
          </p>
        )}
      </form>
    </Modal>
  );
}
