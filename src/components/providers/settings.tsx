'use client'

import { createContext, useContext, useSyncExternalStore } from 'react'
import {
  readLocalStorage,
  subscribeToStorageKey,
  writeLocalStorage,
} from '@/lib/browserStorage'

export type TimeFormat = '12h' | '24h'

const TIME_FORMAT_KEY = 'track-time-time-format'
const TIME_FORMAT_CHANGE_EVENT = 'track-time:time-format-change'
let inMemoryTimeFormat: TimeFormat | null = null

const getTimeFormat = (): TimeFormat => {
  if (inMemoryTimeFormat) return inMemoryTimeFormat
  const saved = readLocalStorage(TIME_FORMAT_KEY)
  return saved === '12h' || saved === '24h' ? saved : '24h'
}

const getServerTimeFormat = (): TimeFormat => '24h'

const subscribeToTimeFormat = (onChange: () => void) => {
  const unsubscribeStorage = subscribeToStorageKey(TIME_FORMAT_KEY, () => {
    inMemoryTimeFormat = null
    onChange()
  })
  window.addEventListener(TIME_FORMAT_CHANGE_EVENT, onChange)
  return () => {
    unsubscribeStorage()
    window.removeEventListener(TIME_FORMAT_CHANGE_EVENT, onChange)
  }
}

const SettingsContext = createContext<{
  timeFormat: TimeFormat
  setTimeFormat: (format: TimeFormat) => void
}>({ timeFormat: '24h', setTimeFormat: () => undefined })

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const timeFormat = useSyncExternalStore(
    subscribeToTimeFormat,
    getTimeFormat,
    getServerTimeFormat,
  )

  const updateTimeFormat = (format: TimeFormat) => {
    inMemoryTimeFormat = writeLocalStorage(TIME_FORMAT_KEY, format)
      ? null
      : format
    window.dispatchEvent(new Event(TIME_FORMAT_CHANGE_EVENT))
  }

  return (
    <SettingsContext.Provider
      value={{ timeFormat, setTimeFormat: updateTimeFormat }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  return useContext(SettingsContext)
}
