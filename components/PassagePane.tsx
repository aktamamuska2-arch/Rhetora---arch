'use client';

import React, { useState } from 'react';
import { Bookmark, Check, Minus, Plus } from 'lucide-react';
import type { Passage } from '@/lib/rhetora/types';
import { getDomainById } from '@/lib/rhetora/curriculum';

interface PassagePaneProps {
  passage: Passage;
  fontSize: 'sm' | 'md' | 'lg';
  onFontSizeChange: (next: 'sm' | 'md' | 'lg') => void;
  highlightParagraph?: string | null;
  highlightQuote?: string | null;
  selectableParagraphs?: boolean;
  selectedParagraph?: string | null;
  onSelectParagraph?: (label: string) => void;
  submitted?: boolean;
}

function renderWithHighlight(text: string, quote: string | null | undefined) {
  if (!quote || quote.trim().length < 5) return text;
  const idx = text.toLowerCase().indexOf(quote.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + quote.length);
  const after = text.slice(idx + quote.length);
  return (
    <>
      {before}
      <mark className="bg-[var(--accent-soft)] text-[var(--ink)] underline decoration-[var(--accent)] decoration-2 underline-offset-4 rounded px-1 py-0.5">
        {match}
      </mark>
      {after}
    </>
  );
}

const FONT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[15px]',
  md: 'text-[16.5px]',
  lg: 'text-[18px]',
};

export function PassagePane({
  passage,
  fontSize,
  onFontSizeChange,
  highlightParagraph,
  highlightQuote,
  selectableParagraphs = false,
  selectedParagraph,
  onSelectParagraph,
  submitted = false,
}: PassagePaneProps) {
  const domain = getDomainById(passage.domainId);
  const [markedParas, setMarkedParas] = useState<Record<string, boolean>>({});

  const stepSize = (dir: -1 | 1) => {
    const order: Array<'sm' | 'md' | 'lg'> = ['sm', 'md', 'lg'];
    const idx = order.indexOf(fontSize);
    const next = order[Math.max(0, Math.min(order.length - 1, idx + dir))];
    onFontSizeChange(next);
  };

  const toggleMark = (label: string) => {
    setMarkedParas((prev) => ({
      ...prev,
      [label]: !prev[label],
    }));
  };

  return (
    <section
      aria-label={`Teks bacaan: ${passage.title}`}
      className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 sm:p-7 flex flex-col gap-5"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] mb-2">
            <span className="font-semibold text-[var(--accent)]">{domain.nameId}</span>
            <span aria-hidden="true">·</span>
            <span>{passage.cefrTarget}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{passage.wordCount} kata</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{passage.estimatedMinutes} mnt</span>
            {passage.sourceType === 'ai_generated' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--accent)] font-semibold">AI Practice</span>
              </>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)] leading-snug text-balance">
            {passage.title}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Ukuran teks">
          <button
            type="button"
            onClick={() => stepSize(-1)}
            disabled={fontSize === 'sm'}
            aria-label="Perkecil huruf"
            className="p-2 rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] disabled:opacity-40"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepSize(1)}
            disabled={fontSize === 'lg'}
            aria-label="Perbesar huruf"
            className="p-2 rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {selectableParagraphs && !submitted ? (
        <p className="text-xs font-semibold text-[var(--accent)]">
          Klik paragraf di bawah ini yang berisi bukti utama untuk soal saat ini.
        </p>
      ) : (
        <p className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
          <Bookmark className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
          <span>Tip: Klik huruf paragraf (A, B, C...) untuk menandai fokus bacamu.</span>
        </p>
      )}

      <div className={`passage-prose flex flex-col gap-5 text-[var(--ink)] ${FONT_CLASSES[fontSize]}`}>
        {passage.paragraphs.map((para) => {
          const isEvidenceTarget =
            highlightParagraph?.toUpperCase() === para.label.toUpperCase();
          const isSelected =
            selectableParagraphs &&
            selectedParagraph?.toUpperCase() === para.label.toUpperCase();
          const isMarked = !selectableParagraphs && Boolean(markedParas[para.label]);

          const wrapperClass = `relative rounded-xl p-3 -mx-3 transition-colors ${
            isEvidenceTarget
              ? 'bg-[var(--accent-soft)]/70 ring-1 ring-[var(--accent)]/60'
              : isSelected
                ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                : isMarked
                  ? 'bg-[var(--surface-muted)]/80 ring-1 ring-[var(--border)]'
                  : selectableParagraphs && !submitted
                    ? 'hover:bg-[var(--surface-muted)]'
                    : ''
          }`;

          const badge = selectableParagraphs && onSelectParagraph && !submitted ? (
            <span
              className={`font-mono-num text-xs font-bold shrink-0 mt-1.5 w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
              }`}
            >
              {isSelected ? <Check className="w-3.5 h-3.5" /> : para.label}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => toggleMark(para.label)}
              aria-pressed={isMarked}
              aria-label={`Tandai fokus Paragraf ${para.label}`}
              className={`font-mono-num text-xs font-bold shrink-0 mt-1.5 w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                isEvidenceTarget
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : isMarked
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]'
              }`}
            >
              {para.label}
            </button>
          );

          const content = (
            <div className="flex gap-3.5 items-start text-left">
              {badge}
              <p className="flex-1 text-pretty max-w-[65ch]">
                {isEvidenceTarget
                  ? renderWithHighlight(para.text, highlightQuote)
                  : para.text}
              </p>
            </div>
          );

          if (selectableParagraphs && onSelectParagraph && !submitted) {
            return (
              <button
                key={para.label}
                type="button"
                onClick={() => onSelectParagraph(para.label)}
                aria-label={`Pilih Paragraf ${para.label} sebagai bukti`}
                className={`${wrapperClass} w-full cursor-pointer`}
              >
                {content}
              </button>
            );
          }

          return (
            <div key={para.label} className={wrapperClass}>
              {content}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-3">
        Materi latihan orisinal bergaya IELTS Academic — bukan soal ujian resmi IELTS.
      </p>
    </section>
  );
}
