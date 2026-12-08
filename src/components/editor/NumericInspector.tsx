import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { NumericCardData, NumericToleranceType } from '../../types/lesson';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  COMMON_NUMERIC_UNITS,
  DEFAULT_NUMERIC_INSTRUCTION,
  formatNumericWithUnit,
  formatVietnameseNumber,
  getNumericMaxDiff,
  parseVietnameseNumber,
} from '../../utils/numericUtils';
import { LONG_QUESTION_HINT, isLongQuestion } from '../../utils/typography';
import { RichTextarea } from './RichTextarea';

interface NumericInspectorProps {
  card: NumericCardData;
  onUpdateCard: (next: NumericCardData) => void;
}

export function NumericInspector({
  card,
  onUpdateCard,
}: NumericInspectorProps) {
  const [answerText, setAnswerText] = useState<string>(() =>
    Number.isFinite(card.answer) ? formatVietnameseNumber(card.answer) : '',
  );
  const [tolText, setTolText] = useState<string>(() =>
    card.tolerance && card.tolerance > 0
      ? formatVietnameseNumber(card.tolerance)
      : '0',
  );

  // Sync text only when switching cards / external value mismatch
  useEffect(() => {
    const parsedCur = parseVietnameseNumber(answerText);
    if (
      Number.isFinite(card.answer) &&
      (parsedCur === null || Math.abs(parsedCur - card.answer) > 1e-9)
    ) {
      setAnswerText(formatVietnameseNumber(card.answer));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.answer]);

  useEffect(() => {
    const cardTol = card.tolerance ?? 0;
    const parsedCur = parseVietnameseNumber(tolText);
    if (parsedCur === null || Math.abs(parsedCur - cardTol) > 1e-9) {
      setTolText(formatVietnameseNumber(cardTol));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.tolerance]);

  const tolType: NumericToleranceType = card.toleranceType ?? 'absolute';
  const bloomValue = card.bloom ?? 'ÁP DỤNG';
  const bloomIsUnknown = !isValidBloomLevel(card.bloom);
  const unit = card.unit?.trim() || '';

  const parsedAnswer = parseVietnameseNumber(answerText);
  const answerInvalid = answerText.trim().length > 0 && parsedAnswer === null;
  const tolNum = card.tolerance && card.tolerance > 0 ? card.tolerance : 0;
  const maxDiff = Number.isFinite(card.answer)
    ? getNumericMaxDiff(card.answer, tolNum, tolType)
    : 0;

  return (
    <>
      <div>
        <label className="block text-base font-semibold text-slate-900">
          Bối cảnh (không bắt buộc)
        </label>
        <RichTextarea
          minRows={2}
          value={card.context ?? ''}
          onChange={(next) =>
            onUpdateCard({
              ...card,
              context: next.trim() ? next : undefined,
            })
          }
          ariaLabel="Bối cảnh câu hỏi tính nhanh"
          placeholder="Mô tả tình huống, số liệu hoặc thông tin nền trước câu hỏi..."
          className="mt-1.5"
        />
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Câu hỏi tính nhanh
        </label>
        <RichTextarea
          minRows={3}
          value={card.question}
          onChange={(next) => onUpdateCard({ ...card, question: next })}
          className="mt-1.5"
        />
        {isLongQuestion(card.question) && (
          <p className="mt-1.5 text-sm font-medium text-amber-700">
            {LONG_QUESTION_HINT}
          </p>
        )}
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Hướng dẫn ngắn (tùy chọn)
        </label>
        <input
          type="text"
          value={card.instruction ?? ''}
          onChange={(e) =>
            onUpdateCard({
              ...card,
              instruction: e.target.value ? e.target.value : undefined,
            })
          }
          placeholder={DEFAULT_NUMERIC_INSTRUCTION}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
        />
      </div>

      {/* Answer & Unit */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Đáp án số
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={answerText}
            onChange={(e) => {
              const raw = e.target.value;
              setAnswerText(raw);
              const parsed = parseVietnameseNumber(raw);
              if (parsed !== null) {
                onUpdateCard({ ...card, answer: parsed });
              }
            }}
            placeholder="Nhập đáp án số..."
            className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-base font-semibold tabular-nums ${
              answerInvalid ? 'border-[#C8102E]' : 'border-slate-300'
            }`}
          />
          {answerInvalid ? (
            <p className="mt-1 text-xs font-medium text-[#C8102E]">
              Số chưa đúng định dạng (dấu chấm ngăn hàng nghìn, dấu phẩy cho số lẻ).
            </p>
          ) : Number.isFinite(card.answer) ? (
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Hiển thị: <strong>{formatNumericWithUnit(card.answer, unit)}</strong>
            </p>
          ) : null}
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Đơn vị (tùy chọn)
          </label>
          <input
            type="text"
            list="mm-numeric-units"
            value={card.unit ?? ''}
            onChange={(e) =>
              onUpdateCard({
                ...card,
                unit: e.target.value ? e.target.value : undefined,
              })
            }
            placeholder="đ, %, cái, kg, thùng..."
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
          />
          <datalist id="mm-numeric-units">
            {COMMON_NUMERIC_UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {['đ', '%', 'cái', 'kg', 'thùng'].map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onUpdateCard({ ...card, unit: u })}
                className={`rounded-md border px-2 py-0.5 text-xs font-semibold cursor-pointer ${
                  unit === u
                    ? 'border-[#0068B8] bg-[#0068B8] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tolerance */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <label className="block text-base font-semibold text-slate-900">
          Sai số cho phép (0 = phải đúng chính xác)
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <input
            type="text"
            inputMode="decimal"
            value={tolText}
            onChange={(e) => {
              const raw = e.target.value;
              setTolText(raw);
              if (!raw.trim()) {
                onUpdateCard({ ...card, tolerance: 0 });
                return;
              }
              const parsed = parseVietnameseNumber(raw);
              if (parsed !== null && parsed >= 0) {
                onUpdateCard({ ...card, tolerance: parsed });
              }
            }}
            placeholder="0"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
          />
          <select
            value={tolType}
            onChange={(e) =>
              onUpdateCard({
                ...card,
                toleranceType: e.target.value as NumericToleranceType,
              })
            }
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-medium text-slate-800"
          >
            <option value="absolute">
              ± giá trị{unit ? ` (${unit})` : ''}
            </option>
            <option value="percent">± phần trăm (%)</option>
          </select>
        </div>
        {tolNum > 0 && Number.isFinite(card.answer) && (
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Khoảng chấm Đúng:{' '}
            <strong>
              {formatNumericWithUnit(card.answer - maxDiff, unit)}
            </strong>{' '}
            đến{' '}
            <strong>
              {formatNumericWithUnit(card.answer + maxDiff, unit)}
            </strong>
          </p>
        )}
      </div>

      {/* Step-by-step explanation */}
      <div>
        <label className="block text-base font-semibold text-slate-900">
          Cách tính từng bước (hiện sau khi kiểm tra)
        </label>
        <RichTextarea
          minRows={4}
          value={card.stepsExplain ?? ''}
          onChange={(next) => onUpdateCard({ ...card, stepsExplain: next })}
          className="mt-1.5"
        />
      </div>

      {/* Points & Bloom */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Điểm thẻ
          </label>
          <input
            type="number"
            min={0.5}
            max={100}
            step={0.5}
            value={card.points ?? 1}
            onChange={(e) => {
              const v = Number(e.target.value);
              onUpdateCard({
                ...card,
                points: Number.isFinite(v) && v > 0 ? v : 1,
              });
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
          />
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Mức độ Bloom
          </label>
          <select
            value={bloomIsUnknown ? '' : bloomValue}
            onChange={(e) =>
              onUpdateCard({
                ...card,
                bloom: e.target.value || undefined,
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
          >
            {bloomIsUnknown && (
              <option value="">(Giá trị lạ: {card.bloom})</option>
            )}
            {BLOOM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {bloomIsUnknown && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Mức Bloom &ldquo;{card.bloom}&rdquo; không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
          </span>
        </div>
      )}
    </>
  );
}
