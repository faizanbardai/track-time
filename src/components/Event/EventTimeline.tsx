'use client'

import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { MemoizedListEvent } from '@/components/Event/ListEvent'
import { SortableEventItem } from '@/components/Event/SortableEventItem'
import { useEventListClock } from '@/components/Event/EventListClock'
import { useSettings } from '@/components/providers/settings'
import { isUpcomingOrOngoingEvent } from '@/helpers/eventViews'
import type { EventWithTags } from '@/types/event'

dayjs.extend(utc)
dayjs.extend(timezone)

type TimelineEntry = { type: 'event'; event: EventWithTags } | { type: 'today' }

const getEventDate = (event: EventWithTags) =>
  !event.dateOnly && event.timeZone
    ? dayjs(event.datetime).tz(event.timeZone)
    : dayjs(event.datetime)

const getEntryYear = (entry: TimelineEntry, now: Dayjs) =>
  entry.type === 'today'
    ? now.format('YYYY')
    : getEventDate(entry.event).format('YYYY')

type EventTimelineProps = {
  events: EventWithTags[]
  sortMode: 'user' | 'asc' | 'desc'
  activeTagId?: string
  sortable?: boolean
}

export const EventTimeline = ({
  events,
  sortMode,
  activeTagId,
  sortable = false,
}: EventTimelineProps) => {
  const now = useEventListClock() ?? dayjs()
  const { showTimelineDividers } = useSettings()
  const descending = sortMode === 'desc'
  const todayIndex = events.findIndex((event) =>
    descending
      ? !isUpcomingOrOngoingEvent(event, now)
      : isUpcomingOrOngoingEvent(event, now),
  )
  const eventEntries: TimelineEntry[] = events.map((event) => ({
    type: 'event',
    event,
  }))
  const markerIndex = todayIndex === -1 ? events.length : todayIndex
  const entries =
    showTimelineDividers && events.length > 0
      ? [
          ...eventEntries.slice(0, markerIndex),
          { type: 'today' as const },
          ...eventEntries.slice(markerIndex),
        ]
      : eventEntries

  return (
    <div className="grid min-h-full grid-cols-1 content-start gap-3 pb-2">
      {entries.map((entry, index) => {
        const year = getEntryYear(entry, now)
        const previousEntry = entries[index - 1]
        const showHeading =
          showTimelineDividers &&
          (!previousEntry || getEntryYear(previousEntry, now) !== year)

        return (
          <section
            key={entry.type === 'today' ? 'today-marker' : entry.event.id}
          >
            {showHeading && (
              <h2 className="mb-1.5 flex h-6 items-center gap-3 text-sm font-semibold text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-muted-foreground/40"
                />
                <span className="text-base font-semibold text-foreground/85">
                  {year}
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
                <span>Today · {now.format('D MMM YYYY')}</span>
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-muted-foreground/40"
                />
              </div>
            ) : sortable && activeTagId ? (
              <SortableEventItem
                event={entry.event}
                activeTagId={activeTagId}
              />
            ) : (
              <MemoizedListEvent
                event={entry.event}
                liveCounter
                activeTagId={activeTagId}
              />
            )}
          </section>
        )
      })}
    </div>
  )
}
