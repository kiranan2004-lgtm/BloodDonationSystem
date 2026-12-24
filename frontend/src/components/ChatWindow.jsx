import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, Flag, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { extractApiError } from '../services/api';
import ErrorMessage from './ErrorMessage';
import LoadingSpinner from './LoadingSpinner';

export default function ChatWindow({ conversation, onBack, onMessageSent, onReportAbuse }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const bottomRef = useRef(null);

  const convId = conversation?.id;

  const fetchMessages = useCallback(async (silent = false) => {
    if (!convId) return;
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/communications/conversations/${convId}/messages/`);
      setMessages(res.data.messages || []);
      setError('');
    } catch (err) {
      if (!silent) setError(extractApiError(err, 'Unable to load messages.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [convId]);

  useEffect(() => {
    if (!convId) return;
    fetchMessages(false);

    const token = localStorage.getItem('lifelink_access_token');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/chat/${convId}/?token=${encodeURIComponent(token || '')}`;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      socket.onopen = () => setWsConnected(true);
      socket.onclose = () => setWsConnected(false);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          setMessages((prev) => {
            if (prev.some((m) => m.id === payload.id)) return prev;
            return [
              ...prev,
              {
                id: payload.id,
                sender: payload.sender_id,
                sender_name: payload.sender_name,
                sender_role: payload.sender_role,
                body: payload.body,
                is_read: payload.is_read,
                created_at: payload.created_at,
              },
            ];
          });
        } catch {
          // Ignore malformed WS message
        }
      };
    } catch {
      setWsConnected(false);
    }

    // Reliable API polling fallback every 8 seconds
    const poll = setInterval(() => fetchMessages(true), 8000);
    return () => {
      clearInterval(poll);
      if (socket && socket.readyState <= 1) socket.close();
    };
  }, [convId, fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!body.trim() || !convId) return;
    setSending(true);
    setError('');
    try {
      const res = await api.post(`/communications/conversations/${convId}/messages/`, {
        body: body.trim(),
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.data.id)) return prev;
        return [...prev, res.data];
      });
      setBody('');
      onMessageSent?.();
    } catch (err) {
      setError(extractApiError(err, 'Failed to send message.'));
    } finally {
      setSending(false);
    }
  };

  if (!conversation) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 h-full flex flex-col items-center justify-center text-center shadow-xs">
        <ShieldCheck className="h-10 w-10 text-red-600 mb-3" aria-hidden="true" />
        <h3 className="text-base font-bold text-slate-900">Select a Conversation</h3>
        <p className="mt-1 text-sm text-slate-500 max-w-sm">
          Choose a conversation on the left to coordinate donation slots and blood bank guidance securely without exposing personal phone numbers.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to conversations"
              className="md:hidden p-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">{conversation.partner_name}</h2>
            <p className="text-xs text-slate-500 truncate">
              {conversation.subject} • {wsConnected ? 'Live WebSocket' : 'API Sync Active'}
            </p>
          </div>
        </div>
        {onReportAbuse && (
          <button
            type="button"
            onClick={() => onReportAbuse(conversation)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            Report
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/60">
        <ErrorMessage message={error} />
        {loading ? (
          <LoadingSpinner label="Loading messages..." />
        ) : messages.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-10">
            No messages yet. Send the first message below.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = String(m.sender) === String(user?.id);
            return (
              <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                    isMine
                      ? 'bg-red-600 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  <p className={`text-[11px] font-semibold mb-1 ${isMine ? 'text-red-100' : 'text-slate-500'}`}>
                    {m.sender_name}
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                  <span>{new Date(m.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                  {isMine && (
                    <CheckCheck
                      className={`h-3.5 w-3.5 ${m.is_read ? 'text-emerald-600' : 'text-slate-400'}`}
                      aria-label={m.is_read ? 'Read' : 'Sent'}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="p-3.5 border-t border-slate-200 bg-white flex gap-2.5">
        <label className="visually-hidden">Message input</label>
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
        />
        <button
          type="submit"
          disabled={sending || !body.trim()}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Send
        </button>
      </form>
    </div>
  );
}
