import { Fragment, ReactNode } from 'react';
import {
  InlineToken,
  normalizeLineEndings,
  parseInlineTokens,
  parseRichTextBlocks,
} from '../utils/richText';
import { applyKeepTogether } from '../utils/keepTogether';

interface RichTextProps {
  text?: string | null;
  className?: string;
  /** Render inline only (no <p>/<ul>/<ol>), preserving line breaks as <br /> */
  inline?: boolean;
  /** Use when rendered over a dark/colored background so bullet dots stay crisp */
  onDark?: boolean;
  /** Center-align paragraphs (e.g. Summary card) while keeping lists cleanly readable */
  align?: 'left' | 'center';
}

function renderInlineNodes(tokens: InlineToken[], keyPrefix: string): ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.type === 'text') {
      return <Fragment key={key}>{applyKeepTogether(token.value)}</Fragment>;
    }
    if (token.type === 'bold') {
      return (
        <strong key={key} className="font-bold">
          {renderInlineNodes(token.children, key)}
        </strong>
      );
    }
    return (
      <mark
        key={key}
        className="rounded-[0.22em] bg-[#FEF08A] px-[0.2em] py-[0.02em] text-slate-900"
      >
        {renderInlineNodes(token.children, key)}
      </mark>
    );
  });
}

export function RichText({
  text,
  className = '',
  inline = false,
  onDark = false,
  align = 'left',
}: RichTextProps) {
  if (!text) return null;

  if (inline) {
    const lines = normalizeLineEndings(text).split('\n');
    return (
      <span className={`whitespace-pre-line break-words ${className}`}>
        {lines.map((line, lineIdx) => (
          <Fragment key={lineIdx}>
            {lineIdx > 0 && <br />}
            {renderInlineNodes(parseInlineTokens(line), `il-${lineIdx}`)}
          </Fragment>
        ))}
      </span>
    );
  }

  const blocks = parseRichTextBlocks(text);
  if (blocks.length === 0) return null;

  return (
    <div className={`space-y-[0.7em] whitespace-pre-line break-words ${className}`}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'paragraph') {
          return (
            <p
              key={`b-${bIdx}`}
              className={align === 'center' ? 'text-center' : 'text-left'}
            >
              {block.lines.map((lineTokens, lIdx) => (
                <Fragment key={`l-${bIdx}-${lIdx}`}>
                  {lIdx > 0 && <br />}
                  {renderInlineNodes(lineTokens, `p-${bIdx}-${lIdx}`)}
                </Fragment>
              ))}
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul
              key={`b-${bIdx}`}
              className={`space-y-[0.4em] pl-[0.85em] text-left ${
                align === 'center' ? 'mx-auto inline-block' : ''
              }`}
            >
              {block.items.map((itemTokens, iIdx) => (
                <li
                  key={`ul-${bIdx}-${iIdx}`}
                  className="flex items-start gap-[0.55em]"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-[0.58em] h-[0.42em] w-[0.42em] shrink-0 rounded-full bg-[#C8102E] ${
                      onDark ? 'ring-2 ring-white/80' : ''
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    {renderInlineNodes(itemTokens, `uli-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <ol
            key={`b-${bIdx}`}
            className={`space-y-[0.4em] pl-[0.85em] text-left ${
              align === 'center' ? 'mx-auto inline-block' : ''
            }`}
          >
            {block.items.map((item, iIdx) => (
              <li
                key={`ol-${bIdx}-${iIdx}`}
                className="flex items-start gap-[0.5em]"
              >
                <span
                  aria-hidden="true"
                  className={`min-w-[1.35em] shrink-0 font-semibold tabular-nums ${
                    onDark ? 'text-white/95' : 'text-[#C8102E]'
                  }`}
                >
                  {item.num}.
                </span>
                <span className="min-w-0 flex-1">
                  {renderInlineNodes(item.tokens, `oli-${bIdx}-${iIdx}`)}
                </span>
              </li>
            ))}
          </ol>
        );
      })}
    </div>
  );
}
