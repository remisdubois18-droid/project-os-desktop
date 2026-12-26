/** Une chose à créer (D-625) : la même carte sur l'accueil du Studio et sur la page des modèles. */
import { MenuIcon } from './icons';

export function CreateCard({ kind, label, hint, onClick }: { kind: string; label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className="template-create-card" data-create={kind} onClick={onClick}>
      <MenuIcon entryKey={`creer:${kind}`} />
      <strong>{label}</strong>
      <span className="small muted">{hint}</span>
    </button>
  );
}
