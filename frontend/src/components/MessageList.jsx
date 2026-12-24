import { MessageSquare } from 'lucide-react';
import SearchBar from './SearchBar';
import BloodGroupBadge from './BloodGroupBadge';

export default function MessageList({
  conversations = [],
  activeId,
  onSelect,
  searchQuery,
  onSearchChange,
}) {
  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-red-600" aria-hidden="true" />
            Conversations
          </h2>
          <span className="text-xs font-semibold text-slate-500">{conversations.length}</span>
        </div>
        <SearchBar
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Search partner or subject..."
          label="Search conversations"
        />
      </div>

      {conversations.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
          No conversations yet. Start one from Blood Bank Connections, Donor Management, or the Blood Bank Directory.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-y-auto flex-1">
          {conversations.map((conv) => {
            const isSelected = conv.id === activeId;
            return (
              <li key={conv.id}>
                <button
                  type="button"
                  onClick={() => onSelect(conv)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full text-left px-4 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                    isSelected ? 'bg-red-50 border-l-4 border-red-600' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 truncate">{conv.partner_name}</p>
                      {conv.donor_blood_group && <BloodGroupBadge bloodGroup={conv.donor_blood_group} size="sm" />}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{conv.subject}</p>
                    {conv.last_message && (
                      <p className="text-xs text-slate-600 truncate mt-1">{conv.last_message.body}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] font-medium text-slate-400">
                      {conv.partner_role === 'BLOOD_BANK' ? 'Blood Bank' : conv.partner_role}
                    </span>
                    {conv.unread_count > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
