import { Bot, Mic, MicOff, Send, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { emitAssistantMessage, useData } from '../context/DataContext'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import {
  answerQuery,
  capabilityHelp,
  quickPromptsEn,
  quickPromptsPosEn,
  quickPromptsPosUr,
  quickPromptsUr,
} from '../lib/queryEngine'
import { InlineChart } from './InlineChart'
import { MarkdownContent } from './MarkdownContent'

export function ChatView() {
  const { messages, addUserMessage, language, setLanguage, data } = useData()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const dataRef = useRef(data)
  const languageRef = useRef(language)
  const askRef = useRef<(text: string, fromVoice?: boolean) => void>(() => {})

  const speech = useSpeechRecognition(language)

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    languageRef.current = language
  }, [language])

  // Scroll only the chat panel — never the page (scrollIntoView was jumping the layout)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    })
  }, [messages, busy, speech.interim])

  const prompts =
    data.posTransactions.length > 0
      ? language === 'UR'
        ? quickPromptsPosUr
        : quickPromptsPosEn
      : language === 'UR'
        ? quickPromptsUr
        : quickPromptsEn

  const ask = (text: string, fromVoice = false) => {
    const q = text.trim()
    if (!q || busy) return
    if (speech.listening) speech.stop()
    addUserMessage(fromVoice ? `🎤 ${q}` : q)
    setInput('')
    setBusy(true)
    window.setTimeout(() => {
      const result = answerQuery(q, dataRef.current, languageRef.current)
      emitAssistantMessage({
        role: 'assistant',
        content: result.content,
        language: result.language,
        chart: result.chart,
      })
      setBusy(false)
    }, 350)
  }

  askRef.current = ask

  const toggleVoice = () => {
    if (!speech.supported) {
      speech.setError(
        language === 'UR'
          ? 'Voice Chrome / Edge mein best kaam karti hai. Mic allow karein.'
          : 'Voice works best in Chrome or Edge. Allow microphone access.',
      )
      return
    }
    speech.toggle((finalText) => {
      // Final transcript → auto-send the query
      askRef.current(finalText, true)
    })
  }

  const empty = messages.length === 0

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 chat-canvas-bg" aria-hidden>
        <div className="absolute -left-24 top-10 h-[28rem] w-[28rem] rounded-full bg-indigo-600/25 blur-[110px]" />
        <div className="absolute right-0 top-1/4 h-[24rem] w-[24rem] rounded-full bg-violet-600/20 blur-[100px]" />
        <div className="absolute bottom-16 left-1/3 h-[20rem] w-[20rem] rounded-full bg-cyan-500/10 blur-[90px]" />
        <div className="chat-canvas-veil absolute inset-0" />
        <div className="chat-canvas-grid absolute inset-0 opacity-[0.22]" />
      </div>

      <div ref={scrollRef} className="relative z-[1] flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        {empty ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-16 text-center animate-fade-in">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/25 to-violet-500/25 text-bp-indigo shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-400/25">
              <Bot className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-bp-heading">
              How can I help you today?
            </h2>
            <p className="mt-3 max-w-lg text-[15px] font-medium leading-relaxed text-bp-muted">
              Ask free-form in English or Roman Urdu — e.g. “Ali ka number kia hai?” or “Dalda ki unit
              price kia hai?” — typed or by voice.
            </p>
            <button
              type="button"
              onClick={toggleVoice}
              disabled={busy}
              className={`mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                speech.listening
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                  : 'border-bp-border bg-bp-panel text-bp-heading hover:border-indigo-500/40'
              }`}
            >
              {speech.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-bp-indigo" />}
              {speech.listening
                ? 'Listening… tap to stop'
                : language === 'UR'
                  ? 'Voice se poochhein'
                  : 'Ask with voice'}
            </button>
            <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
              {prompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => ask(p)}
                  className="rounded-2xl border border-bp-border bg-bp-panel px-4 py-3.5 text-left text-sm font-semibold text-bp-heading shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-500/40 hover:shadow-md"
                >
                  <Sparkles className="mb-1.5 h-3.5 w-3.5 text-bp-indigo" />
                  {p}
                </button>
              ))}
            </div>
            <div className="mt-8 w-full rounded-2xl border border-bp-border bg-bp-panel/90 px-4 py-4 text-left shadow-sm">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-bp-indigo">
                What I can answer
              </p>
              <div className="prose-sm max-w-none text-sm text-bp-text [&_strong]:text-bp-heading">
                <MarkdownContent content={capabilityHelp(language === 'UR')} />
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`animate-fade-in ${
                  m.role === 'user' ? 'flex justify-end' : 'flex justify-start'
                }`}
              >
                {m.role === 'system' ? (
                  <div className="w-full rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-4 py-3 text-sm font-medium text-bp-heading shadow-lg shadow-indigo-950/10 backdrop-blur-md">
                    <MarkdownContent content={m.content} />
                  </div>
                ) : m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 text-sm text-white text-on-accent shadow-lg shadow-indigo-500/20">
                    {m.content}
                  </div>
                ) : (
                  <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-bp-border bg-bp-panel px-4 py-3 text-bp-text shadow-xl shadow-black/10 backdrop-blur-md">
                    <MarkdownContent content={m.content} />
                    {m.chart && <InlineChart chart={m.chart} />}
                  </div>
                )}
              </div>
            ))}
            {speech.listening && speech.interim && (
              <div className="rounded-xl border border-dashed border-indigo-500/30 bg-indigo-500/5 px-4 py-2 text-sm italic text-bp-muted">
                Listening: “{speech.interim}”
              </div>
            )}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-bp-muted">
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400 [animation-delay:300ms]" />
                </span>
                Analyzing datasets…
              </div>
            )}
          </div>
        )}
      </div>

      <div className="relative z-[1] shrink-0 border-t border-bp-border bg-bp-panel/80 px-4 py-4 backdrop-blur-xl sm:px-8">
        {(speech.error || speech.listening) && (
          <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs font-medium">
            {speech.listening ? (
              <p className="inline-flex items-center gap-2 text-rose-500">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                {language === 'UR'
                  ? `Sun raha hoon (${language}) — bolna band karein to query bhej di jayegi`
                  : `Listening (${language}) — stop speaking to send your query`}
              </p>
            ) : (
              <p className="text-rose-500">{speech.error}</p>
            )}
            {speech.error && (
              <button
                type="button"
                className="text-bp-muted underline"
                onClick={() => speech.setError(null)}
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'EN' ? 'UR' : 'EN')}
            className="mb-0.5 shrink-0 rounded-full border border-bp-border bg-bp-deep px-3 py-2 text-xs font-bold tracking-wide text-bp-indigo hover:border-indigo-500/50"
            title="Voice + answers language: English / Urdu"
          >
            {language} / {language === 'EN' ? 'UR' : 'EN'}
          </button>

          <div className="flex flex-1 items-end gap-2 rounded-2xl border border-bp-border bg-bp-deep px-3 py-2 shadow-inner focus-within:border-indigo-500/60">
            <textarea
              value={speech.listening && speech.interim ? speech.interim : input}
              onChange={(e) => {
                if (!speech.listening) setInput(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  e.stopPropagation()
                  ask(input)
                }
              }}
              rows={1}
              readOnly={speech.listening}
              placeholder={
                language === 'UR'
                  ? 'Likhein ya mic dabayein… (Urdu / English)'
                  : 'Type or tap mic… (English / Urdu)'
              }
              className="max-h-28 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-sm font-medium text-bp-heading outline-none placeholder:text-bp-muted"
            />

            <button
              type="button"
              onClick={toggleVoice}
              disabled={busy}
              title={
                speech.listening
                  ? 'Stop listening'
                  : language === 'UR'
                    ? 'Voice command (Urdu)'
                    : 'Voice command (English)'
              }
              className={`mb-0.5 flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                speech.listening
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-500 animate-pulse'
                  : 'border-bp-border bg-bp-panel text-bp-indigo hover:border-indigo-500/40'
              }`}
            >
              {speech.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => ask(input)}
              disabled={!input.trim() || busy || speech.listening}
              className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-on-accent shadow-md shadow-indigo-500/25 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
