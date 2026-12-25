/** D-485, chantier `reprise-projet` : textes de « Ouvrir le projet d'un dossier ». Phrases courtes, aucun mot de spécialiste, rien de caché avant la reprise. */
import { describe, expect, it } from 'vitest';
import type { FolderContinuation, FolderOpened, FolderProject, FolderTaken } from '../../src/core/contracts/project-copy';
import { OPEN_FOLDER } from '../../src/renderer/components/open-folder-request';
import { COMPARE, takenAwayLines } from '../../src/renderer/features/projectfolder/copy-texts';
import * as T from '../../src/renderer/features/projectfolder/open-texts';

const date = (iso: string) => iso;
const holder = { account: 'c.martin', sameAccount: false, at: 'HIER' };
const project: FolderProject = { folder: '/d', projectId: 'p', projectName: 'École', mine: false, begun: false, holder, here: 'absent', opens: false, opensFromBefore: false, keyChanged: false, proofs: { password: true, recovery: true }, keyProblem: null };
const copy: FolderContinuation = { fileId: 'f', bodySha256: '', at: 'HIER', by: 'Bruno', relation: 'new', setAside: false, brings: null, lacks: null, problems: [], warnings: [], notCarried: [], staysHere: [] };
const opened = (o: Partial<FolderOpened>): FolderOpened => ({ project, strangers: [], continuations: [], unreadable: 0, newer: 0, otherKey: 0, more: false, hereAt: null, settled: false, motiveRequired: true, ...o });
const stranger = { fingerprint: 'e', short: '20BC AC24 484A', name: 'Bruno', at: 'HIER' };
const taken = (mode: FolderTaken['mode']): FolderTaken => ({ projectId: 'p', projectName: 'École', mode, missing: ['Plan'], versionsLeft: 2, versionsComing: 3, versionsUnseen: 1, keptApart: true, unsettled: null, notCarried: [], staysHere: [] });
const states = {
  settled: opened({ settled: true, hereAt: 'HIER' }),
  split: opened({ hereAt: 'HIER', continuations: [{ ...copy, relation: 'split' }] }),
  next: opened({ hereAt: 'HIER', continuations: [{ ...copy, relation: 'next' }] }),
  several: opened({ continuations: [copy, { ...copy, fileId: 'g' }] }),
  one: opened({ continuations: [copy] }),
  nextChanging: opened({ hereAt: 'HIER', continuations: [{ ...copy, relation: 'next', warnings: ['Supprimé'] }] }),
  stranger: opened({ strangers: [stranger] }),
  nothingMore: opened({ hereAt: 'HIER' }),
  nothing: opened({}),
};
const all = [
  OPEN_FOLDER,
  COMPARE,
  T.OPEN_TITLE,
  ...T.CHOOSE_LINES,
  T.holderSeen(holder, date),
  T.holderSeen({ ...holder, sameAccount: true }, date),
  ...(['absent', 'present', 'trash', 'erased'] as const).map((here) => T.hereLine({ ...project, here })),
  T.OPENS_ALONE,
  T.KEY_CHANGED,
  T.OPENS_FROM_BEFORE,
  T.PROOF_LEAD,
  T.PASSWORD_LABEL,
  T.PASSWORD_HINT,
  T.RECOVERY_HINT,
  T.USE_SHEET,
  T.USE_PASSWORD,
  ...T.NO_PROOF,
  ...T.strangerLines(stranger, date),
  T.RECOGNIZE,
  ...T.NEVER_BACK,
  T.neverBackLead(true),
  T.neverBackLead(false),
  T.continuationTitle(copy, date),
  T.continuationTitle({ ...copy, setAside: true }, date),
  T.hereTitle('HIER', date),
  T.TAKE_HERE,
  T.TAKE_COPY,
  ...Object.values(states).flatMap(T.openedLines),
  T.newerLine(1),
  T.newerLine(3),
  T.unreadableLine(1),
  T.unreadableLine(3),
  ...T.otherKeyLines(1, true),
  ...T.otherKeyLines(3, false),
  ...T.openedLines(opened({ settled: true, otherKey: 1 })),
  T.MORE,
  T.MOTIVE_LEAD,
  T.BEGUN_LEAD,
  T.STAYS_HERE,
  T.MOTIVE_LABEL,
  T.MOTIVE_HINT,
  T.TAKE,
  T.TAKING,
  ...(['created', 'updated', 'here'] as const).flatMap((mode) => T.takenLines(taken(mode))),
  T.FROM_WELCOME_CREATE,
  T.FROM_WELCOME_OPEN,
  ...takenAwayLines(null, date),
  ...takenAwayLines(holder, date),
  ...takenAwayLines({ ...holder, sameAccount: true }, date),
];

describe('textes de « Ouvrir le projet d’un dossier »', () => {
  it('25 mots au plus par phrase', () => {
    const sentences = all.flatMap((text) => text.split(/(?<=[.!?…])\s/));
    expect(sentences.filter((s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length > 25)).toEqual([]);
  });

  it('aucun mot de spécialiste ; « clé de secours » est le nom de la feuille à imprimer', () => {
    const jargon = /chiffr|enveloppe|empreinte|signature|sceau|serveur|\bbase\b|votre compte|\bclés?\b/i;
    expect(all.filter((text) => jargon.test(text.replaceAll('clé de secours', '')))).toEqual([]);
  });

  it('ce qui ne revient pas est dit en entier : son, transcriptions, notes, temps, affectations, taux, anciennes versions', () => {
    for (const word of ['son', 'transcriptions', 'notes privées', 'temps passés', 'affectations', 'taux', 'anciennes versions', 'personnes', 'jours de travail', 'modèles', 'connexions', 'extensions']) expect(T.NEVER_BACK.join(' ')).toContain(word);
  });

  it('chaque état du dossier a sa phrase ; deux suites ne sont jamais présentées comme une suite simple', () => {
    const said = Object.entries(states).filter(([key]) => key !== 'stranger').map(([, o]) => T.openedLines(o)[0]);
    expect(new Set(said).size).toBe(said.length);
    expect(T.openedLines(states.split).join(' ')).toContain('des deux côtés');
    // Une suite qui retire quelque chose d'ici n'est pas annoncée sans perte.
    expect(T.openedLines(states.nextChanging)[0]).toContain('Lisez');
    // Une copie qui ne peut pas être reprise n'est pas annoncée comme telle.
    expect(T.openedLines(opened({ continuations: [{ ...copy, problems: ['Version'] }] }))[0]).toContain('Aucune copie');
    expect(T.openedLines(opened({ hereAt: 'HIER', continuations: [{ ...copy, relation: 'next', problems: ['Version'] }] }))[0]).toContain('ne peut pas être reprise');
  });

  it('une copie seule à côté d’un ordinateur inconnu reste à cocher ; sans inconnu, elle est déjà choisie', () => {
    const next = { ...copy, relation: 'next' as const };
    expect(T.sidesOf(opened({ hereAt: 'HIER', continuations: [next], strangers: [stranger] }))).toEqual({ sides: 1, toChoose: true, choosesHere: false });
    expect(T.sidesOf(opened({ hereAt: 'HIER', continuations: [next] }))).toEqual({ sides: 1, toChoose: false, choosesHere: false });
    expect(T.sidesOf(opened({ hereAt: 'HIER', strangers: [stranger] }))).toEqual({ sides: 1, toChoose: true, choosesHere: true });
    expect(T.sidesOf(states.split)).toEqual({ sides: 2, toChoose: true, choosesHere: true });
  });
});
