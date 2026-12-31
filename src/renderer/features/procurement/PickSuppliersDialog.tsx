/** « Choisir dans l'annuaire… » : ajoute au projet un élément par fournisseur coché, au nom de sa fiche commune (D-788). */
import { useId, useState } from 'react';
import type { ProcurementSummary } from '../../../core/contracts/api/procurement';
import { searchFold } from '../../../core/domain/search-text';
import { SupplierDirectory, supplierKey } from '../../../core/suppliers';
import { call, toApiError, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { ReadFailed } from '../../components/query-state';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, FormField, Modal, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';

export function PickSuppliersDialog({ projectId, typeKey, present, onClose }: { projectId: string; typeKey: string; present: ProcurementSummary['suppliers']; onClose(): void }) {
  const id = useId();
  const toast = useToast();
  const { navigate } = useNavigation();
  const q = useQuery(() => call('suppliers.list', {}), []);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cards = q.data?.suppliers ?? [];
  const directory = new SupplierDirectory(cards);
  const titles = new Set(present.map((s) => supplierKey(s.title)));
  const here = new Set(cards.filter((c) => [c.name, ...c.otherNames].some((n) => titles.has(supplierKey(n)))).map((c) => c.id));
  // Une fiche en double ne se propose qu'une fois : les deux feraient deux éléments du même nom.
  const offered = cards.filter((c) => !here.has(c.id) && directory.find(c.name)?.id === c.id);
  const words = searchFold(text).split(/\s+/).filter(Boolean);
  // Ce qui est coché reste sous les yeux, même hors de la recherche.
  const shown = offered.filter((c) => chosen.has(c.id) || words.every((w) => searchFold([c.name, ...c.otherNames, c.contact].join(' ')).includes(w)));
  const add = async () => {
    const names = offered.filter((c) => chosen.has(c.id)).map((c) => c.name);
    if (busy || names.length === 0) return;
    setBusy(true);
    try {
      await withBatch(async (inBatch) => {
        for (const title of names) await inBatch('items.create', { projectId, typeKey, title });
      });
      toast.success(names.length === 1 ? `« ${names[0]} » est dans le projet.` : `${names.length} fournisseurs sont dans le projet.`);
      onClose();
    } catch (e) {
      setError(`Rien n’a été ajouté. ${refusalText(toApiError(e))}`);
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Choisir dans l’annuaire"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || chosen.size === 0} onClick={() => void add()}>
            {chosen.size > 1 ? `Ajouter ${chosen.size} fournisseurs` : 'Ajouter au projet'}
          </Button>
        </>
      }
    >
      {q.error ? (
        <ReadFailed what="l’annuaire" error={q.error} onRetry={q.reload} />
      ) : !q.data ? (
        <Spinner />
      ) : offered.length === 0 ? (
        <>
          <p>{cards.length === 0 ? 'L’annuaire est vide. Il se remplit dans le Portefeuille, rubrique « Fournisseurs et marchés ».' : 'Tous les fournisseurs de l’annuaire sont déjà dans ce projet.'}</p>
          <Button onClick={() => navigate({ kind: 'section', key: 'suppliers' })}>Ouvrir « Fournisseurs et marchés »</Button>
        </>
      ) : (
        <>
          <FormField label="Rechercher" htmlFor={`${id}-text`}>
            <input id={`${id}-text`} type="search" value={text} onChange={(e) => setText(e.target.value)} />
          </FormField>
          <ul className="procurement-pick" aria-label="Fournisseurs de l’annuaire">
            {shown.map((c) => (
              <li key={c.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={chosen.has(c.id)}
                    onChange={(e) => {
                      const next = new Set(chosen);
                      if (e.target.checked) next.add(c.id);
                      else next.delete(c.id);
                      setChosen(next);
                      setError(null);
                    }}
                  />{' '}
                  {c.name}
                </label>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="muted">Rien ne correspond à ces mots.</p>}
          {here.size > 0 && <p className="muted small">{plural(here.size, 'fournisseur déjà dans ce projet n’est pas montré', 'fournisseurs déjà dans ce projet ne sont pas montrés')}.</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}
