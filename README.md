<img src="assets/icon.png" alt="emoji-colors logo" width="96">

# emoji-colors

**Colored text in Claude Code replies, in the Claude desktop app, the terminal and VS Code.**

![Colored reply in the Claude desktop app](screenshot-desktop.png)

*Claude desktop app (Code tab)*

![Colored reply in the terminal](screenshot.png)

*Claude Code in the terminal*

Claude Code draws every reply in one color, and ANSI color codes in a reply are stripped. This mod lets Claude color parts of its answer by writing a colored-circle emoji in front of the text. In the desktop app, the terminal and VS Code the circle disappears and only the color is left. Where the mod does not draw (claude.ai on the web, the mobile app, exports, `/copy`), the circles stay visible, so the reply still reads well as plain status marks.

## Where it works

| Where | What you see |
|---|---|
| **Claude desktop app** (Code tab, local session) | **Colored text**, circles hidden. Tested on Linux with a dark theme. Should also work in the official app on Windows and macOS, but this is not verified yet. |
| Claude Code CLI (terminal) | **Colored text**, circles hidden. Tested in Konsole (KDE) with a dark and a light theme, and in kitty with a dark theme. |
| VS Code extension (graphical panel) | **Colored text**, circles hidden. The reply is drawn in a frame labeled "From the emoji-colors plugin". Tested in Code - OSS with a dark theme. |
| Claude mobile app, through Remote Control | **Alternative color display**: the circles stay visible in front of plain text. |
| claude.ai on the web (phone or computer) | **Alternative color display** |
| Claude desktop app, viewing a terminal session through Remote Control | **Alternative color display** |

In the alternative color display the circle carries the meaning instead of the text color: `🟢 Tests passed` still reads as OK, `🔴` as an error.

The regular Chat is not supported, see [Limitations](#limitations).

Using Windows or macOS? Please [open an issue](https://github.com/tomikcz987/claude-emoji-colors/issues) and say whether the colors work for you.

## What Claude writes and what you see

| Claude writes | You see |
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

⭐ **Like the colors?** Give the repository a star on GitHub. It helps other Claude Code users find the mod.

## Customize

The colors come from the Claude Code theme (`success`, `warning`, `error`, `suggestion`), so they follow the light or dark theme you pick with `/theme`. To use your own, edit the `COLORS` table at the top of `hooks/register.tsx`: any hex color such as `"#5FD75F"` or a name such as `"red"` works.

## Limitations

### Regular chat

The mod runs only in Claude Code. In the Claude desktop app that means the **Code** tab. The regular **Chat** (in the desktop app, the mobile app and on claude.ai) does not load Claude Code plugins, so there are no colors there and Claude does not get the instructions to use the markers.

### Remote Control

Colors are drawn only where the session runs. When you open a session from another place through Remote Control (the mobile app, claude.ai on the web, or the desktop app showing a session that runs in a terminal), you see the alternative color display: circles in front of plain text.

To get colors in the desktop app, run the session there: start a new local session in the Code tab, or type `/desktop` in the terminal to move the current session to the app.

### Drawing

- Only the drawing changes. The stored message, `/copy` and exports keep the emoji.
- Color is applied when a block of the reply is complete; while it is still streaming, the circles may show for a moment.
- A colored line is drawn as plain text, so markdown inside it is limited to `**bold**` and `inline code`.

## License

MIT
