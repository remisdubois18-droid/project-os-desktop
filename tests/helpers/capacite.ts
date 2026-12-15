/**
 * D-328 (audit US-012) : une seule capacité par personne, sur sa fiche (`resources.setCapacity`). Aide des essais : retrouve la fiche par
 * son nom (ou l'inscrit) puis enregistre sa capacité, dans une unité et par période (jours par semaine par défaut).
 */
type Call = (method: string, params?: unknown) => Promise<unknown>;

interface PeopleList {
  people: { id: string; name: string; aliases: { name: string }[] }[];
}

export async function personIdOf(call: Call, name: string): Promise<string> {
  const wanted = name.trim();
  const find = (s: PeopleList) => s.people.find((p) => p.name === wanted)?.id ?? s.people.find((p) => p.aliases.some((a) => a.name === wanted))?.id;
  const known = find((await call('people.list')) as PeopleList);
  if (known) return known;
  const added = find((await call('people.add', { name: wanted })) as PeopleList);
  if (!added) throw new Error(`fiche introuvable : ${wanted}`);
  return added;
}

export async function setCapacity(call: Call, name: string, capacity: number | null, unit = 'j', period: 'week' | 'month' = 'week'): Promise<void> {
  await call('resources.setCapacity', { personId: await personIdOf(call, name), unit, period, capacity });
}
