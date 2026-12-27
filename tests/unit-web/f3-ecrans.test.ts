/**
 * F3 étape 7 — textes et décisions des écrans du relais : fonctions pures seulement (vitest n'inclut que `tests/unit-web/**`). Les
 * composants ne sont « constatés rouges » que par l'e2e de l'étape 8 : cet essai ne prouve ni un focus réel ni une réinitialisation réelle.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectFileAbsence, ProjectFileInspection, ProjectRelayView } from '../../src/core/contracts/api/projectfile';
import { absenceLines } from '../../src/renderer/components/absence-lines';
import {
  ACTION_LABEL,
  GIVE_NO_LOCK,
  RELAY_FOCUS_IDS,
  actionButtonName,
  givePreviewView,
  relayActions,
  relayBannerText,
  relayFocusTarget,
  relayRowView,
  relayWord,
  takeResultView,
  takeView,
  updateCountsLine,
} from '../../src/renderer/features/sharing/relay-messages';
import { refusalMessage } from '../../src/renderer/features/sharing/sharing-messages';

const relay = (o: Partial<ProjectRelayView> = {}): ProjectRelayView => ({
  id: 'r1',
  projectId: 'p1',
  projectName: 'Déménagement',
  role: 'gave',
  kind: 'lend',
  state: 'open',
  closedReason: null,
  counterpartName: 'Marie',
  until: '2026-11-14',
  openedAt: '2026-10-30T09:00:00.000Z',
  closedAt: null,
  due: { state: 'upcoming', days: 5, text: 'À rendre le 14/11/2026' },
  fileWritten: true,
  ...o,
});

const FORBIDDEN = /\b(paquet|empreinte|migration|identifiant|table|rejeu|synchroniser|génération|relais|verrou)/i;

describe('F3 — prêts en cours : le texte de chaque état', () => {
  it('prêt donné, prêt tenu, don définitif, reprise, fichier non écrit', () => {
    expect(relayWord(relay())).toBe('Chez Marie');
    expect(relayWord(relay({ role: 'holds', counterpartName: 'Paul' }))).toBe('Prêté par Paul');
    expect(relayWord(relay({ kind: 'transfer', until: null }))).toBe('Donné à Marie');
    expect(relayWord(relay({ role: 'holds', kind: 'transfer', until: null, counterpartName: 'Paul' }))).toBe('Donné par Paul');
    expect(relayWord(relay({ role: 'holds', kind: 'takeover', until: null }))).toBe('Repris');
    expect(relayWord(relay({ fileWritten: false }))).toBe('Fichier non écrit');
  });
  it('rendu, repris en main, remplacé : état fermé dit par un mot', () => {
    expect(relayWord(relay({ state: 'closed', closedReason: 'handed_back' }))).toBe('Rendu');
    expect(relayWord(relay({ state: 'closed', closedReason: 'returned' }))).toBe('Rendu et repris');
    expect(relayWord(relay({ state: 'closed', closedReason: 'reclaimed' }))).toBe('Main reprise');
    expect(relayWord(relay({ state: 'closed', closedReason: 'handed_on' }))).toBe('Donné à une autre personne');
  });
  it('à rendre aujourd’hui, en retard de N jours : dits avec des mots et signalés', () => {
    const today = relayRowView(relay({ due: { state: 'today', days: 0, text: 'À rendre aujourd’hui' } }));
    expect(today).toMatchObject({ due: 'À rendre aujourd’hui', needsAttention: true });
    const late = relayRowView(relay({ due: { state: 'overdue', days: 3, text: 'En retard de 3 jours' } }));
    expect(late).toMatchObject({ due: 'En retard de 3 jours', needsAttention: true });
    expect(relayRowView(relay()).needsAttention).toBe(false);
    expect(relayRowView(relay({ kind: 'transfer', until: null, due: { state: 'none', days: 0, text: '' } })).detail).toBe('définitivement');
  });
  it('les gestes possibles par ligne', () => {
    expect(relayActions(relay())).toEqual(['extend', 'reclaim']);
    expect(relayActions(relay({ role: 'holds' }))).toEqual(['handBack', 'extend']);
    expect(relayActions(relay({ kind: 'transfer', until: null }))).toEqual(['reclaim']);
    expect(relayActions(relay({ role: 'holds', kind: 'transfer', until: null }))).toEqual([]);
    expect(relayActions(relay({ state: 'closed', closedReason: 'returned' }))).toEqual([]);
  });
  it('les noms accessibles des boutons contiennent le nom du projet', () => {
    for (const a of ['handBack', 'redoReturn', 'extend', 'reclaim'] as const) expect(actionButtonName(a, 'Déménagement')).toContain('Déménagement');
    expect(Object.values(ACTION_LABEL)).toEqual(['Rendre le projet', 'Refaire le retour', 'Prolonger', 'Reprendre la main']);
  });
});

describe('F3 — le bandeau de la fiche : aucune phrase ne promet un verrou', () => {
  it('chez l’autre, prêté par, donné, repris', () => {
    expect(relayBannerText([relay()], 'p1')).toBe('Chez Marie jusqu’au 14/11/2026');
    expect(relayBannerText([relay({ role: 'holds', counterpartName: 'Paul' })], 'p1')).toBe('Prêté par Paul jusqu’au 14/11/2026');
    expect(relayBannerText([relay({ kind: 'transfer', until: null })], 'p1')).toBe('Donné à Marie le 30/10/2026');
    expect(relayBannerText([relay({ role: 'holds', kind: 'takeover', until: null, counterpartName: 'Paul' })], 'p1')).toBe('Repris sans l’accord de Paul le 30/10/2026');
  });
  it('une personne seule ne voit rien : pas de ligne ouverte pour ce projet', () => {
    expect(relayBannerText([], 'p1')).toBeNull();
    expect(relayBannerText([relay({ projectId: 'autre' })], 'p1')).toBeNull();
    expect(relayBannerText([relay({ state: 'closed', closedReason: 'returned' })], 'p1')).toBeNull();
  });
  it('en retard : le retard est dit après la phrase', () => {
    expect(relayBannerText([relay({ due: { state: 'overdue', days: 2, text: 'En retard de 2 jours' } })], 'p1')).toBe('Chez Marie jusqu’au 14/11/2026. En retard de 2 jours');
  });
  it('aucune phrase de relais n’emploie un mot interdit', () => {
    const texts = [
      GIVE_NO_LOCK,
      ...[relay(), relay({ role: 'holds' }), relay({ kind: 'transfer', until: null }), relay({ state: 'closed', closedReason: 'superseded' })].flatMap((r) => [relayWord(r), relayBannerText([r], 'p1') ?? '']),
    ];
    for (const t of texts) expect(t, t).not.toMatch(FORBIDDEN);
  });
});

const absence = (o: Partial<ProjectFileAbsence> = {}): ProjectFileAbsence => ({
  total: 4,
  days: [{ day: '2026-11-02', people: [{ name: 'Marie', counts: { created: 1, modified: 2, decision: 0, meeting: 0, comment: 1, other: 0 } }] }],
  traces: [{ kind: 'received', day: '2026-11-02', personName: 'Marie', motive: null }],
  inconsistentDates: false,
  ...o,
});

describe('F3 — « Pendant votre absence » et l’aperçu d’une mise à jour', () => {
  it('par jour et par personne, accord du nombre, la reprise comptée à part', () => {
    expect(absenceLines(absence())).toEqual(['Le 02/11/2026, Marie : 1 ajout, 2 modifications, 1 commentaire.', 'Le 02/11/2026, Marie a repris le projet sur son poste.']);
  });
  it('rien de nouveau, reprise sans accord avec son motif, dates incohérentes', () => {
    expect(absenceLines(absence({ total: 0, days: [], traces: [] }))).toEqual(['Rien de nouveau dans l’historique du projet.']);
    const l = absenceLines(absence({ traces: [{ kind: 'taken_over', day: '2026-11-03', personName: 'Léa', motive: 'Marie est en congé' }], inconsistentDates: true }));
    expect(l.join('\n')).toContain('Léa a repris le projet sans l’accord de la personne qui le tenait (motif : Marie est en congé)');
    expect(l.join('\n')).toContain('vérifiez la date et l’heure des deux postes');
  });
  it('aucun texte saisi, aucun mot interdit', () => {
    for (const l of absenceLines(absence())) expect(l).not.toMatch(FORBIDDEN);
  });
  it('décomptes sans nom de table', () => {
    expect(updateCountsLine({ items: { inserted: 1, modified: 3, retired: 0 }, links: { inserted: 0, modified: 0, retired: 1 } })).toBe('1 ligne ajoutée, 3 modifiées, 1 retirée');
    expect(updateCountsLine({})).toBe('0 ligne ajoutée, 0 modifiée, 0 retirée');
  });
});

function inspection(relayPart: Partial<ProjectFileInspection['relay']> = {}): ProjectFileInspection {
  return {
    relay: { offer: null, addressedToMe: false, motiveRequired: true, alreadyTaken: false, mode: 'create', update: null, ...relayPart },
  } as ProjectFileInspection;
}

describe('F3 — « Reprendre » : offre, motif, mode', () => {
  it('un fichier sans offre demande un motif ; un don adressé à ce poste n’en demande pas', () => {
    expect(takeView(inspection()).motive.required).toBe(true);
    const gift = takeView(inspection({ motiveRequired: false, addressedToMe: true, offer: { kind: 'give', relayId: 'x', fromName: 'Paul', toName: 'Marie', until: '2026-11-14', inReplyTo: null, takeover: false } }));
    expect(gift.motive.required).toBe(false);
    expect(gift.offer).toEqual(['Don de Paul à Marie, prêt jusqu’au 14/11/2026.']);
    expect(gift.button).toBe('Reprendre');
  });
  it('une mise à jour dit ce qui change et « pendant votre absence »', () => {
    const v = takeView(inspection({ motiveRequired: false, mode: 'update', update: { counts: { items: { inserted: 0, modified: 3, retired: 0 } }, absence: absence() } }));
    expect(v.mode).toBe('update');
    expect(v.update[0]).toContain('met à jour le projet qui est déjà sur ce poste');
    expect(v.update[0]).toContain('3 modifiées');
    expect(v.absence.length).toBe(2);
  });
  it('un don déjà repris, un retour', () => {
    expect(takeView(inspection({ alreadyTaken: true })).offer).toContain('Vous avez déjà repris ce don.');
    expect(takeView(inspection({ offer: { kind: 'return', relayId: 'x', fromName: 'Marie', toName: 'Paul', until: null, inReplyTo: 'y', takeover: false } })).offer).toEqual(['Retour de Marie à Paul.']);
  });
  it('le résultat : création, mise à jour, reprise sans accord (avec « Informer l’ancien propriétaire »)', () => {
    const base = { name: 'Déménagement', counts: { items: 7 }, warnings: [], withoutConsent: false, fromName: 'Paul' };
    expect(takeResultView({ ...base, mode: 'created', update: null }).headline).toContain('repris sur ce poste');
    expect(takeResultView({ ...base, mode: 'updated', update: { counts: { items: { inserted: 0, modified: 2, retired: 0 } }, absence: absence() } }).headline).toContain('est mis à jour');
    const taken = takeResultView({ ...base, withoutConsent: true, mode: 'created', update: null });
    expect(taken.lines.join(' ')).toContain('sans l’accord de Paul');
    expect(taken.lines.join(' ')).toContain('enregistrez le projet dans le dossier partagé');
  });
});

describe('F3 — donner : ce qui voyage', () => {
  it('les avertissements de F2 et la mention qu’un prêt ne verrouille rien', () => {
    const v = givePreviewView({ projectId: 'p', projectName: 'Déménagement', size: 1, counts: { items: 4 }, events: 3, head: null, warnings: ['2 documents sont seulement sur ce poste.'], notCarried: { 'station:meeting_private_notes': 1, 'workspace:portfolio_project_class': 1 }, closesHolding: true });
    expect(v.stays).toEqual(['1 note privée de réunion n’est pas reprise.', 'Le programme et la direction du projet, choisis dans votre portefeuille, ne sont pas repris.']);
    expect(v.warnings).toEqual(['2 documents sont seulement sur ce poste.']);
    expect(v.notes.join(' ')).toContain('confirmation vous sera demandée'); // F3B : la phrase ne dit plus « n’empêche rien »
    expect(v.notes.join(' ')).toContain('vous ne le tenez plus');
  });
  it('chaque nouvelle raison de refus est dite par la table du noyau, jamais le message brut', () => {
    for (const reason of ['motive_required', 'changed_here', 'relay_busy', 'holding', 'not_lent', 'date_invalid', 'in_trash', 'erased_here', 'already_taken', 'offer_changed'])
      expect(refusalMessage({ message: 'MESSAGE-BRUT', details: { reason } }), reason).not.toContain('MESSAGE-BRUT');
  });
});

describe('F3 — le focus ne se perd jamais', () => {
  it('chaque événement a une cible, la fenêtre fermée laisse le bouton d’origine sauf ligne disparue', () => {
    expect(relayFocusTarget({ kind: 'give-previewed' })).toBe(RELAY_FOCUS_IDS.givePreview);
    expect(relayFocusTarget({ kind: 'give-done' })).toBe(RELAY_FOCUS_IDS.giveResult);
    expect(relayFocusTarget({ kind: 'give-refused' })).toBe(RELAY_FOCUS_IDS.giveError);
    expect(relayFocusTarget({ kind: 'relay-acted' })).toBe(RELAY_FOCUS_IDS.relayResult);
    expect(relayFocusTarget({ kind: 'relay-refused' })).toBe(RELAY_FOCUS_IDS.relayError);
    expect(relayFocusTarget({ kind: 'take-refused' })).toBe(RELAY_FOCUS_IDS.takeError);
    expect(relayFocusTarget({ kind: 'dialog-closed', rowStillListed: true, rowId: 'r1' })).toBeNull();
    expect(relayFocusTarget({ kind: 'dialog-closed', rowStillListed: false, rowId: 'r1' })).toBe(RELAY_FOCUS_IDS.relaysTitle);
  });
});

const SHARING = import.meta.glob('../../src/renderer/features/sharing/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const OUTSIDE = import.meta.glob(['../../src/renderer/**/*.{ts,tsx}', '!../../src/renderer/features/sharing/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('F3 — balayage statique des écrans du relais', () => {
  const files = ['GivePanel.tsx', 'RelaysPanel.tsx', 'ProjectPicker.tsx', 'RelayBanner.tsx', 'AbsenceSummary.tsx', 'MotiveDialog.tsx', 'use-relays.ts', 'relay-messages.ts', 'FileDetailPanel.tsx'];
  const text = (f: string): string => {
    const found = Object.entries(SHARING).find(([k]) => k.endsWith(`/${f}`));
    if (!found) throw new Error(`fichier introuvable : ${f}`);
    return found[1];
  };
  it('aucun programme ouvert, aucun chemin construit', () => {
    for (const f of files) {
      const t = text(f);
      expect(t, f).not.toMatch(/openPath|shell\.|child_process/);
      expect(t, f).not.toMatch(/path\.join|from 'node:path'|from 'path'|require\('path'\)/);
      expect(t, f).not.toMatch(/["'`]\/["'`]\s*\+|\+\s*["'`]\/["'`]/); // aucune concaténation avec « / »
    }
  });
  it('aucun appel projectfile hors de features/sharing', () => {
    // F3B : le client central (`api/client.ts`) est le seul fichier hors du dossier qui cite `projectfile.` (la garde des méthodes
    // du relais et l'appel de confirmation) ; aucun écran du projet n'en appelle une. Exceptions de lecture des relais du poste
    // (`projectfile.relays`) : T11c, T12c, T9c ; BAO-18 étape B (D-262), la duplication d'un projet ne copie pas un projet prêté ;
    // D-714, rien d'un projet prêté ne devient un modèle.
    const outside = Object.entries(OUTSIDE).filter(([k, t]) => !k.endsWith('/renderer/api/client.ts') && !k.endsWith('/projects/views/use-open-repeats.ts') && !k.endsWith('/projects/views/use-due-rules.ts') && !k.endsWith('/components/ExportProjectPanel.tsx') && !k.endsWith('/projects/project-copy/project-copy-run.ts') && !k.endsWith('/projects/project-copy/use-project-copy.ts') && !k.endsWith('/components/work-templates/KeepTemplateDialog.tsx') && /projectfile\./.test(t)).map(([k]) => k);
    expect(outside).toEqual([]);
    const client = Object.entries(OUTSIDE).find(([k]) => k.endsWith('/renderer/api/client.ts'))![1];
    expect([...new Set(client.match(/projectfile\.[A-Za-z]*/g))].sort()).toEqual(['projectfile.', 'projectfile.confirmLentWrite']);
  });
  it('les mots interdits n’apparaissent dans aucun texte montré', () => {
    for (const f of ['GivePanel.tsx', 'RelaysPanel.tsx', 'MotiveDialog.tsx', 'RelayBanner.tsx']) {
      const jsx = [...text(f).matchAll(/>\s*([^<>{}\n][^<>{}\n]+?)\s*</g)].map((m) => m[1]!);
      for (const t of jsx) expect(t, `${f}: ${t}`).not.toMatch(FORBIDDEN);
    }
  });
  it('aucun mot Kanban dans les écrans du relais', () => {
    for (const f of files) expect(text(f), f).not.toMatch(/kanban|boards?\//i);
  });
  it('aucun import de features/sharing depuis features/projects', () => {
    const bad = Object.entries(OUTSIDE).filter(([k, t]) => k.includes('/features/projects/') && /features\/sharing|from '\.\.\/sharing/.test(t)).map(([k]) => k);
    expect(bad).toEqual([]);
  });
});
