'use client'

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, Info, X } from 'lucide-react'
import { useIndexedDB } from '@/components/providers/indexedDB'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  createTag,
  deleteTag,
  listTagsWithUsage,
  renameTag,
  reorderTags,
} from '@/helpers/indexedDB'
import { TagWithUsage } from '@/types/event'
import { AlertDialog } from '@/components/ui/alert-dialog'
import { useToast } from '@/components/providers/toast'
import { useLoadingActions } from '@/components/providers/loading'
import { MAX_TAG_NAME_LENGTH } from '@/constants/validation'

interface SortableTagProps {
  tag: TagWithUsage
  editing: boolean
  value: string
  busy: boolean
  onChange: (value: string) => void
  error?: string | null
  onEdit: () => void
  onSave: () => void
  onCancel: () => void
  onDelete: () => void
}

const SortableTag = ({
  tag,
  editing,
  value,
  busy,
  onChange,
  error,
  onEdit,
  onSave,
  onCancel,
  onDelete,
}: SortableTagProps) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: tag.id })

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex w-full touch-none items-center gap-1 rounded-full border bg-tag px-2 py-1 text-sm font-medium text-tag-foreground shadow-xs"
      {...attributes}
      {...listeners}
    >
      {editing ? (
        <>
          <Input
            ref={inputRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onSave()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                onCancel()
              }
            }}
            aria-label={`Rename ${tag.name}`}
            maxLength={MAX_TAG_NAME_LENGTH}
            aria-invalid={Boolean(error)}
            aria-describedby={
              error
                ? `rename-${tag.id}-error rename-${tag.id}-count`
                : `rename-${tag.id}-count`
            }
            className="h-7 min-w-20 flex-1 rounded-full border-0 bg-transparent px-2 py-0 shadow-none focus-visible:ring-1"
            disabled={busy}
          />
          <span
            id={`rename-${tag.id}-count`}
            className={`text-[10px] ${value.length >= MAX_TAG_NAME_LENGTH ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
          >
            {value.length}/{MAX_TAG_NAME_LENGTH}
            {value.length >= MAX_TAG_NAME_LENGTH && (
              <span role="status"> · Limit reached</span>
            )}
          </span>
          {error && (
            <span
              id={`rename-${tag.id}-error`}
              role="alert"
              className="text-xs text-destructive"
            >
              {error}
            </span>
          )}
        </>
      ) : (
        <button
          type="button"
          className="min-w-0 flex-1 truncate rounded-full px-2 py-1 text-left outline-none hover:bg-background/70 focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => {
            event.stopPropagation()
            onEdit()
          }}
        >
          {tag.name}
        </button>
      )}
      <span className="w-20 shrink-0 text-right text-xs font-normal tabular-nums text-muted-foreground">
        {tag.eventCount} {tag.eventCount === 1 ? 'event' : 'events'}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 rounded-full"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          if (editing) onSave()
          else onDelete()
        }}
        disabled={busy}
        aria-label={editing ? `Save ${tag.name}` : `Delete ${tag.name}`}
        title={editing ? 'Save tag' : 'Delete tag'}
      >
        {editing ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
      </Button>
    </div>
  )
}

export const ManageTags = () => {
  const { dbReady, dbError } = useIndexedDB()
  const { showToast } = useToast()
  const { startLoading, stopLoading } = useLoadingActions()
  const [tags, setTags] = useState<TagWithUsage[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [renameErrors, setRenameErrors] = useState<Record<string, string>>({})
  const [newName, setNewName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tagToDelete, setTagToDelete] = useState<TagWithUsage | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 300, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const loadTags = useCallback(async () => {
    setLoading(true)
    try {
      const loaded = (await listTagsWithUsage()).filter((tag) => !tag.system)
      setTags(loaded)
      setNames(Object.fromEntries(loaded.map((tag) => [tag.id, tag.name])))
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load tags')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (dbError) {
      setError(`Local storage is unavailable: ${dbError}`)
      setLoading(false)
      return
    }
    if (!dbReady) return
    startLoading()
    void loadTags().finally(stopLoading)
  }, [dbError, dbReady, loadTags, startLoading, stopLoading])

  useEffect(() => {
    if (!editingId) return
    const cancelOutside = (event: PointerEvent) => {
      if (!listRef.current?.contains(event.target as Node)) setEditingId(null)
    }
    document.addEventListener('pointerdown', cancelOutside)
    return () => document.removeEventListener('pointerdown', cancelOutside)
  }, [editingId])

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (!newName.trim()) return
    setCreateError(null)
    setSavingId('new')
    startLoading()
    try {
      await createTag(newName)
      setNewName('')
      await loadTags()
    } catch (err: unknown) {
      setCreateError(
        err instanceof Error ? err.message : 'Failed to create tag',
      )
    } finally {
      setSavingId(null)
      stopLoading()
    }
  }

  const handleRename = async (tag: TagWithUsage) => {
    const name = names[tag.id] ?? ''
    if (name.trim() === tag.name) {
      setEditingId(null)
      return
    }
    setSavingId(tag.id)
    setRenameErrors((current) => ({ ...current, [tag.id]: '' }))
    startLoading()
    try {
      await renameTag(tag.id, name)
      setEditingId(null)
      await loadTags()
    } catch (err: unknown) {
      setRenameErrors((current) => ({
        ...current,
        [tag.id]: err instanceof Error ? err.message : 'Failed to rename tag',
      }))
    } finally {
      setSavingId(null)
      stopLoading()
    }
  }

  const handleDelete = async (tag: TagWithUsage) => {
    setSavingId(tag.id)
    startLoading()
    try {
      await deleteTag(tag.id)
      await loadTags()
      showToast(`Tag “${tag.name}” deleted`, { dismissible: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete tag')
    } finally {
      setSavingId(null)
      stopLoading()
      setTagToDelete(null)
    }
  }

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const oldIndex = tags.findIndex((tag) => tag.id === active.id)
    const newIndex = tags.findIndex((tag) => tag.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const ordered = arrayMove(tags, oldIndex, newIndex)
    setTags(ordered)
    startLoading()
    try {
      await reorderTags(ordered.map((tag) => tag.id))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reorder tags')
      await loadTags()
    } finally {
      stopLoading()
    }
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={handleCreate} className="flex gap-2">
        <Input
          value={newName}
          placeholder="New tag name"
          aria-label="New tag name"
          maxLength={MAX_TAG_NAME_LENGTH}
          aria-invalid={Boolean(createError)}
          aria-describedby={
            createError ? 'new-tag-error new-tag-count' : 'new-tag-count'
          }
          onChange={(event) => {
            setNewName(event.target.value)
            setCreateError(null)
          }}
        />
        <Button type="submit" disabled={!newName.trim() || savingId === 'new'}>
          {savingId === 'new' ? 'Adding...' : 'Add tag'}
        </Button>
      </form>
      <p
        id="new-tag-count"
        className={`-mt-3 text-right text-xs ${newName.length >= MAX_TAG_NAME_LENGTH ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
      >
        {newName.length}/{MAX_TAG_NAME_LENGTH} characters
        {newName.length >= MAX_TAG_NAME_LENGTH && (
          <span role="status"> · Limit reached</span>
        )}
      </p>
      {createError && (
        <p id="new-tag-error" role="alert" className="text-sm text-destructive">
          {createError}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading tags...</p>
      ) : tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">No custom tags yet.</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={tags.map((tag) => tag.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="grid gap-2">
              <p className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-1.5 text-sm text-muted-foreground">
                <Info aria-hidden="true" className="size-4 shrink-0" />
                <span>Drag tags to change their order.</span>
              </p>
              <div ref={listRef} className="grid gap-2">
                {tags.map((tag) => (
                  <SortableTag
                    key={tag.id}
                    tag={tag}
                    editing={editingId === tag.id}
                    value={names[tag.id] ?? ''}
                    error={renameErrors[tag.id] || null}
                    busy={savingId === tag.id}
                    onChange={(value) => {
                      setNames((current) => ({ ...current, [tag.id]: value }))
                      setRenameErrors((current) => ({
                        ...current,
                        [tag.id]: '',
                      }))
                    }}
                    onEdit={() => setEditingId(tag.id)}
                    onSave={() => void handleRename(tag)}
                    onCancel={() => {
                      setRenameErrors((current) => ({
                        ...current,
                        [tag.id]: '',
                      }))
                      setNames((current) => ({
                        ...current,
                        [tag.id]: tag.name,
                      }))
                      setEditingId(null)
                    }}
                    onDelete={() => setTagToDelete(tag)}
                  />
                ))}
              </div>
            </div>
          </SortableContext>
        </DndContext>
      )}
      {tagToDelete && (
        <AlertDialog
          open={Boolean(tagToDelete)}
          title={`Delete “${tagToDelete.name}”?`}
          description={`It will be removed from ${tagToDelete.eventCount} ${tagToDelete.eventCount === 1 ? 'event' : 'events'}. The events themselves will not be deleted.`}
          confirmLabel={
            savingId === tagToDelete.id ? 'Deleting...' : 'Delete tag'
          }
          onConfirm={() => handleDelete(tagToDelete)}
          onCancel={() => savingId !== tagToDelete.id && setTagToDelete(null)}
          destructive
        />
      )}
    </div>
  )
}
