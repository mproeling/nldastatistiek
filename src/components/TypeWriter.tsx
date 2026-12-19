import { useState, useEffect, useRef } from 'react'

interface TypeWriterProps {
  text: string
  speed?: number
  onDone?: () => void
}

export default function TypeWriter({ text, speed = 18, onDone }: TypeWriterProps): JSX.Element {
  const [displayed, setDisplayed] = useState('')
  const [done, setDone] = useState(false)
  const indexRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setDisplayed('')
    setDone(false)
    indexRef.current = 0

    timerRef.current = setInterval(() => {
      if (indexRef.current < text.length) {
        setDisplayed(text.slice(0, indexRef.current + 1))
        indexRef.current += 1
      } else {
        if (timerRef.current) clearInterval(timerRef.current)
        setDone(true)
        onDone?.()
      }
    }, speed)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [text, speed, onDone])

  return (
    <span className="whitespace-pre-wrap">
      {displayed}
      {!done && <span className="animate-pulse ml-0.5 text-yellow-500">|</span>}
    </span>
  )
}
