import { Plus, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Agent, CaseQueueType, ReplyMacro } from '../types/crm';
import {
  formatRelativeTime,
  interpolateMacro,
  QUEUE_TYPE_LABELS,
} from '../utils/formatters';

interface MacrosViewProps {
  macros: ReplyMacro[];
  activeAgent: Agent;
  onCreateMacro: (input: Omit<ReplyMacro, 'id' | 'updatedAtUtc'>) => void;
  onUpdateMacro: (
    macroId: string,
    patch: Partial<Omit<ReplyMacro, 'id' | 'updatedAtUtc'>>
  ) => void;
  onDeleteMacro: (macroId: string) => void;
}

const MACRO_QUEUES: (CaseQueueType | 'general')[] = [
  'general',
  'toll_dispute',
  'violation_appeal',
  'field_incident',
  'lane_anomaly',
  'general_support',
];

export function MacrosView({
  macros,
  activeAgent,
  onCreateMacro,
  onUpdateMacro,
  onDeleteMacro,
}: MacrosViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    macros[0]?.id ?? null
  );
  const [isCreating, setIsCreating] = useState(false);

  const selectedMacro = macros.find((m) => m.id === selectedId) ?? null;

  const [title, setTitle] = useState(selectedMacro?.title ?? '');
  const [shortcode, setShortcode] = useState(selectedMacro?.shortcode ?? '');
  const [queueType, setQueueType] = useState<CaseQueueType | 'general'>(
    selectedMacro?.queueType ?? 'general'
  );
  const [body, setBody] = useState(selectedMacro?.body ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  const selectForEdit = (macro: ReplyMacro) => {
    setIsCreating(false);
    setSelectedId(macro.id);
    setTitle(macro.title);
    setShortcode(macro.shortcode);
    setQueueType(macro.queueType);
    setBody(macro.body);
    setSavedNotice(false);
  };

  const startCreate = () => {
    setIsCreating(true);
    setSelectedId(null);
    setTitle('');
    setShortcode('/');
    setQueueType('toll_dispute');
    setBody(
      'Hello {{motorist_name}},\n\nRegarding case {{case_id}} ({{linked_ref}}) for vehicle {{plate_number}}:\n\n\nRegards,\n{{agent_name}}\nWestPass.AI Support'
    );
    setSavedNotice(false);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const cleanShortcode = shortcode.trim().startsWith('/')
      ? shortcode.trim()
      : `/${shortcode.trim() || 'template'}`;

    if (isCreating) {
      onCreateMacro({
        title: title.trim(),
        shortcode: cleanShortcode,
        queueType,
        body: body.trim(),
      });
      setIsCreating(false);
    } else if (selectedMacro) {
      onUpdateMacro(selectedMacro.id, {
        title: title.trim(),
        shortcode: cleanShortcode,
        queueType,
        body: body.trim(),
      });
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const previewText = interpolateMacro(body, {
    motoristName: 'Angelica Reyes',
    plateNumber: 'CBF 9104',
    caseId: 'WP-CASE-1050',
    linkedRef: 'TRP-2026-8841',
    agentName: activeAgent.name,
  });

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-obsidian-950 overflow-hidden">
      <div className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-obsidian-700 bg-obsidian-900 flex flex-col shrink-0">
        <div className="px-5 py-3.5 border-b border-obsidian-700 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Reply Templates
            </h2>
            <p className="text-xs text-zinc-400">
              Standardized public customer replies
            </p>
          </div>
          <button
            type="button"
            onClick={startCreate}
            className="h-8 px-3 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <ul className="flex-1 overflow-y-auto divide-y divide-obsidian-800">
          {macros.map((m) => {
            const active = !isCreating && m.id === selectedId;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => selectForEdit(m)}
                  className={`w-full px-5 py-3.5 text-left transition-colors ${
                    active ? 'bg-gold-500/12' : 'hover:bg-obsidian-850'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-medium truncate ${
                        active ? 'text-gold-300' : 'text-zinc-100'
                      }`}
                    >
                      {m.title}
                    </span>
                    <span className="font-mono text-xs text-gold-400/90 shrink-0">
                      {m.shortcode}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                    <span>
                      {m.queueType === 'general'
                        ? 'All Queues'
                        : QUEUE_TYPE_LABELS[m.queueType]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      Updated {formatRelativeTime(m.updatedAtUtc)}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {isCreating || selectedMacro ? (
          <form onSubmit={handleSave} className="max-w-3xl space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-obsidian-700">
              <h3 className="text-base font-semibold text-zinc-100">
                {isCreating
                  ? 'Create Reply Template'
                  : `Edit ${selectedMacro?.title}`}
              </h3>
              {!isCreating && selectedMacro && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMacro(selectedMacro.id);
                    const next = macros.find((m) => m.id !== selectedMacro.id);
                    if (next) selectForEdit(next);
                    else setSelectedId(null);
                  }}
                  className="text-xs font-medium text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full h-9 px-3 text-sm bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Shortcode
                </label>
                <input
                  type="text"
                  value={shortcode}
                  onChange={(e) => setShortcode(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono bg-obsidian-900 border border-obsidian-700 rounded-lg text-gold-300 focus:outline-none focus:border-gold-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Queue Scope
                </label>
                <select
                  value={queueType}
                  onChange={(e) =>
                    setQueueType(e.target.value as CaseQueueType | 'general')
                  }
                  className="w-full h-9 px-3 text-sm bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
                >
                  {MACRO_QUEUES.map((q) => (
                    <option key={q} value={q}>
                      {q === 'general' ? 'All Queues' : QUEUE_TYPE_LABELS[q]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  Template Body
                </label>
                <span className="font-mono text-[11px] text-zinc-400">
                  {'{{motorist_name}}'}, {'{{plate_number}}'}, {'{{case_id}}'},{' '}
                  {'{{linked_ref}}'}, {'{{agent_name}}'}
                </span>
              </div>
              <textarea
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div className="pt-4 border-t border-obsidian-700">
              <div className="text-xs font-medium text-zinc-400 mb-2">
                Live Preview (sample WestPass.AI dispute context)
              </div>
              <div className="p-4 bg-obsidian-900 border border-obsidian-700 rounded-lg text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                {previewText || 'Preview will appear as you type...'}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-emerald-400 font-medium">
                {savedNotice ? 'Template saved.' : ''}
              </span>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-lg transition-colors"
              >
                {isCreating ? 'Create Template' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="py-16 text-center text-sm text-zinc-400">
            Select a reply template on the left or create a new one.
          </div>
        )}
      </div>
    </div>
  );
}
