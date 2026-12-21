'use client';

import React from 'react';
import { Check, Minus, Plus } from 'lucide-react';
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
      <mark className="bg-amber-200/80 dark:bg-amber-500/30 text-[var(--ink)] rounded px-0.5">
        {match}
      </mark>
      {after}
    </>
  );
}

const FONT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[14.5px]',
  md: 'text-[16px]',
  lg: 'text-[17.5px]',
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
  const stepSize = (dir: -1 | 1) => {
    const order: Array<'sm' | 'md' | 'lg'> = ['sm', 'md', 'lg'];
    const idx = order.indexOf(fontSize);
    const next = order[Math.max(0, Math.min(order.length - 1, idx + dir))];
    onFontSizeChange(next);
  };

  return (
    <section
      aria-label={`Teks bacaan: ${passage.title}`}
      className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 sm:p-7 flex flex-col gap-5"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] mb-2">
            <span>{domain.nameId}</span>
            <span aria-hidden="true">·</span>
            <span>{passage.cefrTarget}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{passage.wordCount} kata</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{passage.estimatedMinutes} mnt</span>
            {passage.sourceType === 'ai_generated' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--accent)] font-medium">AI Practice</span>
              </>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink)] leading-snug text-balance">
            {passage.title}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Ukuran teks">
          <button
            type="button"
            onClick={() => stepSize(-1)}
            disabled={fontSize === 'sm'}
            aria-label="Perkecil huruf"
            className="p-1.5 rounded-md border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] disabled:opacity-40"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepSize(1)}
            disabled={fontSize === 'lg'}
            aria-label="Perbesar huruf"
            className="p-1.5 rounded-md border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {selectableParagraphs && !submitted && (
        <p className="text-xs font-medium text-[var(--accent)]">
          Klik paragraf di bawah ini yang menurut Anda berisi bukti utama untuk pertanyaan saat ini.
        </p>
      )}

      <div className={`passage-prose flex flex-col gap-5 text-[var(--ink)] ${FONT_CLASSES[fontSize]}`}>
        {passage.paragraphs.map((para) => {
          const isEvidenceTarget =
            highlightParagraph?.toUpperCase() === para.label.toUpperCase();
          const isSelected =
            selectableParagraphs &&
            selectedParagraph?.toUpperCase() === para.label.toUpperCase();

          const wrapperClass = `relative rounded-lg p-3 -mx-3 transition-colors ${
            isEvidenceTarget
              ? 'bg-amber-50/80 dark:bg-amber-950/25 ring-1 ring-amber-300/70 dark:ring-amber-700/60'
              : isSelected
                ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                : selectableParagraphs && !submitted
                  ? 'hover:bg-[var(--surface-muted)]'
                  : ''
          }`;

          const content = (
            <div className="flex gap-3 items-start text-left">
              <span
                className={`font-mono-num text-xs font-semibold shrink-0 mt-1.5 w-6 h-6 rounded flex items-center justify-center ${
                  isSelected
                    ? 'bg-[var(--accent)] text-white dark:text-slate-950'
                    : isEvidenceTarget
                      ? 'bg-amber-500 text-white dark:text-slate-950'
                      : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                {isSelected && !submitted ? <Check className="w-3.5 h-3.5" /> : para.label}
              </span>
              <p className="flex-1 text-pretty">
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

      <p className="text-[11px] text-[var(--ink-muted)] border-t border-[var(--border)] pt-3">
        Materi latihan orisinal bergaya IELTS Academic — bukan soal ujian resmi IELTS.
      </p>
    </section>
  );
}
