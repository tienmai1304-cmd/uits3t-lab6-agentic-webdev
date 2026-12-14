interface DiffLine {
  key: string;
  kind: 'meta' | 'hunk' | 'add' | 'del' | 'ctx';
  text: string;
}

/** Splits a unified diff into typed lines with keys derived from hunk line numbers. */
export function parseDiff(diff: string): DiffLine[] {
  const lines: DiffLine[] = [];
  let oldNo = 0;
  let newNo = 0;
  for (const text of diff.replace(/\n$/, '').split('\n')) {
    if (text.startsWith('--- ') || text.startsWith('+++ ')) {
      lines.push({ key: `meta:${text}`, kind: 'meta', text });
    } else if (text.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(text);
      oldNo = Number(m?.[1] ?? 0);
      newNo = Number(m?.[2] ?? 0);
      lines.push({ key: `hunk:${text}`, kind: 'hunk', text });
    } else if (text.startsWith('+')) {
      lines.push({ key: `add:${newNo++}`, kind: 'add', text });
    } else if (text.startsWith('-')) {
      lines.push({ key: `del:${oldNo++}`, kind: 'del', text });
    } else {
      lines.push({ key: `ctx:${oldNo++}:${newNo++}`, kind: 'ctx', text });
    }
  }
  return lines;
}

/** Unified diff in a focusable scroll region; +/- prefixes carry the meaning, colour only reinforces it. */
export function DiffView({ diff, label }: { diff: string; label: string }) {
  return (
    <pre className="diff" role="region" aria-label={label} tabIndex={0}>
      <code>
        {parseDiff(diff).map((l) => (
          <span key={l.key} className={`diff-${l.kind}`}>
            {l.text}
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}
