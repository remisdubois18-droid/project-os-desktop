/**
 * Côté application de la petite fenêtre d'ajout (D-747) : donne les noms connus, crée la tâche et répond. Toujours monté tant que l'Espace
 * de travail est ouvert, il n'affiche rien. Une phrase commencée est gardée dans la base chiffrée si l'Espace de travail se verrouille.
 */
import { useContext, useEffect, useRef, useState } from 'react';
import { clockLabel } from '../../../../core/contracts/api/meetings';
import { toIsoDate } from '../../../../core/domain/dates';
import { parseQuickAdd } from '../../../../core/domain/quick-add';
import { quickKeysText, settledShortcut, type FromQuickHost, type QuickDone, type ToQuickHost } from '../../../../core/ui/quick-window';
import { call, callQuietly, toApiError } from '../../../api/client';
import { currentPerson } from '../../../api/me';
import { refusalText } from '../../../api/refusal';
import { dayInWords } from '../../../components/dates';
import { useLockGuard } from '../../../components/leave-guard';
import { useToast } from '../../../components/toast';
import { NavigationContext } from '../../../shell/navigation';
import { getTextSize } from '../../../shell/text-size';
import { addPhrase, dateOf, partOf } from '../add-phrase';

export const QUICK_ADD_SECTION_KEY = 'quick-add';

interface HostBridge {
  onAsk(listener: (message: unknown) => void): () => void;
  answer(message: FromQuickHost): void;
}
interface LockBridge {
  onRefused(listener: () => void): () => void;
}
const bridges = globalThis as { projectOsQuickAdd?: HostBridge; projectOsLock?: LockBridge };

/** Projets où une tâche s'ajoute, et personnes : les mêmes que dans « Ma journée ». */
async function known() {
  const [projects, people] = await Promise.all([call('projects.list', { status: ['active'] }), call('people.list', undefined).catch(() => null)]);
  return {
    projects: projects.filter((p) => !p.copy && p.handedBack === undefined).map((p) => ({ id: p.id, name: p.name, code: p.code ?? null })),
    people: people?.people.map((p) => p.name) ?? [],
  };
}

export async function addFromWindow({ id, text, refused }: Extract<ToQuickHost, { kind: 'add' }>): Promise<QuickDone> {
  try {
    const today = toIsoDate(new Date());
    const [names, me] = await Promise.all([known(), currentPerson()]);
    const read = parseQuickAdd(text, { today, refused, now: Date.now(), ...names });
    if (!read.title) return { id, ok: false, why: 'Écrivez ce qu’il y a à faire.' };
    const done = await addPhrase(read, {
      today,
      me: me?.name,
      methodOf: async (projectId) => (await call('projects.get', { id: projectId })).method.definition,
      create: (p) => callQuietly('items.create', p),
    });
    if (!done.ok) return { id, ok: false, why: done.why };
    const time = partOf(read, 'time');
    const date = dateOf(read) ?? time?.day;
    const at = time && !done.missed.includes('l’heure') ? `, à ${clockLabel(time.time)}` : '';
    const where = done.item ? `${done.item.ref} ajouté dans « ${done.item.projectName} »${at}.` : date && date > today ? `Ajouté à « Ma journée », pour ${dayInWords(date)}${at}.` : `Ajouté à votre plan du jour${at}.`;
    return { id, ok: true, text: where, missed: done.missed };
  } catch (e) {
    const err = toApiError(e);
    const lent = (err.details as { reason?: unknown } | undefined)?.reason === 'lent_confirmation_required';
    return { id, ok: false, why: lent ? 'Ce projet est prêté à une autre personne : ajoutez la tâche depuis Project OS, qui vous demandera de confirmer.' : refusalText(err) };
  }
}

const TOLD_KEY = 'projectos.quick-add.taken-told';

export function QuickAddHost() {
  const toast = useToast();
  const nav = useContext(NavigationContext);
  const [text, setText] = useState('');
  const copy = useRef<string | null>(null);
  const latest = useRef({ toast, nav, text });
  latest.current = { toast, nav, text };

  useEffect(() => {
    const bridge = bridges.projectOsQuickAdd;
    if (!bridge) return;
    return bridge.onAsk((raw) => {
      const m = raw as ToQuickHost;
      if (m.kind === 'text') return setText(m.text);
      if (m.kind === 'add') 
        return void addFromWindow(m).then((done) => {
          // Ajoutée : un verrouillage ne doit plus la mettre de côté.
          if (done.ok) setText((t) => (t === m.text ? '' : t));
          bridge.answer({ kind: 'done', done });
        });
      void known().then(
        (names) => bridge.answer({ kind: 'context', context: { today: toIsoDate(new Date()), ...names, theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', textSize: getTextSize(), draft: latest.current.text } }),
        // Sans réponse, le processus principal montre la fenêtre de l'application, qui dit elle-même ce qui ne va pas.
        () => undefined,
      );
    });
  }, []);

  useLockGuard(text.trim() !== '', 'save', async () => {
    copy.current = (await call('ui.keepUnsaved', { place: 'Ajouter une tâche', route: { kind: 'my-work' }, projectId: null, about: null, fields: [{ label: 'Tâche', value: text }] })).id;
    return true;
  });
  // L'Espace de travail reste finalement ouvert : la phrase est toujours dans la petite fenêtre, sa copie ne sert plus.
  useEffect(
    () =>
      bridges.projectOsLock?.onRefused(() => {
        const id = copy.current;
        copy.current = null;
        if (id) void call('ui.discardUnsaved', { id }).catch(() => undefined);
      }),
    [],
  );

  // Touches tenues par un autre logiciel : dit une fois, pas à chaque ouverture.
  useEffect(() => {
    let left = false;
    void settledShortcut(() => call('shell.getQuickAddShortcut')).then(
      ({ state, keys }) => {
        if (left) return;
        if (state !== 'taken') return localStorage.removeItem(TOLD_KEY);
        if (localStorage.getItem(TOLD_KEY) === keys) return;
        localStorage.setItem(TOLD_KEY, keys);
        latest.current.toast.info(`Le raccourci ${quickKeysText(keys)}, qui ajoute une tâche, est déjà pris par un autre logiciel.`, {
          actions: [{ label: 'Choisir d’autres touches', run: () => latest.current.nav?.navigate({ kind: 'section', key: QUICK_ADD_SECTION_KEY }) }],
        });
      },
      () => undefined,
    );
    return () => {
      left = true;
    };
  }, []);
  return null;
}
