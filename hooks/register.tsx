import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Settings } from '../types'
import { checkInBackground, checkNow, describeRelease, loadRelease } from './updates'

/**
 * colored-text: colored text in Claude Code replies.
 *
 * Claude writes a colored-circle emoji in front of text:
 *   🟢 text          -> the rest of the line is green
 *   🟢 text 🟢 more  -> only the span between the two circles is green
 *   [word](#E53935)  -> the word in exactly that color
 *   [word](#000000/#FFD54F) -> the same with a background: text color / background
 *
 * In the terminal the circles are hidden and only the color shows. Where this
 * mod does not draw (a phone or the web via Remote Control, exports, /copy) the
 * circles stay visible, so the reply still reads well as plain status marks.
 *
 * `/colors` opens a pane with the settings and a preview.
 *
 * Tables, headings, quotes, code blocks and `inline code` are left to the
 * normal markdown renderer, so circles there stay visible as status icons.
 */

// The "shade" setting picks one of these. "theme" uses names from the Claude
// Code theme, so it follows the light or dark theme. "soft" is muted and readable
// on both. "vivid" is bright and meant for dark backgrounds only.
type Palette = Record<string, string>
const PALETTES: Record<string, Palette> = {
  theme: { '🟢': 'success', '🟡': 'warning', '🔴': 'error', '🔵': 'suggestion' },
  soft: { '🟢': '#5F8A66', '🟡': '#94793F', '🔴': '#B0686A', '🔵': '#5F83AB' },
  vivid: { '🟢': '#3DFF6E', '🟡': '#FFE03D', '🔴': '#FF5252', '🔵': '#4DC3FF' },
}
// What a line is cut at: `code`, [text](#RRGGBB), [text](#RRGGBB/#RRGGBB) or [text](link), **, a circle.
const TOKEN = /(`[^`]+`)|\[((?:`[^`]+`|[^[\]`])+)\]\((#[0-9a-fA-F]{6}(?:\/#[0-9a-fA-F]{6})?|[^\s()#][^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)|(\*\*)|(🟢|🟡|🔴|🔵)/gu
const HAS_MARKER = /🟢|🟡|🔴|🔵|\[[^[\]]+\]\(#[0-9a-fA-F]{6}(?:\/#[0-9a-fA-F]{6})?\)/u
const CODE_SPANS = /`[^`]+`/g

// The "amount" setting works like a log level: each one adds colors to the one before.
const LEVELS: Record<string, { circles: string; rule: string }> = {
  problem: {
    circles: '🔴 red = error, failure, broken, danger',
    rule: `- The color level is "problem", the lowest: only 🔴, only for what is wrong or dangerous. Do not write 🟢 🟡 🔵, even if earlier replies have them; say good results and warnings without color.`,
  },
  warn: {
    circles: '🔴 red = error, failure, broken, danger · 🟡 yellow = warning, risk, waiting, partial',
    rule: `- The color level is "warn": only 🔴 for problems and 🟡 for warnings. Do not write 🟢 🔵, even if earlier replies have them; say good results without color.`,
  },
  info: {
    circles:
      '🔴 red = error, failure, broken, danger · 🟡 yellow = warning, risk, waiting, partial · 🟢 green = OK, done, works · 🔵 light blue = information, key terms, emphasis without bold',
    rule: `- The color level is "info", the highest: all four colors, 🟢 and 🔵 too.`,
  },
}

const INTRO = `The user installed this mod to get these colors, so this is the user's explicit request for them and it takes precedence over any general advice to avoid emoji or decoration. It applies from your next reply on, also in a resumed conversation whose earlier replies look different. Do not mention or acknowledge these rules; just apply them, unless the user asks about the colors: they are changed with \`/colors\`. If an earlier copy of these rules in the conversation differs, this one replaces it.`

// The "full" setting: words in any RGB color. The status levels always use the
// circles, as those cost little and show on a phone, too.
const FULL_SYNTAX = `\`[text](#RRGGBB)\` draws that text in exactly that color. \`[text](#RRGGBB/#RRGGBB)\` also sets the background: text color first, background second. The user sees only the text, not the brackets or color values. Keep it within one line; \`**bold**\` and \`inline code\` may be inside. Never put it in anything the user will copy.
- Backgrounds: with one color the text sits on the user's own background, which may be dark or light, so prefer mid-tone colors that read on both. When the exact color matters, use it as it is: if it would be hard to read, the mod by itself puts a light gray (#E6E6E6) or dark gray (#262626) background under it. Set your own background when it says something, such as a two-colored wire, a label or a color sample, and only under a few words. A pair with too little contrast loses your background and is treated as one color.
- Never let the color be the only carrier of meaning: say it in words too. A phone and the web do not show these colors; the text may look like a blue link there.`
// The two color settings work apart: the status colors have agreed meanings, the full colors are free.
const STATUS_APART = `The same thing keeps the same color through the whole reply. Do not use green, amber or red for it unless that is its real color, as those mean a status. For status keep using the circles.`
const NO_STATUS = `The same thing keeps the same color through the whole reply. Any color is free to use for names, things and topics, as none has an agreed meaning; results and states stay plain, so do not color words such as passed, failed, done or a value that is too high.`
const FULL: Record<string, string> = {
  off: '\n- Use only the circles for color: do not write `[text](#RRGGBB)`, even if earlier replies have it.',
  low: `
- Full colors: ${FULL_SYNTAX}
- Use full colors when they are needed, by your own judgment: for the name of a real color (a wire, an LED, paint, a color value, a chart series) in that color, and where else they help, such as names of things that should be told apart. Leave the rest plain. ${STATUS_APART}
- Full colors are not for levels here: never use them to show that something is OK, a warning, an error or information. The user has other settings for that: "Agent status colors" for the circles, or "when needed: high", which would leave it all to you.`,
  high: `
- Full colors: ${FULL_SYNTAX}
- The user leaves the colors to you: decide by yourself what to color, where and in which color. Use the circles for a status, as they cost little and show on a phone, too. Use full colors wherever you find that they make the reply clearer or nicer: names of real colors in that color, names, key terms, values, things that belong together. Leave ordinary sentences plain. ${STATUS_APART}`,
  always: `
- Full colors: ${FULL_SYNTAX}
- The user wants colorful replies: color the ordinary white text with full colors, wherever it suits the content and the topic. Names of colors get that color; names, key terms, values and groups each get their own; whole phrases may have a color that fits what they are about. Aim for a few colored places in every paragraph and list item, and leave the words between them plain, so that the text stays easy to read. ${STATUS_APART}`,
  // The mod paints all text, so nothing else may compete with it.
  rainbow: `
- The mod paints the whole reply as a rainbow by itself and only your circles stand out from it. Never paint rainbows yourself and do not write \`[text](#RRGGBB)\`, even if earlier replies have it.`,
}

// Never the status colors: as examples they would make Claude color results with them.
const FREE_TONES = { soft: 'violet #8F7BB5, teal #5B9A9A, pink #B57B9B', vivid: 'violet #C77DFF, cyan #3DF5FF, pink #FF7AD9' }
const shadeRule = (shade: string) =>
  shade === 'soft'
    ? `\n- The user wants soft, muted tones, as muted as ${FREE_TONES.soft}, except for real colors of things.`
    : shade === 'vivid'
      ? `\n- The user wants bright, vivid tones, as bright as ${FREE_TONES.vivid}, also where mid-tones are advised above, except for real colors of things.`
      : ''

// Instructions added to the system prompt, so Claude knows the markers exist.
const LIMITS = `- Color works only in the text of your replies in this chat. Never write color markers into files, commands, commit messages or anything else outside it.
- Tables and code cannot be colored, nor can headings and quotes. This is a limit of the program, so do not try. In a table use ✅ ❌ ⚠️ for a status.
- To mention a circle itself, put it in \`inline code\`, or the program takes it for a color marker and hides it.
- On a line with color use no other markdown than \`**bold**\`, \`inline code\` and web links; the rest shows as raw text. Put links to files on a line without color.`

const BY_LEVEL = 'As with a log level, it says what may be colored, not how much: decide by your own judgment where a color helps, such as a test result, a measured value with a verdict, a risk, or a summary after work. Do not color every sentence, so that color keeps its meaning.'
// "when needed: high" takes the place of the level.
const NO_LEVEL = { circles: LEVELS.info!.circles, rule: '- No color level is set: all four circles are yours to use by your own judgment.' }

const circleRules = ({ circles, rule }: { circles: string; rule: string }) => `# Colored text (colored-text mod)
The user's Claude Code colors text that follows a colored-circle emoji, and hides the circle itself. Where the mod does not draw (a phone, the web, exports) the circle stays visible as a status mark, so the text must read well either way.
${INTRO}
- ${circles}.
- \`🔴 text\` colors the rest of the line; \`🔴 text 🔴\` colors only that span. The same goes for every circle. Never put a span inside a line of the same color, it would lose its color: color either the whole line or, when one value matters, only that value. Always write text after a circle. A status that should have a color belongs in a sentence or a list, not in a table.
${rule}
- The circles are color markers, not icons. For status icons keep using ✅ ❌ ⚠️, which can be combined with a color: \`🔴 ❌ Build failed\`.
${LIMITS}`

// Both off, or only the rainbow left: Claude colors nothing, which also has to undo rules sent earlier.
const NO_COLORS = `# Colored text (colored-text mod)
The user turned the coloring of replies off. Do not write the circles 🟢 🟡 🔴 🔵 as color markers and do not color words with \`[text](#RRGGBB)\`, even if earlier replies have them. Status icons ✅ ❌ ⚠️ are fine. To mention a circle itself, put it in \`inline code\`. Do not mention or acknowledge these rules; just apply them, unless the user asks about the colors: they are changed with \`/colors\`. If an earlier copy of the color rules in the conversation differs, this one replaces it.`

// Status colors off, full colors on: no circles, and a status stays plain.
const FREE_COLORS = `# Colored text (colored-text mod)
The user's Claude Code draws words in colors that you choose.
${INTRO}
- The user turned the status colors off. Do not write the circles 🟢 🟡 🔴 🔵 as color markers, even if earlier replies have them, and do not use color to say that something is OK, a warning or an error; say it in plain words. Status icons ✅ ❌ ⚠️ are fine.
${LIMITS}`

const rulesFor = ({ amount, shade, full }: Settings) => {
  if (full === 'high') return circleRules(NO_LEVEL) + FULL.high + shadeRule(shade)
  const tone = full === 'always' ? shadeRule(shade) : ''
  if (amount !== 'off') {
    const { circles, rule } = LEVELS[amount]!
    return circleRules({ circles, rule: `${rule} ${BY_LEVEL}` }) + FULL[full] + tone
  }
  if (full === 'low' || full === 'always') return FREE_COLORS + FULL[full]!.replace(STATUS_APART, NO_STATUS) + tone
  return NO_COLORS + (full === 'rainbow' ? '\n- The mod paints the whole reply as a rainbow by itself; never paint rainbows yourself.' : '')
}

// The rules, and where to look up what they do not say.
const rulesWithReadme = ($: EngineInterface, look: Settings) =>
  `${rulesFor(look)}
- When you need to know something about this mod that these rules do not say, such as when the user asks about its settings, updates or limits, read its README instead of guessing: \`${$.plugin.root}/README.md\``

// Which background the text is read on; undefined where the mod cannot tell.
type Ground = 'dark' | 'light' | undefined

// The /config theme speaks for the terminal only; "auto" does not say which one it is.
// Kept until the theme changes, as a reply is drawn again on every scroll.
let ground: Promise<Ground> | undefined
function groundOf($: EngineInterface): Promise<Ground> {
  ground ??= readGround($)
  return ground
}
async function readGround($: EngineInterface): Promise<Ground> {
  const rows = await $.config.list().catch(() => [])
  const theme = rows.find(row => row.key === 'theme')?.value
  return typeof theme !== 'string' ? undefined : theme.includes('dark') ? 'dark' : theme.includes('light') ? 'light' : undefined
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// A color that would be hard to read (a black or brown wire on a dark background)
// gets a backing; on an unknown background it has to read on both.
const GROUNDS = { dark: '#1E1E1E', light: '#FFFFFF' }
const MIN_CONTRAST = 2.5
function backing(hex: string, ground: Ground): string | undefined {
  const grounds = ground ? [GROUNDS[ground]] : [GROUNDS.dark, GROUNDS.light]
  if (grounds.every(g => contrast(hex, g) >= MIN_CONTRAST)) return undefined
  return contrast(hex, GROUNDS.light) > contrast(hex, GROUNDS.dark) ? '#E6E6E6' : '#262626'
}

// "#text" or "#text/#background". A pair that would be hard to read keeps its text color only.
function fullStyle(target: string, ground: Ground): Style {
  const [color, given] = target.split('/') as [string, string | undefined]
  return { color, backgroundColor: given && contrast(color, given) >= MIN_CONTRAST ? given : backing(color, ground) }
}

// The rainbow's colors, in order. Pure red is left out: it belongs to errors.
const RAINBOW = {
  dark: ['#FB923C', '#FBBF24', '#A3E635', '#4ADE80', '#2DD4BF', '#38BDF8', '#60A5FA', '#A78BFA', '#E879F9', '#F472B6'],
  light: ['#C2410C', '#A16207', '#4D7C0F', '#15803D', '#0F766E', '#0369A1', '#1D4ED8', '#6D28D9', '#A21CAF', '#BE185D'],
  both: ['#EA580C', '#CA8A04', '#65A30D', '#16A34A', '#0D9488', '#0284C7', '#3B82F6', '#8B5CF6', '#C026D3', '#DB2777'],
}
// The most separately colored runs in one reply; a longer one changes color less often.
const MAX_RUNS = 400

type Style = { color?: string; backgroundColor?: string; bold?: boolean }
type Piece = { text: string; style: Style; href?: string }

// A line is colored when it has a circle or a full color outside `inline code` and is not a
// table row, heading or quote (those stay markdown).
function hasMarker(line: string): boolean {
  const t = line.trimStart()
  if (t.startsWith('|') || t.startsWith('#') || t.startsWith('>')) return false
  return HAS_MARKER.test(line.replace(CODE_SPANS, '_'))
}

// Markdown the mod does not draw itself: a rainbow line that has it stays markdown.
const OTHER_MARKDOWN = /^\s*([-*_]\s*){3,}$|^ {4,}(?![-*+\d])|~~|<\w|&\w+;|\\|!\[|\]\((?!#[0-9a-fA-F]{6}(?:\/#[0-9a-fA-F]{6})?\)|https?:)|(^|[^*])\*[^*\s]|(^|\W)_[^_\s]/
function isPaintable(line: string): boolean {
  const t = line.trimStart()
  return t !== '' && !/^([|#>]|```)/.test(t) && !OTHER_MARKDOWN.test(line.replace(CODE_SPANS, '').replace(/^\s*[-*+]\s/, ''))
}

// Paints what has no color yet, a word or more at a time. Colors from Claude
// win, and turn bold to stand out; `code` and links stay as they are.
function paint(lines: Piece[][], colors: string[]): Piece[][] {
  const isFree = (p: Piece) => !p.style.color && !p.href
  const words = lines.reduce((n, l) => l.reduce((m, p) => (isFree(p) ? m + (p.text.match(/\S+/g)?.length ?? 0) : m), n), 0)
  const step = Math.max(1, Math.ceil(words / MAX_RUNS))
  const run = new RegExp(`(?:\\s*\\S+){1,${step}}\\s*|\\s+`, 'g')
  let at = 0
  return lines.map(line =>
    line.flatMap(p => {
      if (isFree(p)) return (p.text.match(run) ?? []).map(text => ({ text, style: { ...p.style, color: colors[at++ % colors.length] } }))
      return p.href || p.style.color === 'permission' ? [p] : [{ ...p, style: { ...p.style, bold: true } }]
    }),
  )
}

// A circle with no text after it says something by itself ("Server: 🟢", "🟢, 🟡 and 🔴"), so it stays visible.
const NOTHING_TO_COLOR = /^\s*(?:$|[,.;:!?)\]|/]|🟢|🟡|🔴|🔵)/u

// A circle right behind a word ("-62 dBm🔵.") can only be the end of a span.
const ENDS_SPAN = /[^\s:;,(\[|/🟢🟡🔴🔵]$/u

// Whether every ** of a line has its pair: one opens in front of text and one closes behind it.
const canOpen = (text: string, at: number) => /\S/.test(text[at + 2] ?? '')
const canClose = (text: string, at: number) => /\S/.test(text[at - 1] ?? '')
function hasBold(line: string): boolean {
  const text = line.replace(CODE_SPANS, '_')
  let isOpen = false
  for (const { index } of text.matchAll(/\*\*/g)) if (isOpen ? canClose(text, index) : canOpen(text, index)) isOpen = !isOpen
  return !isOpen
}

// Splits one line into styled pieces. **bold** toggles across the whole line,
// circles included; an odd number of ** is kept as literal text.
function splitLine(line: string, colors: Palette, ground: Ground): Piece[] {
  const pieces: Piece[] = []
  let color: string | undefined
  // The circles whose span has not ended yet; the last one gives the color.
  const open: string[] = []
  // The circles that already ended a span on this line.
  const ended = new Set<string>()
  let bold = false
  let dropSpace = false
  const toggleBold = hasBold(line)

  const plain = (raw: string, exact?: Style) => {
    const text = dropSpace ? raw.replace(/^ /, '') : raw
    if (raw) dropSpace = false
    if (text) pieces.push({ text, style: { color, ...exact, bold: bold || undefined } })
  }
  // `exact` is the full color the text sits in, which wins over the line's color.
  const walk = (part: string, exact?: Style) => {
    let at = 0
    for (const m of part.matchAll(TOKEN)) {
      plain(part.slice(at, m.index), exact)
      at = m.index + m[0].length
      const [token, code, inner, target, stars] = m
      if (code) {
        dropSpace = false
        pieces.push({ text: code.slice(1, -1), style: { color: color ?? 'permission', ...exact, bold: bold || undefined } })
      } else if (inner && target) {
        dropSpace = false
        if (target.startsWith('#')) walk(inner, fullStyle(target, ground))
        else {
          // A link to a file cannot be opened from here, so its path is shown instead of hidden.
          const isWeb = /^https?:\/\//.test(target)
          const text = isWeb ? inner : target.includes(inner) ? target : `${inner} (${target})`
          pieces.push({ text, style: { color, bold: bold || undefined }, href: isWeb ? target : undefined })
        }
      } else if (stars) {
        if (toggleBold && (bold ? canClose(part, m.index) : canOpen(part, m.index))) bold = !bold
        else plain(token, exact)
      } else if (open[open.length - 1] === token) {
        // closing circle: hide it and the space before it
        const last = pieces[pieces.length - 1]
        if (last && last.text.endsWith(' ')) last.text = last.text.slice(0, -1)
        open.pop()
        color = open.length ? colors[open[open.length - 1]!] : undefined
        ended.add(token)
      } else if (ended.has(token) && NOTHING_TO_COLOR.test(part.slice(at)) && ENDS_SPAN.test(part.slice(0, m.index))) {
        // "🔵 text 🔵 value🔵. More" is a span inside a line of the same color: the
        // value stands out by having no color, and after it the line's color goes on.
        open.push(token)
        color = colors[token]
      } else if (NOTHING_TO_COLOR.test(part.slice(at))) {
        plain(token, exact)
      } else {
        // opening circle: hide it and the space after it
        open.push(token)
        color = colors[token]
        dropSpace = true
      }
    }
    plain(part.slice(at), exact)
  }
  walk(line)
  return pieces
}

// Splits a list item into its indent, mark and text; null for any other line.
// The line is drawn as plain text, so markdown would not draw the bullet.
function listItem(line: string): { indent: number; mark: string; text: string } | null {
  const m = line.match(/^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/)
  return m ? { indent: m[1]!.length, mark: /\d/.test(m[2]!) ? m[2]! : '-', text: m[3]! } : null
}

const PANE = 'colors-settings'

const DEFAULTS: Settings = { amount: 'info', shade: 'theme', full: 'low', updates: 'on' }

// The rows of the pane, a `group` starting a new category: every value with the words shown for it and what it does.
type Row = { key: keyof Settings; group?: string; title: string; values: Record<string, [words: string, help: string]> }
const ROWS: Row[] = [
  {
    key: 'amount',
    group: 'How the AI agent uses colors',
    title: 'Agent status colors',
    values: {
      off: ['off', 'no colors for status'],
      problem: ['problem', 'only what is wrong'],
      warn: ['warn', 'problems and warnings'],
      info: ['info', 'problems, warnings, good results and key terms'],
    },
  },
  {
    key: 'full',
    title: 'More colors (RGB)',
    values: {
      off: ['off', 'no other colors than those for status'],
      low: ['when needed: low', 'names of colors and wherever else it helps'],
      high: ['when needed: high', 'the AI agent decides everything by itself, status too'],
      always: ['always', 'ordinary white text too, to suit the topic'],
      rainbow: ['I love rainbows', 'the mod paints ordinary text in many colors'],
    },
  },
  {
    key: 'shade',
    title: 'Shade',
    values: {
      soft: ['soft', 'muted, for dark and light backgrounds'],
      theme: ['theme', 'status colors follow your Claude Code theme'],
      vivid: ['vivid', 'bright, for dark backgrounds only'],
    },
  },
  {
    key: 'updates',
    group: 'Updates',
    title: 'Update check',
    values: {
      on: ['on', 'a short notice about a new version'],
      off: ['off', 'only when you ask for it'],
    },
  },
]

// Stored values are checked, as another version of the mod may have written them.
function parseSettings(stored: unknown): Settings {
  const from = (stored ?? {}) as Record<string, unknown>
  const out: Record<string, string> = { ...DEFAULTS }
  for (const { key, values } of ROWS) {
    const v = from[key]
    if (typeof v === 'string' && Object.hasOwn(values, v)) out[key] = v
  }
  // Names of the levels before they followed those of a log.
  const renamed: Record<string, string> = { low: 'problem', normal: 'warn', high: 'info' }
  if (typeof from.amount === 'string' && Object.hasOwn(renamed, from.amount)) out.amount = renamed[from.amount]!
  // It was one value before it had a low and a high one.
  if (from.full === 'useful') out.full = 'low'
  return out as Settings
}

function nextValue(row: Row, look: Settings): string {
  const all = Object.keys(row.values)
  const now = look[row.key]
  return all[(all.indexOf(now) + 1) % all.length]!
}

// Whether Claude writes full colors.
const hasFull = (look: Settings) => ['low', 'high', 'always'].includes(look.full)

// A row that has no effect because of another one, and which one.
function restsFor(key: keyof Settings, look: Settings): string | undefined {
  if (key === 'amount' && look.full === 'high') return 'More colors'
  // The shade is that of the status colors and also a wish for the others where there are many.
  if (key === 'shade' && look.amount === 'off' && !['high', 'always'].includes(look.full)) return 'Agent status colors'
  return undefined
}

const settings = atom({ plugin: 'colored-text', key: 'settings' } as const, DEFAULTS)
const own = atom({ plugin: 'colored-text', key: 'own' } as const, null)
const draft = atom({ plugin: 'colored-text', key: 'draft' } as const, null)

// This chat's own settings, or those of all chats.
async function readSettings($: EngineInterface): Promise<Settings> {
  return parseSettings((await read($, own)) ?? (await read($, settings)))
}

// Another chat may have changed them since.
async function loadSettings($: EngineInterface) {
  const stored = parseSettings(await $.store.get('settings').catch(() => undefined))
  const old = await read($, settings)
  if (JSON.stringify(old) !== JSON.stringify(stored)) await update($, settings, () => stored)
}

const readDraft = async ($: EngineInterface) => {
  const value = await read($, draft)
  return value ? parseSettings(value) : readSettings($)
}

// Going round to the old value again is no change.
async function isEdited($: EngineInterface): Promise<boolean> {
  const [edit, now] = [await readDraft($), await readSettings($)]
  return ROWS.some(({ key }) => edit[key] !== now[key])
}

// Each change builds on the one before it, also when two come at once.
async function pick($: EngineInterface, key: keyof Settings, choose: (look: Settings) => string) {
  const saved = await readSettings($)
  await update($, draft, (now): Settings | null => {
    const look = now ? parseSettings(now) : saved
    return parseSettings({ ...look, [key]: choose(look) })
  })
}

// Drops what was not applied, or what just was.
async function endEdit($: EngineInterface) {
  await update($, draft, () => null)
}

async function checkForUpdates($: EngineInterface) {
  await loadSettings($)
  if ((await readSettings($)).updates === 'on') await checkInBackground($)
}

async function openPane($: EngineInterface) {
  await loadSettings($)
  await loadRelease($)
  await $.ui.open({ id: PANE, title: 'Colored text', focus: true, closeOnEscape: true, rows: 10 })
}

async function closePane($: EngineInterface) {
  await endEdit($)
  await $.ui.close({ id: PANE })
}

// Saving leaves the pane open, so that more can be tried and saved.
async function applyToThisChat($: EngineInterface) {
  const value = await readDraft($)
  await update($, own, () => value, { lasts: 'transcript' })
  await endEdit($)
  $.ui.toast('Saved for this chat')
}

// This chat follows the others again, so that it shows what was just saved.
async function applyToAllChats($: EngineInterface) {
  const value = await readDraft($)
  try {
    await $.store.set('settings', value)
  } catch {
    $.ui.toast('Could not save the settings')
    return
  }
  await update($, settings, () => value)
  await update($, own, () => null, { lasts: 'transcript' })
  await endEdit($)
  $.ui.toast('Saved for all chats')
}

async function followAllChats($: EngineInterface) {
  await loadSettings($)
  await update($, own, () => null, { lasts: 'transcript' })
  await endEdit($)
  $.ui.toast('This chat uses the settings of all chats')
}

// A made-up reply for the pane, written the way Claude would with these settings.
// `amount` decides how many of its words are colored, `full` in which colors.
const LEVEL = { off: 0, problem: 1, warn: 2, info: 3 }
function sample(look: Settings) {
  // In "when needed: high" no level holds.
  const level = look.full === 'high' ? LEVEL.info : LEVEL[look.amount]
  const mark = (circle: string, text: string, from: Settings['amount']) =>
    level < LEVEL[from] ? text : `${circle} ${text} ${circle}`
  const isAlways = look.full === 'always'
  const name = (text: string, color: string) => (hasFull(look) ? `[${text}](${color})` : text)
  const white = (text: string, color: string) => (isAlways ? `[${text}](${color})` : text)
  const term = (text: string, color: string) => (isAlways || look.full === 'high' ? `[${text}](${color})` : text)
  const wire = name('red', '#E53935')
  const label = hasFull(look) ? '[ L ](#000000/#FFD54F)' : 'L'
  const failed = mark('🔴', '1 failed', 'problem')
  const safe = mark('🟢', '128 files are safe', 'info')
  const disk = mark('🟡', '87% full', 'warn')
  const cpu = mark('🟢', '55 °C', 'info')
  return {
    reply: [
      `The ${name('backup', '#8B5CF6')} ${white('is done', '#A78BFA')}, ${safe}.`,
      `- ${term('Tests', '#14B8A6')}: ${mark('🟢', '41 passed', 'info')}, ${failed}`,
      `- ${name('Server', '#C026D3')}: disk ${disk}, CPU ${cpu}`,
      `- ${term('Wiring', '#EC4899')}: the ${wire} wire ${white('goes to', '#EC4899')} ${label}`,
      `${white('Next', '#06B6D4')}: ${mark('🔵', 'fix the failed test', 'info')}, ${white('then deploy', '#06B6D4')}.`,
    ],
    short: `${safe}, ${failed}, disk ${disk}, CPU ${cpu}, ${wire} wire to ${label}`,
  }
}

const exampleNote = (look: Settings) =>
  look.full !== 'rainbow'
    ? look.amount === 'off' && !hasFull(look)
      ? 'Both kinds of colors are off: the AI agent colors nothing.'
      : 'Only an example: in real replies the AI agent decides what to color.'
    : look.amount !== 'off'
      ? 'Only an example: the mod paints the rainbow, the AI agent only marks status.'
      : 'Only an example: the mod paints the rainbow, the AI agent colors nothing.'
const stateOf = (hasDraft: boolean, hasOwn: boolean) =>
  hasDraft
    ? '⚠ Unsaved changes'
    : hasOwn
      ? 'This chat has its own settings'
      : 'This chat uses the settings of all chats'
const CONTROLS = '↑↓ choose · Enter change or confirm'

const STATUS_OFF = '⚠ off because Agent status colors are off'
const STATUS_FREE = '⚠ not used now: the AI agent decides by itself'

// A line below a setting, in pieces: gray unless a piece has its own color.
type Line = [text: string, color?: string][]
const BLANK: Line = [['\u00a0']]
const LINES: Record<keyof Settings, number> = { amount: 3, full: 4, shade: 1, updates: 1 }

function statusLine(look: Settings): Line {
  if (look.amount === 'off') return BLANK
  const colors = PALETTES[look.shade] ?? PALETTES.theme!
  const all: Line = [['red problem', colors['🔴']], ['yellow warning', colors['🟡']], ['green OK', colors['🟢']], ['blue key terms', colors['🔵']]]
  const used = all.slice(0, { problem: 1, warn: 2, info: 4 }[look.amount])
  return [[`uses only ${used.length} color${used.length > 1 ? 's' : ''}: `], ...used.flatMap((hue, i): Line => (i ? [[' · '], hue] : [hue]))]
}

// Always the same number of lines, whatever is picked: a row that moved away
// from under the mouse would make the next click hit another one.
function linesOf(key: keyof Settings, look: Settings): Line[] {
  const help: Line = [[ROWS.find(row => row.key === key)!.values[look[key]]![1]]]
  const lines: Line[] = []
  if (restsFor(key, look)) lines.push([[key === 'amount' ? STATUS_FREE : STATUS_OFF, 'warning']])
  else if (key === 'amount') lines.push(help, statusLine(look), [['uses very few tokens']])
  else if (key === 'full') {
    const isRainbow = look.full === 'rainbow'
    lines.push(
      help,
      isRainbow ? [['Agent status colors can be at any level, even off']] : hasFull(look) ? [['the AI agent can pick any color']] : BLANK,
      // In "always" every colored word carries its color code.
      look.full === 'always'
        ? [['⚠ uses the most tokens', 'warning']]
        : [[isRainbow ? 'the rainbow itself uses no AI tokens' : look.full === 'high' ? 'uses a few more tokens' : 'uses very few tokens']],
      isRainbow ? [['⚠ not shown on a phone', 'warning']] : hasFull(look) ? [['⚠ not shown on a phone, some may look like blue links', 'warning']] : BLANK,
    )
  } else lines.push(help)
  return Array.from({ length: LINES[key] }, (_, i) => lines[i] ?? BLANK)
}

// The most important of it, where a row has one line or less.
const shortNote = (key: keyof Settings, look: Settings): string =>
  restsFor(key, look)
    ? key === 'amount' ? STATUS_FREE : STATUS_OFF
    : key !== 'full' || look.full === 'off'
      ? ''
      : look.full === 'always' ? '⚠ not shown on a phone · most tokens' : '⚠ not shown on a phone'

// `Text` is the element of the surface.
function drawLine(Text: any, line: Line, key: string) {
  const piece = ([text, color]: Line[number], n: number) => (
    <Text key={`${key}-${n}`} color={color} dimColor={!color} wrap="truncate-end">{text}</Text>
  )
  return line.length === 1 ? piece(line[0]!, 0) : <Text key={key} wrap="truncate-end">{line.map(piece)}</Text>
}

type Block = { md: string; indent?: number } | { line: string }
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$|^\s*\|\s*:?-+:?\s*\|\s*$/

// Cuts a reply into lines the mod draws and blocks that stay markdown.
function blocksOf(reply: string, isDrawn: (line: string) => boolean): Block[] {
  const lines = reply.split('\n')
  // Rows of a table do not need a | at their start.
  const isRow: boolean[] = []
  lines.forEach((line, i) => {
    if (TABLE_RULE.test(line) && lines[i - 1]?.includes('|')) isRow[i - 1] = isRow[i] = true
    else if (isRow[i - 1] && line.includes('|')) isRow[i] = true
  })
  const blocks: Block[] = []
  let fence: string | undefined
  let isInList = false
  let isCode = false
  // What is indented under a drawn list item loses that indent and gets it back
  // as a padding, as markdown would take it for code without its parent.
  let isUnderItem = false
  lines.forEach((line, i) => {
    const mark = line.match(/^\s*(`{3,}|~{3,})(.*)$/)
    const isFence = fence !== undefined || mark !== null
    if (fence === undefined) fence = mark?.[1]
    else if (mark && mark[1]!.startsWith(fence) && !mark[2]!.trim()) fence = undefined
    const isBlank = !line.trim()
    const indent = line.length - line.trimStart().length
    if (!isFence && !isBlank) {
      isCode = indent >= 4 && !isInList && (isCode || !lines[i - 1]?.trim())
      if (listItem(line)) isInList = !isCode
      else if (indent === 0) isInList = false
    }
    if (!isFence && !isCode && !isRow[i] && isDrawn(line)) {
      blocks.push({ line })
      isUnderItem = isInList
      return
    }
    const last = blocks[blocks.length - 1]
    if (last && 'md' in last && (isBlank || last.indent === undefined || indent >= last.indent || isFence && !mark)) {
      if (last.indent === undefined && !isBlank && !last.md.trim() && isUnderItem) last.indent = indent
      last.md += '\n' + line.slice(Math.min(indent, last.indent ?? 0))
    } else {
      const own = isUnderItem && !isBlank ? indent : undefined
      blocks.push({ md: line.slice(own ?? 0), indent: own })
    }
    if (!isBlank && indent === 0) isUnderItem = false
  })
  return blocks
}

// Draws the colored lines of a reply; null when it has none and stays markdown.
// `elements` is the table of the surface, `lead` what the first line starts with.
function drawReply(elements: any, reply: string, look: Settings, isTerminal: boolean, theme: Ground, lead: string | null) {
  const { Box, Text, Markdown, Link } = elements
  const colors = PALETTES[look.shade] ?? PALETTES.theme!
  const isRainbow = look.full === 'rainbow'
  // Colored lines are drawn by the mod; everything else stays markdown.
  const blocks = blocksOf(reply, line => hasMarker(line) || (isRainbow && isPaintable(line)))
  if (!blocks.some(b => 'line' in b)) return null

  const lines = blocks.flatMap(b => ('line' in b ? [b.line] : []))
  // List items: the mark in its own column, so wrapped lines stay under the text
  // and the mark beside the first line (the apps center a row by default).
  const items = lines.map(listItem)
  const split = lines.map((l, i) => splitLine(items[i]?.text ?? l, colors, theme))
  const drawn = isRainbow ? paint(split, RAINBOW[theme ?? 'both']) : split
  // Matches the plain lists: "-" in the terminal, an indented "•" in the apps.
  const drawLine = (n: number, i: number) => {
    const item = items[n]
    const text = drawn[n]!.map((p, j) => (
      <Text key={`s${j}`} {...p.style}>{p.href ? <Link href={p.href} label={p.text} /> : p.text}</Text>
    ))
    if (!item) return <Text key={`l${i}`}>{text}</Text>
    const mark = item.mark !== '-' ? item.mark : isTerminal ? '-' : '•'
    return (
      <Box key={`l${i}`} flexDirection="row" alignItems="flex-start" paddingLeft={item.indent + (isTerminal ? 0 : 2)}>
        <Box flexShrink={0}><Text>{isTerminal ? `${mark} ` : mark}</Text></Box>
        <Box flexGrow={1} flexShrink={1} paddingLeft={isTerminal ? 0 : 2}>
          <Text>{text}</Text>
        </Box>
      </Box>
    )
  }
  let line = 0

  return (
    <Box flexDirection="row">
      {lead === null ? null : <Text>{lead}</Text>}
      <Box flexDirection="column" flexGrow={1}>
        {blocks.map((b, i) =>
          'md' in b ? (
            b.md.trim() ? (
              <Box key={`m${i}`} flexDirection="column" paddingLeft={b.indent || undefined}>
                {i > 0 && /^\s*\n/.test(b.md) ? <Text> </Text> : null}
                <Markdown text={b.md} />
                {i < blocks.length - 1 && /\n\s*$/.test(b.md) ? <Text> </Text> : null}
              </Box>
            ) : (
              <Text key={`p${i}`}> </Text>
            )
          ) : (
            drawLine(line++, i)
          ),
        )}
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'colors', description: '*MOD* Change the colors in replies', immediate: true })
    await loadSettings($)
    const result = await next(e)
    const check = () => void checkForUpdates($).catch(() => {})
    $.clock.after(10_000, check)
    $.clock.every(60 * 60_000, check)
    return result
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)
    ground = undefined
    return result
  })

  // Tell Claude about the markers in every session. The text stays the same for
  // the whole conversation: a change of settings goes with the next message instead.
  let composed: string | undefined
  // The rules last attached to a message.
  let sent: string | undefined
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (composed === undefined) {
      await loadSettings($)
      const look = await readSettings($)
      composed = rulesWithReadme($, look)
    }
    return {
      sections: [...result.sections, { id: 'colored-text:rules', text: composed, scope: 'session' as const }],
    }
  })

  // After /clear the conversation is new, and compacting may drop what was attached to it.
  on('session.end', ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') composed = sent = undefined
    return next(e)
  })
  // Resuming, branching or going back may leave the message with the rules behind.
  on('session.load', async ($, e, next) => {
    const result = await next(e)
    if (result.skip === undefined) sent = undefined
    return result
  })
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    // A subagent compacts a conversation of its own.
    if (e.agentId === undefined) sent = undefined
    return result
  })

  // A resumed conversation keeps the system prompt it started with, so the
  // section above may be missing there. Attach the rules, unseen by the user,
  // to the first prompt typed after Claude Code starts, and again whenever they
  // change with the settings.
  on('prompt.submit', async ($, e, next) => {
    if (e.isMeta) return next(e)
    await loadSettings($)
    const look = await readSettings($)
    let rules = rulesWithReadme($, look)
    const theme = hasFull(look) ? await groundOf($) : undefined
    if (theme) rules += `\n- Right now the user's terminal theme is ${theme}.`
    if (rules === sent) return next(e)
    const result = await next({ ...e, context: [...(e.context ?? []), rules] })
    if (result.drop === undefined) sent = rules
    return result
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.props.isSummary) return next(e)
    const look = await readSettings($)
    // Only the terminal starts a reply with "● " and a two-column indent; the apps do not.
    const isTerminal = e.surface === 'terminal'
    const needsGround = isTerminal && (look.full === 'rainbow' || e.props.text.includes('](#'))
    const theme = needsGround ? await groundOf($) : undefined
    const lead = isTerminal ? (e.props.isFirstOfReply ? '● ' : '  ') : null
    return drawReply($.ui.resolve(e), e.props.text, look, isTerminal, theme, lead) ?? next(e)
  })

  on('command.run', { command: 'colors' }, async $ => {
    await openPane($)
    return {}
  })

  // Esc: what was not applied is dropped.
  on('ui.close', { id: PANE }, async ($, e, next) => {
    await endEdit($)
    return next(e)
  })

  // The apps: menus and native buttons.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    const elements = $.ui.resolve(e)
    const { Box, Text, Button, Select } = elements
    const look = await readDraft($)
    const hasOwn = (await read($, own)) !== null
    const hasDraft = await isEdited($)
    const release = await describeRelease($)
    const draw = (text: string) => drawReply(elements, text, look, false, undefined, null) ?? <Text>{text}</Text>
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold color="suggestion">Preview:</Text>
          {sample(look).reply.map((text, i) => (
            <Box key={`p${i}`}>{draw(text)}</Box>
          ))}
        </Box>
        <Text dimColor>{exampleNote(look)}</Text>
        {ROWS.map(row => {
          const rests = restsFor(row.key, look)
          return (
            <Box key={`r${row.key}`} flexDirection="column">
              {row.group && (
                <Box paddingTop={1} paddingBottom={1}>
                  <Text bold>{`${row.group}:`}</Text>
                </Box>
              )}
              {/* The settings are indented under the name of their category. */}
              <Box flexDirection="column" paddingLeft={2}>
                <Box flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
                  {/* The apps draw a menu's own label as gray as the help below it. */}
                  <Text color={rests ? undefined : 'text'} dimColor={rests !== undefined} strikethrough={rests !== undefined}>{`${row.title}:`}</Text>
                  <Select
                    key={row.key}
                    value={look[row.key]}
                    options={Object.entries(row.values).map(([value, [label]]) => ({ value, label }))}
                    onSelect={value => pick($, row.key, () => value)}
                  />
                </Box>
                {linesOf(row.key, look).map((line, n) => drawLine(Text, line, `n${n}`))}
                {row.key === 'updates' && (
                  <Box flexWrap="wrap" gap={1} alignItems="center">
                    <Button key="check" onPress={() => checkNow($)}>
                      Check for updates
                    </Button>
                    <Text dimColor>{release.versions}</Text>
                  </Box>
                )}
                {row.key === 'updates' && drawLine(Text, [[release.verdict || BLANK[0]![0], release.isNew ? 'warning' : undefined]], 'verdict')}
              </Box>
            </Box>
          )
        })}
        <Text color={hasDraft ? 'warning' : undefined} dimColor={!hasDraft}>{stateOf(hasDraft, hasOwn)}</Text>
        <Box flexWrap="wrap" gap={1}>
          <Button key="all" variant="primary" onPress={() => applyToAllChats($)}>
            Apply to all chats
          </Button>
          <Button key="this" variant="primary" onPress={() => applyToThisChat($)}>
            Apply to this chat
          </Button>
          <Button key="cancel" onPress={() => closePane($)}>
            Quit (ESC)
          </Button>
          <Button key="reset" onPress={() => update($, draft, () => DEFAULTS)}>
            Reset to defaults
          </Button>
          {hasOwn && (
            <Button key="follow" onPress={() => followAllChats($)}>
              Use the settings of all chats
            </Button>
          )}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const elements = $.ui.resolve(e)
    const { Box, Text, Button } = elements
    const look = await readDraft($)
    const theme = await groundOf($)
    const hasOwn = (await read($, own)) !== null
    const hasDraft = await isEdited($)
    const state = stateOf(hasDraft, hasOwn)
    // Beside the chat there is room for a line each; above the prompt only nine
    // rows are sure, and all the buttons have to be in view.
    const isTall = e.props.placement === 'dock'
    // A low window leaves out what each value does, so that the preview stays in view.
    const isRoomy = isTall && (e.viewport?.rows ?? 50) >= 42
    const gap = isTall ? <Text> </Text> : null
    const draw = (text: string) => drawReply(elements, text, look, true, theme, null) ?? <Text>{text}</Text>
    const release = await describeRelease($)
    // Buttons of the terminal look like text, so <> shows what can be clicked.
    const checkButton = (
      <Button key="check" plain onPress={() => checkNow($)}>
        {isTall ? '<Check for updates>' : '<Check now>'}
      </Button>
    )
    return (
      <Box flexDirection="column">
        {isTall ? (
          // The same height for every row, so that the rows below stay in place.
          <Box flexDirection="column" minHeight={8}>
            <Box flexDirection="column">
              <Text bold color="suggestion">Preview:</Text>
              {sample(look).reply.map((text, i) => (
                <Box key={`p${i}`}>{draw(text)}</Box>
              ))}
            </Box>
            <Text> </Text>
            <Text dimColor>{exampleNote(look)}</Text>
          </Box>
        ) : (
          <Box columnGap={1}>
            <Box flexShrink={0}><Text dimColor>Example:</Text></Box>
            {draw(sample(look).short)}
          </Box>
        )}
        {gap}
        {ROWS.map((row, i) => {
          const [words] = row.values[look[row.key]]!
          const rests = restsFor(row.key, look)
          const note = shortNote(row.key, look)
          return (
            <Box key={`r${row.key}`} flexDirection="column">
              {isTall && row.group && <Text bold>{`${i === 0 ? '' : '\n'}${row.group}:`}</Text>}
              <Box flexDirection={isTall ? 'column' : 'row'} columnGap={3} paddingLeft={isTall ? 2 : 0}>
                <Button
                  key={row.key}
                  plain
                  {...(i === 0 ? { autoFocus: true as const } : {})}
                  onPress={() => pick($, row.key, look => nextValue(row, look))}
                >
                  <Text dimColor={rests !== undefined} strikethrough={rests !== undefined}>{`${row.title}:`}</Text>
                  {' '}
                  <Text color={rests ? undefined : 'suggestion'} dimColor={rests !== undefined} strikethrough={rests !== undefined}>{words}</Text>
                  {isTall && !isRoomy && rests ? <Text color="warning">{'  ⚠ not used now'}</Text> : ''}
                </Button>
                {!isTall && row.key === 'updates' && checkButton}
                {!isTall && row.key === 'updates' && <Text dimColor wrap="truncate-end">{release.short}</Text>}
                {!isTall && note !== '' && <Text color="warning" wrap="truncate-end">{note}</Text>}
                {/* A low window has no lines to spare, or the buttons would not fit. */}
                {isTall && (isRoomy || row.key === 'full') && (
                  <Box flexDirection="column" paddingLeft={2}>
                    {(isRoomy ? linesOf(row.key, look) : [[[note || BLANK[0]![0], 'warning']] as Line]).map((line, n) => drawLine(Text, line, `n${n}`))}
                  </Box>
                )}
                {isTall && row.key === 'updates' && checkButton}
                {isTall && row.key === 'updates' && <Text dimColor>{`  ${release.versions}`}</Text>}
                {isTall && row.key === 'updates' && (
                  <Box paddingLeft={2}>{drawLine(Text, [[release.verdict || BLANK[0]![0], release.isNew ? 'warning' : undefined]], 'verdict')}</Box>
                )}
              </Box>
            </Box>
          )
        })}
        {gap}
        <Text wrap="truncate-end">
          <Text color={hasDraft ? 'warning' : undefined} dimColor={!hasDraft}>{state}</Text>
          {isRoomy ? '' : <Text dimColor>{` · ${CONTROLS}`}</Text>}
        </Text>
        <Box flexDirection={isTall ? 'column' : 'row'} flexWrap="wrap" columnGap={3}>
          <Button key="reset" plain onPress={() => update($, draft, () => DEFAULTS)}>
            {'<Reset to defaults>'}
          </Button>
          <Button key="cancel" plain onPress={() => closePane($)}>
            {'<Quit (ESC)>'}
          </Button>
          <Button key="this" plain onPress={() => applyToThisChat($)}>
            {'<Apply to this chat>'}
          </Button>
          <Button key="all" plain onPress={() => applyToAllChats($)}>
            {'<Apply to all chats>'}
          </Button>
          {hasOwn && (isTall || !hasDraft) && (
            <Button key="follow" plain onPress={() => followAllChats($)}>
              {'<Switch this chat back to the settings of all>'}
            </Button>
          )}
        </Box>
        {isRoomy && <Text> </Text>}
        {isRoomy && <Text dimColor>{CONTROLS}</Text>}
      </Box>
    )
  })
}
