'use client'

import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { MemoizedListEvent } from '@/components/Event/ListEvent'
import { useEventListClock } from '@/components/Event/EventListClock'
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
}

export const EventTimeline = ({ events, sortMode }: EventTimelineProps) => {
  const now = useEventListClock()
  const descending = sortMode === 'desc'
  const todayIndex = events.findIndex((event) =>
    descending
      ? !isUpcomingOrOngoingEvent(event, now)
      : isUpcomingOrOngoingEvent(event, now),
  )
  const markerIndex = todayIndex === -1 ? events.length : todayIndex
  const entries: TimelineEntry[] = events.map((event) => ({
    type: 'event',
    event,
  }))
  entries.splice(markerIndex, 0, { type: 'today' })

  return (
    <div className="relative grid min-h-full content-start gap-3 pb-2 pl-7">
      <div
        aria-hidden="true"
        className="absolute bottom-1 left-[10px] top-3 w-px bg-muted-foreground/40"
      />
      {entries.map((entry, index) => {
        const year = getEntryYear(entry, now)
        const previousEntry = entries[index - 1]
        const showHeading =
          !previousEntry || getEntryYear(previousEntry, now) !== year

        return (
          <section
            key={entry.type === 'today' ? 'today-marker' : entry.event.id}
          >
            {showHeading && (
              <h2 className="relative mb-1.5 flex h-6 items-center gap-3 text-sm font-semibold text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="absolute -left-[18px] top-1/2 z-10 h-px w-[18px] -translate-y-1/2 bg-muted-foreground/40"
                />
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
            <div className="relative">
              {entry.type === 'today' ? (
                <div className="relative flex items-center gap-3 py-1 text-base font-semibold text-foreground/85">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[18px] top-1/2 z-10 h-px w-[18px] -translate-y-1/2 bg-muted-foreground/40"
                  />
                  <span
                    aria-hidden="true"
                    className="h-px flex-1 bg-muted-foreground/40"
                  />
                  <span className="relative z-10">
                    Today · {now.format('D MMM YYYY')}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-px flex-1 bg-muted-foreground/40"
                  />
                </div>
              ) : (
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[18px] top-1/2 z-10 h-px w-[18px] -translate-y-1/2 bg-muted-foreground/40"
                  />
                  <MemoizedListEvent event={entry.event} liveCounter />
                </div>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
