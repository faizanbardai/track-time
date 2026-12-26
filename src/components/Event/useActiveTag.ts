import { ALL_TAG_ID } from '@/helpers/indexedDB'
import { Tag } from '@/types/event'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { isBrowserOffline } from '@/lib/offlineNavigation'
import { dispatchActiveTagChange } from '@/lib/activeTagChange'
import {
  readLocalStorage,
  removeLocalStorage,
  subscribeToStorageKey,
  writeLocalStorage,
} from '@/lib/browserStorage'

const TAG_QUERY_PARAM = 'tag'
const ACTIVE_TAG_STORAGE_KEY = 'track-time:active-tag-id'

const subscribeToSavedTag = (onChange: () => void) =>
  subscribeToStorageKey(ACTIVE_TAG_STORAGE_KEY, onChange)

const getSavedTagId = () => readLocalStorage(ACTIVE_TAG_STORAGE_KEY)
const getServerSavedTagId = () => null

const saveTagId = (tagId: string) => {
  if (tagId === ALL_TAG_ID) {
    removeLocalStorage(ACTIVE_TAG_STORAGE_KEY)
  } else {
    writeLocalStorage(ACTIVE_TAG_STORAGE_KEY, tagId)
  }
}

export const useActiveTag = (tags: Tag[], tagsLoaded: boolean) => {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const savedTagId = useSyncExternalStore(
    subscribeToSavedTag,
    getSavedTagId,
    getServerSavedTagId,
  )
  const urlTagId = searchParams.get(TAG_QUERY_PARAM)
  const [optimisticTagId, setOptimisticTagId] = useState<string | null>(null)
  const requestedTagId = optimisticTagId ?? urlTagId ?? savedTagId ?? ALL_TAG_ID
  const activeTagId = tags.some((tag) => tag.id === requestedTagId)
    ? requestedTagId
    : ALL_TAG_ID
  const selectionReady = tags.length > 0

  const replaceUrl = useCallback(
    (url: string) => {
      if (isBrowserOffline()) {
        window.history.replaceState(null, '', url)
        return
      }

      router.replace(url, { scroll: false })
    },
    [router],
  )

  useEffect(() => {
    if (tags.length === 0) return

    const urlMatchesOptimistic =
      optimisticTagId === ALL_TAG_ID
        ? urlTagId === null
        : urlTagId === optimisticTagId
    if (optimisticTagId !== null && urlMatchesOptimistic) {
      // The URL has caught up with the local selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOptimisticTagId(null)
    }

    const nextTagId = activeTagId
    dispatchActiveTagChange(
      nextTagId === ALL_TAG_ID ? null : nextTagId,
      tags.find((tag) => tag.id === nextTagId)?.name,
    )

    // Keep an unvalidated saved tag or URL while only the built-in views are available.
    if (!tagsLoaded && nextTagId !== requestedTagId) return

    saveTagId(nextTagId)

    if (urlTagId !== null && urlTagId !== nextTagId) {
      const nextSearchParams = new URLSearchParams(searchParams.toString())
      nextSearchParams.delete(TAG_QUERY_PARAM)
      const query = nextSearchParams.toString()
      replaceUrl(query ? `${pathname}?${query}` : pathname)
    } else if (urlTagId === null && nextTagId !== ALL_TAG_ID) {
      const nextSearchParams = new URLSearchParams(searchParams.toString())
      nextSearchParams.set(TAG_QUERY_PARAM, nextTagId)
      replaceUrl(`${pathname}?${nextSearchParams.toString()}`)
    }
  }, [
    activeTagId,
    optimisticTagId,
    pathname,
    replaceUrl,
    requestedTagId,
    searchParams,
    tags,
    tagsLoaded,
    urlTagId,
  ])

  const selectTag = useCallback(
    (tagId: string) => {
      setOptimisticTagId(tagId)
      dispatchActiveTagChange(
        tagId === ALL_TAG_ID ? null : tagId,
        tags.find((tag) => tag.id === tagId)?.name,
      )

      saveTagId(tagId)

      const nextSearchParams = new URLSearchParams(searchParams.toString())
      if (tagId === ALL_TAG_ID) {
        nextSearchParams.delete(TAG_QUERY_PARAM)
      } else {
        nextSearchParams.set(TAG_QUERY_PARAM, tagId)
      }

      const query = nextSearchParams.toString()
      replaceUrl(query ? `${pathname}?${query}` : pathname)
    },
    [pathname, replaceUrl, searchParams, tags],
  )

  return {
    activeTagId,
    selectionReady,
    selectTag,
  }
}
