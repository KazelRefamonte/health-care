"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Conversation = {
  id: string;
  title: string | null;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
};

type Message = {
  id: string;
  conversationId: string;
  role: "doctor" | "patient";
  senderLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  audioUrl?: string | null;
  createdAt: string;
  warning?: string;
};

const languageOptions = [
  "English",
  "Spanish",
  "French",
  "Arabic",
  "Hindi",
  "Mandarin",
  "Portuguese",
];

const initialStatus = "Ready";

function highlightMatch(text: string, query: string) {
  if (!query) {
    return text;
  }

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const splitter = new RegExp(`(${escaped})`, "gi");
  const matcher = new RegExp(escaped, "i");
  const parts = text.split(splitter);

  return parts.map((part, index) =>
    matcher.test(part) ? (
      <mark key={`${part}-${index}`} className="rounded bg-amber-200/70 px-1">
        {part}
      </mark>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    )
  );
}

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [status, setStatus] = useState(initialStatus);
  const [role, setRole] = useState<"doctor" | "patient">("doctor");
  const [doctorLang, setDoctorLang] = useState("English");
  const [patientLang, setPatientLang] = useState("Spanish");
  const [input, setInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((item) => item.id === activeId) ?? null,
    [conversations, activeId]
  );

  const loadConversation = useCallback(async (conversationId: string) => {
    setStatus("Loading conversation...");
    const response = await fetch(`/api/conversations/${conversationId}`);
    if (!response.ok) {
      setStatus("Unable to load conversation");
      return;
    }

    const data = (await response.json()) as Conversation & { messages: Message[] };
    setActiveId(data.id);
    setMessages(data.messages);
    setSummary(data.summary ?? null);
    setStatus(initialStatus);
  }, []);

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/conversations");
    const data = (await response.json()) as Conversation[];
    setConversations(data);
    if (!activeId && data.length > 0) {
      void loadConversation(data[0].id);
    }
  }, [activeId, loadConversation]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  async function createConversation() {
    setStatus("Creating conversation...");
    const response = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: `Conversation ${conversations.length + 1}` }),
    });

    const created = (await response.json()) as Conversation;
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setMessages([]);
    setSummary(null);
    setStatus(initialStatus);
  }

  async function sendMessage(options?: { audioUrl?: string | null }) {
    if (!activeId) {
      setStatus("Create a conversation first");
      return;
    }

    if (!input.trim() && !options?.audioUrl) {
      return;
    }

    setStatus("Translating...");
    const senderLang = role === "doctor" ? doctorLang : patientLang;
    const targetLang = role === "doctor" ? patientLang : doctorLang;

    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: activeId,
        role,
        senderLang,
        targetLang,
        text: input,
        audioUrl: options?.audioUrl ?? null,
      }),
    });

    if (!response.ok) {
      setStatus("Translation failed. Check API key.");
      return;
    }

    const newMessage = (await response.json()) as Message;
    setMessages((prev) => [...prev, newMessage]);
    setInput("");
    setStatus(newMessage.warning ?? initialStatus);
  }

  async function handleSearch() {
    if (!activeId || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    const response = await fetch(
      `/api/search?q=${encodeURIComponent(searchQuery)}&conversationId=${activeId}`
    );
    const results = (await response.json()) as Message[];
    setSearchResults(results);
    setIsSearching(false);
  }

  async function generateSummary() {
    if (!activeId) {
      return;
    }

    setStatus("Generating summary...");
    const response = await fetch("/api/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: activeId }),
    });

    if (!response.ok) {
      setStatus("Summary failed. Check API key.");
      return;
    }

    const updated = (await response.json()) as Conversation & { warning?: string };
    setSummary(updated.summary ?? null);
    setStatus(updated.warning ?? initialStatus);
  }

  async function startRecording() {
    if (!activeId) {
      setStatus("Create a conversation first");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Audio capture not supported in this browser");
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      setStatus("MediaRecorder not supported in this browser");
      return;
    }

    setStatus("Requesting microphone...");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      console.error(error);
      const err = error as { name?: string; message?: string };
      const details = [err.name, err.message].filter(Boolean).join(" - ");
      setStatus(details ? `Microphone error: ${details}` : "Microphone permission blocked");
      return;
    }

    const preferredTypes = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
    ];
    const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;
    streamRef.current = stream;
    chunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      setStatus("Recorder error. Try again.");
    };

    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      if (blob.size === 0) {
        setStatus("Recording empty");
        return;
      }

      setIsUploading(true);
      const audioUrl = await uploadAudio(blob);
      setIsUploading(false);

      if (audioUrl) {
        await sendMessage({ audioUrl });
      }

      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    recorder.start();
    setIsRecording(true);
    setStatus("Recording...");
  }

  function stopRecording() {
    if (!recorderRef.current || recorderRef.current.state === "inactive") {
      setStatus("Recorder not started");
      return;
    }

    recorderRef.current.stop();
    setIsRecording(false);
    setStatus("Processing audio...");
  }

  async function uploadAudio(blob: Blob) {
    try {
      const formData = new FormData();
      const file = new File([blob], `recording-${Date.now()}.webm`, {
        type: blob.type || "audio/webm",
      });
      formData.append("file", file);

      const response = await fetch("/api/audio", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        setStatus("Audio upload failed");
        return null;
      }

      const data = (await response.json()) as { url: string };
      return data.url;
    } catch (error) {
      console.error(error);
      setStatus("Audio upload failed");
      return null;
    }
  }

  return (
    <div className="min-h-screen bg-bridge-radial text-slate-900">
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-8 lg:flex-row">
        <aside className="w-full shrink-0 space-y-6 rounded-3xl border border-white/40 bg-white/70 p-6 shadow-xl backdrop-blur lg:w-[320px]">
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Translation Bridge</p>
            <h1 className="text-2xl font-semibold text-slate-900">Doctor-Patient Console</h1>
            <p className="text-sm text-slate-600">
              Real-time translation, audio capture, and clinical summaries.
            </p>
          </div>

          <button
            className="w-full rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            onClick={createConversation}
          >
            New Conversation
          </button>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
              Conversations
            </p>
            <div className="space-y-2">
              {conversations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                  No conversations yet.
                </div>
              ) : (
                conversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-sm transition ${
                      conversation.id === activeId
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                    onClick={() => loadConversation(conversation.id)}
                  >
                    <div className="font-semibold">
                      {conversation.title ?? "Untitled"}
                    </div>
                    <div className={`text-xs ${conversation.id === activeId ? "text-white/70" : "text-slate-400"}`}>
                      Updated {new Date(conversation.updatedAt).toLocaleString()}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
              Search
            </p>
            <div className="space-y-2">
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search messages"
                className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
              <button
                onClick={handleSearch}
                className="w-full rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
              >
                {isSearching ? "Searching..." : "Search"}
              </button>
              {searchResults.length > 0 && (
                <div className="space-y-2">
                  {searchResults.map((result) => (
                    <div
                      key={result.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-600"
                    >
                      <div className="font-semibold text-slate-800">
                        {result.role.toUpperCase()} ({result.senderLang} {"->"} {result.targetLang})
                      </div>
                      <div className="mt-1">
                        {highlightMatch(result.originalText, searchQuery)}
                      </div>
                      <div className="mt-1 text-slate-500">
                        {highlightMatch(result.translatedText, searchQuery)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>

        <main className="flex flex-1 flex-col gap-6">
          <section className="rounded-3xl border border-white/40 bg-white/70 p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Active Session</p>
                <h2 className="text-2xl font-semibold text-slate-900">
                  {activeConversation?.title ?? "No conversation selected"}
                </h2>
                <p className="text-sm text-slate-600">Status: {status}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs">
                  <label className="block text-[10px] uppercase tracking-[0.2em] text-slate-500">
                    Doctor language
                  </label>
                  <select
                    value={doctorLang}
                    onChange={(event) => setDoctorLang(event.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                  >
                    {languageOptions.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs">
                  <label className="block text-[10px] uppercase tracking-[0.2em] text-slate-500">
                    Patient language
                  </label>
                  <select
                    value={patientLang}
                    onChange={(event) => setPatientLang(event.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                  >
                    {languageOptions.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section className="flex-1 rounded-3xl border border-white/40 bg-white/70 p-6 shadow-xl backdrop-blur">
            <div className="flex items-center justify-between pb-4">
              <h3 className="text-lg font-semibold text-slate-900">Conversation Thread</h3>
              <div className="flex rounded-full border border-slate-200 bg-white p-1 text-xs font-semibold text-slate-600">
                <button
                  onClick={() => setRole("doctor")}
                  className={`rounded-full px-3 py-1 transition ${
                    role === "doctor" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Doctor
                </button>
                <button
                  onClick={() => setRole("patient")}
                  className={`rounded-full px-3 py-1 transition ${
                    role === "patient" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Patient
                </button>
              </div>
            </div>

            <div className="flex max-h-[380px] flex-col gap-4 overflow-y-auto pr-2">
              {messages.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                  Start by sending a message or recording audio.
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex flex-col gap-2 rounded-3xl border px-4 py-3 text-sm ${
                      message.role === "doctor"
                        ? "border-slate-200 bg-slate-900 text-white"
                        : "border-emerald-200 bg-emerald-50 text-emerald-900"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em]">
                      <span>{message.role}</span>
                      <span>
                        {new Date(message.createdAt).toLocaleTimeString()} {" "}
                        ({message.senderLang} {"->"} {message.targetLang})
                      </span>
                    </div>
                    <p>{message.originalText}</p>
                    {message.translatedText && (
                      <p
                        className={`text-xs ${
                          message.role === "doctor" ? "text-white/70" : "text-emerald-800"
                        }`}
                      >
                        {message.translatedText}
                      </p>
                    )}
                    {message.audioUrl && (
                      <audio controls src={message.audioUrl} className="w-full" />
                    )}
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-[1fr_auto]">
              <div className="rounded-3xl border border-slate-200 bg-white p-3">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Type the message to translate and send..."
                  className="h-24 w-full resize-none bg-transparent text-sm text-slate-900 outline-none"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => void sendMessage()}
                    className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white"
                  >
                    Send
                  </button>
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] ${
                      isRecording
                        ? "bg-rose-500 text-white"
                        : "border border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {isRecording ? "Stop" : "Record"}
                  </button>
                  {isUploading && (
                    <span className="text-xs text-slate-500">Uploading audio...</span>
                  )}
                </div>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
                <p className="text-[10px] uppercase tracking-[0.3em] text-slate-400">Quick Tips</p>
                <ul className="mt-2 space-y-2">
                  <li>Switch roles to send as doctor or patient.</li>
                  <li>Record short audio clips and they appear inline.</li>
                  <li>Run a summary to capture key medical points.</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <div className="rounded-3xl border border-white/40 bg-white/70 p-6 shadow-xl backdrop-blur">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">AI Summary</h3>
                <button
                  onClick={generateSummary}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-700"
                >
                  Generate
                </button>
              </div>
              <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-white p-4 text-sm text-slate-600">
                {summary ? summary : "No summary yet. Generate one anytime."}
              </div>
            </div>
            <div className="rounded-3xl border border-white/40 bg-white/70 p-6 shadow-xl backdrop-blur">
              <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Session Pulse</p>
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Total messages</div>
                  <div className="text-2xl font-semibold text-slate-900">{messages.length}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Audio clips</div>
                  <div className="text-2xl font-semibold text-slate-900">
                    {messages.filter((message) => message.audioUrl).length}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
