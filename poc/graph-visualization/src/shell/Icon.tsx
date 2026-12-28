// Approved Revision 03 paths, shared by the shell and the inspector.
const paths: Record<string, string> = {
  "Align horizontally": "M2 12H22M6 4H9V20H6ZM15 8H18V16H15Z",
  "Align vertically": "M12 2V22M4 6H20V9H4ZM8 15H16V18H8Z",
  "Align left": "M3 2V22M7 6H21V9H7ZM7 15H15V18H7Z",
  "Align right": "M21 2V22M17 6H3V9H17ZM17 15H9V18H17Z",
  "Distribute horizontally": "M3 4V20M21 4V20M10 6H14V18H10Z",
  "Distribute vertically": "M4 3H20M4 21H20M6 10H18V14H6Z",
  "plus": "M12 4V20M4 12H20",
  "minus": "M4 12H20",
  "link": "M10 14L14 10M8 11L5 14A4 4 0 0 0 11 20L14 17M10 7L13 4A4 4 0 0 1 19 10L16 13",
  "search": "M17 17L22 22M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0",
  "down": "M6 9L12 15L18 9",
  "right": "M9 6L15 12L9 18",
  "close": "M6 6L18 18M18 6L6 18",
  "check": "M4 12L10 18L20 6",
  "layers": "M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12M2 16L12 21L22 16",
  "note": "M4 4H20V15L15 20H4ZM15 20V15H20M8 9H16M8 13H11",
  "arrange": "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z",
  "fit": "M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15",
  "edit": "M4 16L16 4Q18 2 20 4T20 8L8 20L3 21ZM14 6L18 10",
  "person": "M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4.5 21Q5 15 12 15T19.5 21",
  "place": "M12 22Q4 14 4 9a8 8 0 1 1 16 0Q20 14 12 22ZM15 9a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  "event": "M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15H11",
  "hobby": "M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z",
  "project": "M2 5H10L13 8H22V20H2ZM2 11H22",
  "story": "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
  "org": "M3 21H21M5 21V3H16V21M16 10H20V21M9 7H12M9 11H12M9 15H12",
  "skill": "M12 2L21 12L12 22L3 12ZM8 12L11 15L16 9",
  "route": "M5 20A3 3 0 1 0 5 14A3 3 0 0 0 5 20M8 17H17A3 3 0 0 0 17 11H7A3 3 0 0 1 7 5H20M17 2L20 5L17 8",
  "lock": "M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3",
  "hand": "M7 12V5A1.5 1.5 0 0 1 10 5V11V3A1.5 1.5 0 0 1 13 3V11V5A1.5 1.5 0 0 1 16 5V12V8A1.5 1.5 0 0 1 19 8V15Q19 22 12 22Q8 22 5 16L2 11Q3 8 7 12Z",
  "help": "M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2Q12 12 12 14M12 17v.3",
  "more": "M5 12h.4M12 12h.4M19 12h.4",
  "pet": "M6 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 4a2 2 0 1 1-4 0a2 2 0 1 1 4 0M17 4a2 2 0 1 1-4 0a2 2 0 1 1 4 0M22 8a2 2 0 1 1-4 0a2 2 0 1 1 4 0M6 16Q12 4 18 16T12 20Q3 23 6 16Z"
}
export function Icon({ name }: { name: string }) {
  const key = name === 'organization' ? 'org' : name
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={Object.hasOwn(paths, key) ? paths[key] : 'M19 12a7 7 0 1 1-14 0a7 7 0 1 1 14 0'} />
  </svg>
}
