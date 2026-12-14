/**
 * D-328 (audit US-012) : une seule capacité par personne, sur sa fiche (`resources.setCapacity`). Aide des essais d'interface : retrouve la fiche
 * par son nom (ou l'inscrit), puis enregistre sa capacité dans une unité et par période (jours par semaine par défaut), par le pont de l'application.
 */
import type { Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';

export async function setPersonCapacity(page: Page, name: string, capacity: number | null, unit = 'j', period: 'week' | 'month' = 'week'): Promise<void> {
  await page.evaluate(
    async ({ name, capacity, unit, period }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const call = async (method: string, params: unknown) => {
        const r = await b.invoke(method as never, params as never);
        if (!r.ok) throw new Error(r.error.message);
        return r.data as { people: { id: string; name: string; aliases: { name: string }[] }[] };
      };
      const find = (s: { people: { id: string; name: string; aliases: { name: string }[] }[] }) => s.people.find((p) => p.name === name || p.aliases.some((a) => a.name === name))?.id;
      const id = find(await call('people.list', {})) ?? find(await call('people.add', { name }));
      if (!id) throw new Error(`fiche introuvable : ${name}`);
      await call('resources.setCapacity', { personId: id, unit, period, capacity });
    },
    { name, capacity, unit, period },
  );
}
