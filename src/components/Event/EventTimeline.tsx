import dayjs, { type Dayjs } from 'dayjs'
import { MemoizedListEvent } from '@/components/Event/ListEvent'
import { useSettings } from '@/components/providers/settings'
import { getNextAnniversaryOccurrence } from '@/helpers/datetime/anniversary'
import type { EventSortMode } from '@/helpers/eventViews'
import { ANNIVERSARY_TAG_ID } from '@/helpers/indexedDB'
import type { EventWithTags } from '@/types/event'

type TimelineEntry =
  | { type: 'event'; event: EventWithTags; date: Dayjs }
  | { type: 'today'; date: Dayjs }

type EventTimelineProps = {
  events: EventWithTags[]
  now: Dayjs
  sortMode: EventSortMode
  activeTagId: string
  liveCounter?: boolean
}

export const EventTimeline = ({
  events,
  now,
  sortMode,
  activeTagId,
  liveCounter = false,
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

  return (
    <div className="grid min-h-full grid-cols-1 content-start gap-3 pb-2">
      {entries.map((entry, index) => {
        const year = entry.date.year()
        const showHeading =
          showTimelineDividers &&
          entries[index - 1]?.date.year() !== year &&
          (entry.type === 'event' || entries[index + 1]?.date.year() === year)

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
          </section>
        )
      })}
    </div>
  )
}
