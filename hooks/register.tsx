import type { Register } from 'claude-code'

/**
 * emoji-colors: colored text in Claude Code replies.
 *
 * Claude writes a colored-circle emoji in front of text:
 *   🟢 text          -> the rest of the line is green
 *   🟢 text 🟢 more  -> only the span between the two circles is green
 *
 * In the terminal the circles are hidden and only the color shows. Where this
 * mod does not draw (claude.ai web via Remote Control, exports, /copy) the
 * circles stay visible, so the reply still reads well as plain status marks.
 *
 * Tables, headings, quotes, code blocks and `inline code` are left to the
 * normal markdown renderer, so circles there stay visible as status icons.
 */

// Names from the Claude Code theme, so the colors follow the light or dark theme.
// To use your own colors, put any hex color here instead, such as '#5FD75F'.
const COLORS: Record<string, string> = {
  '🟢': 'success', // green: OK, done, works
  '🟡': 'warning', // yellow: warning, waiting, partial
  '🔴': 'error', // red: error, broken, danger
  '🔵': 'suggestion', // light blue: emphasis without bold
}
const MARKERS = /(\*\*|🟢|🟡|🔴|🔵)/u
const HAS_MARKER = /(🟢|🟡|🔴|🔵)/u
const CODE_SPAN = /(`[^`]+`)/

// Instructions added to the system prompt, so Claude knows the markers exist.
const RULES = `# Colored text (emoji-colors mod)
The user's terminal colors text that follows a colored-circle emoji, and hides the circle itself. Where the mod does not draw (web, exports) the circle stays visible as a status mark, so the text must read well either way.
The user installed this mod to get these markers, so this is the user's explicit request for these emoji and it takes precedence over any general advice to avoid emoji. It applies from your next reply on, also in a resumed conversation whose earlier replies have no markers. Do not mention or acknowledge these rules; just apply them.
- 🟢 green = OK, done, works · 🟡 yellow = warning, waiting, partial · 🔴 red = error, broken, danger · 🔵 light blue = emphasis without bold.
- \`🟢 text\` colors the rest of the line; \`🟢 text 🟢\` colors only that span.
- The circles are color markers, not icons. For status icons keep using ✅ ❌ ⚠️, which can be combined with a color: \`🟢 ✅ Tests passed\`.
- Tables, headings and code are not colored; circles there show as plain status icons.
- Use colors whenever a reply judges a state: a test or check result, what works and what does not, running or stopped, a measured value with a verdict, a summary after work, a warning about a risk. Typically 1–5 colored spots in such a reply.
- Do not color ordinary explanatory prose or every sentence, so that color keeps its meaning.`

type Style = { color?: string; bold?: boolean }
type Piece = { text: string; style: Style }

// A line is colored when it has a circle outside `inline code` and is not a
// table row, heading or quote (those stay markdown).
function hasMarker(line: string): boolean {
  const t = line.trimStart()
  if (t.startsWith('|') || t.startsWith('#') || t.startsWith('>')) return false
  return line.split(CODE_SPAN).some((part, i) => i % 2 === 0 && HAS_MARKER.test(part))
}

// Splits one line into styled pieces. **bold** toggles across the whole line,
// circles included; an odd number of ** is kept as literal text.
function splitLine(line: string): Piece[] {
  const pieces: Piece[] = []
  let color: string | undefined
  let open: string | undefined
  let bold = false
  let dropSpace = false
  const parts = line.split(CODE_SPAN)
  const stars = parts.reduce((n, p, i) => (i % 2 ? n : n + (p.match(/\*\*/g)?.length ?? 0)), 0)
  const toggleBold = stars % 2 === 0

  parts.forEach((part, i) => {
    if (!part) return
    if (i % 2 === 1) {
      pieces.push({ text: part.slice(1, -1), style: { color: color ?? 'permission', bold: bold || undefined } })
      return
    }
    for (const token of part.split(MARKERS)) {
      if (!token) continue
      if (token === '**' && toggleBold) {
        bold = !bold
      } else if (COLORS[token]) {
        if (open === token) {
          // closing circle: hide it and the space before it
          const last = pieces[pieces.length - 1]
          if (last && last.text.endsWith(' ')) last.text = last.text.slice(0, -1)
          color = undefined
          open = undefined
        } else {
          // opening circle: hide it and the space after it
          open = token
          color = COLORS[token]
          dropSpace = true
        }
      } else {
        const text = dropSpace ? token.replace(/^ /, '') : token
        dropSpace = false
        if (text) pieces.push({ text, style: { color, bold: bold || undefined } })
      }
    }
  })
  return pieces
}

// Splits a list item into its indent and its text; null for any other line.
// The line is drawn as plain text, so markdown would not draw the bullet.
function bullet(line: string): { indent: number; text: string } | null {
  const m = line.match(/^(\s*)[-*+]\s+(.*)$/)
  return m ? { indent: m[1]!.length, text: m[2]! } : null
}

export const register: Register = on => {
  // Tell Claude about the markers in every session.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    return {
      sections: [...result.sections, { id: 'emoji-colors:rules', text: RULES, scope: 'session' as const }],
    }
  })

  // A resumed conversation keeps the system prompt it started with, so the
  // section above may be missing there. Attach the rules, unseen by the user,
  // to the first prompt typed after Claude Code starts.
  let rulesSent = false
  on('prompt.submit', ($, e, next) => {
    if (rulesSent || e.isMeta) return next(e)
    rulesSent = true
    return next({ ...e, context: [...(e.context ?? []), RULES] })
  })

  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    if (e.props.isSummary) return next(e)

    // Colored lines are drawn by the mod; everything else stays markdown.
    const blocks: ({ md: string } | { line: string })[] = []
    let inFence = false
    for (const line of e.props.text.split('\n')) {
      if (line.trimStart().startsWith('```')) inFence = !inFence
      if (!inFence && hasMarker(line)) blocks.push({ line })
      else {
        const prev = blocks[blocks.length - 1]
        if (prev && 'md' in prev) prev.md += '\n' + line
        else blocks.push({ md: line })
      }
    }
    if (!blocks.some(b => 'line' in b)) return next(e)

    // Only the terminal starts a reply with "● " and a two-column indent; the apps do not.
    const { Box, Text, Markdown } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const pieces = (line: string) =>
      splitLine(line).map((p, j) => (
        <Text key={`s${j}`} {...p.style}>{p.text}</Text>
      ))
    // A list item: the bullet in its own column, so wrapped lines stay under the
    // text and the bullet beside the first line (the apps center a row by default).
    // Matches the plain lists: "-" in the terminal, an indented "•" in the apps.
    const drawLine = (line: string, i: number) => {
      const item = bullet(line)
      if (!item) return <Text key={`l${i}`}>{pieces(line)}</Text>
      return (
        <Box key={`l${i}`} flexDirection="row" alignItems="flex-start" paddingLeft={item.indent + (isTerminal ? 0 : 2)}>
          <Box flexShrink={0}><Text>{isTerminal ? '- ' : '•'}</Text></Box>
          <Box flexGrow={1} flexShrink={1} paddingLeft={isTerminal ? 0 : 2}>
            <Text>{pieces(item.text)}</Text>
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="row">
        {isTerminal ? <Text>{e.props.isFirstOfReply ? '● ' : '  '}</Text> : null}
        <Box flexDirection="column" flexGrow={1}>
          {blocks.map((b, i) =>
            'md' in b ? (
              b.md.trim() ? (
                <Box key={`m${i}`} flexDirection="column">
                  {i > 0 && /^\s*\n/.test(b.md) ? <Text> </Text> : null}
                  <Markdown text={b.md} />
                  {i < blocks.length - 1 && /\n\s*$/.test(b.md) ? <Text> </Text> : null}
                </Box>
              ) : (
                <Text key={`p${i}`}> </Text>
              )
            ) : (
              drawLine(b.line, i)
            ),
          )}
        </Box>
      </Box>
    )
  })
}
