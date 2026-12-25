/** Visual values only: no geometry, state resolution or persistence decisions. */
export const GRAPH_APPEARANCE = {
  group: '#284e69',
  groupFill: 'rgba(40, 78, 105, 0.12)',
  edge: '#78939a',
  edgeWidth: 1.35,
} as const;

export const typeColors: Record<string, string[]> = {
  "person": [
    "#E2ECF2",
    "#284E69"
  ],
  "place": [
    "#D9EBE0",
    "#39735E"
  ],
  "event": [
    "#F5DECD",
    "#A6532D"
  ],
  "hobby": [
    "#F6E5B8",
    "#89601D"
  ],
  "organization": [
    "#D8EAE9",
    "#35716F"
  ],
  "skill": [
    "#DFEBDD",
    "#497146"
  ],
  "story": [
    "#EBE2F2",
    "#76558A"
  ],
  "project": [
    "#F3DDE1",
    "#994F62"
  ],
  "pet": [
    "#efe0d1",
    "#85583c"
  ]
}
