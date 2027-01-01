/** Onglet « Fournisseurs » : l'annuaire, et les noms des projets qui n'y sont pas encore (D-786). */
import { useState } from 'react';
import { SUPPLIERS_ADDED_MAX, type SupplierCard } from '../../../core/contracts/api/suppliers';
import { searchFold } from '../../../core/domain/search-text';
import type { SortColumns } from '../../../core/domain/table-sort';
import { SUPPLIER_NAME_MAX, supplierTwins } from '../../../core/suppliers';
import type { SupplierLine } from '../../../core/suppliers/markets';
import { askConfirm } from '../../components/confirm-dialog';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { MoreButton, SLICE, sliceWith } from '../../components/slices';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState } from '../../components/ui';
import { useAsked } from '../../components/use-asked';
import { askRight, useSupplierGestures } from './data';
import { Totals } from './MarketsList';
import { SameSupplierDialog, type SameSupplier } from './SameSupplierDialog';
import { SupplierDialog } from './SupplierDialog';

const projectsOf = (l: SupplierLine) => (l.projects.length === 0 ? <span className="muted">Aucun</span> : <span title={l.projects.map((p) => p.name).join(', ')}>{l.projects.length === 1 ? l.projects[0]!.name : `${l.projects.length} projets`}</span>);

/** Une valeur par devise : deux devises ne se mêlent jamais. */
const amounts = (l: SupplierLine, of: 'ordered' | 'invoiced') => l.amounts.filter((t) => t[of] !== 0).flatMap((t) => [t.currency, t[of]]);
/** Ce que compare chaque titre (D-1543). */
const SORTS: SortColumns<SupplierLine> = {
  name: { value: (l) => l.name },
  phone: { value: (l) => l.card?.phone },
  email: { value: (l) => l.card?.email },
  projects: { value: (l) => l.projects.length || null, first: -1 },
  markets: { value: (l) => l.openContracts || null, first: -1 },
  ordered: { value: (l) => amounts(l, 'ordered'), first: -1 },
  invoiced: { value: (l) => amounts(l, 'invoiced'), first: -1 },
  alerts: { value: (l) => l.alerts || null, first: -1 },
};

interface SuppliersListProps {
  cards: readonly SupplierCard[];
  lines: readonly SupplierLine[];
  /** Dans une équipe, l'annuaire se change avec le droit « Fournisseurs » (D-1207) ; sinon il se lit. */
  mayWrite: boolean;
  /** À qui demander ce droit. */
  admins: readonly string[];
  /** Fiche demandée par la recherche : elle s'ouvre, et sa ligne garde le focus à la fermeture. */
  wanted: { id: string } | null;
  onShown(): void;
  onMarkets(supplier: string): void;
}

export function SuppliersList({ cards, lines, mayWrite, admins, wanted, onShown, onMarkets }: SuppliersListProps) {
  const gestures = useSupplierGestures();
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(SLICE);
  const [outsideLimit, setOutsideLimit] = useState(SLICE);
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const [editing, setEditing] = useState<SupplierCard | null>(null);
  const [same, setSame] = useState<SameSupplier | null>(null);
  // Deux fiches de même nom après des réunions croisées faites chacune de son côté (EQ-11) : on propose de les réunir, sans le faire d'office.
  const twins = mayWrite ? supplierTwins(cards) : [];
  const words = searchFold(text).split(/\s+/).filter(Boolean);
  const sort = useTableSort('suppliers', lines, SORTS);
  const listed = sort.rows.filter((l) => l.card !== null);
  const outside = mayWrite ? lines.filter((l) => l.card === null) : [];
  const shown = listed.filter(({ card: c, projects }) => {
    const all = searchFold([c!.name, ...c!.otherNames, c!.contact, c!.phone, c!.email, c!.address, c!.notes, ...projects.map((p) => p.name)].join(' '));
    return words.every((w) => all.includes(w));
  });
  useAsked(wanted, true, ({ id }) => {
    onShown();
    const at = listed.findIndex((l) => l.card!.id === id);
    if (at < 0) return;
    setText('');
    setLimit((n) => Math.max(n, sliceWith(at, SLICE)));
    setFocus({ id });
  });
  // Une fois sa ligne dessinée.
  useAsked(focus, true, ({ id }) => {
    const line = document.querySelector<HTMLElement>(`.suppliers-table [data-card="${CSS.escape(id)}"] .link-button`);
    line?.scrollIntoView({ block: 'center' });
    line?.focus({ preventScroll: true });
    setEditing(cards.find((c) => c.id === id) ?? null);
  });
  const remove = async (card: SupplierCard, projects: number) => {
    const message = projects > 0 ? `${plural(projects, 'projet garde ce fournisseur', 'projets gardent ce fournisseur')}, sans ses coordonnées communes.` : 'Ses coordonnées seront effacées.';
    if (await askConfirm({ title: `Retirer « ${card.name} » de l’annuaire ?`, message, confirmLabel: 'Retirer', cancelLabel: 'Garder' })) await gestures.remove(card);
  };
  const markets = (l: SupplierLine) =>
    l.openContracts === 0 ? (
      <span className="muted">—</span>
    ) : (
      <button type="button" className="link-button" aria-label={`Voir ${plural(l.openContracts, 'marché en cours', 'marchés en cours')} de ${l.name}`} onClick={() => onMarkets(l.key)}>
        {l.openContracts}
      </button>
    );
  return (
    <>
      {!mayWrite && <p data-testid="suppliers-read-only">{askRight(admins)}</p>}
      {twins.length > 0 && (
        <section className="suppliers-twins" aria-labelledby="suppliers-twins-title" data-testid="suppliers-twins">
          <h2 id="suppliers-twins-title">Deux fiches portent le même nom ({twins.length})</h2>
          <ul>
            {twins.map((group) => (
              <li key={group[0]!.id} data-twin={group[0]!.name}>
                <strong>{group[0]!.name}</strong>
                <span className="muted small">{group.length} fiches à ce nom. Les réunir n’en garde qu’une, sans rien perdre.</span>
                <Button size="sm" onClick={() => setSame({ other: group[1]!, keepId: group[0]!.id })}>
                  Réunir…
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {outside.length > 0 && (
        <section className="suppliers-outside" aria-labelledby="suppliers-outside-title">
          <header>
            <h2 id="suppliers-outside-title">Dans vos projets, pas encore dans l’annuaire ({outside.length})</h2>
            {outside.length > 1 && (
              <Button size="sm" onClick={() => void gestures.addNames(outside.map((l) => l.name).filter((n) => n.length <= SUPPLIER_NAME_MAX).slice(0, SUPPLIERS_ADDED_MAX))}>
                Tout ajouter
              </Button>
            )}
          </header>
          <ul>
            {outside.slice(0, outsideLimit).map((l) => (
              <li key={l.key} data-supplier={l.name}>
                <strong>{l.name}</strong>
                <span className="muted small">{l.projects.map((p) => p.name).join(', ')}</span>
                <Button size="sm" aria-label={`Ajouter ${l.name} à l’annuaire`} onClick={() => void gestures.addNames([l.name])}>
                  Ajouter
                </Button>
                {cards.length > 0 && (
                  <Button size="sm" variant="ghost" aria-label={`${l.name} est déjà dans l’annuaire sous un autre nom`} onClick={() => setSame({ name: l.name })}>
                    Déjà là sous un autre nom…
                  </Button>
                )}
              </li>
            ))}
            {outside.length > outsideLimit && (
              <li>
                <MoreButton what="fournisseurs" rest={outside.length - outsideLimit} onMore={() => setOutsideLimit(outsideLimit + SLICE)} />
              </li>
            )}
          </ul>
        </section>
      )}
      {listed.length === 0 ? (
        <EmptyState title="L’annuaire est vide">{mayWrite ? 'Ajoutez un fournisseur avec son téléphone et son courriel : tous vos projets retrouveront sa fiche par son nom.' : 'Les fiches ajoutées par l’équipe se liront ici.'}</EmptyState>
      ) : (
        <>
          <div className="all-tasks-filters" role="group" aria-label="Filtrer">
            <input type="search" aria-label="Rechercher" placeholder="Rechercher" value={text} onChange={(e) => setText(e.target.value)} />
            <span className="muted small" role="status" data-testid="suppliers-count">
              {words.length > 0 ? `${shown.length} sur ${plural(listed.length, 'fournisseur', 'fournisseurs')}` : plural(listed.length, 'fournisseur', 'fournisseurs')}
            </span>
          </div>
          {shown.length === 0 ? (
            <p className="muted">Rien ne correspond à ces mots.</p>
          ) : (
            <div className="table-wrap">
              <table className="table suppliers-table" aria-label="Annuaire des fournisseurs">
                <thead>
                  <tr>
                    <SortTh by={sort} id="name" className="col-title">Fournisseur</SortTh>
                    <SortTh by={sort} id="phone">Téléphone</SortTh>
                    <SortTh by={sort} id="email">Courriel</SortTh>
                    <SortTh by={sort} id="projects">Projets</SortTh>
                    <SortTh by={sort} id="markets">Marchés en cours</SortTh>
                    <SortTh by={sort} id="ordered" className="finance-num">
                      Commandé
                    </SortTh>
                    <SortTh by={sort} id="invoiced" className="finance-num">
                      Facturé
                    </SortTh>
                    <SortTh by={sort} id="alerts">Alertes</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, limit).map((l) => (
                    <tr key={l.key} data-supplier={l.name} data-card={l.card!.id}>
                      <th scope="row">
                        <div className="suppliers-name">
                          <span>
                            <button type="button" className="link-button" onClick={() => setEditing(l.card)}>
                              {l.name}
                            </button>{' '}
                            {l.double && <Badge tone="warning">En double</Badge>}
                            {l.card!.contact && <small className="suppliers-under">{l.card!.contact}</small>}
                          </span>
                          {mayWrite && (
                            <MenuButton
                              bare
                              floating
                              size="sm"
                              label={<Sign kind="more" />}
                              ariaLabel={`Gestes de « ${l.name} »`}
                              entries={[
                                { key: 'edit', label: 'Modifier la fiche…', onSelect: () => setEditing(l.card) },
                                ...(cards.length > 1 ? [{ key: 'merge', label: 'Réunir avec une autre fiche…', onSelect: () => setSame({ other: l.card! }) }] : []),
                                { key: 'remove', label: 'Retirer de l’annuaire…', separatorBefore: true, onSelect: () => void remove(l.card!, l.projects.length) },
                              ]}
                            />
                          )}
                        </div>
                      </th>
                      <td>{l.card!.phone || <span className="muted">—</span>}</td>
                      <td className="suppliers-mail">{l.card!.email || <span className="muted">—</span>}</td>
                      <td>{projectsOf(l)}</td>
                      <td>{markets(l)}</td>
                      <td className="finance-num">
                        <Totals totals={l.amounts} of="ordered" />
                      </td>
                      <td className="finance-num">
                        <Totals totals={l.amounts} of="invoiced" />
                      </td>
                      <td>{l.alerts > 0 ? <Badge tone="warning">{plural(l.alerts, 'alerte', 'alertes')}</Badge> : <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                  {shown.length > limit && (
                    <tr>
                      <td colSpan={8}>
                        <MoreButton what="fournisseurs" rest={shown.length - limit} onMore={() => setLimit(limit + SLICE)} />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {editing && <SupplierDialog card={editing} readOnly={!mayWrite} onClose={() => setEditing(null)} />}
      {same && <SameSupplierDialog same={same} cards={cards} onClose={() => setSame(null)} />}
    </>
  );
}
