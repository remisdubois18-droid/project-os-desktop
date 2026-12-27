/**
 * IA-REF (UC-41) — fonctions pures du champ « référence » rempli par l'assistant : texte de la demande (liste entre les
 * balises, sous un titre fixe), coupe des lignes de la liste **après** le masquage (jamais au milieu d'une étiquette),
 * réponse lue contre la liste envoyée (une seule référence, exacte), valeur actuelle écrite par sa référence.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIELD_TYPES, type FieldDef } from '../../src/core/contracts/method';
import { maskText } from '../../src/core/providers/anonymize';
import {
  buildFillContext,
  cutListLine,
  cutListLines,
  FILL_LIST_HEADING,
  FILL_LIST_LINE_MAX,
  FILL_LIST_MAX,
  FILL_SYSTEM,
  FILL_TYPE_HINTS,
  FILLABLE_TYPES,
} from '../../src/backend/modules/providers/contexts/fill';
import { convertFillReply, currentAsText, currentReference, FILL_CURRENT_OUTSIDE, FILL_REFERENCE_NOT_LISTED, referenceReply, type SentCandidate } from '../../src/backend/modules/providers/fill-value';

import { FILL_LIST_LEFT_NOTICE, FILL_LIST_LOCAL_NOTICE, FILL_LIST_NOTICE } from '../../src/backend/modules/providers/fill';
import { FILL_INTRO, FILL_LIST_MAX_SHOWN, FILL_LIST_NOTICE_TEXT } from '../../src/renderer/features/providers/anonymize-texts';

const TOKEN = 'abcdef0123456789';
const def: FieldDef = { key: 'histoire', label: 'Élément du carnet', type: 'reference', refType: 'histoire' };
const SENT: SentCandidate[] = [
  { id: 'id-12', ref: 'H-12', typeKey: 'histoire' },
  { id: 'id-13', ref: 'H-13', typeKey: 'histoire' },
  { id: 'id-a', ref: 'A-1', typeKey: 'action' },
];
const context = (over: Partial<Parameters<typeof buildFillContext>[0]> = {}) =>
  buildFillContext({ ref: 'T-1', typeLabel: 'Tâche', title: 'Écrire le courrier', stateLabel: null, fieldLabel: 'Élément du carnet', fieldType: 'reference', current: null, instruction: null, today: '2026-12-24', token: TOKEN, candidates: [{ ref: 'H-12', title: 'Refonte de l’accueil' }, { ref: 'H-13', title: 'Annuaire' }], ...over });

describe('types remplissables', () => {
  it('tous les types de champ, « référence » comprise, avec une consigne de forme chacun ; ni fichier, ni plusieurs éléments (D-731, D-732)', () => {
    expect([...FILLABLE_TYPES].sort()).toEqual(FIELD_TYPES.filter((t) => t !== 'file' && t !== 'references').sort());
    expect(FILL_TYPE_HINTS.reference).toContain('la référence d’un seul élément de la liste');
    expect(FILL_SYSTEM).toContain('référence recopiée de la liste');
    expect(FILL_LIST_MAX).toBe(200);
    expect(FILL_LIST_LINE_MAX).toBe(120);
  });
});

describe('texte de la demande d’un champ « référence »', () => {
  it('consigne du type dans la structure ; liste entre les balises, sous le titre fixe, une ligne « - [réf] titre » par élément', () => {
    const c = context();
    expect(c.head).toContain(FILL_TYPE_HINTS.reference);
    expect(c.head).not.toContain('Refonte');
    const inside = c.data.slice(c.data.indexOf(`<donnees-${TOKEN}>`), c.data.indexOf(`</donnees-${TOKEN}>`));
    expect(inside).toContain(`${FILL_LIST_HEADING}\n- [H-12] Refonte de l’accueil\n- [H-13] Annuaire`);
    expect(c.candidates).toEqual(['H-12', 'H-13']);
  });

  it('référence et titre neutralisés (ni crochet, ni chevron, ni saut de ligne), crochets ajoutés après', () => {
    const c = context({ candidates: [{ ref: 'H-[1]2', title: 'Titre <b>\n- [A-99] faux élément ]' }] });
    expect(c.candidates).toEqual(['H-12']);
    expect(c.data).toContain('- [H-12] Titre ‹b› - A-99 faux élément');
    expect(c.data.split('\n').filter((l) => l.startsWith('- ['))).toHaveLength(1);
  });

  it('valeur actuelle : la référence entre crochets, ou la mention fixe ; jamais sans liste pour un autre type', () => {
    expect(context({ currentRef: 'H-13' }).data).toContain('Valeur actuelle du champ : [H-13]');
    expect(context({ current: FILL_CURRENT_OUTSIDE }).data).toContain(`Valeur actuelle du champ : ${FILL_CURRENT_OUTSIDE}`);
    expect(context().data).toContain('Valeur actuelle du champ : (vide)');
    const text = buildFillContext({ ref: 'A-1', typeLabel: 'Action', title: 'T', stateLabel: null, fieldLabel: 'Résumé', fieldType: 'text', current: null, instruction: null, today: '2026-12-24', token: TOKEN });
    expect(text.data).not.toContain(FILL_LIST_HEADING);
    expect(text.candidates).toEqual([]);
  });
});

describe('coupe d’une ligne de la liste, sur le texte masqué', () => {
  const filler = (n: number) => 'x'.repeat(n);

  it('ligne courte : inchangée ; ligne longue : au plus 120 caractères, terminée par « … »', () => {
    expect(cutListLine('- [H-1] Annuaire')).toBe('- [H-1] Annuaire');
    const cut = cutListLine(`- [H-1] ${filler(300)}`);
    expect(cut.length).toBe(FILL_LIST_LINE_MAX);
    expect(cut.endsWith('…')).toBe(true);
  });

  it('jamais au milieu d’une étiquette : « Personne 12 » à cheval ne devient ni « Personne 1 » ni « Pers »', () => {
    for (const label of ['Personne 12', 'Courriel 3', 'Téléphone 1', 'Montant AB']) {
      for (let before = 100; before <= 118; before += 1) {
        const line = `- [H-1] ${filler(before - 8)}${label} et la suite du titre`;
        const cut = cutListLine(line);
        expect(cut.length, `${label} ${before}`).toBeLessThanOrEqual(FILL_LIST_LINE_MAX);
        const kept = cut.replace(/…$/, '');
        // Soit l'étiquette entière est gardée, soit rien d'elle.
        expect(kept.includes(label) || kept === line.slice(0, before).trimEnd(), `${label} ${before} : « ${kept.slice(-20)} »`).toBe(true);
      }
    }
  });

  it('seules les lignes de la liste sont coupées ; le reste de la demande reste entier', () => {
    const long = filler(400);
    const c = context({ title: long, instruction: long, candidates: [{ ref: 'H-12', title: long }, { ref: 'H-13', title: 'Annuaire' }] });
    const cut = cutListLines(c.data);
    const lines = cut.split('\n');
    expect(lines.filter((l) => l.startsWith('- [H-')).map((l) => l.length)).toEqual([FILL_LIST_LINE_MAX, '- [H-13] Annuaire'.length]);
    expect(cut).toContain(`| ${long}`);
    expect(cut).toContain(`Consigne de la personne : ${long}`);
    expect(cut).toContain(`</donnees-${TOKEN}>`);
  });

  it('masquer d’abord, couper ensuite : un courriel, un téléphone et un nom à cheval sur le 120e caractère ne laissent aucun fragment', () => {
    const cases = [
      { secret: 'xqzvw.kjhgf@wqzx-domaine.example', fragments: ['xqzv', 'kjhg', 'wqzx', 'domaine'] },
      { secret: '06 71 82 93 04', fragments: ['06 71', '71 82', '82 93'] },
      { secret: 'Mia Durand-Vasseur', fragments: ['Mia', 'Durand', 'Vasseur'] },
    ];
    for (const { secret, fragments } of cases) {
      for (let before = 104; before <= 119; before += 1) {
        const c = context({ candidates: [{ ref: 'H-12', title: `${filler(before - 9)} ${secret} suite` }] });
        const masked = maskText(c.data, { people: [['Mia Durand-Vasseur']], amounts: [] }, { protect: ['[H-12]', FILL_LIST_HEADING] });
        const cut = cutListLines(masked.text);
        for (const f of fragments) expect(cut, `${secret} à ${before} : ${f}`).not.toContain(f);
        expect(cut.split('\n').find((l) => l.startsWith('- [H-12]'))!.length).toBeLessThanOrEqual(FILL_LIST_LINE_MAX);
      }
    }
  });
});

describe('réponse d’un champ « référence »', () => {
  const read = (reply: string, sent = SENT) => referenceReply(reply, sent, 'histoire');

  it('une référence de la liste, avec ou sans crochets, seule sur une ligne : l’identifiant de l’élément', () => {
    expect(read('H-12')).toEqual({ ok: true, value: 'id-12' });
    expect(read('[H-13]')).toEqual({ ok: true, value: 'id-13' });
    expect(read('  \n H-12 \r\n')).toEqual({ ok: true, value: 'id-12' });
  });

  it('refusée : hors liste, autre type, titre, deux références, casse différente, texte autour, réponse vide', () => {
    for (const bad of ['H-99', 'A-1', 'Refonte de l’accueil', 'H-12 H-13', 'H-12\nH-13', 'h-12', 'H-12.', 'La référence est H-12', '[[H-12]]', '[H-12', 'id-12', 'H-1']) {
      const r = read(bad);
      expect(r, bad).toEqual({ ok: false, empty: false, reason: FILL_REFERENCE_NOT_LISTED });
    }
    for (const empty of ['', '  \n ', '[]']) expect(read(empty).ok, JSON.stringify(empty)).toBe(false);
    expect(read('')).toMatchObject({ ok: false, empty: true });
  });

  it('deux éléments partis sous la même référence : la réponse ne désigne aucun des deux', () => {
    expect(read('H-12', [...SENT, { id: 'id-autre', ref: 'H-12', typeKey: 'histoire' }])).toEqual({ ok: false, empty: false, reason: FILL_REFERENCE_NOT_LISTED });
  });

  it('sans la liste envoyée, une référence n’est jamais convertie', () => {
    expect(convertFillReply(def, 'H-12').ok).toBe(false);
    expect(convertFillReply(def, 'id-12').ok).toBe(false);
  });
});

describe('valeur actuelle d’un champ « référence »', () => {
  it('la référence de l’élément désigné, lue dans la liste envoyée ; hors liste : dit ; jamais l’identifiant', () => {
    expect(currentReference('id-13', SENT)).toEqual({ ref: 'H-13' });
    expect(currentReference('id-inconnu', SENT)).toBe('outside');
    expect(currentReference(null, SENT)).toBeNull();
    expect(currentReference('', SENT)).toBeNull();
    expect(currentAsText(def, 'id-13')).toBeNull();
  });
});

describe('mentions de l’aperçu', () => {
  it('la mention fixe de l’aperçu est la phrase du guide, mot pour mot', () => {
    expect(FILL_LIST_NOTICE(3)).toBe(FILL_LIST_NOTICE_TEXT.replace('N', '3'));
    expect(FILL_LIST_NOTICE(200)).toBe(FILL_LIST_NOTICE_TEXT.replace('N', '200'));
    const guide = readFileSync(join(process.cwd(), 'docs/guide/12-connecteurs-assistants.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain(FILL_LIST_NOTICE_TEXT);
    expect(guide).not.toContain('il faudrait envoyer la liste des autres éléments');
    expect(guide).toContain('dans le tableau **Envois**');
  });

  it('un seul élément : accord au singulier ; connexion de ce poste : aucune promesse de masquage ; éléments laissés de côté : comptés', () => {
    expect(FILL_LIST_NOTICE(1)).toContain('Le titre de 1 élément part ; seuls les noms, montants et coordonnées connus de ce poste sont masqués');
    expect(FILL_LIST_LOCAL_NOTICE(3)).toContain('ne quittent pas ce poste');
    expect(FILL_LIST_LOCAL_NOTICE(3)).not.toContain('masqués');
    expect(FILL_LIST_LEFT_NOTICE(1)).toBe('1 élément de ce type n’est pas envoyé : seuls les 200 plus récemment modifiés partent.');
    expect(FILL_LIST_LEFT_NOTICE(12)).toBe('12 éléments de ce type ne sont pas envoyés : seuls les 200 plus récemment modifiés partent.');
  });
});

describe('relance 1', () => {
  const NFD = 'É-1';
  const NFC = 'É-1';

  it('références composées en NFC dans la demande : liste, valeur actuelle, référence de l’élément', () => {
    const c = context({ ref: NFD, candidates: [{ ref: NFD, title: 'Histoire' }], currentRef: NFD });
    expect(c.candidates).toEqual([NFC]);
    expect(c.ref).toBe(NFC);
    expect(c.data).toContain(`- [${NFC}] Histoire`);
    expect(c.data).toContain(`Valeur actuelle du champ : [${NFC}]`);
    expect(c.data).not.toContain(NFD);
  });

  it('réponse comparée en NFC : la même référence écrite en accents décomposés ou composés désigne le même élément ; la casse compte toujours', () => {
    const sent: SentCandidate[] = [{ id: 'id-e', ref: NFC, typeKey: 'histoire' }];
    expect(referenceReply(NFD, sent, 'histoire')).toEqual({ ok: true, value: 'id-e' });
    expect(referenceReply(`[${NFC}]`, sent, 'histoire')).toEqual({ ok: true, value: 'id-e' });
    expect(referenceReply(NFC, [{ id: 'id-e', ref: NFD, typeKey: 'histoire' }], 'histoire')).toEqual({ ok: true, value: 'id-e' });
    expect(referenceReply('E-1', sent, 'histoire').ok).toBe(false);
    expect(referenceReply('é-1', sent, 'histoire').ok).toBe(false);
  });

  it('borne de la liste : le nombre dit à l’écran et au guide est celui du serveur', () => {
    expect(FILL_LIST_MAX_SHOWN).toBe(FILL_LIST_MAX);
    expect(FILL_INTRO).toContain(`${FILL_LIST_MAX} au plus`);
    const guide = readFileSync(join(process.cwd(), 'docs/guide/12-connecteurs-assistants.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain(`Au plus **${FILL_LIST_MAX} éléments** partent`);
    expect(guide).toContain(`jusqu’à ${FILL_LIST_MAX} noms`);
  });

  it('guide : toute modification d’un élément de la liste est nommée ; la limite des titres qui sont des noms de personnes est écrite', () => {
    const guide = readFileSync(join(process.cwd(), 'docs/guide/12-connecteurs-assistants.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('élément ajouté, renommé, modifié ou supprimé');
    expect(guide).not.toContain('élément ajouté, renommé ou supprimé');
    expect(guide).toContain('dont le titre est un nom de personne');
  });
});
