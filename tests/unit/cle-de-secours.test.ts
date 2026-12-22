/**
 * D-485 (question 4) : clé de secours à imprimer — liste des mots, mot de contrôle, saisie, paire et enveloppe.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { foldRecoveryWord, RECOVERY_WORD_COUNT } from '../../src/core/domain/recovery-key';
import { drawRecoveryKey, readRecoveryKey, recoveryMark, RecoveryEnvelopeSchema, sealRecoveryEnvelope } from '../../src/backend/workspace/recovery-key';
import { RECOVERY_WORDS } from '../../src/backend/workspace/recovery-words';

const refusal = (text: string): PosError => {
  try {
    readRecoveryKey(text);
  } catch (e) {
    if (PosError.is(e)) return e;
    throw e;
  }
  throw new Error('saisie acceptée');
};

describe('liste des mots', () => {
  it('2 048 mots distincts une fois accents et majuscules retirés, contenu inchangé (une feuille imprimée en dépend)', () => {
    expect(new Set(RECOVERY_WORDS.map(foldRecoveryWord)).size).toBe(2048);
    expect(RECOVERY_WORDS.every((w) => w === w.normalize('NFC') && /^[a-zàâçéèêëîïôûùü]{5,8}$/.test(w))).toBe(true);
    expect(createHash('sha256').update(RECOVERY_WORDS.map(foldRecoveryWord).join('\n')).digest('hex')).toBe('b590d1fce0c31212bac489ffb5c809952b54cf7f5e4befce4d623b503dc6988f');
  });

  it('l’avis de licence MIT de la liste est livré avec l’application', () => {
    const notice = readFileSync(new URL('../../resources/LOGICIELS-LIBRES.txt', import.meta.url), 'utf8');
    expect(notice).toContain('Copyright (c) 2013-2016 Pavol Rusnak');
    expect(notice).toContain('Permission is hereby granted, free of charge');
  });
});

describe('mots de la feuille', () => {
  it('treize mots tirés au hasard, jamais les mêmes ; relus, ils redonnent la même partie publique', () => {
    const a = drawRecoveryKey();
    const b = drawRecoveryKey();
    expect(a.words).toHaveLength(RECOVERY_WORD_COUNT);
    expect(a.publicKey).not.toBe(b.publicKey);
    expect(readRecoveryKey(a.words.join(' ')).publicKey).toBe(a.publicKey);
  });

  it('valeur fixée : une feuille imprimée aujourd’hui s’ouvre avec une version future', () => {
    const words = 'entier assaut annexer lithium caféine officier fiasco frémir colmater lumière mallette ancien douter';
    expect(readRecoveryKey(words).publicKey).toBe('swdwzgXm5FYWfJ7XiZdKkBfgLv0/kdYKaFVyn4PyjTw=');
    expect(recoveryMark('swdwzgXm5FYWfJ7XiZdKkBfgLv0/kdYKaFVyn4PyjTw=')).toBe('AV2F-GD');
  });

  it('accents, majuscules, numéros, ponctuation et espaces en trop ne comptent pas', () => {
    const { words, publicKey } = drawRecoveryKey();
    const plain = words.map((w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    expect(readRecoveryKey(`  ${plain.map((w, i) => `${i + 1}. ${w.toUpperCase()}`).join('\n\n  ')}  `).publicKey).toBe(publicKey);
    expect(readRecoveryKey(words.map((w) => w.normalize('NFD')).join(',  ')).publicKey).toBe(publicKey);
  });

  it('tout mot remplacé par un autre de la liste, et deux mots différents échangés, sont repérés', () => {
    for (let round = 0; round < 40; round++) {
      const { words } = drawRecoveryKey();
      for (let i = 0; i < words.length; i++) {
        const other = RECOVERY_WORDS[(RECOVERY_WORDS.indexOf(words[i]!) + 1 + round * 37) % 2048]!;
        if (other !== words[i]) expect(refusal(words.with(i, other).join(' ')).details).toMatchObject({ check: true });
        for (let j = i + 1; j < words.length; j++) {
          if (words[i] !== words[j]) expect(refusal(words.with(i, words[j]!).with(j, words[i]!).join(' ')).details).toMatchObject({ check: true });
        }
      }
    }
  });

  it('mot hors de la liste signalé à sa place, nombre de mots inexact dit ; aucun mot dans l’erreur', () => {
    const { words } = drawRecoveryKey();
    const wrong = refusal(words.with(2, 'zzzinconnu').with(9, 'qwertyui').join(' '));
    expect(wrong.details).toEqual({ recoveryWords: true, unknownWords: [3, 10] });
    const short = refusal(words.slice(0, 12).join(' '));
    expect(short.details).toEqual({ recoveryWords: true, count: 12 });
    for (const e of [wrong, short]) {
      const text = foldRecoveryWord(`${e.message} ${JSON.stringify(e.details)}`);
      expect(text).not.toContain('zzzinconnu');
      expect(e.message.split(/\W+/)).not.toEqual(expect.arrayContaining([words[0]!]));
    }
  });
});

describe('enveloppe', () => {
  const context = { format: 'essai', workspaceId: randomUUID(), keyId: randomUUID() };
  const key = randomBytes(32);

  it('fermée avec la seule partie publique, ouverte par la feuille ; une paire neuve à chaque fois', () => {
    const { words, ...sheet } = drawRecoveryKey();
    const one = sealRecoveryEnvelope(sheet, key, context);
    const two = sealRecoveryEnvelope(sheet, key, context);
    expect(RecoveryEnvelopeSchema.safeParse(one).success).toBe(true);
    expect(one.ephemeral).not.toBe(two.ephemeral);
    expect(one.data).not.toBe(two.data);
    expect(readRecoveryKey(words.join(' ')).open(one, context)).toEqual(key);
  });

  it('ne s’ouvre ni avec une autre feuille, ni déplacée (format, espace, clé), ni modifiée', () => {
    const { words, ...sheet } = drawRecoveryKey();
    const secret = readRecoveryKey(words.join(' '));
    const envelope = sealRecoveryEnvelope(sheet, key, context);
    expect(readRecoveryKey(drawRecoveryKey().words.join(' ')).open(envelope, context)).toBeNull();
    for (const moved of [{ format: 'autre' }, { workspaceId: randomUUID() }, { keyId: randomUUID() }]) expect(secret.open(envelope, { ...context, ...moved })).toBeNull();
    for (const field of ['ephemeral', 'iv', 'data', 'tag'] as const) {
      const bytes = Buffer.from(envelope[field], 'base64');
      bytes[0]! ^= 1;
      expect(secret.open({ ...envelope, [field]: bytes.toString('base64') }, context), field).toBeNull();
    }
    // Partie éphémère nulle (secret commun prévisible) et étiquette raccourcie : refusées.
    expect(secret.open({ ...envelope, ephemeral: Buffer.alloc(32).toString('base64') }, context)).toBeNull();
    expect(secret.open({ ...envelope, tag: Buffer.from(envelope.tag, 'base64').subarray(0, 4).toString('base64') }, context)).toBeNull();
  });

  it('fermée par quelqu’un qui n’a que la partie publique (sans la preuve gardée dans la base), elle ne s’ouvre pas', () => {
    const { words, publicKey } = drawRecoveryKey();
    const forged = sealRecoveryEnvelope({ publicKey, proof: drawRecoveryKey().proof }, key, context);
    expect(readRecoveryKey(words.join(' ')).open(forged, context)).toBeNull();
  });

  it('la partie secrète ne s’écrit pas par mégarde', () => {
    const { words } = drawRecoveryKey();
    const secret = readRecoveryKey(words.join(' '));
    expect(Object.keys(JSON.parse(JSON.stringify(secret)) as object)).toEqual(['publicKey']);
  });
});
