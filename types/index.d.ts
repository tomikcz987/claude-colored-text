/** What the person picks in the /colors pane. */
export type Settings = {
  amount: 'off' | 'problem' | 'warn' | 'info'
  shade: 'soft' | 'theme' | 'vivid'
  full: 'off' | 'low' | 'high' | 'always' | 'rainbow'
  updates: 'on' | 'off'
}

/** The installed version and what the last look at GitHub found. */
export type Release = {
  installed: string
  latest: string | null
  checkedAt: number | null
  hasFailed: boolean
  isChecking: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'colored-text': {
      /** For all chats, a copy of what is stored on disk. */
      settings: Settings
      /** For this chat alone, kept with it; null while it follows the others. */
      own: Settings | null
      /** What the open pane shows and nothing uses yet; null without a change. */
      draft: Settings | null
      release: Release | null
    }
  }
}
