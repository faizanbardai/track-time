import { Counter } from '@/components/Counter'
import {
  formatEventCardDate,
  formatEventDateTime,
  getEventBounds,
  getEventDurationLabel,
} from '@/helpers/datetime/eventTiming'
import { useEventListClock } from './EventListClock'
import { calculateEventProgressDetails } from '@/helpers/datetime/calculateEventProgress'
import { Card, CardTitle } from '@/components/ui/card'
import { EventWithTags } from '@/types/event'
import dayjs, { Dayjs } from 'dayjs'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { memo, useContext, useEffect, useMemo, useRef } from 'react'
import { useAnimate } from 'motion/react'
import { ANNIVERSARY_TAG_ID, cacheEvent } from '@/helpers/indexedDB'
import { useSettings } from '@/components/providers/settings'
import type { TodayEventReasons } from '@/helpers/eventViews'
import { prefersReducedMotion } from '@/components/ui/usePrefersReducedMotion'
import { MILESTONE_HIGHLIGHT_DURATION, MilestoneExitTime } from './EventListRow'

interface ListEventProps {
  event: EventWithTags
  now?: Dayjs
  liveCounter?: boolean
  activeTagId?: string
  timelineDate?: number
  interactive?: boolean
  todayReasons?: TodayEventReasons
}

export const ListEvent = ({ liveCounter, ...props }: ListEventProps) => (
  <EventCard {...props} liveCounter={liveCounter} />
)

const EventCard = ({
  event,
  now,
  liveCounter = false,
  activeTagId,
  timelineDate,
  interactive = true,
  todayReasons,
}: ListEventProps) => {
  const router = useRouter()
  const { timeFormat } = useSettings()
  const displayEventDatetime = useMemo(
    () => formatEventCardDate(event, undefined, timeFormat),
    [event, timeFormat],
  )
  const displayTimelineDate = useMemo(() => {
    if (timelineDate === undefined) return null
    const date = dayjs(timelineDate)
    if (activeTagId === ANNIVERSARY_TAG_ID) {
      return `Next anniversary · ${formatEventDateTime(date, event.dateOnly, timeFormat)}`
    }

    if (
      event.dateOnly ||
      !event.timeZone ||
      date.format('YYYY-MM-DD') === date.tz(event.timeZone).format('YYYY-MM-DD')
    ) {
      return null
    }

    return `Local start · ${formatEventDateTime(date, false, timeFormat)}`
  }, [activeTagId, event.dateOnly, event.timeZone, timeFormat, timelineDate])
  const displayDuration = useMemo(() => getEventDurationLabel(event), [event])
  const displayTags = useMemo(
    () => event.tags.filter((tag) => !tag.system && tag.id !== activeTagId),
    [activeTagId, event.tags],
  )
  const eventPath = `/event/${event.id}`

  const handleClick = () => {
    cacheEvent(event)
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      // Full navigation lets the service worker handle offline event requests.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(eventPath)
      return
    }
    router.push(eventPath)
  }

  const prefetchEvent = () => {
    void router.prefetch(eventPath)
  }

  return (
    <Card
      className={cn(
        'relative gap-0 overflow-hidden py-0 transition-colors hover:border-primary/30 hover:bg-accent',
        interactive ? 'cursor-pointer' : 'hover:border-border hover:bg-card',
      )}
      onClick={interactive ? handleClick : undefined}
      onMouseEnter={interactive ? prefetchEvent : undefined}
      onFocus={interactive ? prefetchEvent : undefined}
    >
      <div className="grid min-w-0 gap-2 p-3 sm:gap-3 sm:p-4">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <CardTitle className="min-w-0 max-w-full flex-auto line-clamp-2 break-words text-base font-medium leading-snug sm:text-lg">
            {event.title}
          </CardTitle>
          {liveCounter ? (
            <LiveEventCounter event={event} highlightMilestones={interactive} />
          ) : (
            now && (
              <div className="ml-auto max-w-full shrink-0 text-right text-2xl font-semibold leading-tight tabular-nums tracking-tight text-timer sm:text-3xl">
                <Counter event={event} now={now} />
              </div>
            )
          )}
        </div>
        {todayReasons && (
          <div className="flex flex-wrap gap-1.5">
            {todayReasons.anniversary && <TodayReason>Anniversary</TodayReason>}
            {todayReasons.endDate && <TodayReason>Ends today</TodayReason>}
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1.5">
          <div className="min-w-0 max-w-full flex-auto break-words text-xs leading-relaxed text-foreground/70 sm:text-sm">
            <p>{displayEventDatetime}</p>
            {displayTimelineDate && <p>{displayTimelineDate}</p>}
            {displayDuration && (
              <p className="mt-0.5 sm:mt-1">Duration · {displayDuration}</p>
            )}
          </div>
          {displayTags.length > 0 && (
            <div className="ml-auto flex max-w-full flex-wrap justify-end gap-1.5">
              {displayTags.map((tag) => (
                <span
                  key={tag.id}
                  className="max-w-full break-words rounded-full bg-tag px-2 py-0.5 text-xs font-medium text-tag-foreground"
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
        </div>
        {liveCounter ? (
          <LiveEventProgress event={event} />
        ) : (
          <EventProgress event={event} now={now ?? dayjs()} />
        )}
      </div>
    </Card>
  )
}

const TodayReason = ({ children }: { children: string }) => (
  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
    {children}
  </span>
)

const LiveEventCounter = ({
  event,
  highlightMilestones,
}: {
  event: EventWithTags
  highlightMilestones: boolean
}) => {
  const currentTime = useEventListClock()
  const now = useContext(MilestoneExitTime) ?? currentTime
  const [highlight, animate] = useAnimate<HTMLSpanElement>()
  const bounds = useMemo(() => getEventBounds(event), [event])
  const previous = useRef({ now, bounds })

  useEffect(() => {
    const last = previous.current
    previous.current = { now, bounds }
    const crossed = (target: Dayjs | null) =>
      target && last.now.isBefore(target) && !now.isBefore(target)

    if (
      highlightMilestones &&
      last.bounds === bounds &&
      (crossed(bounds.start) || crossed(bounds.end)) &&
      !prefersReducedMotion()
    ) {
      void animate(
        highlight.current,
        { opacity: [0, 1, 0] },
        {
          duration: MILESTONE_HIGHLIGHT_DURATION,
          times: [0, 0.2, 1],
        },
      )
    }
  }, [animate, bounds, highlight, highlightMilestones, now])

  return (
    <div className="relative isolate ml-auto max-w-full shrink-0 text-right text-2xl font-semibold leading-tight tabular-nums tracking-tight text-timer sm:text-3xl">
      <span
        ref={highlight}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-2 -inset-y-1 -z-10 rounded-lg bg-primary/20 opacity-0 motion-reduce:hidden"
      />
      <Counter event={event} now={now} />
    </div>
  )
}

const LiveEventProgress = ({ event }: { event: EventWithTags }) => {
  const now = useEventListClock()
  return <EventProgress event={event} now={now} />
}

const EventProgress = ({
  event,
  now,
}: {
  event: EventWithTags
  now: Dayjs
}) => {
  const progressDetails = calculateEventProgressDetails(event, now)
  if (!progressDetails) return null

  return (
    <div className="grid gap-1.5 border-t border-border/60 pt-2 sm:gap-2 sm:pt-3">
      <div className="flex items-center gap-2 text-xs text-foreground/70">
        <span>{progressDetails.targetDate ?? progressDetails.label}</span>
        <span aria-hidden="true">|</span>
        <span className="shrink-0 tabular-nums">
          {progressDetails.percent}%
        </span>
      </div>
      <div
        aria-label={progressDetails.description}
        className="h-1 sm:h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressDetails.percent}
      >
        <div
          aria-hidden="true"
          className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${progressDetails.progress * 100}%` }}
        />
      </div>
    </div>
  )
}

export const MemoizedListEvent = memo(ListEvent)
