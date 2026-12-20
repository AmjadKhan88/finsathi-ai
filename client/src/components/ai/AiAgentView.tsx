"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Check, Copy, LoaderCircle, MessageSquare, Plus, Send, Sparkles } from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/shared/Button";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { useToast } from "@/context/ToastProvider";
import { getApiErrorMessage } from "@/lib/api";
import { formatPkr } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getConversation, listConversations, sendChat,
  type ChatMessage, type ConversationSummary, type ToolActivity,
} from "@/services/ai.service";
import { MarkdownText } from "./MarkdownText";

const QUESTIONS = [
  "Analyze my monthly spending.",
  "Where am I spending the most?",
  "Can I afford a Rs. 15,000 purchase?",
  "How much can I save this month?",
  "Which budget categories need attention?",
  "اس مہینے میرے اخراجات کا تجزیہ کریں۔",
];

const METRICS: Record<string, string> = {
  incomeMinor: "Income", expensesMinor: "Expenses", netCashFlowMinor: "Net cash flow",
  recordedBalanceMinor: "Recorded balance", remainingMinor: "Remaining",
  purchaseMinor: "Purchase", requiredMonthlyMinor: "Monthly savings needed",
};

function ToolResult({ tool }: { tool: ToolActivity }) {
  const data = tool.data && typeof tool.data === "object" ? tool.data as Record<string, unknown> : {};
  const metrics = Object.entries(METRICS).filter(([key]) => typeof data[key] === "number");
  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <p className="flex items-center gap-2 text-xs font-semibold text-navy-800">
      {tool.success ? <Check className="h-4 w-4 text-emerald-600" /> : null}
      {tool.name} · {tool.success ? "Completed" : "Unavailable"}
    </p>
    {metrics.length > 0 && <dl className="mt-2 grid gap-2 sm:grid-cols-2">
      {metrics.map(([key, label]) => <div key={key} className="rounded-lg bg-white px-3 py-2">
        <dt className="text-xs text-slate-500">{label}</dt>
        <dd className="text-sm font-semibold text-navy-950">{formatPkr(data[key] as number)}</dd>
      </div>)}
    </dl>}
    {tool.data !== undefined && <details className="mt-2 text-xs text-slate-600">
      <summary className="cursor-pointer">View returned data</summary>
      <pre dir="ltr" className="mt-1 max-h-52 overflow-auto whitespace-pre-wrap rounded bg-white p-2">{JSON.stringify(tool.data, null, 2)}</pre>
    </details>}
  </div>;
}

function CopyResponse({ text }: { text: string }) {
  const notify = useToast();
  const [error, setError] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setError(false); notify("Response copied."); }
    catch { setError(true); }
  };
  return <div className="mt-3">
    <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">
      <Copy className="h-3.5 w-3.5" /> Copy response
    </button>
    {error && <p role="alert" className="text-xs text-rose-700">Could not copy. Select the response text to copy it.</p>}
  </div>;
}

export function AiAgentView() {
  const { activeWorkspace } = useSession();
  return <AppShell><RequireAuth>
    {activeWorkspace ? <AgentChat key={activeWorkspace.id} workspaceId={activeWorkspace.id} /> :
      <p>No workspace is available.</p>}
  </RequireAuth></AppShell>;
}

function AgentChat({ workspaceId }: { workspaceId: string }) {
  const { workspaces, setActiveWorkspaceId } = useSession();
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    listConversations(workspaceId).then(items => {
      if (active) setHistory(items);
    }).catch((err: unknown) => {
      if (active) setHistoryError(getApiErrorMessage(err));
    });
    return () => { active = false; };
  }, [workspaceId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, pending]);

  const openConversation = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getConversation(workspaceId, id);
      setMessages(result.messages);
      setConversationId(result.id);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const newConversation = () => {
    setConversationId(undefined);
    setMessages([]);
    setDraft("");
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || pending || loading) return;
    const previous = messages;
    setMessages([...previous, { role: "user", content: message, createdAt: new Date().toISOString() }]);
    setDraft("");
    setPending(true);
    setError(null);
    try {
      const result = await sendChat({ workspaceId, message, conversationId });
      setConversationId(result.conversationId);
      setMessages(current => [...current, { role: "assistant", content: result.message,
        createdAt: new Date().toISOString(), tools: result.toolActivity }]);
      listConversations(workspaceId).then(setHistory).catch((err: unknown) => setHistoryError(getApiErrorMessage(err)));
    } catch (err) {
      setMessages(previous);
      setDraft(message);
      setError(getApiErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return <div className="space-y-6">
    <PageHeader eyebrow="Assistant" title="Ask FinSathi AI"
      description="Explore your recorded finances in English or Urdu." />
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="surface-card space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block text-sm font-semibold text-slate-700" htmlFor="chat-workspace">Workspace</label>
        <select id="chat-workspace" value={workspaceId} disabled={pending || loading}
          onChange={event => setActiveWorkspaceId(event.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
          {workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <Button onClick={newConversation} disabled={pending || loading}>
          <Plus className="h-4 w-4" /> New conversation
        </Button>
        <h2 className="text-sm font-semibold text-slate-800">Conversation history</h2>
        {historyError && <p role="alert" className="text-sm text-rose-700">{historyError}</p>}
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {history.length === 0 && <p className="text-sm text-slate-500">No saved conversations yet.</p>}
          {history.map(item => <button key={item.id} type="button" disabled={pending || loading}
            onClick={() => void openConversation(item.id)}
            className={cn("flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm",
              conversationId === item.id ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-50")}>
            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" /><span className="line-clamp-2">{item.title}</span>
          </button>)}
        </div>
      </aside>
      <section className="flex min-h-[560px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-navy-950 px-5 py-4 text-white">
          <span className="rounded-xl bg-teal-400/20 p-2 text-teal-200"><Bot className="h-5 w-5" /></span>
          <div><h2 className="font-semibold">FinSathi Assistant</h2><p className="text-xs text-slate-300">Financial analysis</p></div>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 px-4 py-5 sm:px-6" aria-live="polite">
          {loading ? <p className="text-sm text-slate-500">Loading conversation…</p> :
            messages.length === 0 ? <div className="space-y-3">
              <span className="inline-flex rounded-xl bg-teal-100 p-3 text-teal-700"><Sparkles className="h-5 w-5" /></span>
              <h3 className="text-lg font-semibold text-navy-950">What would you like to know?</h3>
              <p className="text-sm text-slate-600">Ask about your recorded finances or choose a question below.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {QUESTIONS.map(question => <button key={question} type="button" dir="auto"
                  onClick={() => setDraft(question)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-start text-sm text-slate-700 hover:border-emerald-400">
                  {question}
                </button>)}
              </div>
            </div> : messages.map((m, index) => <div key={index}
              className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div dir="auto" className={cn("max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                m.role === "user" ? "bg-navy-900 text-white" : "border border-slate-200 bg-white text-slate-800")}>
                <MarkdownText text={m.content} />
                {m.role === "assistant" && !!m.tools?.length && <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold text-slate-500">Financial tool results</p>
                  {m.tools.map((tool, i) => <ToolResult key={i} tool={tool} />)}
                </div>}
                {m.role === "assistant" && <CopyResponse text={m.content} />}
              </div>
            </div>)}
          {pending && <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Checking your finances…
          </p>}
          <div ref={bottom} />
        </div>
        <form onSubmit={event => void submit(event)} className="space-y-2 border-t border-slate-200 p-4">
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <div className="flex items-end gap-2">
            <label className="sr-only" htmlFor="chat-message">Message FinSathi</label>
            <textarea id="chat-message" dir="auto" value={draft} maxLength={4000} rows={2}
              onChange={event => setDraft(event.target.value)} placeholder="Ask about spending, budgets or savings…"
              className="min-w-0 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <Button type="submit" disabled={pending || loading || !draft.trim()} aria-label="Send message">
              {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <p className="text-xs text-slate-500">Figures reflect recorded transactions. Verify important decisions independently.</p>
        </form>
      </section>
    </div>
  </div>;
}
