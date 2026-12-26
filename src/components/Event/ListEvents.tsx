'use client'

import dayjs, { type Dayjs } from 'dayjs'
import { MemoizedListEvent } from '@/components/Event/ListEvent'
import { EventListClock } from '@/components/Event/EventListClock'
import { useEventListViewClock } from '@/components/Event/useEventListViewClock'
import { useListEvents } from '@/components/Event/useListEvents'
import { EventBottomBar } from '@/components/Event/EventBottomBar'
import { EmptyEvents } from '@/components/Event/EmptyEvents'
import { SwipePager } from '@/components/ui/SwipePager'
import {
  ALL_TAG_ID,
  ANNIVERSARY_TAG_ID,
  UPCOMING_TAG_ID,
  TODAY_TAG_ID,
} from '@/helpers/indexedDB'
import type { EventWithTags } from '@/types/event'
import {
  getEventsForView,
  getTodayEventReasons,
  type EventSortMode,
} from '@/helpers/eventViews'
import { cn } from '@/lib/utils'
import { useEffect, useMemo, useState } from 'react'
import { shouldRefreshSwipePreview } from './swipePreview'
import { EventTimeline } from './EventTimeline'

export const PreviewPanel = ({
  events: sourceEvents,
  isSettling = false,
  activeTagId,
  sortMode = 'asc',
}: {
  events: EventWithTags[]
  isSettling?: boolean
  activeTagId?: string
  sortMode?: EventSortMode
}) => {
  const [events, setEvents] = useState(sourceEvents)
  useEffect(() => {
    if (!shouldRefreshSwipePreview(isSettling)) return
    // Keep the preview snapshot stable until the swipe animation has settled.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEvents(sourceEvents)
  }, [sourceEvents, isSettling])
  const upcoming = activeTagId === UPCOMING_TAG_ID
  const anniversary = activeTagId === ANNIVERSARY_TAG_ID
  const today = activeTagId === TODAY_TAG_ID
  const showTimeline = activeTagId !== undefined && !today
  const viewNow = useEventListViewClock(events, {
    upcoming,
    anniversary,
    trackDay: showTimeline && !anniversary,
  })

  const visibleEvents = useMemo(
    () =>
      getEventsForView(events, { upcoming, anniversary, sortMode }, viewNow),
    [anniversary, events, sortMode, upcoming, viewNow],
  )

  return showTimeline ? (
    <EventTimeline
      events={visibleEvents}
      now={viewNow}
      sortMode={sortMode}
      activeTagId={activeTagId}
    />
  ) : (
    <div className="grid min-h-full content-start gap-2">
      {visibleEvents.map((event) => (
        <MemoizedListEvent
          key={event.id}
          event={event}
          now={viewNow}
          activeTagId={activeTagId}
          todayReasons={
            today ? getTodayEventReasons(event, viewNow) : undefined
          }
        />
      ))}
    </div>
  )
}

export const ListEvents = () => {
  return (
    <EventListClock>
      <ListEventsContent />
    </EventListClock>
  )
}

const ListEventsContent = () => {
  const {
    activeTagId,
    todayAvailable,
    todayError,
    initialLoading,
    tagLoading,
    events,
    viewNow,
    eventsByTag,
    tags,
    selectTag,
    sortMode,
    toggleSortMode,
    error,
  } = useListEvents()
  if (initialLoading) {
    return <div aria-busy="true" />
  }
  const isEmptyAllView =
    activeTagId === ALL_TAG_ID && events.length === 0 && !error
  const isEmptyAnniversaryView =
    activeTagId === ANNIVERSARY_TAG_ID && events.length === 0 && !error

  return (
    <div
      className={cn('grid min-w-0 grid-rows-[1fr]', !isEmptyAllView && 'pb-56')}
      aria-busy={tagLoading}
    >
      {(error || todayError) && (
        <p role="alert" className="text-destructive">
          {error ?? `Unable to load Today events: ${todayError}`}
        </p>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {tagLoading ? 'Loading events...' : ''}
      </span>
      <SwipePager
        activeKey={activeTagId}
        keys={tags
          .filter(({ id }) => id !== TODAY_TAG_ID || todayAvailable)
          .map(({ id }) => id)}
        onSelect={selectTag}
        testId="tag-swipe-surface"
        renderPanel={(tagId, active, isSettling) =>
          !active ? (
            <PreviewPanel
              events={eventsByTag[tagId] ?? []}
              activeTagId={tagId}
              isSettling={isSettling}
              sortMode={sortMode}
            />
          ) : isEmptyAllView ? (
            <EmptyEvents />
          ) : isEmptyAnniversaryView ? (
            <p className="mx-auto max-w-sm px-4 py-12 text-center text-sm text-muted-foreground">
              No anniversaries yet. Enable “Show progress to next anniversary”
              on an event to see it here.
            </p>
          ) : (
            <StaticEventList
              events={events}
              viewNow={viewNow}
              activeTagId={activeTagId}
              sortMode={sortMode}
            />
          )
        }
        renderNavigation={(value, select) =>
          isEmptyAllView ? null : (
            <EventBottomBar
              activeTagId={value}
              tags={tags}
              sortMode={sortMode}
              onSelectTag={select}
              onToggleSort={toggleSortMode}
              todayAvailable={todayAvailable}
            />
          )
        }
      />
    </div>
  )
}

const StaticEventList = ({
  events,
  viewNow,
  activeTagId,
  sortMode,
}: {
  events: EventWithTags[]
  viewNow: Dayjs
  activeTagId: string
  sortMode: EventSortMode
}) => {
  if (activeTagId !== TODAY_TAG_ID) {
    return (
      <EventTimeline
        events={events}
        now={viewNow}
        sortMode={sortMode}
        activeTagId={activeTagId}
        liveCounter
      />
    )
  }

  return (
    <div className="grid min-h-full grid-cols-1 content-start gap-2">
      {events.map((event) => (
        <MemoizedListEvent
          key={event.id}
          event={event}
          liveCounter
          activeTagId={activeTagId}
          todayReasons={getTodayEventReasons(event, dayjs())}
        />
      ))}
    </div>
  )
}
