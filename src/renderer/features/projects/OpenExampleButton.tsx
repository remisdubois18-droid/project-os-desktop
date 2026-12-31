/**
 * « Ouvrir un projet d'exemple » (D-1102) : bien en vue tant que l'Espace de travail n'a aucun projet, puis dans « Projets », parmi les autres
 * façons de créer.
 */
import { useRef, useState } from 'react';
import { START_SCOPE } from '../../../core/ui/layout';
import { call, toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';
import { useNavigation } from '../../shell/navigation';
import { openExample, withExample } from './example-project';

/** `existing` : l'exemple déjà là ; le bouton l'ouvre, il n'en crée pas un second. */
export function OpenExampleButton({ today, existing }: { today: string; existing?: string | undefined }) {
  const prefs = usePrefs();
  const toast = useToast();
  const { navigate } = useNavigation();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  if (!prefs?.canSave) return null;
  const open = async () => {
    if (existing) return navigate({ kind: 'project', projectId: existing });
    if (running.current) return;
    running.current = true;
    setBusy(true);
    let id: string | null = null;
    try {
      const me = await call('profile.get').then((p) => p?.name ?? null, () => null);
      await openExample(today, me, async (created) => {
        id = created;
        await prefs.save(START_SCOPE, withExample(prefs.start, created));
      });
    } catch (e) {
      toast.error(id ? 'Le projet d’exemple est incomplet' : 'Le projet d’exemple n’a pas été créé', [toApiError(e).message]);
    }
    running.current = false;
    setBusy(false);
    if (id) navigate({ kind: 'project', projectId: id });
  };
  return (
    <Button disabled={busy} onClick={() => void open()}>
      {busy ? 'Préparation de l’exemple…' : existing ? 'Ouvrir le projet d’exemple' : 'Ouvrir un projet d’exemple'}
    </Button>
  );
}
