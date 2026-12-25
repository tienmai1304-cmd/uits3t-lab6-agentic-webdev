export interface AddedLine {
  /** Line number in the new version of the file. */
  line: number;
  text: string;
}

export interface FileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  added: AddedLine[];
  removedCount: number;
}

const cleanPath = (raw: string) => raw.replace(/\t.*$/, '').replace(/^"(.*)"$/, '$1').replace(/^[ab]\//, '');

/**
 * Parses `git diff` output. Lines inside a hunk are counted down from its header, so an added
 * line that itself looks like a diff header ("++ b/x") cannot start a new file.
 */
export function parseDiff(diff: string): FileChange[] {
  const files: FileChange[] = [];
  let file: FileChange | undefined;
  let line = 0;
  let oldLeft = 0;
  let newLeft = 0;
  for (const text of diff.split('\n')) {
    if (file && (oldLeft > 0 || newLeft > 0)) {
      if (text.startsWith('+')) {
        file.added.push({ line, text: text.slice(1).replace(/\r$/, '') });
        line += 1;
        newLeft -= 1;
      } else if (text.startsWith('-')) {
        file.removedCount += 1;
        oldLeft -= 1;
      } else if (!text.startsWith('\\')) {
        line += 1;
        oldLeft -= 1;
        newLeft -= 1;
      }
      continue;
    }
    const header = /^diff --git (?:"?a\/.*?"?) ("?b\/.*)$/.exec(text);
    if (header) {
      file = { path: cleanPath(header[1]!), status: 'modified', added: [], removedCount: 0 };
      files.push(file);
      continue;
    }
    if (!file) continue;
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
    if (hunk) {
      oldLeft = Number(hunk[1] ?? 1);
      line = Number(hunk[2]);
      newLeft = Number(hunk[3] ?? 1);
    } else if (text.startsWith('new file mode')) file.status = 'added';
    else if (text.startsWith('deleted file mode')) file.status = 'deleted';
    else if (text.startsWith('rename to ')) {
      file.status = 'renamed';
      file.path = cleanPath(text.slice('rename to '.length));
    } else if (text.startsWith('+++ ') && text !== '+++ /dev/null') file.path = cleanPath(text.slice(4));
  }
  return files;
}
