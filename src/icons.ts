const paths = {
  settings:'<circle cx="12" cy="12" r="3"/><path d="M10 3h4l.7 2.2 2.1 1.2 2.3-.5 2 3.4-1.6 1.7v2.1l1.6 1.7-2 3.4-2.3-.5-2.1 1.2-.7 2.2h-4l-.7-2.2-2.1-1.2-2.3.5-2-3.4 1.6-1.7V11L3 9.3l2-3.4 2.3.5 2.1-1.2z"/>',
  oven:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 9h18M7 13h10v3H7zM7 7h.01M10 7h.01M17 7h.01"/>',
  staff:'<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2zm13-6h1a4 4 0 0 1 4 4v2h-3M15 5a3 3 0 0 1 0 6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  zoom:'<circle cx="10.3" cy="10.3" r="5.6"/><path d="m14.7 14.7 5.2 5.2M8 10.3h4.6M10.3 8v4.6"/>',
  pause:'<path d="M9 5v14M15 5v14"/>',
  play:'<path d="m8 5 11 7-11 7z"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  up:'<path d="m6 12 6-6 6 6m-6-6v13"/>',
  chef:'<path d="M6 14a4 4 0 1 1 2-7.5 4 4 0 0 1 8 0A4 4 0 1 1 18 14v5H6zm0 2h12"/>',
  cashier:'<path d="M4 13h16v6H4zM7 13V6h10v7m-7 3h4m-4-7h4"/>',
  traffic:'<path d="m13 2-7 12h6l-1 8 7-12h-6z"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
}
export function icon(name:keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
}
