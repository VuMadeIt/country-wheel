const KEY = 'country-wheel:done'

export function loadDone(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((c) => typeof c === 'string') : []
  } catch {
    return []
  }
}

export function saveDone(codes: string[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(codes))
    return true
  } catch {
    return false
  }
}
