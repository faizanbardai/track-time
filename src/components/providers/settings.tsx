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
const SHOW_TIMELINE_DIVIDERS_KEY = 'track-time-show-timeline-dividers'
const TIMELINE_DIVIDERS_CHANGE_EVENT = 'track-time:timeline-dividers-change'
const LEGACY_SHOW_TIMELINE_YEARS_KEY = 'track-time-show-timeline-years'
const LEGACY_SHOW_TIMELINE_TODAY_KEY = 'track-time-show-timeline-today'
let inMemoryTimeFormat: TimeFormat | null = null
let inMemoryShowTimelineDividers: boolean | null = null

const getTimeFormat = (): TimeFormat => {
  if (inMemoryTimeFormat) return inMemoryTimeFormat
  const saved = readLocalStorage(TIME_FORMAT_KEY)
  return saved === '12h' || saved === '24h' ? saved : '24h'
}

const getServerTimeFormat = (): TimeFormat => '24h'

const getShowTimelineDividers = () => {
  if (inMemoryShowTimelineDividers !== null) return inMemoryShowTimelineDividers
  const saved = readLocalStorage(SHOW_TIMELINE_DIVIDERS_KEY)
  if (saved === 'true') return true
  if (saved === 'false') return false

  return (
    readLocalStorage(LEGACY_SHOW_TIMELINE_YEARS_KEY) !== 'false' &&
    readLocalStorage(LEGACY_SHOW_TIMELINE_TODAY_KEY) !== 'false'
  )
}

const subscribeToBooleanSetting = (
  key: string,
  changeEvent: string,
  onChange: () => void,
  clearMemory: () => void,
) => {
  const unsubscribeStorage = subscribeToStorageKey(key, () => {
    clearMemory()
    onChange()
  })
  window.addEventListener(changeEvent, onChange)
  return () => {
    unsubscribeStorage()
    window.removeEventListener(changeEvent, onChange)
  }
}

const subscribeToTimelineDividers = (onChange: () => void) =>
  subscribeToBooleanSetting(
    SHOW_TIMELINE_DIVIDERS_KEY,
    TIMELINE_DIVIDERS_CHANGE_EVENT,
    onChange,
    () => {
      inMemoryShowTimelineDividers = null
    },
  )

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
  showTimelineDividers: boolean
  setShowTimelineDividers: (show: boolean) => void
}>({
  timeFormat: '24h',
  setTimeFormat: () => undefined,
  showTimelineDividers: true,
  setShowTimelineDividers: () => undefined,
})

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const timeFormat = useSyncExternalStore(
    subscribeToTimeFormat,
    getTimeFormat,
    getServerTimeFormat,
  )
  const showTimelineDividers = useSyncExternalStore(
    subscribeToTimelineDividers,
    getShowTimelineDividers,
    () => true,
  )

  const updateTimeFormat = (format: TimeFormat) => {
    inMemoryTimeFormat = writeLocalStorage(TIME_FORMAT_KEY, format)
      ? null
      : format
    window.dispatchEvent(new Event(TIME_FORMAT_CHANGE_EVENT))
  }

  const updateBooleanSetting = (
    key: string,
    value: boolean,
    changeEvent: string,
    updateMemory: (next: boolean | null) => void,
  ) => {
    updateMemory(writeLocalStorage(key, String(value)) ? null : value)
    window.dispatchEvent(new Event(changeEvent))
  }

  const updateShowTimelineDividers = (show: boolean) =>
    updateBooleanSetting(
      SHOW_TIMELINE_DIVIDERS_KEY,
      show,
      TIMELINE_DIVIDERS_CHANGE_EVENT,
      (next) => {
        inMemoryShowTimelineDividers = next
      },
    )

  return (
    <SettingsContext.Provider
      value={{
        timeFormat,
        setTimeFormat: updateTimeFormat,
        showTimelineDividers,
        setShowTimelineDividers: updateShowTimelineDividers,
      }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  return useContext(SettingsContext)
}
