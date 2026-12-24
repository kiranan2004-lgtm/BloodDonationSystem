import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import MessageList from '../components/MessageList';
import ChatWindow from '../components/ChatWindow';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';

export default function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 250);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchConversations = useCallback(async () => {
    try {
      const params = debouncedSearch ? { q: debouncedSearch } : {};
      const res = await api.get('/communications/conversations/', { params });
      setConversations(res.data.results || []);
      setError('');
    } catch (err) {
      setError(extractApiError(err, 'Failed to load conversations.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchConversations();
    const timer = setInterval(fetchConversations, 15000);
    return () => clearInterval(timer);
  }, [fetchConversations]);

  const activeConversation =
    conversations.find((c) => c.id === conversationId) ||
    (!conversationId && conversations.length > 0 ? null : null);

  const handleSelect = (conv) => {
    navigate(`/messages/${conv.id}`);
  };

  const handleReportAbuse = async (conv) => {
    try {
      await api.post('/reports/', {
        reported_request: conv.blood_request || null,
        reported_user: conv.requester || null,
        reason: 'HARASSMENT',
        details: `Communication abuse report from conversation "${conv.subject}" (${conv.id}).`,
      });
      showToast('Conversation flagged for administrator review.', 'info');
    } catch (err) {
      setError(extractApiError(err, 'Could not file communication report.'));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Messages &amp; Coordination</h1>
        <p className="text-sm text-slate-600 mt-1">
          Authorized real-time communication between voluntary donors, requesters, and verified blood banks.
        </p>
      </div>

      <ErrorMessage message={error} onRetry={fetchConversations} />

      {loading ? (
        <LoadingSpinner skeleton label="Loading conversations..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 h-[640px]">
          <div className={`md:col-span-4 h-full ${conversationId ? 'hidden md:block' : 'block'}`}>
            <MessageList
              conversations={conversations}
              activeId={conversationId}
              onSelect={handleSelect}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          </div>
          <div className={`md:col-span-8 h-full ${conversationId ? 'block' : 'hidden md:block'}`}>
            <ChatWindow
              conversation={activeConversation}
              onBack={() => navigate('/messages')}
              onMessageSent={fetchConversations}
              onReportAbuse={handleReportAbuse}
            />
          </div>
        </div>
      )}
    </div>
  );
}
