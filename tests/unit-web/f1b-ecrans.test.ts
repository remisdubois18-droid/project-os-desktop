/**
 * F1B étape 5 — écrans de la signature : fonctions pures seulement (vitest n'inclut que `tests/unit-web/**\/*.test.ts`, aucun import
 * `.tsx`) et balayages statiques des sources du module. **Cet essai ne prouve ni un focus réel ni une fenêtre réelle : c'est l'essai de
 * bout en bout de l'étape 7.** Écrit dans la même passe que le code (le rouge n'a pas été constaté séparément).
 * Aucune date du jour ni jour de la semaine : l'horloge est toujours donnée.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectFileListEntry, ProjectSignerSelf, ProjectSignerView } from '../../src/core/contracts/api/projectfile';
import type { ProjectFileSignature, SignerState } from '../../src/core/contracts/project-signature';
import { shortSignerName } from '../../src/core/domain/project-signature';
import { SHARING_FORBIDDEN_WORDS } from '../../src/core/domain/sharing-text';
import {
  SIGNATURE_MEANS,
  SIGNERS_HINT,
  SIGNER_FOCUS_IDS,
  ageLine,
  entryNeedsRecognition,
  entrySignatureWord,
  focusAfterRetire,
  myComputerView,
  previewAction,
  recognizeView,
  retireConfirm,
  showSigners,
  signatureAdvice,
  signatureWord,
  signerRowLabel,
} from '../../src/renderer/features/sharing/signature-messages';

const RAW = import.meta.glob('../../src/renderer/features/sharing/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SOURCES: Record<string, string> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1), v]));

const JARGON = /\bclés?\b|empreinte|jeton|hash|certificat|Ed25519|\bSHA|fingerprint|signature numérique|identifiant/i;
const sig = (state: SignerState, over: Partial<ProjectFileSignature> = {}): ProjectFileSignature => ({
  state,
  short: state === 'unsigned' || state === 'invalid' ? null : 'A1B2 C3D4 E5F6',
  fingerprint: state === 'unsigned' || state === 'invalid' ? null : 'a'.repeat(64),
  name: 'Paul',
  nameConfirmed: state === 'mine' || state === 'recognized',
  ...over,
});
const entry = (signature: ProjectFileSignature | null, over: Partial<ProjectFileListEntry> = {}): ProjectFileListEntry => ({
  path: '/partage/projets-partages/a.posprojet',
  fileName: 'a.posprojet',
  size: 10,
  modifiedAt: '2026-10-29T10:00:00.000Z',
  status: 'ok',
  signature,
  compat: 'same',
  alreadyHere: false,
  summary: null,
  ...over,
});
const row = (over: Partial<ProjectSignerView> = {}): ProjectSignerView => ({ id: 'r1', fingerprint: 'a'.repeat(64), short: 'A1B2 C3D4 E5F6', label: 'Paul', recognizedAt: new Date(2026, 8, 12, 12).toISOString(), retiredAt: null, ...over });

describe('F1B — le texte de chaque état de signature', () => {
  it('les six états, en toutes lettres', () => {
    expect(signatureWord(sig('mine'))).toBe('Signé par vous');
    expect(signatureWord(sig('recognized'))).toBe('Signé par Paul — reconnu');
    expect(signatureWord(sig('unknown'))).toBe('Signature d’une personne que cet ordinateur ne connaît pas');
    expect(signatureWord(sig('unsigned'))).toBe('Sans signature : fait avant la signature');
    expect(signatureWord(sig('invalid'))).toBe('Signature fausse : ce fichier a été modifié ou n’est pas ce qu’il prétend être');
    expect(signatureWord(sig('retired'))).toBe('Personne que vous ne reconnaissez plus');
  });
  it('aucun mot d’état ne repose sur la couleur, aucun ne dit du jargon ni ne cite de valeur', () => {
    for (const s of ['mine', 'recognized', 'unknown', 'unsigned', 'invalid', 'retired'] as const) {
      const w = signatureWord(sig(s));
      expect(w).not.toMatch(JARGON);
      expect(w).not.toMatch(SHARING_FORBIDDEN_WORDS);
      expect(w).not.toMatch(/[0-9a-f]{12}/);
      const advice = signatureAdvice(s);
      if (advice) {
        expect(advice).not.toMatch(JARGON);
        expect(advice).not.toMatch(SHARING_FORBIDDEN_WORDS);
      }
    }
  });
  it('le nom d’un signataire est abrégé de façon idempotente', () => {
    const long = 'Une personne au nom vraiment très très long, qui dépasse largement la place prévue à l’écran';
    const once = signatureWord(sig('recognized', { name: long }));
    const inner = once.replace('Signé par ', '').replace(' — reconnu', '');
    expect(shortSignerName(inner)).toBe(inner);
    expect([...inner].length).toBeLessThanOrEqual(40);
  });
  it('un nom avec des blancs en trop et des caractères de contrôle ne casse pas la ligne', () => {
    expect(signatureWord(sig('recognized', { name: '  Paul   Durand  ' }))).toBe('Signé par Paul Durand — reconnu');
  });
  it('la phrase de conduite existe pour chaque état refusé, pas pour les autres', () => {
    expect(signatureAdvice('mine')).toBeNull();
    expect(signatureAdvice('recognized')).toBeNull();
    for (const s of ['unknown', 'unsigned', 'invalid', 'retired'] as const) expect(signatureAdvice(s)).toMatch(/Rien n’a été modifié\./);
    expect(signatureAdvice('unknown')).toMatch(/C’est bien cette personne/);
  });
});

describe('F1B — ancienneté : « fait le 12/09, il y a 49 jours »', () => {
  const made = new Date(2026, 8, 12, 12).toISOString();
  it('49 jours', () => expect(ageLine(made, new Date(2026, 9, 31, 12))).toBe('Fait le 12/09, il y a 49 jours'));
  it('aujourd’hui, hier', () => {
    expect(ageLine(made, new Date(2026, 8, 12, 18))).toBe('Fait le 12/09, aujourd’hui');
    expect(ageLine(made, new Date(2026, 8, 13, 12))).toBe('Fait le 12/09, hier');
  });
  it('date illisible : rien', () => expect(ageLine('pas une date', new Date(2026, 9, 31))).toBe(''));
  it('jamais l’horloge du jour : le résultat ne dépend que des deux dates données (un dimanche comme un lundi)', () => {
    for (const day of [1, 2, 7, 8]) expect(ageLine(new Date(2026, 9, day, 12).toISOString(), new Date(2026, 9, day + 5, 12))).toMatch(/il y a 5 jours$/);
  });
});

describe('F1B — le bouton principal de l’aperçu', () => {
  it('« Reprendre » seulement pour un fichier de ce poste ou d’une personne reconnue', () => {
    expect(previewAction('mine')).toEqual({ kind: 'resume' });
    expect(previewAction('recognized')).toEqual({ kind: 'resume' });
  });
  it('« Reconnaître cette personne » pour un inconnu', () => expect(previewAction('unknown')).toEqual({ kind: 'recognize', label: 'Reconnaître cette personne' }));
  it('« Reconnaître de nouveau » pour une personne retirée : la fenêtre dit que c’était un choix, et d’où vient le nom', () => {
    expect(previewAction('retired')).toEqual({ kind: 'recognize', label: 'Reconnaître de nouveau cette personne' });
    const again = recognizeView({ name: 'Paul', short: 'ab12', state: 'retired' });
    expect(again.title).toBe('Reconnaître de nouveau cette personne');
    expect(again.lines.join(' ')).toContain('Vous aviez choisi de ne plus reconnaître');
    expect(again.lines.join(' ')).toContain('celui sous lequel vous le reconnaissiez');
    expect(again.lines.join(' ')).not.toContain('écrit dans le fichier');
    expect(recognizeView({ name: 'Paul', short: 'ab12', state: 'unknown' }).lines.join(' ')).not.toContain('Vous aviez choisi');
  });
  it('rien pour les autres, avec la raison écrite à côté', () => {
    for (const s of ['unsigned', 'invalid'] as const) {
      const a = previewAction(s);
      expect(a.kind).toBe('none');
      expect((a as { reason: string }).reason.length).toBeGreaterThan(20);
    }
  });
  it('une entrée à reconnaître est signalée, une entrée sans en-tête lisible n’a pas de mot', () => {
    expect(entryNeedsRecognition(entry(sig('unknown')))).toBe(true);
    expect(entryNeedsRecognition(entry(sig('recognized')))).toBe(false);
    expect(entrySignatureWord(entry(null, { status: 'not-project-file' }))).toBeNull();
    expect(entrySignatureWord(entry(sig('unknown')))).toBe(signatureWord(sig('unknown')));
  });
});

describe('F1B — fenêtre « Reconnaître cette personne » (D-88 : aucun code à recopier)', () => {
  const v = recognizeView(sig('unknown', { name: 'Paul Durand' }));
  it('montre le repère de l’ordinateur, un seul bouton d’engagement, aucun mot de jargon', () => {
    expect(v.title).toBe('Reconnaître cette personne');
    expect(v.confirm).toBe('C’est bien cette personne');
    expect(v.short).toBe('A1B2 C3D4 E5F6');
    const all = [...v.lines, v.nameLabel, v.confirm].join(' ');
    expect(all).not.toMatch(JARGON);
    expect(all).not.toMatch(SHARING_FORBIDDEN_WORDS);
    expect(all).toMatch(/repère/);
    expect(all).toMatch(/pas vérifié/);
  });
  it('dit de demander le repère à la personne, pas de le lire dans le fichier', () => {
    expect(v.lines.join(' ')).toMatch(/Ne le demandez pas en le lisant dans le fichier/);
  });
  it('ne propose aucun code : ni champ de code, ni « recopier le code »', () => {
    expect(v.lines.join(' ')).not.toMatch(/recopi/i);
    expect(SOURCES['RecognizeDialog.tsx']).not.toMatch(/type="checkbox"|type="password"|code de vérification/i);
  });
});

describe('F1B — « Ne plus reconnaître » et « Personnes reconnues »', () => {
  it('la confirmation nomme la personne', () => {
    const c = retireConfirm('Paul Durand');
    expect(c.title).toBe('Ne plus reconnaître Paul Durand ?');
    expect(c.body.join(' ')).toMatch(/quelle que soit leur date/);
  });
  it('l’étiquette d’une ligne est lue en entier', () => {
    expect(signerRowLabel(row())).toBe('Paul, reconnu le 12/09');
    expect(signerRowLabel(row({ retiredAt: '2026-10-01T00:00:00.000Z' }))).toBe('Paul, plus reconnu');
  });
  it('le focus après un retrait : ligne suivante, sinon précédente, sinon le bouton du repère', () => {
    expect(focusAfterRetire(['a', 'b', 'c'], 'a')).toBe(SIGNER_FOCUS_IDS.row('b'));
    expect(focusAfterRetire(['a', 'b', 'c'], 'c')).toBe(SIGNER_FOCUS_IDS.row('b'));
    expect(focusAfterRetire(['a'], 'a')).toBe(SIGNER_FOCUS_IDS.mine);
    expect(focusAfterRetire(['a'], 'inconnu')).toBe(SIGNER_FOCUS_IDS.mine);
  });
  it('UC-02 : une personne seule qui n’a rien partagé ne voit pas le bloc', () => {
    expect(showSigners([], [], null)).toBe(false);
    expect(showSigners(undefined, undefined, undefined)).toBe(false);
    expect(showSigners([], [entry(sig('mine'))], { state: 'none', fingerprint: null, short: null, name: 'Paul' })).toBe(false);
    expect(showSigners([], [entry(sig('recognized'))], null)).toBe(false);
  });
  it('le bloc apparaît dès qu’il a quelque chose à dire', () => {
    expect(showSigners([row()], [], null)).toBe(true);
    expect(showSigners([], [entry(sig('unknown'))], null)).toBe(true);
    expect(showSigners([], [entry(sig('unsigned'))], null)).toBe(true);
    expect(showSigners([], [], { state: 'ready', fingerprint: 'a'.repeat(64), short: 'A1B2 C3D4 E5F6', name: 'Paul' })).toBe(true);
  });
});

describe('F1B — « Le repère de mon ordinateur »', () => {
  const self = (over: Partial<ProjectSignerSelf>): ProjectSignerSelf => ({ state: 'ready', fingerprint: 'a'.repeat(64), short: 'A1B2 C3D4 E5F6', name: 'Paul', ...over });
  it('prêt : montre le repère et dit à quoi il sert', () => {
    const v = myComputerView(self({}));
    expect(v.state).toBe('ready');
    expect(v.short).toBe('A1B2 C3D4 E5F6');
    expect(v.lines.join(' ')).not.toMatch(JARGON);
  });
  it('verrouillé, inutilisable, jamais créé : une phrase, pas de repère', () => {
    expect(myComputerView(self({ state: 'locked', short: null, fingerprint: null })).short).toBeNull();
    expect(myComputerView(self({ state: 'unavailable', short: null, fingerprint: null })).lines.join(' ')).toMatch(/Paramètres › Protection et mots de passe/);
    expect(myComputerView(null).state).toBe('none');
  });
  it('ce que la signature prouve et ne prouve pas est dit tel quel', () => {
    expect(SIGNATURE_MEANS).toMatch(/de quel ordinateur vient le fichier/);
    expect(SIGNATURE_MEANS).toMatch(/ne dit pas que la personne est de confiance/);
    expect(SIGNATURE_MEANS).toMatch(/reste en clair/);
    expect(SIGNERS_HINT).not.toMatch(JARGON);
  });
});

describe('F1B — balayages statiques du module', () => {
  it('aucune fenêtre n’a de case à cocher ; chaque fenêtre est une fenêtre `Modal` (focus piégé, Échap, focus rendu)', () => {
    for (const f of ['RecognizeDialog.tsx', 'SignersPanel.tsx']) {
      expect(SOURCES[f], f).not.toMatch(/type="checkbox"|\.check\(|\.uncheck\(/);
      expect(SOURCES[f], f).toContain('<Modal');
    }
  });
  it('le détail ne demande l’aperçu du contenu que pour un fichier lisible, et ne garde rien du fichier précédent', () => {
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/readable/);
    expect(SOURCES['OpenProjectPanel.tsx']).toMatch(/<FileDetailPanel key=\{entry\.path\}/);
  });
  it('« Reprendre » reçoit le signataire vu à l’aperçu ; « Reconnaître » ne construit aucun chemin', () => {
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/signerFingerprint: insp\.signature\.fingerprint/);
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/call\('projectfile\.recognize', \{ filePath: entry\.path/);
  });
  it('les états de signature sont annoncés dans une région vive', () => {
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/role="status" aria-live="polite" className="sharing-signature"/);
  });
  it('aucun mot interdit dans les sources de texte du module (clé, empreinte, jeton…) ; aucun texte ne cite « Ed25519 »', () => {
    const text = SOURCES['signature-messages.ts']!.split('\n').filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/*')).join('\n');
    expect(text).not.toMatch(/Ed25519|jeton|certificat|signature numérique/i);
  });
  it('les lectures facultatives sont de simples appels (V1 locale sans droits, D-428)', () => {
    expect(SOURCES['use-signers.ts']).toMatch(/\bcall\('projectfile\.signers'/);
    expect(SOURCES['use-signers.ts']).toMatch(/\bcall\('projectfile\.signer'/);
    expect(SOURCES['SharingPage.tsx']).toMatch(/\bcall\('projectfile\.refreshOwn'/);
  });
  it('le bloc des personnes reconnues n’est affiché que si `showSigners` le dit, et aucun menu n’est ajouté', () => {
    expect(SOURCES['SharingPage.tsx']).toMatch(/showSigners\(/);
    expect(SOURCES['index.tsx']).not.toMatch(/SignersPanel|signers/i);
  });
});
