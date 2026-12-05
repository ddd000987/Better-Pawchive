/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* In-memory LRU cache of loaded full-size images for the favorite-image lightbox. */

/** Least-recently-used map: reads and writes both refresh an entry's recency */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>()

  constructor(private readonly capacity: number) {}

  get size(): number {
    return this.map.size
  }

  has(key: K): boolean {
    return this.map.has(key)
  }

  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined
    const value = this.map.get(key) as V
    // Re-insert so the entry becomes the most recently used one
    this.map.delete(key)
    this.map.set(key, value)
    return value
  }

  set(key: K, value: V): void {
    this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.capacity) {
      const oldest = this.map.keys().next()
      if (oldest.done) break
      this.map.delete(oldest.value)
    }
  }

  delete(key: K): boolean {
    return this.map.delete(key)
  }

  /** Keys from least to most recently used */
  keys(): K[] {
    return [...this.map.keys()]
  }
}

export const FULL_IMAGE_CACHE_LIMIT = 30

/** Loaded full images by URL. Lives as long as the page; never persisted. */
export const fullImageCache = new LruCache<string, HTMLImageElement>(
  FULL_IMAGE_CACHE_LIMIT
)
