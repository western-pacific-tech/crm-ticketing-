import { Plus, Search, Wallet, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { Motorist, Ticket, TripRecord } from '../types/crm';
import {
  formatManilaTime,
  formatPhpFromCentavos,
  getStatusTextClass,
  STATUS_LABELS,
} from '../utils/formatters';

interface MotoristsViewProps {
  motorists: Motorist[];
  trips: TripRecord[];
  tickets: Ticket[];
  selectedMotoristId: string | null;
  onSelectMotorist: (id: string | null) => void;
  onCreateMotorist: (input: Omit<Motorist, 'id' | 'createdAtUtc'>) => Motorist;
  onUpdateMotoristNotes: (motoristId: string, notes: string) => void;
  onTopUpWallet: (motoristId: string, amountCentavos: number) => void;
  onOpenTicket: (ticketId: string) => void;
  onCreateCaseForMotorist: (motoristId: string) => void;
}

export function MotoristsView({
  motorists,
  trips,
  tickets,
  selectedMotoristId,
  onSelectMotorist,
  onCreateMotorist,
  onUpdateMotoristNotes,
  onTopUpWallet,
  onOpenTicket,
  onCreateCaseForMotorist,
}: MotoristsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Individual' | 'Fleet'>(
    'all'
  );
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [accountType, setAccountType] = useState<'Individual' | 'Fleet'>(
    'Individual'
  );
  const [fleetName, setFleetName] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [rfidTag, setRfidTag] = useState('');
  const [tollClass, setTollClass] = useState<1 | 2 | 3>(1);
  const [makeModel, setMakeModel] = useState('');

  const filteredMotorists = useMemo(() => {
    const q = search.trim().toLowerCase();
    return motorists.filter((m) => {
      if (typeFilter !== 'all' && m.accountType !== typeFilter) return false;
      if (!q) return true;
      const veh = m.vehicles
        .map((v) => `${v.plateNumber} ${v.rfidTag} ${v.makeModel}`)
        .join(' ');
      return [m.name, m.email, m.phone, m.fleetName ?? '', veh]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [motorists, search, typeFilter]);

  const activeMotorist =
    motorists.find((m) => m.id === selectedMotoristId) ?? null;

  const motoristCases = useMemo(
    () =>
      activeMotorist
        ? tickets.filter((t) => t.motoristId === activeMotorist.id)
        : [],
    [activeMotorist, tickets]
  );

  const motoristTrips = useMemo(
    () =>
      activeMotorist
        ? trips.filter((tr) => tr.motoristId === activeMotorist.id)
        : [],
    [activeMotorist, trips]
  );

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !plateNumber.trim()) return;
    const created = onCreateMotorist({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      accountType,
      fleetName:
        accountType === 'Fleet' ? fleetName.trim() || undefined : undefined,
      walletBalanceCentavos: 50000, // PHP 500.00 starter test wallet
      vehicles: [
        {
          id: `veh_${Date.now().toString(36)}`,
          plateNumber: plateNumber.trim().toUpperCase(),
          rfidTag:
            rfidTag.trim().toUpperCase() ||
            `WP-RFID-${Math.floor(10000 + Math.random() * 89999)}`,
          tollClass,
          makeModel: makeModel.trim() || 'Registered Vehicle',
        },
      ],
      notes: '',
    });
    setName('');
    setEmail('');
    setPhone('');
    setFleetName('');
    setPlateNumber('');
    setRfidTag('');
    setMakeModel('');
    setShowCreateForm(false);
    onSelectMotorist(created.id);
  };

  return (
    <div className="flex flex-1 min-h-0 bg-obsidian-950 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Toolbar */}
        <div className="px-6 py-3.5 border-b border-obsidian-700 bg-obsidian-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search motorist, plate number, RFID tag..."
                aria-label="Search motorists"
                className="w-full h-9 pl-9 pr-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div className="flex items-center gap-0.5 p-0.5 bg-obsidian-950 border border-obsidian-700 rounded-lg">
              {(['all', 'Individual', 'Fleet'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTypeFilter(item)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    typeFilter === item
                      ? 'bg-obsidian-800 text-gold-300'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item === 'all' ? 'All Accounts' : item}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="h-9 px-3.5 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Motorist</span>
          </button>
        </div>

        {/* Inline Add Motorist Form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreate}
            className="px-6 py-4 bg-obsidian-900 border-b border-obsidian-700 space-y-3 shrink-0"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Register Test Motorist &amp; Vehicle
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-zinc-500 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name *"
                required
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email *"
                required
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile (+63 917...)"
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <select
                value={accountType}
                onChange={(e) =>
                  setAccountType(e.target.value as 'Individual' | 'Fleet')
                }
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="Individual">Individual Account</option>
                <option value="Fleet">Fleet / Corporate</option>
              </select>
              <input
                type="text"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="Plate Number (e.g. NAB 1234) *"
                required
                className="h-9 px-3 text-sm font-mono bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <select
                value={tollClass}
                onChange={(e) =>
                  setTollClass(Number(e.target.value) as 1 | 2 | 3)
                }
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value={1}>Class 1 (Cars / SUV)</option>
                <option value={2}>Class 2 (Buses / Small Trucks)</option>
                <option value={3}>Class 3 (Large Trucks / Trailers)</option>
              </select>
              {accountType === 'Fleet' && (
                <input
                  type="text"
                  value={fleetName}
                  onChange={(e) => setFleetName(e.target.value)}
                  placeholder="Fleet / Company Name"
                  className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
                />
              )}
              <input
                type="text"
                value={rfidTag}
                onChange={(e) => setRfidTag(e.target.value)}
                placeholder="RFID Tag (auto if blank)"
                className="h-9 px-3 text-sm font-mono bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <input
                type="text"
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
                placeholder="Vehicle Make & Model"
                className="h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md transition-colors"
              >
                Save Motorist
              </button>
            </div>
          </form>
        )}

        {/* Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="sticky top-0 bg-obsidian-900 border-b border-obsidian-700">
              <tr className="text-xs font-medium text-zinc-400">
                <th className="pl-6 pr-3 py-2.5">Motorist &amp; Account</th>
                <th className="px-3 py-2.5">Plates &amp; RFID</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  Test Wallet (Simulated)
                </th>
                <th className="pl-3 pr-6 py-2.5 text-right whitespace-nowrap">
                  Cases
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-sm">
              {filteredMotorists.map((m) => {
                const openCases = tickets.filter(
                  (t) =>
                    t.motoristId === m.id &&
                    t.status !== 'resolved' &&
                    t.status !== 'closed'
                ).length;
                const totalCases = tickets.filter(
                  (t) => t.motoristId === m.id
                ).length;
                const isSelected = m.id === activeMotorist?.id;

                return (
                  <tr
                    key={m.id}
                    onClick={() => onSelectMotorist(m.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-gold-500/10' : 'hover:bg-obsidian-900'
                    }`}
                  >
                    <td className="pl-6 pr-3 py-3">
                      <div className="font-medium text-zinc-100">{m.name}</div>
                      <div className="text-xs text-zinc-400">
                        {m.fleetName ? `${m.fleetName} · Fleet` : 'Individual'} ·{' '}
                        {m.email}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {m.vehicles.map((v) => (
                        <div key={v.id} className="font-mono text-zinc-200">
                          {v.plateNumber}{' '}
                          <span className="text-zinc-500">
                            · {v.rfidTag} · Class {v.tollClass}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap">
                      <span
                        className={
                          m.walletBalanceCentavos < 10000
                            ? 'text-red-400 font-semibold'
                            : 'text-gold-300'
                        }
                      >
                        {formatPhpFromCentavos(m.walletBalanceCentavos)}
                      </span>
                    </td>
                    <td className="pl-3 pr-6 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-zinc-100 font-medium">
                        {totalCases}
                      </span>
                      {openCases > 0 && (
                        <span className="text-gold-400 ml-1.5">
                          ({openCases} active)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Motorist Inspector */}
      {activeMotorist && (
        <aside className="w-full md:w-88 xl:w-96 border-l border-obsidian-700 bg-obsidian-900 overflow-y-auto shrink-0 divide-y divide-obsidian-800">
          <div className="p-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {activeMotorist.name}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {activeMotorist.fleetName
                  ? `${activeMotorist.fleetName} (Fleet)`
                  : 'Individual Motorist'}{' '}
                · {activeMotorist.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectMotorist(null)}
              aria-label="Close inspector"
              className="p-1 text-zinc-500 hover:text-zinc-200 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Simulated Wallet Section */}
          <div className="p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">Test Wallet</span>
              <span className="font-mono text-[11px] text-amber-400">
                Simulated Balance
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-2xl font-semibold tabular-nums text-gold-300">
                {formatPhpFromCentavos(activeMotorist.walletBalanceCentavos)}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                {activeMotorist.walletBalanceCentavos} centavos
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onTopUpWallet(activeMotorist.id, 50000)}
                className="flex-1 py-2 px-3 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>+ ₱500 Test Top-Up</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateCaseForMotorist(activeMotorist.id)}
                className="flex-1 py-2 px-3 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-lg transition-colors"
              >
                New Case
              </button>
            </div>
          </div>

          {/* Vehicles */}
          <div className="p-5 space-y-2.5 text-xs">
            <h3 className="font-semibold text-zinc-100">
              Registered Vehicles ({activeMotorist.vehicles.length})
            </h3>
            <ul className="space-y-2">
              {activeMotorist.vehicles.map((v) => (
                <li
                  key={v.id}
                  className="p-2.5 rounded-md border border-obsidian-700 bg-obsidian-950"
                >
                  <div className="flex items-center justify-between font-mono font-semibold text-zinc-100">
                    <span className="text-gold-300">{v.plateNumber}</span>
                    <span>Class {v.tollClass}</span>
                  </div>
                  <div className="mt-0.5 text-zinc-300">{v.makeModel}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                    RFID: {v.rfidTag}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Editable Notes */}
          <div className="p-5 space-y-2">
            <label
              htmlFor="motorist-notes"
              className="block text-xs font-semibold text-zinc-100"
            >
              CRM Account Notes
            </label>
            <textarea
              id="motorist-notes"
              rows={3}
              value={activeMotorist.notes}
              onChange={(e) =>
                onUpdateMotoristNotes(activeMotorist.id, e.target.value)
              }
              className="w-full px-3 py-2 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-200 focus:outline-none focus:border-gold-500"
            />
          </div>

          {/* Recent Simulated Trips */}
          <div className="p-5 space-y-2.5 text-xs">
            <h3 className="font-semibold text-zinc-100">
              Recent Simulated Trips ({motoristTrips.length})
            </h3>
            {motoristTrips.length === 0 ? (
              <p className="text-zinc-400">No simulated trips on record.</p>
            ) : (
              <ul className="space-y-2">
                {motoristTrips.map((tr) => (
                  <li key={tr.id} className="space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium text-gold-400">
                        {tr.id}
                      </span>
                      <span className="font-mono tabular-nums font-medium text-zinc-100">
                        {formatPhpFromCentavos(tr.amountCentavos)} ({tr.status})
                      </span>
                    </div>
                    <div className="text-zinc-400">
                      {tr.entryPlaza} → {tr.exitPlaza} ·{' '}
                      {formatManilaTime(tr.exitAtUtc)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Linked Cases */}
          <div className="p-5 space-y-2.5 text-xs">
            <h3 className="font-semibold text-zinc-100">
              CRM Case History ({motoristCases.length})
            </h3>
            {motoristCases.length === 0 ? (
              <p className="text-zinc-400">No cases logged.</p>
            ) : (
              <ul className="space-y-2.5">
                {motoristCases.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onOpenTicket(c.id)}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-gold-400">{c.id}</span>
                        <span className={getStatusTextClass(c.status)}>
                          {STATUS_LABELS[c.status]}
                        </span>
                      </div>
                      <div className="font-medium text-zinc-200 group-hover:text-gold-300 truncate transition-colors">
                        {c.subject}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
