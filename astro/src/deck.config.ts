export interface DeckConfig {
  title: string
  description: string
  deckId: string
  theme: 'light' | 'dark'
  chapterBar?: boolean
}

export const deckConfig: DeckConfig = {
  title: 'Cue Astro Starter',
  description: 'Author slides in Astro + MDX; present in any browser or native Cue.app.',
  deckId: 'cue-astro-starter',
  theme: 'light',
  chapterBar: false,
}
