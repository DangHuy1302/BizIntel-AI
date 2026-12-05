import { useEffect, useState } from 'react'
import { api } from './api'

export function useResource<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ path: string; attempt: number; value?: T; error?: Error }>()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal }).then(
      value => { if (!controller.signal.aborted) setState({ path, attempt, value }) },
      error => { if (!controller.signal.aborted) setState({ path, attempt, error }) },
    )
    return () => controller.abort()
  }, [path, attempt])
  const current = state?.path === path && state.attempt === attempt ? state : undefined
  return {
    value: current?.value,
    error: current?.error,
    loading: Boolean(path && !current),
    retry: () => setAttempt(value => value + 1),
  }
}
