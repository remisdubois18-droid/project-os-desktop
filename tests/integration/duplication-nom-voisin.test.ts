/**
 * Dupliquer un projet repris d'un autre poste (sauvegarde-9 ; D-319, D-328) : un fichier de projet garde ses noms « hors liste ». Un nom qui ne
 * diffère d'une personne de la liste que par un accent est refusé par une écriture neuve : la duplication le laisse vide et le dit au bilan,
 * au lieu de tout annuler. Rejoué comme à l'écran, dans un lot (D-314).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { projectCopyOutcome } from '../../src/renderer/features/projects/project-copy/project-copy-messages';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { lotOf } from '../helpers/lot-ecran';
import { METHOD_KEY, poste, signerOf, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const callOf = (x: BackendApp): CopyCall => (m, p) => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
/** Paul nomme « Helene Petit » sur la fiche, une tâche et une case ; Marie reprend le projet et connaît déjà « Hélène Petit ». */
async function received() {
  env = testEnv();
  const paul = (await poste(env, 'Paul')).app;
  const marie = (await poste(env, 'Marie')).app;
  const p = callOf(paul);
  const project = (await p('projects.create', { name: 'Refonte', methodKey: METHOD_KEY, fields: { chef_projet: 'Helene Petit' } })) as { id: string };
  const make = async (title: string, person: string) => (await p('items.create', { projectId: project.id, typeKey: 'action', title, fields: { responsable: person, echeance: '2026-03-20' } })) as Item;
  const a1 = await make('Recenser', 'Helene Petit');
  await make('Rédiger', 'Nadia Roux');
  for (const [text, assignee] of [['Prévenir', 'Helene Petit'], ['Relire', 'Nadia Roux']] as const) {
    const list = (await p('checklist.add', { itemId: a1.id, text })) as { entries: { id: string; text: string }[] };
    await p('checklist.setDetails', { id: list.entries.find((e) => e.text === text)!.id, assignee, dueOn: '2026-03-10' });
  }
  const m = callOf(marie);
  await m('people.add', { name: 'Hélène Petit' });
  const filePath = join(env.root, 'refonte.posprojet');
  await p('projectfile.build', { projectId: project.id, filePath, plain: true });
  const { bodySha256 } = (await m('projectfile.inspect', { filePath })) as { bodySha256: string };
  await m('projectfile.apply', { filePath, expected: { bodySha256, signerFingerprint: await signerOf(marie, filePath) } });
  return { marie, m, sourceId: project.id };
}

describe('dupliquer un projet dont une personne a un nom voisin d’une personne de la liste', () => {
  it('la duplication aboutit ; le nom est laissé vide, le reste suit, et le bilan dit quoi et où', async () => {
    const { marie, m, sourceId } = await received();
    const source = JSON.stringify(await m('items.list', { projectId: sourceId }));
    const out = await performProjectCopy(m, { sourceId, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } }, await lotOf<CopyCall>(marie));
    expect(out.refusal).toBeNull();
    const r = out.result!;
    expect(r.failure).toBeNull();
    expect(r.complete).toBe(true);
    expect(r.peopleLeftOut).toEqual([
      { name: 'Helene Petit', on: null },
      { name: 'Helene Petit', on: 'Recenser' },
      { name: 'Helene Petit', on: 'Recenser' },
    ]);
    const projectId = r.project!.id;
    const items = (await m('items.list', { projectId })) as Item[];
    const by = (title: string) => items.find((i) => i.title === title)!;
    expect(by('Recenser').fields.responsable ?? null).toBeNull();
    expect(by('Recenser').fields.echeance).toBe('2026-03-20');
    expect(by('Rédiger').fields.responsable).toBe('Nadia Roux');
    const cases = ((await m('checklist.list', { itemId: by('Recenser').id })) as { entries: { text: string; assignee: string | null; dueOn: string | null }[] }).entries;
    expect(cases.map((e) => [e.text, e.assignee, e.dueOn])).toEqual([['Prévenir', null, '2026-03-10'], ['Relire', 'Nadia Roux', '2026-03-10']]);
    // Rien n'est deviné : ni remplacement par « Hélène Petit », ni nouvelle fiche ; le projet d'origine n'a pas changé.
    expect(((await m('people.list')) as { people: { name: string }[] }).people.map((x) => x.name)).not.toContain('Helene Petit');
    expect(JSON.stringify(await m('items.list', { projectId: sourceId }))).toBe(source);
    const said = projectCopyOutcome(r, 'Copie');
    expect(said).toContain('3 noms de personnes ne sont pas repris : ils ressemblent à un autre nom de votre liste des personnes.');
    expect(said).toContain('À choisir vous-même : « Helene Petit » (fiche du projet), « Helene Petit » (« Recenser »).');
  }, 240_000);
});
