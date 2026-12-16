'use client'

import { useTheme } from 'next-themes'
import { Settings2 } from 'lucide-react'
import { useSettings } from '@/components/providers/settings'

export function DrawerSettings() {
  const { theme, setTheme } = useTheme()
  const {
    timeFormat,
    setTimeFormat,
    showTimelineDividers,
    setShowTimelineDividers,
  } = useSettings()

  return (
    <section aria-labelledby="settings-title" className="border-t p-4">
      <h3
        id="settings-title"
        className="mb-3 flex items-center gap-2 text-sm font-semibold"
      >
        <Settings2 aria-hidden="true" className="size-4" />
        Settings
      </h3>
      <div className="divide-y overflow-hidden rounded-lg border bg-muted/20">
        <fieldset className="flex min-w-0 items-center justify-between gap-3 p-3">
          <legend className="shrink-0 text-sm font-medium">Time format</legend>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-md bg-muted/50 p-1">
            {(['12h', '24h'] as const).map((format) => (
              <label
                key={format}
                className="cursor-pointer rounded-md text-center text-sm font-medium has-[:checked]:bg-background has-[:checked]:text-foreground has-[:checked]:shadow-sm"
              >
                <input
                  type="radio"
                  name="time-format"
                  value={format}
                  checked={timeFormat === format}
                  onChange={() => setTimeFormat(format)}
                  className="peer sr-only"
                />
                <span className="block rounded-md px-2 py-1.5 text-muted-foreground peer-checked:text-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  {format}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex min-w-0 items-center justify-between gap-3 p-3">
          <legend className="shrink-0 text-sm font-medium">Theme</legend>
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-md bg-muted/50 p-1">
            {(['light', 'dark', 'system'] as const).map((option) => (
              <label
                key={option}
                className="cursor-pointer rounded-md text-center text-sm font-medium capitalize has-[:checked]:bg-background has-[:checked]:text-foreground has-[:checked]:shadow-sm"
              >
                <input
                  type="radio"
                  name="app-theme"
                  value={option}
                  checked={(theme ?? 'system') === option}
                  onChange={() => setTheme(option)}
                  className="peer sr-only"
                />
                <span className="block rounded-md px-1.5 py-1.5 text-muted-foreground peer-checked:text-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  {option}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex min-w-0 cursor-pointer items-center justify-between gap-3 p-3">
          <span className="grid min-w-0 gap-0.5">
            <span className="text-sm font-medium">Timeline dividers</span>
            <span className="text-xs text-muted-foreground">
              Year headings and Today marker
            </span>
          </span>
          <span className="relative inline-flex shrink-0">
            <input
              type="checkbox"
              role="switch"
              checked={showTimelineDividers}
              onChange={(event) =>
                setShowTimelineDividers(event.target.checked)
              }
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring before:absolute before:left-1 before:top-1 before:size-4 before:rounded-full before:bg-background before:transition-transform peer-checked:before:translate-x-5"
            />
          </span>
        </label>
      </div>
    </section>
  )
}
