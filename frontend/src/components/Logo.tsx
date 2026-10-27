/** KoraLens mark: a ball inside a lens ring. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
      <circle cx="16" cy="16" r="9.5" fill="#f4f7fb" />
      <path d="M16 11.2 19.6 13.8 18.2 18H13.8L12.4 13.8Z" fill="#0b1324" />
      <path
        d="M16 6.5v4.7M19.6 13.8l4.4-1.5M18.2 18l2.8 3.9M13.8 18 11 21.9M12.4 13.8 8 12.3"
        stroke="#0b1324"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  )
}
