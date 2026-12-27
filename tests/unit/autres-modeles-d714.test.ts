/** Modèles de page, de rapport, de sondage et de tâche (D-714 à D-716), calcul pur : ce qu'un modèle garde, ce qu'il refuse, ce qu'on en tire. Dates fixes. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeLink } from '../../src/core/contracts/api/documents-native';
import type { ReportDefinition } from '../../src/core/contracts/api/portfolio-reports';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProjectCopyInput, SourceItem } from '../../src/core/domain/project-copy';
import { nativeApiBlocks, type NativeBody } from '../../src/core/documents/wordml-native';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { blankChart } from '../../src/core/portfolio/project-charts';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { emptyProjectTemplate } from '../../src/core/project-templates';
import { fromTemplate } from '../../src/core/surveys';
import { checkWorkTemplate, encodeWorkTemplate, fitTask, pageTemplateFrom, parseWorkTemplate, planTask, reportTemplateFrom, taskTemplateFrom, TASK_GONE, workTemplateOutline } from '../../src/core/work-templates';

const link = (text: string): NativeLink => ({ key: `k-${text}`, text, missing: false });
type NativeSegment = { text: string; tag: string | null; alias: string | null; marker: boolean };
const text = (t: string, over: Partial<Extract<NativeBlock, { kind: 'text' }>> = {}): NativeBlock => ({ kind: 'text', text: t, links: [], spans: [{ kind: 'text', text: t }], ...over });

describe('modèle de page', () => {
  it('garde titres, textes, listes et tableaux ; le titre de la page, les images et les passages propres à Word restent', () => {
    const { content, lost } = pageTemplateFrom([
      { kind: 'title', text: 'Compte rendu du 3 mars', links: [] },
      { kind: 'heading', text: 'Contexte', links: [], level: 2 },
      text('En gras', { spans: [{ kind: 'strong', text: 'En gras' }], align: 'center' }),
      text('Fait', { role: 'done', depth: 1 }),
      { kind: 'divider', page: true },
      { kind: 'image', picture: 'p1', alt: 'Plan', width: 10, height: 10 },
      { kind: 'locked', reason: 'révisions', preview: 'Secret' },
      { kind: 'nouveau-bloc' } as unknown as NativeBlock,
    ]);
    expect(content!.blocks).toEqual([
      { kind: 'heading', text: 'Contexte', level: 2 },
      { kind: 'text', text: 'En gras', spans: [{ kind: 'strong', text: 'En gras' }], align: 'center' },
      { kind: 'text', text: 'Fait', role: 'todo', depth: 1 },
      { kind: 'divider', page: true },
    ]);
    expect(lost).toEqual({ values: 0, images: 1, passages: 2, boards: 0, queries: 0, styled: 0 });
    expect(checkWorkTemplate(content)).toEqual(content);
  });

  it('garde les réglages d’une liste et d’un graphique du projet, jamais leurs données (D-717)', () => {
    const data = { title: 'Tâches', body: { kind: 'table' as const, columns: ['Titre'], rows: [['Secret']] }, notes: [], asOf: '2026-03-03T10:00' };
    const list = { kind: 'list' as const, view: 'taches', title: 'Tâches', open: true, query: 'Durand', sort: { key: 'title', dir: 1 as const }, lines: 50 };
    const chart = { kind: 'chart' as const, chart: { id: 'page', ...blankChart(), title: 'Où en est-on' } };
    const { content, lost } = pageTemplateFrom([
      { kind: 'live', source: list, data },
      { kind: 'live', source: chart, data },
      { kind: 'live', source: { ...list, view: `tableau_${'0123456789abcdef'.repeat(2)}` }, data },
      { kind: 'live', source: { ...list, view: 'tableau_taches', query: '' }, data },
      { kind: 'live', source: null, data },
      { kind: 'live', source: list, data, elsewhere: true },
    ]);
    expect(content!.blocks).toEqual([{ kind: 'live', source: { ...list, query: '' } }, { kind: 'live', source: chart }, { kind: 'live', source: { ...list, view: 'tableau_taches', query: '' } }]);
    expect(lost).toMatchObject({ passages: 2, boards: 1, queries: 1 });
    expect(JSON.stringify(content)).not.toMatch(/Secret|Durand|0123456789/);
    expect(checkWorkTemplate(content)).toEqual(content);
    const said = workTemplateOutline(content!);
    expect(said).toContain('Liste du projet : Tâches (vue taches ; ordre title ; sans les éléments terminés ; 50 lignes au plus)');
    expect(said).toContain('Graphique du projet : Où en est-on');
    expect(() => checkWorkTemplate({ kind: 'page', blocks: [{ kind: 'live', source: list, from: 0 }] })).toThrow('ne se lit pas ici');
    expect(() => checkWorkTemplate({ kind: 'page', blocks: [{ kind: 'live', source: { ...list, view: `tableau_${'0123456789abcdef'.repeat(2)}` } }] })).toThrow('cite un tableau');
  });

  it('vide les valeurs du projet, là où elles sont écrites', () => {
    const { content, lost } = pageTemplateFrom([
      { kind: 'field', label: 'Chef de projet', text: 'Camille Martin', links: [link('Camille Martin')] },
      text('Le projet Refonte commence.', { links: [link('Refonte')], spans: [{ kind: 'text', text: 'Le projet ' }, { kind: 'strong', text: 'Refonte' }, { kind: 'text', text: ' commence.' }] }),
      // À cheval sur deux passages : le texte brut, sans la valeur.
      text('Vu par Camille Martin', { links: [link('Camille Martin')], spans: [{ kind: 'text', text: 'Vu par Camille' }, { kind: 'em', text: ' Martin' }] }),
      { kind: 'table', columns: ['Qui', 'Quoi'], rows: [{ cells: ['Alex Petit', 'Relire'], links: [[link('Alex Petit')], []] }] },
    ]);
    expect(JSON.stringify(content)).not.toMatch(/Camille|Martin|Refonte|Alex/);
    expect(content!.blocks).toEqual([
      { kind: 'field', label: 'Chef de projet', text: '' },
      { kind: 'text', text: 'Le projet … commence.', spans: [{ kind: 'text', text: 'Le projet ' }, { kind: 'strong', text: '…' }, { kind: 'text', text: ' commence.' }] },
      { kind: 'text', text: 'Vu par …' },
      { kind: 'table', columns: ['Qui', 'Quoi'], rows: [{ cells: ['…', 'Relire'] }] },
    ]);
    expect(lost.values).toBe(4);
  });

  it('deux valeurs identiques, ou une valeur dont la place n’est pas sûre, ne laissent aucune copie', () => {
    const twice = pageTemplateFrom([text('Alex, puis Alex', { links: [link('Alex'), link('Alex')] })]);
    expect(twice.content!.blocks[0]).toMatchObject({ text: '…, puis …' });
    const unsure = pageTemplateFrom([text('Alex avant Camille', { links: [link('Camille'), link('Alex')] })]);
    expect(unsure.content!.blocks[0]).toEqual({ kind: 'text', text: '… avant …' });
  });

  it('une valeur écrite aussi à la main avant sa place reliée : la bonne est vidée, le texte fixe reste', () => {
    const seg = (t: string, tag: string | null = null): NativeSegment => ({ text: t, tag, alias: null, marker: false });
    const tag = 'pos:v1:field:budget';
    const read = (...segments: NativeSegment[]) => nativeApiBlocks({ blocks: [{ parsed: { kind: 'text', segments } }], parts: {} } as unknown as NativeBody);
    const kept = (...segments: NativeSegment[]) => pageTemplateFrom(read(...segments)).content!.blocks[0];
    expect(kept(seg('Camille (chef) — responsable : '), seg('Camille', tag))).toEqual({ kind: 'text', text: 'Camille (chef) — responsable : …' });
    expect(kept(seg('Version 5 : le budget est de '), seg('5', tag), seg(' k€'))).toEqual({ kind: 'text', text: 'Version 5 : le budget est de … k€' });
    expect(kept(seg('Le plan ; phase : '), seg('an', tag), seg(' puis '), seg('an', tag))).toEqual({ kind: 'text', text: 'Le plan ; phase : … puis …' });
    // La place n'est dite que lorsqu'elle ne se devine pas.
    expect(read(seg('Budget : '), seg('5', tag))[0]).toMatchObject({ links: [{ text: '5', missing: false }] });
    expect((read(seg('Budget : '), seg('5', tag))[0] as { links: object[] }).links[0]).not.toHaveProperty('at');
  });

  it('une page sans texte ne fait pas un modèle', () => {
    expect(pageTemplateFrom([{ kind: 'title', text: 'Vide', links: [] }, text('  ')]).content).toBeNull();
  });
});

describe('modèle de rapport', () => {
  it('garde les encarts et laisse les filtres de projet, de programme et de service', () => {
    const base = emptyReport('€', REPORT_TEMPLATES.find((t) => t.key === 'personnes')!.widgets);
    const definition: ReportDefinition = { ...base, filters: [{ dim: 'project', keys: ['p1'] }], widgets: base.widgets.map((w, i) => (i === 0 ? { ...w, filters: [...w.filters, { dim: 'direction', keys: ['Achats'] }] } : w)) };
    const { content, filtersLeft } = reportTemplateFrom(definition);
    expect(filtersLeft).toBe(2);
    expect(content.definition).toEqual(base);
    expect(() => checkWorkTemplate({ kind: 'report', definition })).toThrow(/un filtre cite un projet/);
    expect(workTemplateOutline(content)).toContain('Éléments ouverts par personne');
  });
});

describe('contenu reçu ou enregistré', () => {
  it('un sondage se garde entier, un questionnaire incohérent est refusé avec sa raison', () => {
    const questionnaire = fromTemplate('vote');
    expect(encodeWorkTemplate({ kind: 'survey', questionnaire }).content).toEqual({ kind: 'survey', questionnaire });
    const wrong = { ...questionnaire, questions: [{ field: { ...questionnaire.questions[0]!.field, options: [{ key: 'c1', label: 'Seule' }] } }] };
    expect(() => checkWorkTemplate({ kind: 'survey', questionnaire: wrong })).toThrow(/au moins deux options/);
  });
  it('refuse un bloc qui renvoie à un fichier, un contenu inconnu et un texte illisible', () => {
    for (const block of [{ kind: 'keep', from: 0 }, { kind: 'title', text: 'x' }, { kind: 'text', text: 'x', from: 2 }, { kind: 'text', text: 'x', like: 1 }, { kind: 'image', picture: 'p', alt: '', width: 5, height: 5 }, { kind: 'table', columns: ['a'], rows: [{ cells: ['b'], from: 1 }] }]) {
      expect(() => checkWorkTemplate({ kind: 'page', blocks: [block] }), JSON.stringify(block)).toThrow(/ne se lit pas ici/);
    }
    expect(() => checkWorkTemplate({ kind: 'autre' })).toThrow(/n’a pas la forme attendue/);
    expect(() => parseWorkTemplate('{')).toThrow(/ne se lit pas/);
  });
  it('un modèle de tâche a un seul sommet et ne cite pas son projet', () => {
    const item = (key: string, over = {}) => ({ key, typeKey: 'action', title: key, fields: {}, days: {}, people: {}, refs: {}, phase: null, labels: [], lists: [], ...over });
    const task = (over = {}) => ({ ...emptyProjectTemplate({ key: 'm', version: '1.0.0', name: 'M' }), ...over });
    expect(() => checkWorkTemplate({ kind: 'task', task: task() })).toThrow(/un seul sommet/);
    expect(() => checkWorkTemplate({ kind: 'task', task: task({ items: [item('e1'), item('e2')] }) })).toThrow(/un seul sommet/);
    expect(() => checkWorkTemplate({ kind: 'task', task: task({ items: [item('e1', { phase: 'cadrage' })] }) })).toThrow(/cite le projet/);
    expect(() => checkWorkTemplate({ kind: 'task', task: task({ items: [item('e1')], description: 'Refonte' }) })).toThrow(/cite le projet/);
    expect(checkWorkTemplate({ kind: 'task', task: task({ items: [item('e1'), item('e2', { parent: 'e1' })] }) })).toBeTruthy();
  });
});

it('deux versions qui ne diffèrent que par un réglage ne se lisent pas pareil', () => {
  const report = emptyReport('€', REPORT_TEMPLATES[0]!.widgets);
  const [first, ...rest] = report.widgets;
  const reports: ReportDefinition[] = [report, { ...report, currency: '$' }, { ...report, includeClosed: true }, { ...report, widgets: [{ ...first!, filters: [{ dim: 'situation', keys: ['late'] }] }, ...rest] }, { ...report, widgets: [{ ...first!, size: { w: 5 } }, ...rest] }];
  expect(new Set(reports.map((definition) => workTemplateOutline({ kind: 'report', definition }))).size).toBe(reports.length);
  const line = (over = {}) => workTemplateOutline({ kind: 'page', blocks: [{ kind: 'text', text: 'Voir', ...over }] });
  const lines = [line(), line({ align: 'center' }), line({ role: 'code' }), line({ role: 'callout' }), line({ spans: [{ kind: 'strong', text: 'Voir' }] }), line({ spans: [{ kind: 'link', text: 'Voir', href: 'https://exemple.fr/a' }] }), line({ spans: [{ kind: 'link', text: 'Voir', href: 'https://exemple.fr/b' }] })];
  expect(new Set(lines).size).toBe(lines.length);
  const survey = fromTemplate('satisfaction');
  const described = { ...survey, questions: survey.questions.map((q, i) => (i === 1 ? { ...q, field: { ...q.field, description: 'En minutes.' } } : q)) };
  expect(workTemplateOutline({ kind: 'survey', questionnaire: described })).not.toBe(workTemplateOutline({ kind: 'survey', questionnaire: survey }));
});

describe('modèle de tâche', () => {
  const def = phasesMethod as MethodDefinition;
  const calendar = calendarFor(null, { team: null, people: [], project: null }).calendar;
  let seq = 0;
  const item = (id: string, over: Partial<SourceItem> = {}): SourceItem => ({ id, typeKey: 'action', title: id, fields: {}, phase: 'cadrage', ref: `A-${++seq}`, deletedAt: null, rank: `${String(seq).padStart(8, '0')}V`, ...over });
  const source = (over: Partial<ProjectCopyInput> = {}): Omit<ProjectCopyInput, 'typeKeys' | 'dates'> => ({
    description: 'Projet de Camille',
    projectFields: def.projectFields,
    projectValues: { objectifs: 'Livrer', date_debut: '2026-01-05' },
    types: def.objectTypes,
    phases: [{ key: 'cadrage', plannedEnd: '2026-02-13' }],
    items: [
      item('autre', { fields: { debut: '2026-01-05', echeance: '2026-01-09' } }),
      item('haut', { parentId: 'autre', fields: { debut: '2026-03-02', echeance: '2026-03-13', responsable: 'Camille Martin' } }),
      item('sous1', { parentId: 'haut', fields: { debut: '2026-03-02', echeance: '2026-03-04', responsable: 'Alex Petit' } }),
      item('sous2', { parentId: 'haut', fields: { debut: '2026-03-05', echeance: '2026-03-10' } }),
      item('bas', { parentId: 'sous2', typeKey: 'livrable', fields: { echeance: '2026-03-10' } }),
      item('range', { parentId: 'haut' }),
      item('dessous', { parentId: 'range' }),
    ],
    labels: [{ id: 'l1', name: 'Urgent', color: 'rouge' }],
    assignments: [{ itemId: 'autre', labelId: 'l1' }],
    archivedItemIds: new Set(['range']),
    listsOf: new Map([['sous1', [{ title: 'À faire', entries: ['Appeler'], details: [{ assignee: 'Alex Petit', dueOn: '2026-03-03', done: true }] }]]]),
    links: [{ fromId: 'sous2', toId: 'sous1', kind: 'depends_on' }, { fromId: 'haut', toId: 'autre', kind: 'depends_on' }],
    ...over,
  });
  const taken = (rootId: string, over: Partial<ProjectCopyInput> = {}) => taskTemplateFrom({ source: source(over), method: { key: def.key, version: def.version, name: def.name }, calendar, rootId });
  const made = () => {
    const r = taken('haut');
    if (!r.ok) throw new Error(r.message);
    return r;
  };

  it('prend l’élément et ce qui est rangé dessous, en jours depuis sa première date et en rôles', () => {
    const { content, roles, lost } = made();
    expect(content.items.map((i) => [i.title, i.parent ?? null, i.days])).toEqual([
      ['haut', null, { debut: 0, echeance: 9 }],
      ['sous1', 'e1', { debut: 0, echeance: 2 }],
      ['sous2', 'e1', { debut: 3, echeance: 6 }],
      ['bas', 'e3', { echeance: 6 }],
    ]);
    // Une carte archivée et ce qui est rangé dessous : laissés, et comptés.
    expect(made().below).toBe(2);
    expect(content.links).toEqual([{ from: 'e3', to: 'e2' }]);
    expect(lost.linksOutside).toBe(1);
    expect(roles.map((r) => r.person)).toEqual(['Camille Martin', 'Alex Petit']);
    expect(content).toMatchObject({ description: '', projectFields: {}, projectDays: {}, phases: [], labels: [] });
    expect(JSON.stringify(content)).not.toMatch(/Camille|Alex|2026-|cadrage/);
    expect(checkWorkTemplate({ kind: 'task', task: content })).toBeTruthy();
  });

  it('un élément disparu ou archivé n’a rien à garder', () => {
    expect(taken('inconnu')).toEqual({ ok: false, message: TASK_GONE });
    expect(taken('range')).toEqual({ ok: false, message: TASK_GONE });
  });

  it('se pose dans le projet au jour choisi, sans imposer d’étape', () => {
    const { content } = made();
    const fitted = fitTask(content, def);
    if (!fitted.ok) throw new Error(fitted.message);
    const role = content.roles[1]!.key;
    // Jeudi 30 avril ; le 1er mai et le 8 mai 2026 sont fériés, le 14 aussi.
    const r = planTask({ content: fitted.content, def, startsOn: '2026-04-30', calendar, people: new Map([[role, 'Sacha Bernard']]) });
    if (!r.ok) throw new Error(r.message);
    expect(r.obstacles).toEqual([]);
    expect(r.plan.items.map((i) => [i.title, i.fields.echeance, i.phase])).toEqual([['haut', '2026-05-18', undefined], ['sous1', '2026-05-05', undefined], ['sous2', '2026-05-12', undefined], ['bas', '2026-05-12', undefined]]);
    expect(r.plan.items[1]!.fields.responsable).toBe('Sacha Bernard');
    expect(r.plan.items[1]!.lists[0]!.details![0]).toMatchObject({ assignee: 'Sacha Bernard', dueOn: '2026-05-04' });
    expect(r.plan).toMatchObject({ description: '', projectFields: {}, phases: [] });
  });

  it('dans une autre méthode : refusé sans le type du sommet, sinon ce qui manque est dit et la suite remonte d’un cran', () => {
    const { content } = made();
    const without = (key: string): MethodDefinition => ({ ...def, objectTypes: def.objectTypes.filter((t) => t.key !== key) });
    expect(fitTask(content, without('action'))).toMatchObject({ ok: false, message: expect.stringContaining('n’a pas ce type d’élément') });
    const under = structuredClone(content);
    under.items[2]!.typeKey = 'livrable';
    under.items[3]!.typeKey = 'action';
    const fitted = fitTask(under, without('livrable'));
    if (!fitted.ok) throw new Error(fitted.message);
    expect(fitted.lost.items).toEqual(['sous2']);
    expect(fitted.content.items.map((i) => [i.title, i.parent ?? null])).toEqual([['haut', null], ['sous1', 'e1'], ['bas', 'e1']]);
    expect(fitTask(content, simpleMethod as MethodDefinition).ok).toBe(true);
  });
});
