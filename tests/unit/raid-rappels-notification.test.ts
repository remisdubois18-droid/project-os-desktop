/**
 * BAO-11, relance 1 de l'étape 4 (M1) — notification de bureau : le sixième nombre **facultatif** `modules` (échéances des
 * modules) du contrat `shell.notifyDesktop`. Un envoi à cinq nombres reste valide ; la phrase gagne une part pour les
 * échéances des modules, à la fin (ordre des groupes du centre) ; un poste où seules des revues sont dues est notifié.
 */
import { describe, expect, it } from 'vitest';
import { shellParams } from '../../src/core/contracts/api/shell';
import type { ReminderCounts } from '../../src/core/contracts/api/shell';
import { DesktopReminders, reminderText, type ReminderNotification } from '../../src/main/desktop-reminders';

const FIVE: ReminderCounts = { overdue: 1, soon: 2, milestones: 0, meetings: 0, decisions: 1 };
const ZERO: ReminderCounts = { overdue: 0, soon: 0, milestones: 0, meetings: 0, decisions: 0 };
const schema = shellParams['shell.notifyDesktop'];

describe('contrat `shell.notifyDesktop` : sixième nombre facultatif', () => {
  it('cinq nombres : toujours accepté, sans `modules` ajouté', () => {
    expect(schema.parse(FIVE)).toEqual(FIVE);
    expect('modules' in schema.parse(FIVE)).toBe(false);
  });

  it('six nombres : accepté ; borné et entier comme les autres ; schéma toujours strict', () => {
    expect(schema.parse({ ...FIVE, modules: 3 })).toEqual({ ...FIVE, modules: 3 });
    expect(schema.safeParse({ ...FIVE, modules: -1 }).success).toBe(false);
    expect(schema.safeParse({ ...FIVE, modules: 1.5 }).success).toBe(false);
    expect(schema.safeParse({ ...FIVE, modules: 100_001 }).success).toBe(false);
    expect(schema.safeParse({ ...FIVE, modules: 'deux' }).success).toBe(false);
    expect(schema.safeParse({ ...FIVE, autre: 1 }).success).toBe(false);
  });
});

describe('phrase du rappel', () => {
  it('cinq nombres : phrase inchangée', () => {
    expect(reminderText(FIVE)).toBe('1 élément en retard, 2 échéances proches, 1 décision attendue');
    expect(reminderText(ZERO)).toBeNull();
    expect(reminderText({ ...ZERO, modules: 0 })).toBeNull();
  });

  it('échéances des modules : une part, à la fin, au singulier et au pluriel', () => {
    expect(reminderText({ ...ZERO, modules: 1 })).toBe('1 échéance de module');
    expect(reminderText({ ...ZERO, modules: 4 })).toBe('4 échéances de modules');
    expect(reminderText({ ...FIVE, modules: 2 })).toBe('1 élément en retard, 2 échéances proches, 1 décision attendue, 2 échéances de modules');
  });
});

describe('processus principal : seules des échéances de modules sont dues', () => {
  const make = () => {
    const shown: { title: string; body: string }[] = [];
    const reminders = new DesktopReminders({
      port: {
        isSupported: () => true,
        create: (options): ReminderNotification => ({ show: () => void shown.push(options), onClick: () => undefined }),
      },
      read: () => ({ available: true, enabled: true, frequency: 'launch', hour: 9, background: false, taskHours: false }),
      write: () => ({ available: true, enabled: true, frequency: 'launch', hour: 9, background: false, taskHours: false }),
      today: () => '2026-11-20',
      workspaceId: () => 'ws',
      lastDay: () => null,
      setLastDay: () => undefined,
      focusWindow: () => undefined,
      title: 'Project OS',
    });
    return { reminders, shown };
  };

  it('la notification est montrée, avec la part des modules', () => {
    const { reminders, shown } = make();
    expect(reminders.notify({ ...ZERO, modules: 2 })).toEqual({ shown: true });
    expect(shown).toEqual([{ title: 'Project OS', body: '2 échéances de modules' }]);
  });

  it('rien du tout : « rien à signaler », aucune notification', () => {
    const { reminders, shown } = make();
    expect(reminders.notify({ ...ZERO, modules: 0 })).toEqual({ shown: false, reason: 'nothing' });
    expect(shown).toEqual([]);
  });
});
