/** Formulaires à remplir sans Project OS (D-702 à D-704) : questions, places, page et classeur. */
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { formPage } from '../../src/backend/util/form-files/page';
import { readReceivedResponse } from '../../src/backend/util/form-files/read';
import { formWorkbook } from '../../src/backend/util/form-files/workbook';
import { FORM_PAGE_LOOKS } from '../../src/core/contracts/api/forms';
import type { FieldDef } from '../../src/core/contracts/method';
import { answersFromCells, choiceLabels, draftFrom, fits, FORM_MORE_PLACE, itemSlots, parseFormDefinition, placesFor, questionFor, REQUEST_SLOTS, sendingMessage, slotsOf, starterForm, validateForm, type FormDefinition } from '../../src/core/forms';
import type { SurveyQuestion } from '../../src/core/surveys';
import { filledWorkbook, pageResponse, withParts } from '../helpers/reponse-recue';

const dir = mkdtempSync(join(tmpdir(), 'formulaire-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const KEY = '0190aaaa-bbbb-4ccc-8ddd-eeeeffff0000';
const written = (name: string, content: string | Buffer): string => {
  writeFileSync(join(dir, name), content);
  return join(dir, name);
};
const refusal = (path: string): string => {
  try {
    readReceivedResponse(path);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('Refus attendu');
};

const FIELDS: FieldDef[] = [
  { key: 'description', label: 'Description', type: 'longtext' },
  { key: 'niveau', label: 'Niveau', type: 'enum', required: true, options: [{ key: 'bas', label: 'Bas' }, { key: 'haut', label: 'Haut' }, { key: 'vieux', label: 'Vieux', retired: true }] },
  { key: 'zones', label: 'Zones', type: 'multienum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] },
  { key: 'montant', label: 'Montant', type: 'number', min: 0, max: 100 },
  { key: 'le', label: 'Le', type: 'date' },
  { key: 'sur', label: 'Sûr', type: 'boolean' },
  { key: 'pilote', label: 'Pilote', type: 'person' },
  { key: 'lien', label: 'Lien', type: 'reference', refType: 'action' },
  { key: 'total', label: 'Total', type: 'number', formula: 'montant * 2' } as unknown as FieldDef,
];
const TYPES = [{ key: 'risque', label: 'Risque', fields: FIELDS }];
const TARGET = { kind: 'item', typeKey: 'risque' } as const;
const SLOTS = itemSlots(TYPES[0]!);
const start = (): FormDefinition => starterForm(TARGET, SLOTS);
const messages = (d: unknown): string => {
  const c = validateForm(d, SLOTS);
  return c.ok ? '' : c.issues.map((i) => i.message).join(' | ');
};

describe('formulaire', () => {
  it('demande ce qu’une personne de l’extérieur peut remplir : ni personne, ni lien, ni calcul, ni choix retiré', () => {
    expect(SLOTS.fields.map((f) => f.key)).toEqual(['description', 'niveau', 'zones', 'montant', 'le', 'sur']);
    expect(start().questionnaire.questions.find((q) => q.field.key === 'niveau')!.field.options).toEqual([{ key: 'bas', label: 'Bas' }, { key: 'haut', label: 'Haut' }]);
    expect(validateForm(start(), SLOTS).ok).toBe(true);
    expect(validateForm(starterForm({ kind: 'request' }, REQUEST_SLOTS), REQUEST_SLOTS).ok).toBe(true);
    expect(slotsOf({ kind: 'item', typeKey: 'parti' }, TYPES)).toBeNull();
  });

  it('refuse un formulaire sans intitulé, deux questions pour une rubrique, une réponse qui ne va nulle part', () => {
    const d = start();
    const title = d.questionnaire.questions[0]!.field.key;
    expect(messages({ ...d, places: { ...d.places, [title]: 'field:description' } })).toMatch(/remplit déjà « Description ».*donner l’intitulé/);
    expect(messages({ ...d, places: { ...d.places, le: 'field:montant' } })).toContain('« Le » : choisissez où va la réponse.');
    expect(messages({ ...d, places: {} })).toContain('choisissez où va la réponse');
    const optional = { ...d.questionnaire, questions: d.questionnaire.questions.map((q, i) => (i ? q : { field: { ...q.field, required: false } })) };
    expect(messages({ ...d, questionnaire: optional })).toContain('la question de l’intitulé est obligatoire');
  });

  it('une question ne va que dans une rubrique qui garde sa réponse telle quelle', () => {
    const more: SurveyQuestion = { field: { key: 'x', label: 'X', type: 'enum', options: [{ key: 'bas', label: 'Bas' }, { key: 'autre', label: 'Autre' }] } };
    expect(fits(more, SLOTS.fields[1]!)).toBe(false);
    expect(placesFor(more, SLOTS)).toEqual([FORM_MORE_PLACE]);
  });

  it('range les réponses ; ce qui n’a plus de rubrique, et le nom, vont à la suite du texte', () => {
    const d = start();
    const title = d.questionnaire.questions[0]!.field.key;
    const answers = { [title]: 'Retard', description: 'Long.', niveau: 'haut', montant: 12.5, zones: ['a', 'b'] };
    expect(draftFrom(d, SLOTS, 'Ana', answers)).toEqual({ title: 'Retard', fields: { description: expect.stringMatching(/^Long\.\s+Transmis par Ana$/), niveau: 'haut', montant: 12.5, zones: ['a', 'b'] }, unplaced: [] });
    const without = { ...SLOTS, fields: SLOTS.fields.filter((f) => f.key !== 'niveau') };
    expect(draftFrom(d, without, 'Ana', answers).fields.description).toContain('Niveau : Haut');
  });

  it('sans texte principal, une réponse sans rubrique est dite à part', () => {
    const type = { label: 'Fiche', fields: [{ key: 'niveau', label: 'Niveau', type: 'number' }, { key: 'constructor', label: 'Ville', type: 'text' }] as FieldDef[] };
    const d = starterForm(TARGET, itemSlots(type));
    const title = d.questionnaire.questions[0]!.field.key;
    const slots = itemSlots({ ...type, fields: type.fields.slice(0, 1) });
    expect(draftFrom(d, slots, 'Ana', { [title]: 'T', niveau: 3, constructor: 'Lyon' } as never)).toEqual({ title: 'T', fields: { niveau: 3 }, unplaced: ['Ville : Lyon'] });
    expect(draftFrom(d, itemSlots(type), 'Ana', { [title]: 'T' })).toEqual({ title: 'T', fields: {}, unplaced: [] });
  });

  it('un champ demandé sous condition ne devient pas une question obligatoire', () => {
    expect(questionFor({ key: 'x', label: 'X', type: 'text', required: true, visibleWhen: { op: 'eq' } as never }).field.required).toBeUndefined();
  });

  it('une forme reçue hors des bornes d’un questionnaire ne sert pas', () => {
    const d = start();
    const huge = { field: { key: 'n', label: 'N', type: 'number', min: 0, max: 3_000_000 }, display: 'scale' };
    expect(parseFormDefinition(d)).toEqual(d);
    expect(parseFormDefinition({ ...d, questionnaire: { ...d.questionnaire, questions: [...d.questionnaire.questions, huge] } })).toBeNull();
  });

  it('le message d’envoi ne parle pas de Project OS', () => {
    for (const kind of ['page', 'workbook'] as const) {
      expect(sendingMessage('Mon formulaire', kind)).toContain('« Mon formulaire »');
      expect(sendingMessage('Mon formulaire', kind)).not.toMatch(/project os/i);
    }
  });
});

const HOSTILE = '"><script>alert(1)</script><img src=x onerror=alert(1)>\'&';
const hostile = (): FormDefinition['questionnaire'] => {
  const q = start().questionnaire;
  return {
    ...q,
    title: HOSTILE,
    intro: HOSTILE,
    info: `</style></script>${HOSTILE}`,
    questions: q.questions.map((x) => ({ ...x, field: { ...x.field, label: HOSTILE, description: HOSTILE, ...(x.field.options ? { options: x.field.options.map((o, i) => ({ ...o, label: `${HOSTILE}${i}` })) } : {}) } })),
  };
};

describe('page à ouvrir dans un navigateur', () => {
  const page = formPage({ formKey: KEY, questionnaire: hostile() });

  it('échappe tous les textes : un seul script, un seul style, aucune adresse', () => {
    expect(page.match(/<script/gi)).toHaveLength(1);
    expect(page.match(/<\/script/gi)).toHaveLength(1);
    expect(page.match(/<style/gi)).toHaveLength(1);
    expect(page).not.toMatch(/<img|<link|<iframe|<a |https?:|\son\w+="/i);
  });

  it('n’accepte que son propre script et son propre style, reconnus à leur empreinte', () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(page)![1]!;
    const inside = (tag: string) => page.slice(page.indexOf(`<${tag}>`) + tag.length + 2, page.indexOf(`</${tag}>`));
    const hash = (tag: string) => createHash('sha256').update(inside(tag)).digest('base64');
    expect(csp).toBe(`default-src 'none'; script-src 'sha256-${hash('script')}'; style-src 'sha256-${hash('style')}'; base-uri 'none'; form-action 'none'`);
    expect(inside('script')).toContain('posreponse');
    expect(inside('script')).not.toMatch(/fetch|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|eval|localStorage|cookie/);
  });

  it('la réponse qu’elle enregistre se relit', () => {
    const r = readReceivedResponse(written('r.posreponse', pageResponse(page, 'Ana', { le: '2027-03-15' })));
    expect(r).toMatchObject({ formKey: KEY, respondentName: 'Ana' });
    expect(r.answersTo(start().questionnaire.questions)).toEqual({ answers: { le: '2027-03-15' }, unknown: 0 });
  });
});

describe('classeur Excel', () => {
  const { questions } = start().questionnaire;
  const title = questions[0]!.field.key;
  const blank = formWorkbook({ formKey: KEY, questionnaire: start().questionnaire });
  const full = { '@nom': '  Ana   Durand ', [title]: '=1+1', description: 'Une\nou deux', niveau: 'Haut', 'zones/b': 'Oui', montant: 12.5, le: '15/03/2027', sur: 'Non' };

  it('se relit une fois rempli, chaque réponse à sa question', () => {
    const r = readReceivedResponse(written('plein.xlsx', filledWorkbook(blank, full)));
    expect(r).toMatchObject({ formKey: KEY, respondentName: 'Ana Durand', nonce: null });
    expect(r.answersTo(questions)).toEqual({ unknown: 0, answers: { [title]: '=1+1', description: 'Une\nou deux', niveau: 'haut', zones: ['b'], montant: 12.5, le: '2027-03-15', sur: false } });
  });

  it('lit une date rangée par Excel comme un nombre', () => {
    // 46461 : 15 mars 2027, dans une case au format de date.
    expect(readReceivedResponse(written('date.xlsx', filledWorkbook(blank, { ...full, le: 46461 }))).answersTo(questions).answers).toMatchObject({ le: '2027-03-15' });
  });

  it('garde un texte hostile comme du texte, et n’a ni formule, ni macro, ni lien', () => {
    const bytes = formWorkbook({ formKey: KEY, questionnaire: hostile() });
    const seen: string[] = [];
    withParts(bytes, { 'xl/worksheets/sheet1.xml': (x) => (seen.push(x), x), 'xl/worksheets/sheet2.xml': (x) => (seen.push(x), x) });
    expect(seen.join('')).not.toMatch(/<f>|<script|<img|hyperlink/i);
    expect(bytes.includes('vbaProject')).toBe(false);
    expect(readReceivedResponse(written('h.xlsx', filledWorkbook(bytes, { '@nom': 'Ana' }))).respondentName).toBe('Ana');
  });

  it('compte les réponses à des questions que le formulaire n’a plus, et met sur une ligne ce qui est court', () => {
    const r = readReceivedResponse(written('r2.xlsx', filledWorkbook(blank, { ...full, [title]: 'Deux\nlignes', '@nom': 'Ana\nDurand' })));
    expect(r.respondentName).toBe('Ana Durand');
    expect(r.answersTo(questions.filter((q) => q.field.key !== 'description'))).toMatchObject({ unknown: 1, answers: { [title]: 'Deux lignes' } });
  });

  it('dit quand le nom manque', () => {
    expect(refusal(written('vide.xlsx', blank))).toContain('n’a pas écrit son nom');
  });

  it('une valeur qui ne se lit pas reste à refuser, jamais devinée', () => {
    const cells = new Map([['niveau', 'Énorme'], ['montant', 'beaucoup'], ['le', '31/02/2027'], ['sur', 'peut-être'], ['zones/a', 'bof']]);
    expect(answersFromCells(questions, cells)).toEqual({ niveau: '?', montant: 'beaucoup', le: '31/02/2027', sur: 'peut-être', zones: ['?'] });
    expect(choiceLabels([{ key: 'a', label: 'Même' }, { key: 'b', label: 'même ' }])).toEqual(['Même', 'même  (2)']);
  });
});

describe('fichier reçu hostile : la même phrase, sans rien de ce qu’il contient', () => {
  const GENERIC = 'Ce fichier n’est pas une réponse à un formulaire.';
  const blank = formWorkbook({ formKey: KEY, questionnaire: start().questionnaire });
  const sheet1 = 'xl/worksheets/sheet1.xml';

  it.each<[string, () => string]>([
    ['un autre classeur', () => written('a.xlsx', withParts(blank, { [sheet1]: (x) => x.replace('project-os/formulaire:1:', 'SECRET:') }))],
    ['une clé inventée', () => written('b.xlsx', withParts(blank, { [sheet1]: (x) => x.replace(KEY, `SECRET' OR 1=1`) }))],
    ['ni archive ni classeur', () => written('c.xlsx', 'SECRET')],
    ['archive tronquée', () => written('d.xlsx', blank.subarray(0, blank.length - 40))],
    ['partie de 60 Mo une fois décompressée', () => written('e.xlsx', withParts(blank, { [sheet1]: (x) => x + ' '.repeat(60 * 1024 * 1024) }))],
    ['nom sans fin', () => written('h2.xlsx', filledWorkbook(blank, { '@nom': 'SECRET'.repeat(100) }))],
    ['réponse au mauvais format', () => written('i.posreponse', '{"format":"SECRET"}')],
    ['réponse avec une clé de trop', () => written('j.posreponse', pageResponse(formPage({ formKey: KEY, questionnaire: start().questionnaire }), 'Ana', {}, { SECRET: 1 }))],
    ['réponse qui vise les objets du langage', () => written('k.posreponse', pageResponse(formPage({ formKey: KEY, questionnaire: start().questionnaire }), 'Ana', {}).replace('"answers":{}', '"answers":{"__proto__":{"SECRET":true}}'))],
    ['caractère nul', () => written('l.posreponse', pageResponse(formPage({ formKey: KEY, questionnaire: start().questionnaire }), 'Ana\u0000', {}))],
  ])('%s', (_, make) => {
    const message = refusal(make());
    expect(message).toContain(GENERIC);
    expect(message).not.toContain('SECRET');
  });

  it('les marques invisibles qui maquillent un texte sont retirées', () => {
    const page = formPage({ formKey: KEY, questionnaire: start().questionnaire });
    expect(readReceivedResponse(written('g.xlsx', filledWorkbook(blank, { '@nom': 'Ana\u202Efdp' }))).respondentName).toBe('Anafdp');
    const r = readReceivedResponse(written('g.posreponse', pageResponse(page, 'A\u202Ena', { description: 'x\u2066y\nz' })));
    expect([r.respondentName, r.answersTo(start().questionnaire.questions).answers]).toEqual(['Ana', { description: 'xy\nz' }]);
    expect(refusal(written('g2.posreponse', pageResponse(page, '\u202E', {})))).toContain(GENERIC);
  });

  it('des lignes sans fin s’arrêtent à la borne', () => {
    const long = withParts(filledWorkbook(blank, { '@nom': 'Ana' }), { [sheet1]: (x) => x.replace('</sheetData>', `${'<row><c t="inlineStr"><is><t>SECRET</t></is></c></row>'.repeat(60_000)}</sheetData>`) });
    const t0 = performance.now();
    expect(readReceivedResponse(written('f.xlsx', long)).respondentName).toBe('Ana');
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('un fichier trop gros est refusé avant d’être lu', () => {
    expect(refusal(written('gros.xlsx', Buffer.alloc(5 * 1024 * 1024)))).toContain('dépasse la limite');
    expect(refusal(written('gros.posreponse', Buffer.alloc(2 * 1024 * 1024)))).toContain('dépasse la limite');
  });
});

describe('présentations de la page (D-757)', () => {
  it('chacune a son style, reconnu par la page ; les questions et le script ne changent pas', () => {
    const pages = FORM_PAGE_LOOKS.map((look) => formPage({ formKey: KEY, questionnaire: start().questionnaire }, look));
    const styles = pages.map((p) => /<style>([\s\S]*?)<\/style>/.exec(p)![1]!);
    expect(new Set(styles).size).toBe(3);
    pages.forEach((p, i) => expect(p).toContain(`style-src 'sha256-${createHash('sha256').update(styles[i]!, 'utf8').digest('base64')}'`));
    expect(new Set(pages.map((p) => p.slice(p.indexOf('</style>')))).size).toBe(1);
    expect(formPage({ formKey: KEY, questionnaire: start().questionnaire })).toBe(pages[0]);
  });
});
