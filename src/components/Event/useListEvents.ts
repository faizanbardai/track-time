import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  ALL_TAG_ID,
  ANNIVERSARY_TAG_ID,
  DATA_CHANGED_EVENT,
  listEventsByTag,
  listUpcomingEvents,
  listTags,
  UPCOMING_TAG_ID,
  TODAY_TAG_ID,
} from '../../helpers/indexedDB'
import { EventWithTags, Tag } from '../../types/event'
import { useIndexedDB } from '@/components/providers/indexedDB'
import { useActiveTag } from '@/components/Event/useActiveTag'
import { useEventListViewClock } from '@/components/Event/useEventListViewClock'
import { getEventsForView, type EventSortMode } from '@/helpers/eventViews'
import { useLoadingActions } from '@/components/providers/loading'
import { useTodayEvents } from './useTodayEvents'
import {
  readLocalStorage,
  subscribeToStorageKey,
  writeLocalStorage,
} from '@/lib/browserStorage'

const FALLBACK_ALL_TAG: Tag = {
  id: ALL_TAG_ID,
  name: 'All',
  system: true,
  createdAt: '',
  updatedAt: '',
}

const UPCOMING_TAG: Tag = {
  id: UPCOMING_TAG_ID,
  name: 'Upcoming',
  system: true,
  createdAt: '',
  updatedAt: '',
}

const ANNIVERSARY_TAG: Tag = {
  id: ANNIVERSARY_TAG_ID,
  name: 'Anniversary',
  system: true,
  createdAt: '',
  updatedAt: '',
}

const TODAY_TAG: Tag = {
  id: TODAY_TAG_ID,
  name: 'Today',
  system: true,
  createdAt: '',
  updatedAt: '',
}

const EMPTY_EVENTS: EventWithTags[] = []

const SORT_MODE_KEY = 'track-time:event-sort-mode'
const LEGACY_ALL_SORT_MODE_KEY = `${SORT_MODE_KEY}:${ALL_TAG_ID}`
const SORT_MODE_CHANGE_EVENT = 'track-time:event-sort-mode-change'
let inMemorySortMode: EventSortMode | null = null

const readSortMode = (): EventSortMode => {
  if (inMemorySortMode) return inMemorySortMode
  const saved =
    readLocalStorage(SORT_MODE_KEY) ??
    readLocalStorage(LEGACY_ALL_SORT_MODE_KEY)
  return saved === 'desc' ? 'desc' : 'asc'
}

const getServerSortMode = (): EventSortMode => 'asc'

const subscribeToSortMode = (onChange: () => void) => {
  const unsubscribeStorage = subscribeToStorageKey(SORT_MODE_KEY, () => {
    inMemorySortMode = null
    onChange()
  })
  window.addEventListener(SORT_MODE_CHANGE_EVENT, onChange)
  return () => {
    unsubscribeStorage()
    window.removeEventListener(SORT_MODE_CHANGE_EVENT, onChange)
  }
}

const toggleSortMode = () => {
  const next = readSortMode() === 'asc' ? 'desc' : 'asc'
  inMemorySortMode = writeLocalStorage(SORT_MODE_KEY, next) ? null : next
  window.dispatchEvent(new Event(SORT_MODE_CHANGE_EVENT))
}

const listEventsForTag = (tagId: string) => {
  if (tagId === UPCOMING_TAG_ID) return listUpcomingEvents()
  return listEventsByTag(tagId === ANNIVERSARY_TAG_ID ? ALL_TAG_ID : tagId)
}

export const useListEvents = () => {
  const { dbReady, dbError } = useIndexedDB()
  const {
    events: todayEvents,
    loaded: todayLoaded,
    available: todayAvailable,
    error: todayError,
  } = useTodayEvents()
  const { startLoading, stopLoading } = useLoadingActions()

  const [eventsByTag, setEventsByTag] = useState<
    Record<string, EventWithTags[]>
  >({})
  const eventsByTagRef = useRef<Record<string, EventWithTags[]>>({})
  const [tags, setTags] = useState<Tag[]>([])
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tagLoadError, setTagLoadError] = useState<string | null>(null)
  const viewTags = useMemo(() => {
    const allTag = tags[0] ?? (tagLoadError !== null ? FALLBACK_ALL_TAG : null)
    if (!allTag) return tags

    return [
      allTag,
      UPCOMING_TAG,
      ANNIVERSARY_TAG,
      ...(!todayLoaded || todayAvailable ? [TODAY_TAG] : []),
      ...tags.slice(1),
    ]
  }, [tags, tagLoadError, todayAvailable, todayLoaded])
  const {
    activeTagId,
    selectionReady,
    selectTag: persistActiveTag,
  } = useActiveTag(viewTags, tags.length > 0)
  const loadedEvents = eventsByTag[activeTagId] ?? EMPTY_EVENTS
  const activeTagLoaded = activeTagId in eventsByTag
  const hasLoadedAnyTag = Object.keys(eventsByTag).length > 0
  const sortMode = useSyncExternalStore(
    subscribeToSortMode,
    readSortMode,
    getServerSortMode,
  )
  const upcoming = activeTagId === UPCOMING_TAG_ID
  const anniversary = activeTagId === ANNIVERSARY_TAG_ID
  const today = activeTagId === TODAY_TAG_ID
  const viewNow = useEventListViewClock(loadedEvents, {
    upcoming,
    anniversary,
    trackDay: !anniversary && !today,
  })
  const events = useMemo(
    () =>
      getEventsForView(
        loadedEvents,
        { upcoming, anniversary, sortMode },
        viewNow,
      ),
    [anniversary, loadedEvents, sortMode, upcoming, viewNow],
  )

  useEffect(() => {
    if (dbError) return
    if (!dbReady) return

    startLoading()
    listTags()
      .then((loadedTags) => {
        setTags(loadedTags)
        setTagLoadError(null)
      })
      .catch((error: unknown) => {
        const detail =
          error instanceof Error ? error.message : 'Unknown storage error'
        setTagLoadError(`Unable to load tags: ${detail}`)
      })
      .finally(stopLoading)
  }, [dbError, dbReady, startLoading, stopLoading])

  useEffect(() => {
    const refreshEvents = () => {
      eventsByTagRef.current = {}
      // Keep the active rows mounted so the next query can animate their changes.
      setEventsByTag((current) =>
        activeTagId in current ? { [activeTagId]: current[activeTagId] } : {},
      )
      setLoadError(null)
      setLoading(true)
      setRefreshVersion((version) => version + 1)
    }

    window.addEventListener(DATA_CHANGED_EVENT, refreshEvents)
    return () => window.removeEventListener(DATA_CHANGED_EVENT, refreshEvents)
  }, [activeTagId])

  useEffect(() => {
    if (!dbReady || !selectionReady || dbError || (today && !todayLoaded))
      return

    let cancelled = false
    const activeIndex = viewTags.findIndex(({ id }) => id === activeTagId)
    const adjacentTagIds = [
      viewTags[activeIndex - 1]?.id,
      viewTags[activeIndex + 1]?.id,
    ]
      .filter((tagId): tagId is string => Boolean(tagId))
      .filter((tagId) => !(tagId in eventsByTagRef.current))

    const cacheEvents = (tagId: string, loadedEvents: EventWithTags[]) => {
      eventsByTagRef.current = {
        ...eventsByTagRef.current,
        [tagId]: loadedEvents,
      }
      setEventsByTag((current) => ({ ...current, [tagId]: loadedEvents }))
    }

    const cachedEvents = eventsByTagRef.current[activeTagId]
    if (today) {
      cacheEvents(TODAY_TAG_ID, todayEvents)
    } else if (!cachedEvents) {
      startLoading()
      listEventsForTag(activeTagId)
        .then((loadedEvents) => {
          if (cancelled) return
          cacheEvents(activeTagId, loadedEvents)
          setLoadError(null)
        })
        .catch((err) => {
          if (!cancelled) setLoadError(err.message)
        })
        .finally(() => {
          stopLoading()
          if (!cancelled) setLoading(false)
        })
    }

    adjacentTagIds.forEach((tagId) => {
      if (tagId === TODAY_TAG_ID) {
        cacheEvents(tagId, todayEvents)
        return
      }
      listEventsForTag(tagId)
        .then((loadedEvents) => {
          if (!cancelled) cacheEvents(tagId, loadedEvents)
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            console.error('Unable to preload events for an adjacent tag', err)
          }
        })
    })

    return () => {
      cancelled = true
    }
  }, [
    activeTagId,
    dbReady,
    dbError,
    refreshVersion,
    selectionReady,
    startLoading,
    stopLoading,
    tags,
    today,
    todayLoaded,
    todayEvents,
    viewTags,
  ])

  const selectTag = (tagId: string) => {
    setLoadError(null)
    setLoading(!(tagId in eventsByTagRef.current))
    persistActiveTag(tagId)
  }

  const activeLoading = !activeTagLoaded || (today ? !todayLoaded : loading)

  return {
    activeTagId,
    todayAvailable,
    todayError,
    events,
    viewNow,
    eventsByTag,
    initialLoading: !dbError && !loadError && activeLoading && !hasLoadedAnyTag,
    tagLoading: !dbError && !loadError && activeLoading && hasLoadedAnyTag,
    error: dbError
      ? `Local storage is unavailable: ${dbError}`
      : (loadError ?? tagLoadError),
    tags: viewTags,
    selectTag,
    sortMode,
    toggleSortMode,
  }
}
