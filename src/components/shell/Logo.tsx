// Clarisk logo: a shield-check mark in the accent colour beside the wordmark (Figma "Logo" component).
// The wordmark carries the global class "wordmark" so the icon rail can hide it.
export function Logo() {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--action-primary-default)" />
        <path
          d="M16 7.5l6.25 2.33v4.92c0 3.92-2.58 7.33-6.25 8.58-3.67-1.25-6.25-4.66-6.25-8.58V9.83L16 7.5z"
          fill="none"
          stroke="var(--text-inverse)"
          strokeWidth="1.67"
          strokeLinejoin="round"
        />
        <path d="M13.2 15.4l2 2 3.6-3.8" fill="none" stroke="var(--text-inverse)" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="wordmark" style={{ fontSize: 20, lineHeight: '24px', fontWeight: 700, letterSpacing: '-0.01em' }}>
        Clarisk
      </span>
    </span>
  );
}
