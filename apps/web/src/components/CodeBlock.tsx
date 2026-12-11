interface CodeBlockProps {
  label: string;
  children: string;
}

/**
 * <pre> that may scroll horizontally must be keyboard-focusable
 * (axe: scrollable-region-focusable / WCAG 2.1.1), so it is a labelled region.
 */
export function CodeBlock({ label, children }: CodeBlockProps) {
  return (
    <pre role="region" aria-label={label} tabIndex={0}>
      <code>{children}</code>
    </pre>
  );
}
