import dayjs, { type Dayjs } from 'dayjs'
import { MemoizedListEvent } from '@/components/Event/ListEvent'
import { useSettings } from '@/components/providers/settings'
import { getNextAnniversaryOccurrence } from '@/helpers/datetime/anniversary'
import { getEventBounds } from '@/helpers/datetime/eventTiming'
import type { EventSortMode } from '@/helpers/eventViews'
import { ANNIVERSARY_TAG_ID, UPCOMING_TAG_ID } from '@/helpers/indexedDB'
import type { EventWithTags } from '@/types/event'
import { AnimatePresence } from 'motion/react'
import type { ReactNode } from 'react'
import { EventListRow } from './EventListRow'

type TimelineEntry =
  | { type: 'event'; event: EventWithTags; date: Dayjs }
  | { type: 'today'; date: Dayjs }

type EventTimelineProps = {
  events: EventWithTags[]
  now: Dayjs
  sortMode: EventSortMode
  activeTagId: string
  liveCounter?: boolean
  reduceMotion?: boolean
  deletedEventId?: string
  emptyState?: ReactNode
}

export const EventTimeline = ({
  events,
  now,
  sortMode,
  activeTagId,
  liveCounter = false,
  reduceMotion = false,
  deletedEventId,
  emptyState,
}: EventTimelineProps) => {
  const { showTimelineDividers } = useSettings()
  const eventEntries = events.map((event) => ({
    type: 'event' as const,
    event,
    // Keep headings on the same local calendar as Today.
    date:
      activeTagId === ANNIVERSARY_TAG_ID
        ? dayjs(getNextAnniversaryOccurrence(event, now).valueOf())
        : dayjs(event.datetime),
  }))
  const startOfToday = now.startOf('day')
  const markerIndex = eventEntries.findIndex(({ date }) =>
    sortMode === 'desc'
      ? date.isBefore(startOfToday)
      : !date.isBefore(startOfToday),
  )
  const entries: TimelineEntry[] =
    showTimelineDividers && markerIndex > 0
      ? [
          ...eventEntries.slice(0, markerIndex),
          { type: 'today', date: startOfToday },
          ...eventEntries.slice(markerIndex),
        ]
      : eventEntries

  const animated = liveCounter && !reduceMotion
  const upcoming = activeTagId === UPCOMING_TAG_ID
  const Row = animated ? EventListRow : 'section'
  const rows = entries.map((entry, index) => {
    const year = entry.date.year()
    const showHeading =
      showTimelineDividers &&
      entries[index - 1]?.date.year() !== year &&
      (entry.type === 'event' || entries[index + 1]?.date.year() === year)

    const rowProps =
      animated && entry.type === 'event'
        ? {
            deleted: entry.event.id === deletedEventId,
            upcomingMilestone: upcoming
              ? {
                  target: getEventBounds(entry.event).end ?? entry.date,
                  viewTime: now,
                }
              : undefined,
          }
        : {}

    return (
      <Row
        key={entry.type === 'today' ? 'today-marker' : entry.event.id}
        {...rowProps}
      >
        {showHeading && (
          <h2 className="mb-1.5 flex h-6 items-center gap-3 text-sm font-semibold text-muted-foreground">
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-muted-foreground/40"
            />
            <span className="text-base font-semibold text-foreground/85">
              {entry.date.format('YYYY')}
            </span>
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-muted-foreground/40"
            />
          </h2>
        )}
        {entry.type === 'today' ? (
          <div className="flex items-center gap-3 py-1 text-base font-semibold text-foreground/85">
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-muted-foreground/40"
            />
            <span>Today · {entry.date.format('D MMM YYYY')}</span>
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-muted-foreground/40"
            />
          </div>
        ) : (
          <MemoizedListEvent
            event={entry.event}
            now={now}
            liveCounter={liveCounter}
            activeTagId={activeTagId}
            timelineDate={
              showTimelineDividers ? entry.date.valueOf() : undefined
            }
          />
        )}
      </Row>
    )
  })

  return (
    <div className="relative grid min-h-full grid-cols-1 content-start gap-3 pb-2">
      {animated ? (
        <AnimatePresence
          initial={false}
          mode={upcoming ? 'sync' : 'popLayout'}
          custom={upcoming ? now : undefined}
        >
          {rows}
        </AnimatePresence>
      ) : (
        rows
      )}
      {emptyState}
    </div>
  )
}
