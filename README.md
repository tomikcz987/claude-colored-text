<img src="assets/icon.png" alt="Colored Text logo" width="96">

# Colored Text for Claude Code

**Colored text in Claude Code replies, in the Claude desktop app, the terminal and VS Code.**

![Colored reply in the Claude desktop app](screenshot-desktop.png)

*Claude desktop app (Code tab)*

![Colored reply in the terminal](screenshot.png)

*Claude Code in the terminal*

⭐ **Like the colors?** Give the repository a star on GitHub. It helps other Claude Code users find the mod.

Claude Code draws every reply in one color, and ANSI color codes in a reply are stripped. This mod lets Claude color parts of its answer: status colors with a colored-circle emoji in front of the text, [any RGB color](#more-colors-rgb) for names and things, or a whole reply as a rainbow. You choose how much in [`/colors`](#customize). In the desktop app, the terminal and VS Code the circle disappears and only the color is left. Where the mod does not draw (claude.ai on the web, the mobile app, exports, `/copy`), the circles stay visible, so the reply still reads well as plain status marks.

## Where it works

| Where | What you see |
|---|---|
| **Claude desktop app** (Code tab, local session) | **Colored text**, circles hidden. Tested on Linux with a dark theme. Should also work in the official app on Windows and macOS, but this is not verified yet. |
| Claude Code CLI (terminal) | **Colored text**, circles hidden. Tested in Konsole (KDE) with a dark and a light theme, and in kitty with a dark theme. |
| VS Code extension (graphical panel) | **Colored text**, circles hidden. The reply is drawn in a frame labeled "From the colored-text plugin". Tested in Code - OSS with a dark theme. |
| Claude mobile app, through Remote Control | **Alternative color display**: the circles stay visible in front of plain text. |
| claude.ai on the web (phone or computer) | **Alternative color display** |
| Claude desktop app, viewing a terminal session through Remote Control | **Alternative color display** |

**It's not a limitation, it's a feature.** Claude Code draws a mod's colors only where the session runs. Other places would lose the color without a trace, so this mod brings its own: the circle travels with the message and shows the color anywhere, on your phone, on the web, even in a copied text. `🟢 Tests passed` still reads as OK, `🔴` as an error.

This works with the circles. [More colors](#more-colors-rgb) stay readable there, too, but look like links, all in the same blue.

The regular Chat is not supported, see [Limitations](#limitations).

Using Windows or macOS? Please [open an issue](https://github.com/tomikcz987/claude-colored-text/issues) and say whether the colors work for you.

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

The mod adds a short section to the system prompt that tells Claude about the markers and when to use them (test results, what works and what does not, measured values with a verdict, warnings). A resumed conversation (`claude -r`) keeps the system prompt it started with, so the mod also attaches the same rules, unseen, to the first prompt you type after Claude Code starts. It does so again when you change the settings, after `/clear` and `/resume`, and after the conversation is compacted. The rules go to `claude -p` runs, too, where nothing draws the colors; set both color settings to `off` in `/colors` if your scripts need plain text. You don't need to edit `CLAUDE.md`. When you ask Claude about the mod, it can look the answer up in this README.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install colored-text --marketplace tomikcz987/claude-colored-text
```

From a shell:

```
claude plugin install colored-text --marketplace tomikcz987/claude-colored-text
```

Start a new session after installing so the rules reach Claude.

## Customize

Type `/colors`. A pane opens with a live preview; it works while Claude is busy, too.

| Setting | Values (default in bold) | What it does |
|---|---|---|
| Agent status colors | off, problem, warn, **info** | which status colors Claude may use, like the levels of a log, see below |
| More colors (RGB) | off, **when needed: low**, when needed: high, always, I love rainbows | any RGB color, see below |
| Shade | soft, **theme**, vivid | `theme` follows the theme you pick with `/theme`, `soft` is muted, `vivid` is bright and meant for dark backgrounds |
| Update check | **on**, off | shows a short notice when a new version is out, see below |

The preview is only an example: the settings tell Claude how to use colors, and in real replies it decides by itself what to color.

In the terminal, choose a row with the arrow keys and press Enter to change it. The apps show menus and buttons instead. Nothing changes until you confirm:

- **Apply to this chat**: only this conversation, also after you resume it.
- **Apply to all chats**: every chat without its own settings. Other open chats follow with their next message.
- **Quit (ESC)**: everything stays as it was. After applying, the pane stays open until you close it.

The shade changes at once, in older replies too. The other settings reach Claude with your next message.

The two color settings work apart, except for `when needed: high`. **Agent status colors** are four colors with agreed meanings. **More colors** are extra: Claude picks any color it likes. Use either one, both or none.

### Agent status colors

The levels work like those of a log: each one adds colors to the one before. Claude decides by itself where a color helps.

- **off**: no colors for status. `More colors` still work.
- **problem**: 🔴 only what is wrong.
- **warn**: 🔴 problems and 🟡 warnings.
- **info**: 🔴 problems, 🟡 warnings, 🟢 good results and 🔵 key terms.

### More colors (RGB)

Claude can also draw words in any RGB color: `connect the [red](#E53935) wire` shows *red* in red. A second color sets the background: `[warning label](#000000/#FFD54F)` is black on yellow. Without it, a color that would be hard to read on your background, such as a black wire on a dark one, gets a backing.

- **off**: no other colors than those for status.
- **when needed: low**: names of colors, and wherever else it helps, but never to show a status. That is what `Agent status colors` or `when needed: high` are for.
- **when needed: high**: Claude decides everything by itself: what to color, where and in which color, status too. `Agent status colors` is not used and turns gray. It uses a few more tokens.
- **always**: Claude colors ordinary white text too, to suit the content and the topic. Status keeps its basic colors and follows the level in `Agent status colors`. `Shade` says how soft or bright the colors are. Every colored word carries its color code, so this uses the most tokens.
- **I love rainbows**: the mod paints ordinary text as a rainbow. It does so by itself, so it costs no extra tokens in replies. Claude only marks status, in bold, by the level in `Agent status colors`. With `off` the whole reply is just a rainbow. Headings, tables, code and lines with other markdown stay as they are.

![A reply painted as a rainbow, with status colors standing out](screenshot-rainbow.png)

*I love rainbows, with status colors at the level info*

A phone does not show these colors; some words may look like blue links there.

Colors in wiring instructions are only an aid. Check what each wire really is before you connect it.

### Just ask

The settings are only the default: they tell Claude when to use color, and what you ask for in the chat comes first. Say it in your own words, for example:

- "Ignore the color rules and draw me a Christmas tree."
- "Add some presents and a fireplace."
- "No colors in this answer, please."

![A Christmas tree and a fireplace drawn with colored text in the terminal](screenshot-christmas.png)

*Not an image: Claude drew this in the terminal as text with RGB colors*

A picture like this carries many color codes, so it uses far more tokens than an ordinary reply. The rainbow is painted by the mod, so asking in the chat does not turn it off; use `/colors` for that.

### Update check

While a session is open, at most every 12 hours, the mod reads the version number from this repository on GitHub. When there is a newer one, a small notice shows for 10 seconds. The mod sends no data about you, and it never installs anything by itself. Offline it stays quiet and tries again later. It does not run when `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` is set. Set **Update check** to `off` and it connects only when you ask for it. **Check for updates** in `/colors` does it at once and shows the installed version, the one on GitHub and when it was last checked.

To update, use `/plugin`, or run this in a shell and start a new session:

```
claude plugin marketplace update colored-text
claude plugin update colored-text@colored-text
```

## Limitations

### Regular chat

The mod runs only in Claude Code. In the Claude desktop app that means the **Code** tab. The regular **Chat** (in the desktop app, the mobile app and on claude.ai) does not load Claude Code plugins, so there are no colors there and Claude does not get the instructions to use the markers.

### Remote Control

Colors are drawn only where the session runs. When you open a session from another place through Remote Control (the mobile app, claude.ai on the web, or the desktop app showing a session that runs in a terminal), you see the alternative color display: circles in front of plain text, and `More colors` as links.

To get colors in the desktop app, run the session there: start a new local session in the Code tab, or type `/desktop` in the terminal to move the current session to the app.

### Drawing

- Only the drawing changes. The stored message, `/copy` and exports keep the emoji and the `[word](#RRGGBB)` marks.
- Color is applied when a block of the reply is complete; while it is still streaming, the circles may show for a moment.
- A colored line is drawn as plain text, so markdown inside it is limited to `**bold**`, `inline code` and web links. A link to a file shows its path instead.

## License

MIT

---

⭐ **Like the colors?** Give the repository a star on GitHub. It helps other Claude Code users find the mod.
