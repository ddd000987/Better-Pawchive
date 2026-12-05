/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Naming rule as tags: split a rule into tags and plain text, and add or
 * remove one tag while keeping the rest of the rule as typed */

export interface RulePart {
  kind: 'tag' | 'text'
  value: string
  /** Where the part starts in the rule */
  start: number
}

const TAG = /\{[a-z_]+\}/g
const SEPARATORS = '_- '

/** Split a rule into tags like {title} and the plain text between them */
export function splitRule(rule: string): RulePart[] {
  const parts: RulePart[] = []
  let last = 0
  for (const m of rule.matchAll(TAG)) {
    const at = m.index
    if (at > last) {
      parts.push({ kind: 'text', value: rule.slice(last, at), start: last })
    }
    parts.push({ kind: 'tag', value: m[0], start: at })
    last = at + m[0].length
  }
  if (last < rule.length) {
    parts.push({ kind: 'text', value: rule.slice(last), start: last })
  }
  return parts
}

/** Remove the tag at `start`, with one separator next to it, and an optional
 * [...] group around it once the group holds no tag */
export function removeTag(rule: string, start: number): string {
  const m = /^\{[a-z_]+\}/.exec(rule.slice(start))
  if (!m) return rule
  let from = start
  let to = start + m[0].length
  const before = rule[from - 1] ?? ''
  const after = rule[to] ?? ''
  const isSep = (ch: string) => ch !== '' && SEPARATORS.includes(ch)
  // "a_{x}.{ext}" drops the "_" in front; "{x}_b" and "a_{x}_b" the one after
  if (isSep(before) && !isSep(after)) from--
  else if (isSep(after)) to++
  let out = rule.slice(0, from) + rule.slice(to)

  // An optional group left with no tag goes away whole
  const open = out.lastIndexOf('[', from)
  const close = out.indexOf(']', from)
  if (open !== -1 && close !== -1 && !out.slice(open, close).includes(']')) {
    if (!/\{[a-z_]+\}/.test(out.slice(open, close))) {
      out = out.slice(0, open) + out.slice(close + 1)
    }
  }
  return out.replace(/\/{2,}/g, '/')
}

/** Add a tag (or "/" for a new folder) before the file extension, joined to
 * what is in front with "_" unless a folder starts there */
export function addTag(rule: string, tag: string): string {
  const ext = /\.\{ext\}$/.exec(rule)
  const at = ext ? ext.index : rule.length
  const head = rule.slice(0, at)
  const tail = rule.slice(at)
  const prev = head[head.length - 1] ?? ''
  if (tag === '/') {
    if (prev === '/' || head === '') return rule
    return `${head}/${tail}`
  }
  const join =
    head === '' || prev === '/' || SEPARATORS.includes(prev) ? '' : '_'
  return `${head}${join}${tag}${tail}`
}
