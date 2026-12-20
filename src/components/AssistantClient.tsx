"use client";

import { useEffect, useState } from "react";
import {
  MessageCircle,
  Send,
  Trash2,
  Download,
  Paperclip,
  ShieldCheck,
  LifeBuoy,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  BookOpen,
} from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface Moderator {
  id: string;
  displayName: string;
  role: string;
  specialties: string[];
}

const STORAGE_KEY = "opseuranta_local_chat_v1";

export function AssistantClient() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [contextSummary, setContextSummary] = useState("");
  const [contextFileName, setContextFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingStudyContext, setLoadingStudyContext] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Discreet support drawer & opt-in moderator handoff
  const [showSupport, setShowSupport] = useState(false);
  const [showHandoff, setShowHandoff] = useState(false);
  const [moderators, setModerators] = useState<Moderator[]>([]);
  const [topicTitle, setTopicTitle] = useState("");
  const [topicCategory, setTopicCategory] = useState("HOPS");
  const [topicSummary, setTopicSummary] = useState("");
  const [selectedModId, setSelectedModId] = useState("");
  const [handoffMsg, setHandoffMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setMessages(parsed);
      }
    } catch {
      // Ignore storage errors
    }
    fetch("/api/moderation/topics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.moderators)) setModerators(d.moderators);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage errors
    }
  }, [messages]);

  const userTurns = messages.filter((m) => m.role === "user").length;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: input.trim() },
    ];
    setMessages(nextMessages);
    setInput("");
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          contextSummary: contextSummary || undefined,
          mode: "chat",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Vastauksen haku epäonnistui.");
        return;
      }
      setMessages([
        ...nextMessages,
        { role: "assistant", content: data.reply || "..." },
      ]);
    } catch {
      setError("Yhteysvirhe tekoälyapuriin.");
    } finally {
      setBusy(false);
    }
  }

  function handleClearMemory() {
    setMessages([]);
    setContextSummary("");
    setContextFileName(null);
    setShowHandoff(false);
    setHandoffMsg(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setContextSummary(text.slice(0, 12000));
    setContextFileName(file.name);
  }

  async function handleAttachStudySummary() {
    setLoadingStudyContext(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/study-context", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Opintoyhteenvedon haku epäonnistui.");
        return;
      }
      setContextSummary(data.summary);
      setContextFileName(
        `Oma opintoyhteenveto (${data.courseCount} kurssia, ${data.completedCredits} op · ei wellbeing)`
      );
    } catch {
      setError("Yhteysvirhe opintoyhteenvedon haussa.");
    } finally {
      setLoadingStudyContext(false);
    }
  }

  async function handlePrepareTopic() {
    setShowHandoff(true);
    setHandoffMsg(null);
    if (messages.length === 0) return;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          mode: "summarize_topic",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const cleaned = String(data.reply ?? "")
          .replace(/```json|```/g, "")
          .trim();
        const parsed = JSON.parse(cleaned);
        if (parsed.title) setTopicTitle(parsed.title);
        if (parsed.category) setTopicCategory(parsed.category);
        if (parsed.summary) setTopicSummary(parsed.summary);
      }
    } catch {
      // User can always fill/edit manually
    }
  }

  async function handleSubmitTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!topicTitle.trim()) return;
    setHandoffMsg(null);
    const res = await fetch("/api/moderation/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: topicTitle.trim(),
        category: topicCategory,
        summary: topicSummary.trim() || null,
        moderatorId: selectedModId || null,
      }),
    });
    if (res.ok) {
      setHandoffMsg(
        "Otsikkotason aihe välitetty. Alkuperäinen keskustelu pysyi vain selaimessasi."
      );
      setTopicTitle("");
      setTopicSummary("");
    } else {
      setHandoffMsg("Lähetys epäonnistui.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <MessageCircle className="h-6 w-6 text-indigo-600" />
            Opintoapuri (selaimen oma muisti)
          </h1>
          <p className="text-sm text-slate-500">
            Keskustelu ja liitetty data säilyvät vain tämän selainistunnon muistissa — ei koskaan tietokannassa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAttachStudySummary}
            disabled={loadingStudyContext}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {loadingStudyContext
              ? "Haetaan..."
              : "Liitä oma opintoyhteenveto (ei wellbeing)"}
          </button>
          <a
            href="/api/templates/excel"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Lataa Excel-template (.xlsx)
          </a>
          <button
            type="button"
            onClick={() => setShowSupport((v) => !v)}
            aria-expanded={showSupport}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LifeBuoy className="h-3.5 w-3.5 text-sky-600" />
            Tukitahot
          </button>
          <button
            type="button"
            onClick={handleClearMemory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Tyhjennä muisti
          </button>
        </div>
      </div>

      {/* Discreet Support Info */}
      {showSupport && (
        <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-sky-950 space-y-1">
          <div className="font-semibold">Tukitahot (aina saatavilla)</div>
          <p>
            • <strong>Hätänumero:</strong> 112 (välitön vaara) ·{" "}
            <strong>MIELI ry Kriisipuhelin:</strong> 09 2525 0111 (24/7) ·{" "}
            <strong>YTHS &amp; Haaga-Helian opintopsykologi</strong> (opiskeluterveydenhuolto).
          </p>
        </section>
      )}

      {/* Privacy Banner */}
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
        <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
        <span>
          Ensisijaisesti kuunteleva tila. Mitään ei välitetä eteenpäin ilman omaa erillistä hyväksyntääsi.
        </span>
      </div>

      {/* Chat Box */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col">
        <div className="p-4 space-y-3 min-h-[280px] max-h-[460px] overflow-y-auto overscroll-contain">
          {messages.length === 0 ? (
            <div className="text-sm text-slate-400 py-10 text-center">
              Voit kirjoittaa vapaasti opiskelusta, aikatauluista tai jaksamisesta — tai liittää
              täytetyn CSV/TXT-pohjan vain tähän selainistuntoon.
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSend} className="border-t border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-slate-800">
              <Paperclip className="h-3.5 w-3.5" />
              <span>
                {contextFileName
                  ? `Liitetty selaimessa: ${contextFileName}`
                  : "Liitä paikallinen CSV/TXT-konteksti (vain selain)"}
              </span>
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                onChange={handleAttachFile}
                className="hidden"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Kirjoita viesti..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {busy ? "..." : "Lähetä"}
            </button>
          </div>
        </form>
      </section>

      {/* Gentle, opt-in moderator handoff (only suggested after >= 3 user turns) */}
      {userTurns >= 3 && !showHandoff && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <span>
            Jos haluat jatkaa tästä ihmisen kanssa, voit halutessasi välittää{" "}
            <strong>pelkän otsikon</strong> varmistetulle moderoijalle.
          </span>
          <button
            type="button"
            onClick={handlePrepareTopic}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Välitä otsikko (valinnainen)
          </button>
        </div>
      )}

      {showHandoff && (
        <form
          onSubmit={handleSubmitTopic}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Otsikkotason välitys varmistetulle moderoijalle
            </h2>
            <button
              type="button"
              onClick={() => setShowHandoff(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Peruuta
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Vain alla olevat muokattavat kentät tallennetaan — alkuperäinen keskustelu jää selaimen muistiin.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-700">
              Otsikko *
              <input
                type="text"
                required
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs text-slate-700">
              Kategoria
              <select
                value={topicCategory}
                onChange={(e) => setTopicCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="HOPS">HOPS</option>
                <option value="Opinnäytetyö">Opinnäytetyö</option>
                <option value="Ristiinopiskelu">Ristiinopiskelu</option>
                <option value="Aikataulu">Aikataulu</option>
                <option value="Tuki / Jaksaminen">Tuki / Jaksaminen</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-slate-700">
            Lyhyt tiivistelmä (valinnainen)
            <textarea
              rows={2}
              value={topicSummary}
              onChange={(e) => setTopicSummary(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          {moderators.length > 0 && (
            <label className="block text-xs text-slate-700">
              Varmistettu moderoija (valinnainen)
              <select
                value={selectedModId}
                onChange={(e) => setSelectedModId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="">– Avoin kaikille moderoijille –</option>
                {moderators.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.role})
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex items-center justify-between">
            <button
              type="submit"
              className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Hyväksy ja välitä otsikko
            </button>
            {handoffMsg && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> {handoffMsg}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
