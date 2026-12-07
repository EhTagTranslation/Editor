// Shared outline icons for compact, labelled controls.
const paths = {
  back: 'm12 5-7 7 7 7M5 12h14',
  previous: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M18 6 6 18',
  pencil: 'm16 4 4 4M4 20l4.7-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z',
  sort: 'm9 8 3-3 3 3m-6 8 3 3 3-3',
  up: 'm6 15 6-6 6 6',
  external: 'M14 3h7v7m0-7-10 10m8 0v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6',
  login: 'M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5m-3-4 4-4-4-4m4 4H4',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3m-12 0h14v10H5zm7 4v2',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  help: 'M9.1 8.8a3 3 0 1 1 4.7 2.4c-1.2.8-1.8 1.2-1.8 2.8m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  book: 'M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
  tag: 'M3 4h8l10 10-7 7L3 10Zm4 4h.01',
  refresh: 'M19 8V4m0 4h-4m4 0a8 8 0 1 0 1 6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  history: 'M4 5v5h5M4 10a8 8 0 1 1 1 7m7-9v5l3 2',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  moon: 'M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z',
  monitor: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  alert: 'M12 8v5m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
} as const;

export function Icon({ name }: { name: keyof typeof paths | 'github' }) {
  if (name === 'github') {
    return (
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1.01.07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.57 9.57 0 0 1 12 6.83c.85 0 1.71.11 2.51.34 1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.86v2.74c0 .27.18.57.69.47A10 10 0 0 0 12 2Z" />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
