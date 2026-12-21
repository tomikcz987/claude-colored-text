# emoji-colors

Colored text in Claude Code replies.

Claude Code draws every reply in one color, and ANSI color codes in a reply are stripped. This mod lets Claude color parts of its answer by writing a colored-circle emoji in front of the text. In the terminal the circle disappears and only the color is left. Where the mod does not draw (claude.ai on the web through Remote Control, exports, `/copy`), the circles stay visible, so the reply still reads well as plain status marks.

![Colored reply in the terminal](screenshot.png)

**Works in:** the Claude Code CLI (terminal). Tested in Konsole (KDE) with a dark theme.

## What Claude writes and what you see

| Claude writes | Terminal shows |
|---|---|
| `🟢 Tests passed` | the whole line in green |
| `GPU 🔴 82 °C 🔴, CPU 🟢 55 °C 🟢` | only `82 °C` red and `55 °C` green |
| `🟡 **Warning:** disk almost full` | yellow line with a bold word |

| Marker | Color | Meaning |
|---|---|---|
| 🟢 | green | OK, done, works |
| 🟡 | yellow | warning, waiting, partial |
| 🔴 | red | error, broken, danger |
| 🔵 | light blue | emphasis without bold |

Tables, headings, quotes, code blocks and `inline code` are not colored, so circles there stay visible as status icons.

The mod adds a short section to the system prompt that tells Claude about the markers and when to use them (test results, what works and what does not, measured values with a verdict, warnings). A resumed conversation (`claude -r`) keeps the system prompt it started with, so the mod also attaches the same rules, unseen, to the first prompt you type after Claude Code starts. You don't need to edit `CLAUDE.md`.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install emoji-colors --marketplace tomikcz987/claude-emoji-colors
```

From a shell:

```
claude plugin install emoji-colors --marketplace tomikcz987/claude-emoji-colors
```

Start a new session after installing so the rules reach Claude.

## Customize

The colors are tuned for a dark terminal background. To change them, edit the `COLORS` table at the top of `hooks/register.tsx` (any hex color or a name such as `"red"`).

## Limits

- Only the drawing changes. The stored message, `/copy` and exports keep the emoji.
- Color is applied when a block of the reply is complete; while it is still streaming, the circles may show for a moment.
- A colored line is drawn as plain text, so markdown inside it is limited to `**bold**` and `inline code`.
- claude.ai on the web shows the raw text with the circles.

## License

MIT
