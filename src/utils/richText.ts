export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'highlight'; children: InlineToken[] };

export type TextBlock =
  | { type: 'paragraph'; lines: InlineToken[][] }
  | { type: 'ul'; items: InlineToken[][] }
  | { type: 'ol'; items: Array<{ num: string; tokens: InlineToken[] }> };

export function normalizeLineEndings(raw: string): string {
  return raw.replace(/\r\n?/g, '\n');
}

/**
 * Normalize pasted plain text: strip formatting (caller passes text/plain)
 * and convert leading •, –, - bullets into "- ".
 */
export function normalizePastedPlainText(raw: string): string {
  const normalized = normalizeLineEndings(raw);
  return normalized
    .split('\n')
    .map((line) => {
      if (/^[ \t]*[•–—][ \t]*/.test(line)) {
        return line.replace(/^[ \t]*[•–—][ \t]*/, '- ');
      }
      if (/^[ \t]*-[ \t]+/.test(line)) {
        return line.replace(/^[ \t]*-[ \t]+/, '- ');
      }
      return line;
    })
    .join('\n');
}

/**
 * Pure tokenizer for **bold** and ==highlight==.
 * Never interprets HTML; all characters including < and > remain literal text tokens.
 */
export function parseInlineTokens(input: string, depth = 0): InlineToken[] {
  if (!input) return [];
  if (depth > 4) return [{ type: 'text', value: input }];

  const tokens: InlineToken[] = [];
  let i = 0;
  let buffer = '';

  const flushBuffer = () => {
    if (buffer) {
      tokens.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (i < input.length) {
    const pair = input.slice(i, i + 2);
    if (pair === '**' || pair === '==') {
      const closeIdx = input.indexOf(pair, i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        flushBuffer();
        tokens.push({
          type: pair === '**' ? 'bold' : 'highlight',
          children: parseInlineTokens(inner, depth + 1),
        });
        i = closeIdx + 2;
        continue;
      }
    }
    buffer += input[i];
    i += 1;
  }

  flushBuffer();
  return tokens;
}

const BULLET_LINE_RE = /^[ \t]*-\s+(.*)$/;
const NUMBERED_LINE_RE = /^[ \t]*(\d+)\.\s+(.*)$/;

/**
 * Parse simple trainer formatting into safe structured blocks:
 * - Blank line separates blocks (paragraphs / lists)
 * - Single Enter inside paragraph produces line break
 * - Lines starting with "- " produce bullet list (ul)
 * - Lines starting with "1. " (any digits + ". ") produce numbered list (ol)
 */
export function parseRichTextBlocks(raw: string): TextBlock[] {
  if (!raw) return [];
  const lines = normalizeLineEndings(raw).split('\n');
  const blocks: TextBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Skip empty lines (paragraph/block separators)
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    const bulletMatch = line.match(BULLET_LINE_RE);
    if (bulletMatch) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const m = lines[i].match(BULLET_LINE_RE);
        if (!m) break;
        items.push(parseInlineTokens(m[1]));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    const numMatch = line.match(NUMBERED_LINE_RE);
    if (numMatch) {
      const items: Array<{ num: string; tokens: InlineToken[] }> = [];
      while (i < lines.length) {
        const m = lines[i].match(NUMBERED_LINE_RE);
        if (!m) break;
        items.push({ num: m[1], tokens: parseInlineTokens(m[2]) });
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paragraphLines: InlineToken[][] = [];
    while (i < lines.length) {
      const cur = lines[i];
      if (
        cur.trim() === '' ||
        BULLET_LINE_RE.test(cur) ||
        NUMBERED_LINE_RE.test(cur)
      ) {
        break;
      }
      paragraphLines.push(parseInlineTokens(cur));
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
    }
  }

  return blocks;
}

/**
 * Strip formatting syntax markers for plain-text aria-labels / previews.
 */
export function stripRichTextMarkers(raw: string): string {
  return normalizeLineEndings(raw)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/==(.+?)==/g, '$1')
    .replace(/^[ \t]*-\s+/gm, '')
    .trim();
}
