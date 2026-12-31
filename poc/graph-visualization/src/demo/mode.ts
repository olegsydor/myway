declare global {
  const __GUEST_DEMO__: boolean
  const __BUILD_VERSION__: string
}

// Decide once, before rendering. History changes must never switch transports.
export const guestEnabled = typeof __GUEST_DEMO__ !== 'undefined' && __GUEST_DEMO__
export const demoRoute = typeof location !== 'undefined' && /^\/demo\/*$/.test(location.pathname)
export const inDemo = guestEnabled && demoRoute
export const temporary = 'Try anything here. Changes disappear when you reload or close this tab.'
