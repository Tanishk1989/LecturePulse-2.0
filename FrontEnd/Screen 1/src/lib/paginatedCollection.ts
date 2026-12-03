import {apiFetch} from '@/lib/api'

// Keep existing collection consumers complete while bounding each API response.
// A repeated cursor is an error, never a silent partial library.
export async function fetchCollection<T extends {id: string}>(endpoint: string): Promise<T[]> {
  const rows: T[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  for (;;) {
    const page = await apiFetch<T[]>(`${endpoint}?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
    if (!Array.isArray(page)) throw new Error('Invalid collection response.')
    for (const row of page) {
      if (seen.has(row.id)) throw new Error('Collection changed while loading. Please retry.')
      seen.add(row.id)
      rows.push(row)
    }
    if (page.length < 100) return rows
    cursor = page[page.length - 1].id
  }
}
