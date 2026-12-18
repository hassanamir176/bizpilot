import { useCallback, useEffect, useRef, useState } from 'react'
import type { Language } from '../types'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
  length: number
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultLike
  }
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function speechLangFor(language: Language) {
  return language === 'UR' ? 'ur-PK' : 'en-US'
}

export function useSpeechRecognition(language: Language) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const onFinalRef = useRef<((text: string) => void) | null>(null)
  const intentionalStop = useRef(false)

  useEffect(() => {
    setSupported(!!getSpeechRecognitionCtor())
  }, [])

  const stop = useCallback(() => {
    intentionalStop.current = true
    try {
      recognitionRef.current?.stop()
    } catch {
      /* ignore */
    }
    setListening(false)
    setInterim('')
  }, [])

  const start = useCallback(
    (onFinal?: (text: string) => void) => {
      const Ctor = getSpeechRecognitionCtor()
      if (!Ctor) {
        setError(
          language === 'UR'
            ? 'Is browser mein voice command support nahi hai. Chrome try karein.'
            : 'Voice commands are not supported in this browser. Try Chrome.',
        )
        return
      }

      // Stop any existing session first
      try {
        recognitionRef.current?.abort()
      } catch {
        /* ignore */
      }

      onFinalRef.current = onFinal ?? null
      intentionalStop.current = false
      setError(null)
      setInterim('')

      const recognition = new Ctor()
      recognition.lang = speechLangFor(language)
      recognition.continuous = false
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        setListening(true)
      }

      recognition.onresult = (event) => {
        let finalChunk = ''
        let interimChunk = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const text = result[0]?.transcript ?? ''
          if (result.isFinal) finalChunk += text
          else interimChunk += text
        }
        if (interimChunk) setInterim(interimChunk.trim())
        if (finalChunk.trim()) {
          setInterim('')
          onFinalRef.current?.(finalChunk.trim())
        }
      }

      recognition.onerror = (event) => {
        const code = event.error
        if (code === 'aborted' || code === 'no-speech') {
          setListening(false)
          return
        }
        const messages: Record<string, { EN: string; UR: string }> = {
          'not-allowed': {
            EN: 'Microphone permission denied. Allow mic access to use voice commands.',
            UR: 'Microphone permission deny ho gayi. Voice ke liye mic allow karein.',
          },
          network: {
            EN: 'Speech service network error. Check your connection and try again.',
            UR: 'Speech service network error. Connection check karke dobara try karein.',
          },
          'audio-capture': {
            EN: 'No microphone found. Connect a mic and try again.',
            UR: 'Microphone nahi mila. Mic connect karke try karein.',
          },
        }
        const msg = messages[code]
        setError(
          msg
            ? language === 'UR'
              ? msg.UR
              : msg.EN
            : language === 'UR'
              ? `Voice error: ${code}`
              : `Voice error: ${code}`,
        )
        setListening(false)
      }

      recognition.onend = () => {
        setListening(false)
        setInterim('')
        recognitionRef.current = null
      }

      recognitionRef.current = recognition
      try {
        recognition.start()
      } catch {
        setError(
          language === 'UR'
            ? 'Voice session start nahi ho saki. Dobara try karein.'
            : 'Could not start voice session. Try again.',
        )
        setListening(false)
      }
    },
    [language],
  )

  const toggle = useCallback(
    (onFinal?: (text: string) => void) => {
      if (listening) stop()
      else start(onFinal)
    },
    [listening, start, stop],
  )

  useEffect(() => {
    return () => {
      intentionalStop.current = true
      try {
        recognitionRef.current?.abort()
      } catch {
        /* ignore */
      }
    }
  }, [])

  useEffect(() => {
    if (!listening || !recognitionRef.current) return
    recognitionRef.current.lang = speechLangFor(language)
  }, [language, listening])

  return {
    supported,
    listening,
    interim,
    error,
    setError,
    start,
    stop,
    toggle,
  }
}
