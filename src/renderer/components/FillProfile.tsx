/**
 * « Confier à une personne » (D-730, UC-18) : dans un projet, le nom de la personne remplace celui du profil à pourvoir. Les compétences demandées
 * rangent les personnes en groupes, sans note ni ordre de mérite : le choix reste à qui confie le travail.
 */
import { useId, useState, type FormEvent } from 'react';
import type { PersonRecord } from '../../core/contracts/api/people';
import { sameName } from '../../core/domain/workcal-resolve';
import { PERSON_NAME_MAX } from '../../core/people';
import { matchSkills } from '../../core/people/profiles';
import { call, toApiError, type ApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { useLockGuard } from './leave-guard';
import { notifyPeopleChanged } from './people-context';
import { fillLabel, placeText } from './profile-text';
import { useToast } from './toast';
import { Button, ErrorBanner, FormField, Modal, Spinner } from './ui';

const NEW = 'nouvelle';

interface Group {
  label: string;
  people: { id: string; text: string }[];
}

/** Personnes proposées pour un profil : celles qui ont toutes les compétences demandées, celles qui en ont une partie, les autres. */
export function candidateGroups(people: readonly PersonRecord[], asked: readonly string[]): Group[] {
  const all: Group = { label: 'Ont toutes les compétences demandées', people: [] };
  const some: Group = { label: 'En ont une partie', people: [] };
  const rest: Group = { label: 'Autres personnes', people: [] };
  for (const p of people) {
    if (p.profile) continue;
    const { has, lacks } = matchSkills(asked, p.skills ?? []);
    if (has.length === 0) rest.people.push({ id: p.id, text: p.name });
    else if (lacks.length === 0) all.people.push({ id: p.id, text: p.name });
    else some.people.push({ id: p.id, text: `${p.name} (${has.join(', ')})` });
  }
  return [all, some, rest].filter((g) => g.people.length > 0);
}

/** `projectId` : le projet est déjà choisi (plan de l'équipe). Sinon, il se choisit parmi ceux qui citent le profil. */
export function FillProfileDialog({ profile, projectId, onClose }: { profile: string; projectId?: string; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const list = useQuery(() => call('people.list', undefined), []);
  const open = useQuery(() => call('people.openProfiles', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const [picked, setPicked] = useState('');
  const [to, setTo] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useLockGuard(to !== '', 'refuse');

  const people = list.data?.people ?? [];
  const card = people.find((p) => p.profile && p.name === profile);
  const places = (open.data?.find((o) => o.personId === card?.id)?.projects ?? []).filter((p) => projectId === undefined || p.projectId === projectId);
  const free = places.filter((p) => p.writable);
  const place = free.find((p) => p.projectId === picked) ?? (free.length === 1 ? free[0] : undefined);
  const asked = card?.skills ?? [];
  const groups = candidateGroups(people, asked);
  const loading = !list.data || !open.data;
  const ready = !busy && !!card && !!place && (to === NEW ? newName.trim() !== '' : to !== '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      let person = people.find((p) => p.id === to);
      if (to === NEW) {
        const added = (await call('people.add', { name: newName })).people;
        person = added.find((p) => sameName(p.name, newName));
        // La personne est inscrite : un second essai la choisit au lieu de l'inscrire encore.
        notifyPeopleChanged();
        list.reload();
        setTo(person?.id ?? '');
      }
      if (!person || person.profile) throw new Error('Ce nom est celui d’un profil à pourvoir. Donnez le nom d’une personne.');
      await call('people.fillProfile', { projectId: place.projectId, from: card.id, to: person.id });
      notifyPeopleChanged();
      toast.success(`Dans « ${place.name} », « ${profile} » est confié à ${person.name}`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={fillLabel(profile)}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            {free.length > 0 || loading ? 'Annuler' : 'Fermer'}
          </Button>
          {(free.length > 0 || loading) && (
            <Button variant="primary" type="submit" form={id} disabled={!ready}>
              Confier
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={error ?? list.error ?? open.error} title="Rien n’a changé dans le projet." />
      {loading ? (
        !(list.error ?? open.error) && <Spinner />
      ) : free.length === 0 ? (
        <p data-profile="nulle-part">
          {places.length === 0
            ? projectId === undefined
              ? 'Aucun projet ne cite ce profil. Choisissez-le d’abord comme responsable d’un élément.'
              : 'Ce projet ne cite plus ce profil.'
            : 'Ce profil n’est cité que dans des projets que vous ne pouvez pas modifier en entier.'}
        </p>
      ) : (
        <form id={id} onSubmit={(e) => void submit(e)}>
          {free.length > 1 && (
            <FormField label="Projet" htmlFor={`${id}-project`} required>
              <select id={`${id}-project`} value={picked} disabled={busy} onChange={(e) => setPicked(e.target.value)} data-autofocus>
                <option value="">Choisir un projet</option>
                {free.map((p) => (
                  <option key={p.projectId} value={p.projectId}>
                    {p.name} : {placeText(p)}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <FormField label="Personne" htmlFor={`${id}-to`} required>
            <select id={`${id}-to`} value={to} disabled={busy} onChange={(e) => setTo(e.target.value)} {...(free.length === 1 ? { 'data-autofocus': true } : {})}>
              <option value="">Choisir une personne</option>
              {asked.length === 0
                ? groups.flatMap((g) => g.people).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.text}
                    </option>
                  ))
                : groups.map((g) => (
                    <optgroup key={g.label} label={g.label}>
                      {g.people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.text}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              <option value={NEW}>Ajouter une personne…</option>
            </select>
          </FormField>
          {asked.length > 0 && <p className="small muted">Compétences demandées : {asked.join(', ')}.</p>}
          {to === NEW && (
            <FormField label="Nom de la nouvelle personne" htmlFor={`${id}-name`} required>
              <input id={`${id}-name`} value={newName} maxLength={PERSON_NAME_MAX} disabled={busy} onChange={(e) => setNewName(e.target.value)} />
            </FormField>
          )}
          <p data-profile="effet">
            {place ? `Dans « ${place.name} » (${placeText(place)}), le` : 'Dans ce projet, le'} nom de la personne remplacera « {profile} » partout, éléments terminés compris. Le profil reste dans la liste, et les autres projets ne changent pas.
          </p>
        </form>
      )}
    </Modal>
  );
}
