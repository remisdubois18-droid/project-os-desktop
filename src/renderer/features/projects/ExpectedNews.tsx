/**
 * Création d'office (D-767, D-768) : ce que la méthode vient de créer, ou n'a pas pu créer, est dit une fois sur l'ordinateur du geste. Les
 * documents reçoivent ici leur fichier (D-816), après le geste : un dossier partagé qui ne répond pas ne retient jamais une décision.
 */
import { useEffect, useRef } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { call, onAppEvent, toApiError } from '../../api/client';
import { plural } from '../../../core/domain/text';
import { useToast, type ToastApi } from '../../components/toast';
import { useNavigation, type Route } from '../../shell/navigation';

/** Une étape crée plusieurs éléments, un geste en lot envoie plusieurs avis : une seule phrase. */
const GATHER_MS = 800;

export function expectedNews(tell: () => ToastApi, open: (route: Route) => void): { hear(notices: readonly ChangeNotice[]): void; stop(): void } {
  const news = new Map<string, { made: Set<string>; refused: boolean }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const say = async () => {
    const all = [...news];
    news.clear();
    for (const [projectId, { made, refused }] of all) {
      const project = await call('projects.get', { id: projectId }).then((d) => d.project, () => null);
      if (!project) continue;
      const { name, currentPhase } = project;
      // Une méthode sans étape n'a pas de rubrique « Étapes et jalons » : la fiche du projet dit la même chose.
      const steps = { actions: [{ label: 'Ouvrir', run: () => open({ kind: 'project', projectId, tab: currentPhase === null ? 'sheet' : 'phases' }) }] };
      const files = made.size === 0 ? null : await call('documents.fillExpected', { projectId, elements: [...made] }).catch((e: unknown) => ({ made: [], failed: [{ title: 'Fichiers des documents', why: toApiError(e).message }] }));
      const written = files?.made.length ? ` ${plural(files.made.length, 'document a déjà son fichier', 'documents ont déjà leur fichier')}.` : '';
      if (made.size > 0) tell().info(`${made.size === 1 ? 'La méthode a créé d’office un élément' : `La méthode a créé d’office ${made.size} éléments`} dans « ${name} ».${written}`, steps);
      if (files?.failed.length) tell().error(`Des documents de « ${name} » sont créés, mais sans leur fichier`, [...files.failed.map((f) => `${f.title} : ${f.why}`), 'Ouvrez le document pour créer son fichier.']);
      if (refused) tell().error(`Des éléments prévus par la méthode n’ont pas pu être créés dans « ${name} »`, [currentPhase === null ? 'La raison est dans la fiche du projet.' : 'La raison est dans « Étapes et jalons ».']);
    }
  };
  return {
    hear: (notices) => {
      const mine = notices.filter((n) => n.projectId && (n.action === 'expected.created' || n.action === 'expected.refused'));
      if (mine.length === 0) return;
      for (const n of mine) {
        const of = news.get(n.projectId!) ?? { made: new Set<string>(), refused: false };
        if (n.action === 'expected.created') of.made.add(n.entityId);
        else of.refused = true;
        news.set(n.projectId!, of);
      }
      clearTimeout(timer);
      timer = setTimeout(() => void say(), GATHER_MS);
    },
    stop: () => clearTimeout(timer),
  };
}

export function ExpectedNews() {
  // Les notifications changent d'objet à chaque message : la dernière, sans relancer l'effet.
  const now = { toast: useToast(), open: useNavigation().navigate };
  const latest = useRef(now);
  latest.current = now;
  useEffect(() => {
    const news = expectedNews(() => latest.current.toast, (route) => latest.current.open(route));
    const off = onAppEvent('data.changed', news.hear);
    return () => {
      off();
      news.stop();
    };
  }, []);
  return null;
}
