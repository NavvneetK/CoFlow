export type Change = { left: string[]; right: string[]; oldLine: number; newLine: number };
export type Section = Change | { context: string[]; oldLine: number; newLine: number };

export function compareLines(before: string, after: string) {
  const a = before ? before.split('\n') : [];
  const b = after ? after.split('\n') : [];
  const sections: Section[] = [];
  let added = 0;
  let removed = 0;
  let i = 0;
  let j = 0;

  function context(length: number) {
    if (!length) return;
    sections.push({ context: a.slice(i, i + length), oldLine: i + 1, newLine: j + 1 });
    i += length;
    j += length;
  }

  function change(deleted: number, inserted: number) {
    sections.push({
      left: a.slice(i, i + deleted), right: b.slice(j, j + inserted),
      oldLine: i + 1, newLine: j + 1,
    });
    i += deleted;
    j += inserted;
    removed += deleted;
    added += inserted;
  }

  let prefix = 0;
  while (prefix < a.length && a[prefix] === b[prefix]) prefix++;
  context(prefix);
  let endA = a.length;
  let endB = b.length;
  while (endA > i && endB > j && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  // Bound both computation and DOM size for large rewrites.
  const width = endB - j + 1;
  const cells = (endA - i + 1) * width;
  if (cells > 500000 || endA + endB - i - j > 3000) {
    return { large: true, sections: [], added: 0, removed: 0 };
  }
  const lengths = new Uint16Array(cells);
  const index = (row: number, col: number) => (row - prefix) * width + col - prefix;
  for (let row = endA - 1; row >= i; row--) {
    for (let col = endB - 1; col >= j; col--) {
      lengths[index(row, col)] = a[row] === b[col]
        ? 1 + lengths[index(row + 1, col + 1)]
        : Math.max(lengths[index(row + 1, col)], lengths[index(row, col + 1)]);
    }
  }
  while (i < endA || j < endB) {
    let row = i;
    let col = j;
    while (row < endA && col < endB && a[row] === b[col]) {
      row++;
      col++;
    }
    context(row - i);
    while (row < endA || col < endB) {
      if (row < endA && col < endB && a[row] === b[col]) break;
      if (col === endB || (row < endA && lengths[index(row + 1, col)] >= lengths[index(row, col + 1)])) row++;
      else col++;
    }
    if (row !== i || col !== j) change(row - i, col - j);
  }
  context(a.length - endA);
  return { large: false, sections, added, removed };
}

// Mark the changed phrase, preserving whitespace and punctuation.
export function changedPhrase(line: string, other?: string) {
  if (!other || line.length + other.length > 8000) return [line, '', ''];
  const words = line.split(/(\s+)/);
  const reference = other.split(/(\s+)/);
  let start = 0;
  while (start < words.length && words[start] === reference[start]) start++;
  let end = words.length;
  let tail = reference.length;
  while (end > start && tail > start && words[end - 1] === reference[tail - 1]) {
    end--;
    tail--;
  }
  return [words.slice(0, start).join(''), words.slice(start, end).join(''), words.slice(end).join('')];
}
