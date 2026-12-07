import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  ALL_TAG_ID,
  ANNIVERSARY_TAG_ID,
  DATA_CHANGED_EVENT,
  listEventsByTag,
  listUpcomingEvents,
  listTags,
  reorderEventsInTag,
  UPCOMING_TAG_ID,
  TODAY_TAG_ID,
} from '../../helpers/indexedDB'
import { EventWithTags, Tag } from '../../types/event'
import { useIndexedDB } from '@/components/providers/indexedDB'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useActiveTag } from '@/components/Event/useActiveTag'
import { useEventListViewClock } from '@/components/Event/useEventListViewClock'
import { getEventsForView, sortEventsByStartDate } from '@/helpers/eventViews'
import { useLoadingActions } from '@/components/providers/loading'
import { useTodayEvents } from './useTodayEvents'
import {
  readLocalStorage,
  subscribeToStorageKey,
  writeLocalStorage,
} from '@/lib/browserStorage'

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

export type EventSortMode = 'user' | 'asc' | 'desc'

const SORT_MODE_KEY = 'track-time:event-sort-mode:'
const SORT_MODE_CHANGE_EVENT = 'track-time:event-sort-mode-change'
const inMemorySortModes = new Map<string, EventSortMode>()
const defaultSortMode = (tagId: string): EventSortMode =>
  tagId === ALL_TAG_ID ||
  tagId === UPCOMING_TAG_ID ||
  tagId === ANNIVERSARY_TAG_ID ||
  tagId === TODAY_TAG_ID
    ? 'asc'
    : 'user'

const readSortMode = (tagId: string): EventSortMode => {
  const inMemory = inMemorySortModes.get(tagId)
  if (inMemory) return inMemory
  if (typeof window === 'undefined') return defaultSortMode(tagId)
  const value = readLocalStorage(`${SORT_MODE_KEY}${tagId}`)
  if (value === 'asc' || value === 'desc' || value === 'user') return value
  return defaultSortMode(tagId)
}

const subscribeToSortMode = (
  tagId: string,
  onChange: () => void,
): (() => void) => {
  const key = `${SORT_MODE_KEY}${tagId}`
  const unsubscribeStorage = subscribeToStorageKey(key, (event) => {
    if (event.key === null) inMemorySortModes.clear()
    else inMemorySortModes.delete(tagId)
    onChange()
  })
  const handleSameTabChange = (event: Event) => {
    if ((event as CustomEvent<string>).detail === tagId) onChange()
  }
  window.addEventListener(SORT_MODE_CHANGE_EVENT, handleSameTabChange)
  return () => {
    unsubscribeStorage()
    window.removeEventListener(SORT_MODE_CHANGE_EVENT, handleSameTabChange)
  }
}

const useSortMode = (tagId: string) => {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeToSortMode(tagId, onChange),
    [tagId],
  )
  const getSnapshot = useCallback(() => readSortMode(tagId), [tagId])
  const getServerSnapshot = useCallback(() => defaultSortMode(tagId), [tagId])
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

const listEventsForTag = (tagId: string) => {
  if (tagId === UPCOMING_TAG_ID) return listUpcomingEvents()
  const sourceTagId = tagId === ANNIVERSARY_TAG_ID ? ALL_TAG_ID : tagId
  const events = listEventsByTag(sourceTagId)
  return tagId === ALL_TAG_ID ? events.then(sortEventsByStartDate) : events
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
  const viewTags = useMemo(
    () => [
      ...tags.slice(0, 1),
      UPCOMING_TAG,
      ANNIVERSARY_TAG,
      ...(!todayLoaded || todayAvailable ? [TODAY_TAG] : []),
      ...tags.slice(1),
    ],
    [tags, todayAvailable, todayLoaded],
  )
  const {
    activeTagId,
    selectionReady,
    selectTag: persistActiveTag,
  } = useActiveTag(viewTags)
  const loadedEvents = eventsByTag[activeTagId] ?? EMPTY_EVENTS
  const activeTagLoaded = activeTagId in eventsByTag
  const hasLoadedAnyTag = Object.keys(eventsByTag).length > 0
  const sortMode = useSortMode(activeTagId)
  const upcoming = activeTagId === UPCOMING_TAG_ID
  const anniversary = activeTagId === ANNIVERSARY_TAG_ID
  const today = activeTagId === TODAY_TAG_ID
  const viewNow = useEventListViewClock(loadedEvents, { upcoming, anniversary })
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
        setLoadError(null)
      })
      .catch((err) => {
        setLoadError(err.message)
        setLoading(false)
      })
      .finally(stopLoading)
  }, [dbError, dbReady, startLoading, stopLoading])

  useEffect(() => {
    const refreshEvents = () => {
      eventsByTagRef.current = {}
      setEventsByTag({})
      setLoadError(null)
      setLoading(true)
      setRefreshVersion((version) => version + 1)
    }

    window.addEventListener(DATA_CHANGED_EVENT, refreshEvents)
    return () => window.removeEventListener(DATA_CHANGED_EVENT, refreshEvents)
  }, [])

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
      setEventsByTag(eventsByTagRef.current)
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

  const toggleSortMode = () => {
    const current = sortMode
    const next: EventSortMode =
      activeTagId === ALL_TAG_ID ||
      activeTagId === UPCOMING_TAG_ID ||
      activeTagId === ANNIVERSARY_TAG_ID ||
      activeTagId === TODAY_TAG_ID
        ? current === 'asc'
          ? 'desc'
          : 'asc'
        : current === 'user'
          ? 'asc'
          : current === 'asc'
            ? 'desc'
            : 'user'
    if (writeLocalStorage(`${SORT_MODE_KEY}${activeTagId}`, next)) {
      inMemorySortModes.delete(activeTagId)
    } else {
      inMemorySortModes.set(activeTagId, next)
    }
    window.dispatchEvent(
      new CustomEvent(SORT_MODE_CHANGE_EVENT, { detail: activeTagId }),
    )
  }

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 4,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 300,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = events.findIndex((e) => String(e.id) === active.id)
    const newIndex = events.findIndex((e) => String(e.id) === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    setEventsByTag((eventsByTag) => {
      const items = eventsByTag[activeTagId] ?? []
      const ordered = arrayMove(items, oldIndex, newIndex)
      const nextEventsByTag = { ...eventsByTag, [activeTagId]: ordered }
      eventsByTagRef.current = nextEventsByTag
      reorderEventsInTag(
        activeTagId,
        ordered.map((e) => e.id),
      ).catch((err) => {
        setLoadError(err.message)
      })
      return nextEventsByTag
    })
  }

  return {
    activeTagId,
    today,
    todayAvailable,
    todayError,
    events,
    eventsByTag,
    initialLoading:
      !dbError &&
      !loadError &&
      (loading || !activeTagLoaded) &&
      !hasLoadedAnyTag,
    tagLoading:
      !dbError &&
      !loadError &&
      (loading || !activeTagLoaded) &&
      hasLoadedAnyTag,
    error: dbError ? `Local storage is unavailable: ${dbError}` : loadError,
    sensors,
    tags: viewTags,
    selectTag,
    canReorder:
      activeTagId !== ALL_TAG_ID &&
      activeTagId !== UPCOMING_TAG_ID &&
      activeTagId !== ANNIVERSARY_TAG_ID &&
      activeTagId !== TODAY_TAG_ID &&
      sortMode === 'user',
    handleDragEnd,
    sortMode,
    getSortMode: readSortMode,
    toggleSortMode,
  }
}
