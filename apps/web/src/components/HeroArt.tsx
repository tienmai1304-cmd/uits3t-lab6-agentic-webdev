/** Decorative line-art illustration in the black/lime style of the reference template. */
export function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 360 300" aria-hidden="true" focusable="false">
      <g className="art-outline" strokeWidth="1.5">
        <ellipse cx="190" cy="160" rx="150" ry="52" transform="rotate(-18 190 160)" />
        <ellipse cx="190" cy="160" rx="132" ry="40" transform="rotate(-18 190 160)" />
        <ellipse cx="190" cy="160" rx="112" ry="28" transform="rotate(-18 190 160)" />
      </g>
      {/* terminal window */}
      <g transform="translate(120 70)">
        <rect width="150" height="110" rx="12" className="art-surface art-line" strokeWidth="2" />
        <rect width="150" height="24" rx="12" className="art-invert" />
        <circle cx="16" cy="12" r="4" className="art-accent" />
        <circle cx="30" cy="12" r="4" className="art-on-invert" />
        <circle cx="44" cy="12" r="4" className="art-on-invert" />
        <text x="14" y="52" fontFamily="Space Mono, monospace" fontSize="12" className="art-ink">$ tsc --noEmit</text>
        <text x="14" y="72" fontFamily="Space Mono, monospace" fontSize="12" className="art-ink">$ vitest run</text>
        <rect x="12" y="82" width="70" height="16" rx="4" className="art-accent" />
        <text x="18" y="94" fontFamily="Space Mono, monospace" fontSize="11" className="art-accent-ink">✔ verified</text>
      </g>
      {/* floating badges */}
      <circle cx="300" cy="60" r="18" className="art-invert art-line" />
      <path d="M292 60l6 6 10-12" className="art-check" strokeWidth="3" strokeLinecap="round" />
      <circle cx="320" cy="120" r="16" className="art-accent art-line" strokeWidth="1.5" />
      <text x="311" y="125" fontFamily="Space Mono, monospace" fontSize="12" className="art-accent-ink">TS</text>
      <circle cx="70" cy="70" r="10" className="art-ink" />
      <circle cx="140" cy="45" r="5" className="art-accent" />
      <path d="M60 210l8 22 22 8-22 8-8 22-8-22-22-8 22-8z" className="art-ink" />
      <path d="M260 240l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" className="art-ink" />
      <circle cx="300" cy="210" r="5" className="art-accent" />
    </svg>
  );
}
