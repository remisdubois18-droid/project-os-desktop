/** D-485, chantier `etat-depose` : textes de « Copie du projet ». Phrases courtes, aucun mot de spécialiste, jamais un état passé sous silence. */
import { describe, expect, it } from 'vitest';
import { PROJECT_COPY_WAITS, type ProjectCopyState } from '../../src/core/contracts/project-copy';
import * as texts from '../../src/renderer/features/projectfolder/copy-texts';
import * as share from '../../src/renderer/features/projectfolder/share-texts';

const base: ProjectCopyState = { projectId: 'p', status: 'upToDate', copyAt: 'HIER', waiting: null, late: false, others: [], lostAt: null, keyRefusal: null, holder: null, formerFiles: 0, versions: { total: 0, left: 0, unfit: 0, absent: 0 }, sharing: { password: false, waiting: false, dropped: false }, running: false, aside: { leaves: false, stays: [] } };
const date = (iso: string) => iso;
const other = { fileId: 'f', at: 'HIER', by: 'Bruno' };
const waits = Object.entries(PROJECT_COPY_WAITS).map(([cause, message]) => ({ ...base, status: 'waiting', waiting: { cause, message, since: 'HIER' } }) as unknown as ProjectCopyState);
const lines = (['upToDate', 'behind', 'never'] as const).map((status) => texts.copyLine({ ...base, status }, date)).concat(waits.map((c) => texts.copyLine(c, date)));

const all = [
  texts.COPY_TITLE,
  texts.COPY_LEAD,
  ...texts.COPY_HELP,
  texts.UPDATE_NOW,
  ...lines,
  texts.copyLine({ ...base, running: true }, date),
  texts.LATE,
  ...[1, 3].flatMap((total) => [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([left, unfit, absent]) => texts.versionsLine({ ...base, versions: { total, left: left!, unfit: unfit!, absent: absent! } })!)),
  ...texts.othersLines({ ...base, others: [other as never] }, date),
  texts.lostLine('HIER', true),
  texts.lostLine('HIER', false),
  ...Object.values(texts.OPENER_PROBLEMS).flatMap((p) => [p.line, p.label]),
  ...texts.ADOPT_LINES,
  texts.SET_ASIDE,
  texts.OPEN_FIRST,
  texts.OPEN_THIS,
  ...texts.RESTORE_UNKNOWN_LINES,
  texts.RESTORE_DROPS_PASSWORD,
  texts.holderLine({ account: 'c.martin', sameAccount: false, at: 'HIER' }, 'HIER'),
  texts.holderLine({ account: 'c.martin', sameAccount: true, at: 'HIER' }, 'HIER'),
  texts.formerLine(1),
  texts.formerLine(3),
  ...texts.CLEAR_FORMER_LINES,
];

const gestures = ['set', 'removed', 'key', 'keyWithPassword'] as const;
const cut = { ...base, status: 'behind', sharing: { password: true, waiting: true, dropped: false } } as const;
const sharing = [
  share.SHARE,
  share.SHARE_TITLE,
  share.SHARE_LEAD,
  ...Object.values(share.PASSWORD_STATE),
  share.CLEAR_FILES,
  ...Object.values(share.NOT_TAKEN_BACK),
  share.KEY_LEAD,
  share.CHANGE_KEY,
  share.KEY_TITLE,
  ...share.KEY_LINES,
  share.KEY_PASSWORD,
  share.DROPPED,
  share.NOT_SHARED,
  ...gestures.flatMap((g) => share.doneLines(g, cut)),
];

describe('textes de la copie du projet', () => {
  it('partage : ce qu’un mot de passe ne reprend pas, et ce qui n’est pas encore fait, sont dits', () => {
    expect(share.NOT_TAKEN_BACK.yes).toContain('n’écarte pas');
    expect(share.doneLines('removed', base)).toContain(share.NOT_TAKEN_BACK.no);
    expect(share.KEY_LINES.join(' ')).toMatch(/a lu ou copié, restent lisibles.*retirez-lui aussi cet accès/);
    expect(share.CLEAR_FILES).toContain('se lisent sans mot de passe');
    for (const g of gestures) {
      expect(share.doneLines(g, cut)).toContain(share.WAITING);
      expect(share.doneLines(g, base)).not.toContain(share.WAITING);
      expect(share.doneLines(g, base).includes(share.NOT_KEPT)).toBe(g === 'set' || g === 'keyWithPassword');
    }
    // « Clé du projet » est le nom du geste ; aucun autre mot de spécialiste.
    expect(sharing.filter((text) => /chiffr|enveloppe|empreinte|signature|sceau|serveur|json|\bbase\b/i.test(text))).toEqual([]);
  });

  it('25 mots au plus par phrase', () => {
    const sentences = [...all, ...sharing].flatMap((text) => text.split(/(?<=[.!?…])\s/));
    expect(sentences.filter((s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length > 25)).toEqual([]);
  });

  it('aucun mot de spécialiste ; « clé de secours » est le nom de la feuille à imprimer', () => {
    const jargon = /chiffr|enveloppe|empreinte|signature|sceau|serveur|json|\bbase\b|votre compte|\bclés?\b/i;
    expect(all.filter((text) => jargon.test(text.replaceAll('clé de secours', '')))).toEqual([]);
  });

  it('en attente : la raison et la date de la dernière copie sont dites', () => {
    for (const [i, message] of Object.values(PROJECT_COPY_WAITS).entries()) expect(lines[3 + i]).toBe(`En attente. ${message} Dernière copie : HIER.`);
    const folder = (cause: string, message: string) => texts.copyLine({ ...base, status: 'waiting', waiting: { cause, message, since: 'HIER' } } as unknown as ProjectCopyState, date);
    expect(folder('gone', 'Ce que dit déjà la carte.')).toBe('En attente. La copie se fera quand le dossier sera de nouveau joignable. Dernière copie : HIER.');
    expect(folder('full', 'Disque plein.')).toBe('En attente. Disque plein. Dernière copie : HIER.');
    // Le fichier qui rouvre les copies a son propre avis ; toute autre raison reste dite à côté.
    const damaged = (cause: string) => texts.copyLine({ ...waits.find((c) => c.waiting!.cause === cause)!, keyRefusal: 'damaged' }, date);
    expect(damaged('key')).toBe('En attente. Dernière copie : HIER.');
    expect(damaged('tooBig')).toContain(PROJECT_COPY_WAITS.tooBig);
    expect(texts.copyLine({ ...waits[0]!, copyAt: null }, date)).toContain('Aucune copie n’a encore été faite.');
  });

  it('le nom de l’ordinateur n’est jamais dit quand le compte est le même', () => {
    expect(texts.holderLine({ account: 'c.martin', sameAccount: true, at: 'HIER' }, 'HIER')).not.toContain('c.martin');
  });
});
