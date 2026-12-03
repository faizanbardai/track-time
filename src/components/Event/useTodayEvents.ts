'use client'

import { useEffect, useMemo, useState } from 'react'
import dayjs from 'dayjs'
import { useIndexedDB } from '@/components/providers/indexedDB'
import {
  ALL_TAG_ID,
  DATA_CHANGED_EVENT,
  listEventsByTag,
} from '@/helpers/indexedDB'
import { filterTodayEvents } from '@/helpers/eventViews'
import type { EventWithTags } from '@/types/event'

const EMPTY_EVENTS: EventWithTags[] = []

export const useTodayEvents = () => {
  const { dbReady, dbError } = useIndexedDB()
  const [allEvents, setAllEvents] = useState<EventWithTags[]>(EMPTY_EVENTS)
  const [now, setNow] = useState(() => dayjs())
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!dbReady || dbError) return
    let cancelled = false
    const refresh = () => {
      setNow(dayjs())
      listEventsByTag(ALL_TAG_ID)
        .then((events) => {
          if (!cancelled) {
            setAllEvents(events)
            setLoaded(true)
            setError(null)
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setLoaded(true)
            setError(
              err instanceof Error ? err.message : 'Unknown storage error',
            )
          }
        })
    }
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    refresh()
    window.addEventListener(DATA_CHANGED_EVENT, refresh)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      cancelled = true
      window.removeEventListener(DATA_CHANGED_EVENT, refresh)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [dbError, dbReady])

  const events = useMemo(
    () => filterTodayEvents(allEvents, now),
    [allEvents, now],
  )
  return { events, now, loaded, error, available: loaded && events.length > 0 }
}
