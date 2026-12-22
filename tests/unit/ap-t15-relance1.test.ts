/**
 * AP-T15, relance 1 (relecture adverse du 2026-11-18) — fonctions pures et textes : I1 (portée dite sans phrase
 * fausse), M2 (une liste enregistrée qui contient une clé inconnue ne vaut aucune classe), M4 (la description de
 * « Personnes » dit par où un nom peut partir quand même), M5 (une classe coupée par la borne ajoute la consigne
 * « certains éléments ne t'ont pas été transmis » au texte envoyé), I3 (le guide ne promet plus une liste de l'aperçu).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classAccordMissing, DATA_SETTINGS_NEVER, DATA_SETTINGS_SCOPE, dataClass, LONG_TEXT_MAX, readClasses } from '../../src/core/providers/data-classes';
import { buildContextPack, CONTEXT_MAX_CHARS } from '../../src/backend/modules/providers/context-pack';
import { applyDataClasses, CLASS_CUT_INSTRUCTION, type ClassValue } from '../../src/backend/modules/providers/contexts/classes';

const TOKEN = 'jetonfixe0123456789';
const GUIDE = readFileSync(join(__dirname, '../../docs/guide/12-connecteurs-assistants.md'), 'utf8').replace(/\s+/g, ' ');

describe('I1 — ce qui ne part pas est dit pour l’assistant Projet seulement', () => {
  it('écran : « L’assistant Projet n’envoie jamais… », et la portée nomme les trois autres chemins', () => {
    expect(DATA_SETTINGS_NEVER.startsWith('L’assistant « Projet » n’envoie jamais')).toBe(true);
    expect(DATA_SETTINGS_NEVER).not.toMatch(/^Ne partent jamais/);
    for (const named of ['Réunion — résumé', 'Réunion — actions', 'transcription entière', 'enregistrement audio']) expect(DATA_SETTINGS_SCOPE, named).toContain(named);
  });

  it('guide : même phrase, mêmes trois chemins ; plus de « Ne partent jamais, quel que soit le réglage »', () => {
    expect(GUIDE).not.toContain('Ne partent **jamais**, quel que soit le réglage');
    expect(GUIDE).toContain('L’assistant « Projet » n’envoie **jamais**');
    expect(GUIDE).toContain('« Réunion — résumé » et « Réunion — actions » envoient la transcription entière');
    expect(GUIDE).toContain('envoie l’enregistrement audio');
  });
});

describe('I3 — le guide ne dit plus que l’aperçu liste les classes ajoutées', () => {
  it('la phrase « un administrateur peut y ajouter » a disparu ; l’aperçu les dit dans ses mentions', () => {
    expect(GUIDE).not.toContain('administrateur peut y ajouter');
    expect(GUIDE).toContain('ne figurent pas dans cette liste');
  });
});

describe('M2 — une liste enregistrée avec une clé inconnue ne vaut aucune classe', () => {
  it('réglage : la clé connue voisine n’est pas gardée', () => {
    expect(readClasses('["project.inconnue","project.amounts"]')).toEqual([]);
    expect(readClasses(['project.people', 'project.tout'])).toEqual([]);
    expect(readClasses('["project.amounts","project.long-text","project.amounts"]')).toEqual(['project.long-text', 'project.amounts']);
  });

  it('accord : une liste douteuse ne couvre rien', () => {
    const conn = { destination: 'https://ia.example.test', consentAt: '2026-11-18T10:00:00.000Z' };
    const accord = { classes: readClasses('["project.people","project.plus-tard"]'), destination: conn.destination, configConsentAt: conn.consentAt };
    expect(classAccordMissing(accord, conn, ['project.people'])).toEqual(['project.people']);
  });
});

describe('M4 — « Personnes » : par où un nom peut partir quand même', () => {
  it('la description nomme le titre et le texte long', () => {
    const d = dataClass('project.people').description;
    expect(d).toContain('titre');
    expect(d).toContain('Textes longs');
  });

  it('le guide le dit aussi', () => {
    expect(GUIDE).toContain('Un nom écrit dans le titre d’un élément part toujours');
  });
});

describe('M5 — classe coupée par la borne : la consigne est dans le texte envoyé', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ id: `k${i}`, ref: `A-${i + 1}`, title: `Élément ${i + 1}` }));
  const tooMany = Array.from({ length: 1200 }, (_, i) => ({ id: `r${i}`, ref: `R-${i + 1}`, title: `Risque ${i + 1}` }));
  const base = () => buildContextPack({ project: { name: 'Refonte', phase: null }, types: [{ key: 'action', label: 'Action', items }], question: 'Q', token: TOKEN });
  const many = new Map<string, ClassValue[]>();
  for (const it of items) many.set(it.id, [{ key: 'project.long-text', label: 'Description', value: 'y'.repeat(LONG_TEXT_MAX) }, { key: 'project.people', label: 'Responsable', value: 'Zoé Petit' }]);

  it('la consigne est celle du paquet partiel, mot pour mot', () => {
    const partial = buildContextPack({ project: { name: 'Refonte', phase: null }, types: [{ key: 'risque', label: 'Risque', items: tooMany }], question: 'Q', token: TOKEN });
    expect(partial.text.split('\n')).toContain(CLASS_CUT_INSTRUCTION);
    expect(CLASS_CUT_INSTRUCTION).toContain('ne t’ont pas été transmis');
  });

  it('une classe coupée : la consigne est ajoutée une fois, avant le bloc de données, sous la borne', () => {
    const out = applyDataClasses(base(), many, ['project.long-text', 'project.people']);
    expect(out.outcome.cut).toEqual(['project.long-text']);
    const lines = out.pack.text.split('\n');
    expect(lines.filter((l) => l === CLASS_CUT_INSTRUCTION).length).toBe(1);
    expect(lines.indexOf(CLASS_CUT_INSTRUCTION)).toBeLessThan(lines.indexOf(`<${out.pack.delimiter}>`));
    expect(out.pack.text.length).toBeLessThanOrEqual(CONTEXT_MAX_CHARS);
    expect(out.pack.size).toBe(out.pack.text.length);
  });

  it('aucune classe coupée : aucune consigne ajoutée ; paquet déjà partiel : la consigne n’est pas doublée', () => {
    const small = new Map<string, ClassValue[]>([['k0', [{ key: 'project.people', label: 'Responsable', value: 'Zoé Petit' }]]]);
    expect(applyDataClasses(base(), small, ['project.people']).pack.text).not.toContain(CLASS_CUT_INSTRUCTION);
    const partial = buildContextPack({
      project: { name: 'Refonte', phase: null },
      types: [
        { key: 'action', label: 'Action', items },
        { key: 'risque', label: 'Risque', items: tooMany },
      ],
      question: 'Q',
      token: TOKEN,
    });
    const out = applyDataClasses(partial, many, ['project.long-text', 'project.people']);
    expect(out.outcome.cut).toEqual(['project.long-text']);
    expect(out.pack.text.split('\n').filter((l) => l === CLASS_CUT_INSTRUCTION).length).toBe(1);
  });
});
