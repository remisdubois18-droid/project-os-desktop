/** D-804 et D-805 — registre des enseignements des méthodes fournies, et sa lecture à la création d'un projet. Données fictives. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, ProjectSummary } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod, phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { ClosedLessonsView, LESSONS_NONE, LESSONS_PARTIAL } from '../../src/renderer/features/projects/ClosedLessons';
import { isLessonType, LESSONS_PER_PROJECT, readRegisterLessons, type RegisterReads } from '../../src/renderer/features/projects/closed-lessons';
import { item } from '../fixtures/bao19/method';

const type = (label: string, pluralLabel = `${label}s`, traits: string[] = []) => ({ label, pluralLabel, traits }) as Parameters<typeof isLessonType>[0];
const projet = (id: string, status: string, updatedAt: string, extra: Partial<ProjectSummary> = {}) =>
  ({ id, name: `Projet ${id}`, methodKey: 'builtin.simple', methodVersion: '1.18.0', status, updatedAt, ...extra }) as unknown as ProjectSummary;
const reads = (projects: ProjectSummary[], items: Record<string, Item[]>, def: MethodDefinition = simpleMethod, asked: string[] = []): RegisterReads => ({
  projects: async () => projects,
  method: async () => def,
  items: async (id, typeKeys) => {
    asked.push(id);
    return (items[id] ?? []).filter((i) => typeKeys.includes(i.typeKey));
  },
});

describe('type « Enseignement » (D-804)', () => {
  it('le même dans les deux méthodes fournies et dans celles qui l’avaient déjà', () => {
    const shape = (def: MethodDefinition) => {
      const t = def.objectTypes.find((x) => x.key === 'enseignement')!;
      return { ref: t.refPrefix, fields: t.fields.map((f) => [f.key, f.type]), states: def.workflows.find((w) => w.key === t.workflow)!.states, view: def.views.filter((v) => v.typeKeys.includes('enseignement')).map((v) => [v.key, v.kind]) };
    };
    const etapes = shape(METHOD_LIBRARY.find((e) => e.definition.key === 'pret.etapes' && e.definition.version === '2.4.0')!.definition);
    expect(shape(simpleMethod)).toEqual(etapes);
    expect(shape(phasesMethod)).toEqual(etapes);
  });
});

describe('reconnaître un registre', () => {
  it('aux mots du nom, jamais à une clé ; un type de documents garde sa propre règle', () => {
    for (const t of [type('Enseignement'), type('Leçon apprise', 'Leçons apprises'), type('REX', 'REX'), type('Retour d’expérience', 'Retours d’expérience')]) expect([t.label, isLessonType(t)]).toEqual([t.label, true]);
    for (const t of [type('Action'), type('Enseignant'), type('Bilan'), type('REX', 'REX', ['document'])]) expect([t.label, isLessonType(t)]).toEqual([t.label, false]);
  });
});

describe('lire les registres des projets clos', () => {
  const lesson = (title: string, state = 'partage', fields: Record<string, unknown> = {}) => item('enseignement', state, fields, title);
  it('projets clos ou archivés de la méthode, récents d’abord ; partagés avant notés ; écartés, supprimés et autres types laissés', async () => {
    const asked: string[] = [];
    const r = await readRegisterLessons('builtin.simple', reads(
      [projet('a', 'closed', '2026-11-01'), projet('b', 'archived', '2026-12-01'), projet('c', 'active', '2026-12-05'), projet('d', 'closed', '2026-12-05', { methodKey: 'builtin.phases' }), projet('e', 'closed', '2026-12-06', { deletedAt: '2026-12-07' })],
      { a: [lesson('Écarté', 'ecarte'), { ...lesson('Supprimé'), deletedAt: '2026-12-01' }, item('action', 'terminee')], b: [lesson('Noté', 'note'), lesson('Partagé', 'partage', { description: 'Livraison  tardive.', recommandation: 'x'.repeat(400) })] },
      simpleMethod, asked,
    ));
    expect(asked).toEqual(['b', 'a']);
    expect(r.lessons.map((l) => [l.projectName, l.title])).toEqual([['Projet b', 'Partagé'], ['Projet b', 'Noté']]);
    expect(r.lessons[0]).toMatchObject({ description: 'Livraison tardive.', advice: [{ label: 'Recommandation' }] });
    expect(r.lessons[0]!.advice[0]!.text).toHaveLength(301);
    expect(r.lessons[1]!.advice).toEqual([]);
    expect(r.more).toEqual([]);
  });
  it('un projet bavard ne cache pas les autres : le reste est compté, avec le chemin de son registre', async () => {
    const many = Array.from({ length: 7 }, (_, i) => lesson(`Leçon ${i}`));
    const r = await readRegisterLessons('builtin.simple', reads([projet('a', 'closed', '2026-12-02'), projet('b', 'closed', '2026-12-01')], { a: many, b: [lesson('De b')] }));
    expect(r.lessons).toHaveLength(LESSONS_PER_PROJECT + 1);
    expect(r.more).toEqual([{ projectId: 'a', projectName: 'Projet a', count: 3, viewKey: 'enseignements' }]);
  });
  it('méthode sans registre : aucun élément lu', async () => {
    const asked: string[] = [];
    expect(await readRegisterLessons('builtin.simple', reads([projet('a', 'closed', '2026-12-02')], {}, blankMethod, asked))).toEqual({ lessons: [], more: [] });
    expect(asked).toEqual([]);
  });
});

describe('encart', () => {
  const html = (props: Parameters<typeof ClosedLessonsView>[0]) => renderToStaticMarkup(createElement(ClosedLessonsView, props));
  const register = { lessons: [{ projectId: 'a', projectName: 'Projet a', itemId: 'i', ref: 'E-1', title: 'Prévenir plus tôt', description: 'Livraison tardive.', advice: [{ label: 'Recommandation', text: 'Appeler la veille.' }] }], more: [{ projectId: 'a', projectName: 'Projet a', count: 2, viewKey: 'enseignements' }] };
  it('titre, projet, description, recommandation, « Ouvrir » et le reste', () => {
    const h = html({ lessons: [], register, failed: false, onOpenItem: () => {}, onOpenRegister: () => {} });
    for (const t of ['Prévenir plus tôt', 'Projet a', 'E-1', 'Livraison tardive.', 'Recommandation : Appeler la veille.', '2 autres enseignements dans « Projet a »', 'Ouvrir son registre', 'rien n’est recopié']) expect(h).toContain(t);
    expect(html({ lessons: [], register, failed: false })).not.toContain('<button');
    expect(html({ lessons: [], failed: false })).toContain(LESSONS_NONE);
    // Une lecture sur deux a échoué : ce qui est lu reste montré, et l'écran le dit.
    const half = html({ lessons: [], register, failed: false, partial: true });
    expect(half).toContain(LESSONS_PARTIAL);
    expect(half).toContain('Prévenir plus tôt');
  });
});
