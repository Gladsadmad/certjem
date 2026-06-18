import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, RefreshCw, Sparkles, AlertCircle, Lightbulb } from 'lucide-react';
import api from '../api/client';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'What is an SSL certificate and why do I need one?',
  'How does Let\'s Encrypt work?',
  'What are security headers and which ones matter most?',
  'My certificate provisioning failed — what should I check?',
  'What is HSTS and how do I enable it?',
  'Explain TLS 1.3 vs TLS 1.2 differences',
  'What is a CSP (Content Security Policy)?',
  'How do I fix a certificate chain issue?',
];

function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === 'user';

  // Very simple markdown-ish renderer: code blocks and bold
  function renderContent(text: string) {
    const parts = text.split(/(```[\s\S]*?```|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const code = part.slice(3, -3).replace(/^\w+\n/, '');
        return (
          <pre key={i} className="bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-200 overflow-x-auto my-2 whitespace-pre-wrap">
            {code}
          </pre>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={i} className="bg-slate-800 text-gem-300 px-1 py-0.5 rounded text-sm font-mono">{part.slice(1, -1)}</code>;
      }
      // Bold
      const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
      return (
        <span key={i}>
          {boldParts.map((bp, j) =>
            bp.startsWith('**') && bp.endsWith('**')
              ? <strong key={j} className="font-semibold text-white">{bp.slice(2, -2)}</strong>
              : bp
          )}
        </span>
      );
    });
  }

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
        isUser ? 'bg-gem-600' : 'bg-slate-700'
      }`}>
        {isUser ? <User size={14} /> : <Bot size={14} className="text-gem-300" />}
      </div>
      <div className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
        isUser
          ? 'bg-gem-600/20 border border-gem-600/30 text-slate-100 rounded-tr-sm'
          : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-sm'
      }`}>
        {renderContent(msg.content)}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-slate-700 flex-shrink-0 flex items-center justify-center">
        <Bot size={14} className="text-gem-300" />
      </div>
      <div className="bg-slate-800 border border-slate-700 rounded-xl rounded-tl-sm px-4 py-3">
        <div className="flex gap-1 items-center h-4">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AiAssistant() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Hi! I\'m the CertJem AI assistant. I can help you understand certificates, security headers, TLS/SSL concepts, troubleshoot issues, and explain security scan results.\n\nWhat would you like to know?',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function send(text?: string) {
    const message = (text ?? input).trim();
    if (!message || loading) return;

    setInput('');
    setError('');

    const userMsg: Message = { role: 'user', content: message };
    const history = messages.slice(-10); // keep last 10 for context

    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const { data } = await api.post('/ai/chat', {
        message,
        history: history.map(m => ({ role: m.role, content: m.content })),
      });
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Failed to get a response. Please try again.';
      setError(msg);
      setMessages(prev => prev.slice(0, -1)); // remove the user message on error
      setInput(message); // restore input
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function clearChat() {
    setMessages([{
      role: 'assistant',
      content: 'Chat cleared! How can I help you with certificates or security?',
    }]);
    setError('');
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles size={22} className="text-gem-400" />
            AI Security Assistant
          </h1>
          <p className="text-slate-400 text-sm mt-1">Powered by Claude — ask anything about certificates & web security</p>
        </div>
        <button onClick={clearChat} className="btn-secondary text-xs py-1.5 px-3">
          New chat
        </button>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto card p-5 space-y-4 mb-4">
        {messages.map((msg, i) => <MessageBubble key={i} msg={msg} />)}
        {loading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2.5 text-sm mb-3">
          <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
          <div>
            {error}
            {error.includes('API key') && (
              <a href="/settings" className="underline ml-1 hover:text-red-300">Go to Settings</a>
            )}
          </div>
        </div>
      )}

      {/* Suggestions (only on fresh chat) */}
      {messages.length <= 1 && !loading && (
        <div className="mb-3">
          <p className="text-xs text-slate-500 mb-2 flex items-center gap-1.5">
            <Lightbulb size={11} />Suggested questions
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map(s => (
              <button
                key={s}
                onClick={() => send(s)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="flex gap-3 items-end">
        <textarea
          ref={inputRef}
          rows={2}
          className="input resize-none flex-1"
          placeholder="Ask about certificates, security headers, TLS, troubleshooting…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={loading}
        />
        <button
          onClick={() => send()}
          disabled={!input.trim() || loading}
          className="btn-primary p-2.5 flex-shrink-0 disabled:opacity-40"
        >
          {loading
            ? <RefreshCw size={16} className="animate-spin" />
            : <Send size={16} />}
        </button>
      </div>
      <p className="text-xs text-slate-600 mt-1.5 text-center">Press Enter to send · Shift+Enter for new line</p>
    </div>
  );
}
