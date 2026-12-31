import { createContext, forwardRef, type ReactNode } from 'react'
import { motion, useIsPresent, usePresenceData } from 'motion/react'
import type { Dayjs } from 'dayjs'

export const MilestoneExitTime = createContext<Dayjs | undefined>(undefined)
export const MILESTONE_HIGHLIGHT_DURATION = 0.8

export const EventListRow = forwardRef<
  HTMLElement,
  {
    children: ReactNode
    deleted?: boolean
    upcomingMilestone?: { target: Dayjs; viewTime: Dayjs }
  }
>(function EventListRow({ children, deleted, upcomingMilestone }, ref) {
  const isPresent = useIsPresent()
  const exitTime: Dayjs | undefined = usePresenceData()
  const milestoneExit =
    !isPresent &&
    !deleted &&
    upcomingMilestone &&
    exitTime &&
    upcomingMilestone.viewTime.isBefore(upcomingMilestone.target) &&
    !exitTime.isBefore(upcomingMilestone.target)

  return (
    <motion.section
      ref={ref}
      layout="position"
      inert={deleted || !isPresent}
      aria-hidden={deleted || !isPresent || undefined}
      className="min-w-0"
      initial={deleted ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        transition: {
          duration: 0.18,
          delay: milestoneExit ? MILESTONE_HIGHLIGHT_DURATION : 0,
        },
      }}
      transition={{
        opacity: { duration: 0.16 },
        layout: { type: 'spring', stiffness: 430, damping: 36 },
        y: { type: 'spring', stiffness: 430, damping: 36 },
      }}
    >
      <MilestoneExitTime.Provider value={milestoneExit ? exitTime : undefined}>
        {children}
      </MilestoneExitTime.Provider>
    </motion.section>
  )
})
