export const readLocalStorage = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export const writeLocalStorage = (key: string, value: string): boolean => {
  try {
    window.localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export const removeLocalStorage = (key: string): boolean => {
  try {
    window.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

export const subscribeToStorageKey = (
  key: string,
  onChange: (event: StorageEvent) => void,
): (() => void) => {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange(event)
  }
  window.addEventListener('storage', handleStorage)
  return () => window.removeEventListener('storage', handleStorage)
}
