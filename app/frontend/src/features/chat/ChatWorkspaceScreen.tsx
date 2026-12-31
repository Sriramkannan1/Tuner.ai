import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Send,
  Copy,
  Check,
  RotateCcw,
  Pencil,
  Info,
  Settings2,
  User,
  Trash2,
  FileText,
  ListChecks,
  ShieldCheck,
  Sparkles,
  Lock,
} from 'lucide-react';
import type { ChatAdapter, ChatMessageRecord, ChatSession } from '../../types/api';
import { api } from '../../services/api';
import { formatRelativeTime } from '../../utils/format';

interface ChatWorkspaceScreenProps {
  initialAdapterKey?: string | null;
}

const THINKING_STAGES = [
  'Searching QLoRA context...',
  'Checking grounded facts...',
  'Finalizing response...',
];

const STARTER_PROMPTS = [
  { icon: FileText, text: 'Summarize a policy document' },
  { icon: ListChecks, text: 'What is the leave policy?' },
  { icon: ShieldCheck, text: 'Explain employee benefits' },
  { icon: Sparkles, text: 'What are the standard office hours?' },
];

export const ChatWorkspaceScreen: React.FC<ChatWorkspaceScreenProps> = ({ initialAdapterKey }) => {
  const [adapters, setAdapters] = useState<ChatAdapter[]>([]);
  const [stagedAdapterKey, setStagedAdapterKey] = useState<string | null>(initialAdapterKey || null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);

  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [pinWarning, setPinWarning] = useState(false);
  const [compareBase, setCompareBase] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [menuSessionId, setMenuSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadAdapters = useCallback(async () => {
    const list = await api.listChatAdapters();
    setAdapters(list);
    setStagedAdapterKey((prev) => {
      if (prev && list.some((a) => a.adapter_key === prev)) return prev;
      return initialAdapterKey && list.some((a) => a.adapter_key === initialAdapterKey)
        ? initialAdapterKey
        : list[0]?.adapter_key || null;
    });
  }, [initialAdapterKey]);

  const loadSessions = useCallback(async (adapterKey?: string | null) => {
    const list = await api.listChatSessions(adapterKey || undefined);
    setSessions(list);
  }, []);

  useEffect(() => {
    loadAdapters();
  }, [loadAdapters]);

  useEffect(() => {
    if (initialAdapterKey) {
      setStagedAdapterKey(initialAdapterKey);
      setActiveSession(null);
      setMessages([]);
    }
  }, [initialAdapterKey]);

  useEffect(() => {
    loadSessions(stagedAdapterKey);
  }, [stagedAdapterKey, loadSessions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // Cycle ChatGPT-like status stages while generating
  useEffect(() => {
    if (!sending) {
      setThinkingIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setThinkingIdx((i) => Math.min(THINKING_STAGES.length - 1, i + 1));
    }, 1100);
    return () => clearInterval(timer);
  }, [sending]);

  // Active conversation keeps its own adapter fixed; new chat uses stagedAdapterKey
  const displayedAdapterKey = activeSession ? activeSession.adapter_key : stagedAdapterKey;
  const displayedAdapter = adapters.find((a) => a.adapter_key === displayedAdapterKey) || null;
  const isConversationLocked = Boolean(activeSession && messages.length > 0);

  const handleNewChat = () => {
    setActiveSession(null);
    setMessages([]);
    setPrompt('');
    setError(null);
    setPinMenuOpen(false);
  };

  const handleSelectSession = async (sess: ChatSession) => {
    setActiveSession(sess);
    setError(null);
    setPinMenuOpen(false);
    const msgs = await api.getChatMessages(sess.id);
    setMessages(msgs);
  };

  const handleSend = async (textToSend?: string, truncateFromMsgId?: string) => {
    const finalPrompt = (textToSend ?? prompt).trim();
    if (!finalPrompt || sending) return;

    if (!activeSession && !stagedAdapterKey) {
      setPinWarning(true);
      setPinMenuOpen(true);
      return;
    }

    setPinWarning(false);
    setError(null);
    if (!textToSend) setPrompt('');
    setSending(true);

    try {
      let targetSession = activeSession;
      if (!targetSession) {
        targetSession = await api.createChatSession(stagedAdapterKey!);
        setActiveSession(targetSession);
      }

      // Optimistic user bubble when not editing/rerunning
      if (!truncateFromMsgId) {
        setMessages((prev) => [
          ...prev,
          {
            id: `temp-${Date.now()}`,
            session_id: targetSession!.id,
            role: 'user',
            content: finalPrompt,
            latency_ms: null,
            runtime_mode: null,
            base_comparison: null,
            created_at: new Date().toISOString(),
          },
        ]);
      }

      const updatedMsgs = await api.sendChatSessionMessage(targetSession.id, {
        prompt: finalPrompt,
        compare_base: compareBase,
        truncate_from_message_id: truncateFromMsgId,
      });
      setMessages(updatedMsgs);
      await loadSessions(stagedAdapterKey);
      // Refresh session title
      const refreshedSessions = await api.listChatSessions(targetSession.adapter_key);
      const updatedSess = refreshedSessions.find((s) => s.id === targetSession!.id);
      if (updatedSess) setActiveSession(updatedSess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate response');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRerun = async (assistantIndex: number) => {
    if (sending) return;
    // Find the preceding user message
    for (let i = assistantIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        await handleSend(messages[i].content, messages[i].id);
        return;
      }
    }
  };

  const handleSaveEdit = async (userMsgId: string) => {
    if (!editDraft.trim() || sending) return;
    const updatedText = editDraft.trim();
    setEditingMsgId(null);
    await handleSend(updatedText, userMsgId);
  };

  const renderFormattedContent = (text: string) => {
    const lines = text.split('\n');
    return (
      <div className="space-y-1.5 text-[13.5px] leading-relaxed text-slate-800">
        {lines.map((line, i) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={i} className="h-1" />;
          if (trimmed.startsWith('• ') || trimmed.startsWith('- ')) {
            return (
              <div key={i} className="flex items-start gap-2 pl-1">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#0b57d0] shrink-0" />
                <span>{trimmed.slice(2)}</span>
              </div>
            );
          }
          return <p key={i}>{line}</p>;
        })}
      </div>
    );
  };

  return (
    <div className="flex-1 flex gap-4 min-h-0 h-[calc(100vh-96px)]">
      {/* Secondary Chat Workspace Sidebar */}
      <aside className="glass-surface-strong w-[275px] shrink-0 rounded-[26px] p-4 flex flex-col gap-4 overflow-hidden">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Chat Workspace</h1>
          <p className="text-[11px] text-slate-500">Talk with your fine-tuned models and adapters</p>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="w-full rounded-full bg-[#0b57d0] hover:bg-[#0947b0] active:scale-[0.98] text-white py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>

        {/* My Adapters */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 px-1">My Adapters</div>
          <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
            {adapters.length === 0 ? (
              <div className="rounded-2xl bg-white/60 p-3 text-[11px] text-slate-500">
                No trained adapters or downloaded models yet.
              </div>
            ) : (
              adapters.map((ad) => {
                const isStaged = stagedAdapterKey === ad.adapter_key;
                const isActiveInChat = displayedAdapterKey === ad.adapter_key;
                return (
                  <button
                    key={ad.adapter_key}
                    type="button"
                    onClick={() => {
                      setStagedAdapterKey(ad.adapter_key);
                      if (!isConversationLocked) {
                        setActiveSession(null);
                        setMessages([]);
                      }
                    }}
                    className={`w-full rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                      isActiveInChat || isStaged
                        ? 'bg-[#e6effd] border border-blue-200/80 shadow-xs'
                        : 'bg-white/65 hover:bg-white border border-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-xl bg-white/90 flex items-center justify-center shrink-0">
                        <Layers className="h-4 w-4 text-slate-700" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">{ad.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{ad.subtitle}</div>
                      </div>
                    </div>
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        isActiveInChat ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
          {isConversationLocked && (
            <p className="text-[10px] text-slate-500 px-1 flex items-center gap-1">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Adapter is fixed for active chat. Click + New Chat to switch.</span>
            </p>
          )}
        </div>

        {/* Chat History */}
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="text-xs font-semibold text-slate-800 px-1">Chat History</div>
          <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
            {sessions.length === 0 ? (
              <div className="text-[11px] text-slate-400 px-1 py-2">
                No saved conversations for this adapter yet.
              </div>
            ) : (
              sessions.map((sess) => {
                const isSelected = activeSession?.id === sess.id;
                return (
                  <div
                    key={sess.id}
                    onClick={() => handleSelectSession(sess)}
                    className={`group relative rounded-2xl px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#e6effd] text-slate-900' : 'hover:bg-white/75 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MessageSquare className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{sess.title}</div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {formatRelativeTime(sess.updated_at)}
                        </div>
                      </div>
                    </div>

                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setMenuSessionId(menuSessionId === sess.id ? null : sess.id)}
                        className="h-6 w-6 rounded-full flex items-center justify-center text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                      {menuSessionId === sess.id && (
                        <div className="absolute right-0 top-7 z-30 w-28 rounded-xl bg-white shadow-lg border border-slate-200 py-1">
                          <button
                            type="button"
                            onClick={async () => {
                              setMenuSessionId(null);
                              await api.deleteChatSession(sess.id);
                              if (activeSession?.id === sess.id) {
                                handleNewChat();
                              }
                              loadSessions(stagedAdapterKey);
                            }}
                            className="w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-1.5"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="flex-1 min-w-0 glass-surface-strong rounded-[26px] p-5 flex flex-col overflow-hidden relative">
        {/* Top Adapter Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200/70 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="h-8 w-8 rounded-xl bg-blue-50 text-[#0b57d0] flex items-center justify-center">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-slate-900">
              {displayedAdapter?.label || 'Select an Adapter'}
            </span>
            {displayedAdapter && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Connected
                </span>
                <Pin className="h-3.5 w-3.5 text-slate-400" />
                <span className="rounded-full bg-slate-100/90 border border-slate-200/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  {displayedAdapter.model_name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={() => {
                setShowInfo((v) => !v);
                setShowSettings(false);
              }}
              title="Adapter info"
              className="h-8 w-8 rounded-full glass-surface flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Info className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSettings((v) => !v);
                setShowInfo(false);
              }}
              title="Chat settings"
              className="h-8 w-8 rounded-full glass-surface flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Settings2 className="h-4 w-4" />
            </button>

            {showInfo && displayedAdapter && (
              <div className="absolute right-0 top-10 z-30 w-64 rounded-2xl bg-white shadow-xl border border-slate-200/80 p-3.5 text-xs space-y-1">
                <div className="font-semibold text-slate-900">{displayedAdapter.label}</div>
                <div className="text-slate-500">{displayedAdapter.subtitle}</div>
                <div className="text-[11px] text-slate-500 pt-1">
                  {displayedAdapter.kind === 'adapter'
                    ? 'Answers are driven by your fine-tuned QLoRA context on your local LLM.'
                    : 'Running directly on the local base model.'}
                </div>
              </div>
            )}

            {showSettings && (
              <div className="absolute right-0 top-10 z-30 w-64 rounded-2xl bg-white shadow-xl border border-slate-200/80 p-3.5 text-xs space-y-2">
                <div className="font-semibold text-slate-900">Response Options</div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-slate-600">Compare with base model</span>
                  <input
                    type="checkbox"
                    checked={compareBase}
                    onChange={(e) => setCompareBase(e.target.checked)}
                    className="accent-[#0b57d0]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Messages or Empty Start Screen */}
        <div className="flex-1 overflow-y-auto py-4 px-2 space-y-5">
          {messages.length === 0 && !sending ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-5">
              <div className="h-16 w-16 rounded-2xl overflow-hidden shadow-md">
                <img src="/Tuner.ai-logo.png" alt="Tuner.ai" className="h-full w-full object-cover" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">How can I help you today?</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Ask questions, get summaries, or work with your documents using{' '}
                  <strong>{displayedAdapter?.label || 'your pinned adapter'}</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl pt-1">
                {STARTER_PROMPTS.map((sp) => {
                  const Icon = sp.icon;
                  return (
                    <button
                      key={sp.text}
                      type="button"
                      onClick={() => handleSend(sp.text)}
                      className="glass-surface glass-card-hover rounded-2xl px-4 py-3 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="h-7 w-7 rounded-lg bg-blue-50 text-[#0b57d0] flex items-center justify-center shrink-0">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-medium text-slate-800">{sp.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => {
                if (msg.role === 'user') {
                  const isEditing = editingMsgId === msg.id;
                  return (
                    <div key={msg.id} className="group flex flex-col items-end gap-1">
                      <div className="flex items-end gap-2.5 max-w-[82%]">
                        {!isEditing && !sending && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            title="Edit query"
                            className="h-7 w-7 rounded-full flex items-center justify-center text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white hover:text-slate-700 transition-all cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {isEditing ? (
                          <div className="glass-surface rounded-2xl p-3 space-y-2 min-w-[280px]">
                            <textarea
                              rows={2}
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded-full px-3 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(msg.id)}
                                className="rounded-full bg-[#0b57d0] text-white px-3.5 py-1 text-[11px] font-medium"
                              >
                                Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl bg-[#dce8fd] text-slate-900 px-4 py-2.5 text-[13.5px] shadow-xs">
                            {msg.content}
                          </div>
                        )}

                        <div className="h-8 w-8 rounded-full bg-white/90 border border-slate-200/80 flex items-center justify-center shrink-0">
                          <User className="h-4 w-4 text-[#0b57d0]" />
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-400 pr-10 tabular-nums">
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  );
                }

                // Assistant message
                return (
                  <div key={msg.id} className="flex items-start gap-3 max-w-[88%]">
                    <div className="h-8 w-8 rounded-xl overflow-hidden shadow-xs shrink-0 mt-0.5">
                      <img src="/Tuner.ai-logo.png" alt="Tuner.ai" className="h-full w-full object-cover" />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="glass-surface rounded-2xl px-4 py-3.5 space-y-2">
                        {renderFormattedContent(msg.content)}
                        {msg.base_comparison && (
                          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 text-xs text-slate-500">
                            {msg.base_comparison}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 px-1">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {msg.latency_ms != null && ` · ${msg.latency_ms} ms`}
                          {msg.runtime_mode && ` · ${msg.runtime_mode}`}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          title="Copy response"
                          className="h-6 px-2 rounded-full bg-white/80 hover:bg-white border border-slate-200/70 inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => handleRerun(idx)}
                          title="Regenerate response"
                          className="h-6 px-2 rounded-full bg-white/80 hover:bg-white border border-slate-200/70 inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Rerun</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* ChatGPT-Style Multi-Stage Animated Thinking Indicator */}
              {sending && (
                <div className="flex items-start gap-3 max-w-[82%] screen-enter">
                  <div className="h-8 w-8 rounded-xl overflow-hidden shadow-xs shrink-0 animate-pulse">
                    <img src="/Tuner.ai-logo.png" alt="Tuner.ai" className="h-full w-full object-cover" />
                  </div>
                  <div className="glass-surface rounded-2xl px-4 py-3 flex items-center gap-3">
                    <div className="flex gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#0b57d0] animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-2 w-2 rounded-full bg-[#0b57d0] animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-2 w-2 rounded-full bg-[#0b57d0] animate-bounce" />
                    </div>
                    <span className="text-xs font-medium text-slate-600 transition-opacity duration-300">
                      {THINKING_STAGES[thinkingIdx]}
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {error && (
          <div className="mb-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Bottom Input Bar with Pin Icon to Fit/Select Adapter */}
        <div className="relative pt-2 shrink-0">
          {pinMenuOpen && (
            <div className="absolute bottom-14 left-0 z-30 w-80 glass-surface-strong rounded-2xl p-3 space-y-2 shadow-xl">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>{isConversationLocked ? 'Pinned Adapter (Locked)' : 'Pin Adapter for New Chat'}</span>
                <button
                  type="button"
                  onClick={() => setPinMenuOpen(false)}
                  className="text-[11px] text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {adapters.map((ad) => {
                  const selected = displayedAdapterKey === ad.adapter_key;
                  return (
                    <button
                      key={ad.adapter_key}
                      type="button"
                      disabled={isConversationLocked}
                      onClick={() => {
                        setStagedAdapterKey(ad.adapter_key);
                        setPinWarning(false);
                        setPinMenuOpen(false);
                      }}
                      className={`w-full rounded-xl px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                        selected
                          ? 'bg-[#e6effd] text-[#0b57d0] font-semibold'
                          : 'hover:bg-white/80 text-slate-700'
                      } disabled:opacity-60`}
                    >
                      <span className="truncate">{ad.label}</span>
                      <span className="text-[10px] text-slate-500 ml-2 shrink-0">{ad.model_name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className={`glass-surface rounded-full p-1.5 pl-2 flex items-center gap-2 ${
              pinWarning ? 'ring-2 ring-amber-400' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setPinMenuOpen((v) => !v)}
              title={isConversationLocked ? 'Adapter locked for this chat' : 'Pin adapter before starting chat'}
              className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                displayedAdapterKey
                  ? 'bg-blue-50 text-[#0b57d0] hover:bg-blue-100'
                  : 'bg-amber-50 text-amber-600 hover:bg-amber-100'
              }`}
            >
              <Pin className="h-4 w-4" />
            </button>

            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                displayedAdapter
                  ? `Message ${displayedAdapter.label} ...`
                  : 'Pin an adapter first, then type your message...'
              }
              className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none px-1"
            />

            <button
              type="submit"
              disabled={sending || !prompt.trim()}
              className="h-9 w-9 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
