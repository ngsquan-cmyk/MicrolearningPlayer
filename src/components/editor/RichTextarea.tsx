import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { normalizePastedPlainText } from '../../utils/richText';

interface RichTextareaProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minRows?: number;
  maxRows?: number;
  className?: string;
  showToolbar?: boolean;
  ariaLabel?: string;
}

export function RichTextarea({
  value,
  onChange,
  placeholder,
  minRows = 2,
  maxRows,
  className = '',
  showToolbar = true,
  ariaLabel,
}: RichTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const minHeight = minRows * 26 + 18;
    const desired = Math.max(el.scrollHeight, minHeight);
    if (maxRows !== undefined && maxRows > 0) {
      const maxHeight = Math.max(maxRows, minRows) * 26 + 18;
      el.style.height = `${Math.min(desired, maxHeight)}px`;
      el.style.overflowY = desired > maxHeight ? 'auto' : 'hidden';
    } else {
      el.style.height = `${desired}px`;
      el.style.overflowY = 'hidden';
    }
  }, [minRows, maxRows]);

  useLayoutEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const handleResize = () => adjustHeight();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [adjustHeight]);

  const restoreSelection = (start: number, end: number) => {
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, end);
    });
  };

  const applyWrap = (marker: '**' | '==', sampleText: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const mLen = marker.length;

    const selected = value.slice(start, end);
    const before = value.slice(0, start);
    const after = value.slice(end);

    // Toggle off if selection itself is wrapped
    if (
      selected.length >= mLen * 2 &&
      selected.startsWith(marker) &&
      selected.endsWith(marker)
    ) {
      const unwrapped = selected.slice(mLen, -mLen);
      onChange(`${before}${unwrapped}${after}`);
      restoreSelection(start, start + unwrapped.length);
      return;
    }

    // Toggle off if markers sit immediately around selection
    if (before.endsWith(marker) && after.startsWith(marker)) {
      const next = `${before.slice(0, -mLen)}${selected}${after.slice(mLen)}`;
      onChange(next);
      restoreSelection(start - mLen, end - mLen);
      return;
    }

    if (selected.length > 0) {
      const next = `${before}${marker}${selected}${marker}${after}`;
      onChange(next);
      restoreSelection(start + mLen, end + mLen);
    } else {
      const next = `${before}${marker}${sampleText}${marker}${after}`;
      onChange(next);
      restoreSelection(start + mLen, start + mLen + sampleText.length);
    }
  };

  const applyLinePrefix = (mode: 'bullet' | 'number') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;

    const blockStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextNewline = value.indexOf('\n', end);
    const blockEnd = nextNewline === -1 ? value.length : nextNewline;

    const segment = value.slice(blockStart, blockEnd);
    const lines = segment.split('\n');

    let nextLines: string[];
    if (mode === 'bullet') {
      const nonEmpty = lines.filter((l) => l.trim() !== '');
      const allBulleted =
        nonEmpty.length > 0 && nonEmpty.every((l) => /^[ \t]*-\s+/.test(l));
      nextLines = lines.map((line) => {
        if (lines.length > 1 && line.trim() === '') return line;
        if (allBulleted) {
          return line.replace(/^[ \t]*-\s+/, '');
        }
        const cleaned = line.replace(/^[ \t]*(?:\d+\.\s+|-\s+)/, '');
        return `- ${cleaned}`;
      });
    } else {
      const nonEmpty = lines.filter((l) => l.trim() !== '');
      const allNumbered =
        nonEmpty.length > 0 && nonEmpty.every((l) => /^[ \t]*\d+\.\s+/.test(l));
      let counter = 1;
      nextLines = lines.map((line) => {
        if (lines.length > 1 && line.trim() === '') return line;
        if (allNumbered) {
          return line.replace(/^[ \t]*\d+\.\s+/, '');
        }
        const cleaned = line.replace(/^[ \t]*(?:\d+\.\s+|-\s+)/, '');
        const prefixed = `${counter}. ${cleaned}`;
        counter += 1;
        return prefixed;
      });
    }

    const replaced = nextLines.join('\n');
    const nextValue = `${value.slice(0, blockStart)}${replaced}${value.slice(blockEnd)}`;
    onChange(nextValue);

    if (start === end) {
      restoreSelection(blockStart + replaced.length, blockStart + replaced.length);
    } else {
      restoreSelection(blockStart, blockStart + replaced.length);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const rawText = e.clipboardData.getData('text/plain');
    if (rawText === undefined) return;
    e.preventDefault();
    const cleaned = normalizePastedPlainText(rawText);
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const nextValue = `${value.slice(0, start)}${cleaned}${value.slice(end)}`;
    onChange(nextValue);
    const cursorPos = start + cleaned.length;
    restoreSelection(cursorPos, cursorPos);
  };

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#0068B8] ${className}`}
    >
      {showToolbar && (
        <div
          className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1"
          role="toolbar"
          aria-label="Thanh định dạng chữ"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyWrap('**', 'đậm')}
            title="Chữ đậm (**đậm**)"
            aria-label="Chữ đậm"
            className="inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg px-2 text-sm font-bold text-slate-800 hover:bg-slate-200/80 active:bg-slate-300/70 cursor-pointer"
          >
            B
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyLinePrefix('bullet')}
            title="Gạch đầu dòng (- )"
            aria-label="Gạch đầu dòng"
            className="inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg px-2 text-base font-bold text-slate-800 hover:bg-slate-200/80 active:bg-slate-300/70 cursor-pointer"
          >
            •
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyLinePrefix('number')}
            title="Danh sách đánh số (1. )"
            aria-label="Danh sách đánh số"
            className="inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg px-2 text-sm font-semibold tabular-nums text-slate-800 hover:bg-slate-200/80 active:bg-slate-300/70 cursor-pointer"
          >
            1.
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyWrap('==', 'nổi bật')}
            title="Tô nổi bật (==nổi bật==)"
            aria-label="Tô nổi bật"
            className="inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg px-2 text-sm text-slate-800 hover:bg-amber-100 active:bg-amber-200 cursor-pointer"
          >
            <span aria-hidden="true">🖍</span>
          </button>
        </div>
      )}
      <textarea
        ref={textareaRef}
        rows={minRows}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onPaste={handlePaste}
        className="block w-full resize-none overflow-hidden bg-white px-3.5 py-2 text-base leading-relaxed text-slate-900 focus:outline-none"
      />
    </div>
  );
}
