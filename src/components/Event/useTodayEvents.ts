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

  useEffect(() => {
    if (!dbReady || dbError) return
    let cancelled = false
    const refresh = () => {
      listEventsByTag(ALL_TAG_ID)
        .then((events) => {
          if (!cancelled) {
            setAllEvents(events)
            setLoaded(true)
          }
        })
        .catch(() => {
          if (!cancelled) setLoaded(true)
        })
    }

    refresh()
    window.addEventListener(DATA_CHANGED_EVENT, refresh)
    const timer = window.setInterval(() => setNow(dayjs()), 30_000)
    return () => {
      cancelled = true
      window.removeEventListener(DATA_CHANGED_EVENT, refresh)
      window.clearInterval(timer)
    }
  }, [dbError, dbReady])

  const events = useMemo(
    () => filterTodayEvents(allEvents, now),
    [allEvents, now],
  )
  return { events, now, loaded, available: loaded && events.length > 0 }
}
