import { useRef, useState, useEffect } from "react";
import { Bot, ExternalLink, Loader2, MessageCircle, Send, ShieldCheck, X } from "lucide-react";
import * as api from "@/lib/api";

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  navigation?: { label: string; route: string } | null;
  latency?: number;
};

const INITIAL_SUGGESTIONS = [
  "Show current tank status",
  "Which tanks are falling?",
  "Open the live sensor feed",
  "Are any tanks projected below 30%?",
];

export default function HydroTwinChat() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState(INITIAL_SUGGESTIONS);
  const [messages, setMessages] = useState<ChatMessage[]>([{
    role: "assistant",
    text: "I can answer questions about Masvingo tank levels, forecasts, alarms and sensors, or navigate this monitoring system. I cannot answer unrelated questions.",
  }]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const send = async (value = question) => {
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    setMessages((items) => [...items, { role: "user", text: trimmed }]);
    setQuestion("");
    setLoading(true);
    try {
      const result = await api.askHydroTwin(trimmed);
      setMessages((items) => [...items, { role: "assistant", text: result.answer, navigation: result.navigation, latency: result.latency_ms }]);
      if (result.suggestions?.length) setSuggestions(result.suggestions);
    } catch (error) {
      setMessages((items) => [...items, { role: "assistant", text: error instanceof Error ? error.message : "The monitoring assistant is unavailable." }]);
    } finally {
      setLoading(false);
    }
  };

  return <>
    <button onClick={() => setOpen(true)} className="fixed z-[100] bottom-6 right-6 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#3d4468] to-[#167b6b] text-white px-5 py-3.5 shadow-2xl hover:scale-[1.02] transition-transform">
      <MessageCircle className="w-5 h-5" /><span className="font-bold text-sm">Ask HydroTwin</span>
    </button>
    {open && <div className="fixed z-[110] inset-0 bg-slate-950/30 backdrop-blur-[2px] flex items-end sm:items-center justify-end p-0 sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="w-full sm:w-[430px] h-[86vh] sm:h-[720px] max-h-[calc(100vh-40px)] bg-white sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        <header className="bg-gradient-to-r from-[#303c5a] to-[#176f64] text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center"><Bot className="w-5 h-5 text-emerald-300" /></div><div><b className="block text-sm">HydroTwin Assistant</b><span className="text-[11px] text-white/60">Fenced water monitoring · Qwen2</span></div></div>
          <button onClick={() => setOpen(false)} className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </header>
        <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-100 flex items-center gap-2 text-[11px] text-emerald-800"><ShieldCheck className="w-3.5 h-3.5" />Restricted to database-backed water telemetry and approved system routes.</div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f5f7fa]">
          {messages.map((message, index) => <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-sm leading-5 ${message.role === "user" ? "bg-[#3d4468] text-white rounded-br-md" : "bg-white border border-slate-200 text-slate-700 rounded-bl-md shadow-sm"}`}><p>{message.text}</p>{message.navigation && <a href={message.navigation.route} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold">Open {message.navigation.label}<ExternalLink className="w-3 h-3" /></a>}{message.role === "assistant" && typeof message.latency === "number" && <span className="block mt-2 text-[9px] opacity-50">Answered in {(message.latency / 1000).toFixed(1)}s</span>}</div></div>)}
          {loading && <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md bg-white border border-slate-200 px-4 py-3 flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin text-emerald-600" />Reading telemetry…</div></div>}
          <div ref={bottomRef} />
        </div>
        <div className="px-3 pt-3 flex gap-2 overflow-x-auto border-t border-slate-100">{suggestions.map((item) => <button key={item} onClick={() => send(item)} disabled={loading} className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] text-slate-600 hover:border-emerald-400">{item}</button>)}</div>
        <form onSubmit={(event) => { event.preventDefault(); send(); }} className="p-3 flex items-end gap-2"><textarea value={question} onChange={(event) => setQuestion(event.target.value.slice(0, 400))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} rows={2} placeholder="Ask about tanks, forecasts, alarms, sensors, or navigation…" className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" /><button type="submit" disabled={!question.trim() || loading} className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center disabled:opacity-40"><Send className="w-4 h-4" /></button></form>
      </section>
    </div>}
  </>;
}
