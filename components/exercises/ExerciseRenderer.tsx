'use client';

import React, { useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import type {
  CompletionQuestion,
  EvidenceIdentificationQuestion,
  MatchingHeadingsQuestion,
  MultipleChoiceQuestion,
  Passage,
  Question,
  TfngQuestion,
  UserResponse,
} from '@/lib/rhetora/types';
import { countWords } from '@/lib/rhetora/evaluation';

interface ExerciseProps<Q extends Question = Question> {
  question: Q;
  passage: Passage;
  value: UserResponse | undefined;
  onChange: (next: UserResponse) => void;
  disabled?: boolean;
  revealCorrect?: boolean;
}

function MultipleChoiceRenderer({
  question,
  value,
  onChange,
  disabled,
  revealCorrect,
}: ExerciseProps<MultipleChoiceQuestion>) {
  const selected = typeof value === 'string' ? value : '';
  return (
    <div className="flex flex-col gap-3">
      {question.type === 'vocabulary_in_context' && question.targetWord && (
        <p className="text-xs text-[var(--ink-muted)]">
          Kata target:{' '}
          <span className="font-display italic font-bold text-sm text-[var(--accent)]">
            {question.targetWord}
          </span>
        </p>
      )}
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={question.prompt}>
        {question.options.map((opt) => {
          const isSelected = selected === opt.id;
          const isCorrect = opt.id === question.correctAnswer;
          let stateClass =
            'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-muted)]/50';
          if (revealCorrect) {
            if (isCorrect) {
              stateClass =
                'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-[var(--ink)]';
            } else if (isSelected && !isCorrect) {
              stateClass =
                'border-rose-600 bg-rose-50 dark:bg-rose-950/30 text-[var(--ink)]';
            }
          } else if (isSelected) {
            stateClass =
              'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)] ring-1 ring-[var(--accent)]';
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(opt.id)}
              className={`w-full text-left rounded-xl border px-4 py-3.5 min-h-[48px] flex items-start gap-3 transition-colors ${stateClass} disabled:cursor-default`}
            >
              <span
                className={`font-mono-num text-xs font-bold w-6 h-6 rounded-lg shrink-0 flex items-center justify-center mt-0.5 ${
                  revealCorrect && isCorrect
                    ? 'bg-emerald-600 text-white'
                    : revealCorrect && isSelected && !isCorrect
                      ? 'bg-rose-600 text-white'
                      : isSelected
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                {opt.id}
              </span>
              <span className="text-sm leading-relaxed flex-1">{opt.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TfngRenderer({
  question,
  value,
  onChange,
  disabled,
  revealCorrect,
}: ExerciseProps<TfngQuestion>) {
  const selected = typeof value === 'string' ? value : '';
  const choices: Array<{ id: 'TRUE' | 'FALSE' | 'NOT GIVEN'; desc: string }> = [
    { id: 'TRUE', desc: 'Sesuai & didukung teks' },
    { id: 'FALSE', desc: 'Bertentangan dengan teks' },
    { id: 'NOT GIVEN', desc: 'Tidak dibahas di teks' },
  ];

  return (
    <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label={question.prompt}>
      {choices.map((c) => {
        const isSelected = selected === c.id;
        const isCorrect = c.id === question.correctAnswer;
        let stateClass =
          'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-muted)]/50';
        if (revealCorrect) {
          if (isCorrect) {
            stateClass = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30';
          } else if (isSelected && !isCorrect) {
            stateClass = 'border-rose-600 bg-rose-50 dark:bg-rose-950/30';
          }
        } else if (isSelected) {
          stateClass =
            'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]';
        }

        return (
          <button
            key={c.id}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(c.id)}
            className={`w-full text-left rounded-xl border px-4 py-3.5 min-h-[48px] flex items-center justify-between gap-3 transition-colors ${stateClass} disabled:cursor-default`}
          >
            <span className="font-mono-num text-sm font-bold tracking-wide text-[var(--ink)]">
              {c.id}
            </span>
            <span className="text-xs text-[var(--ink-secondary)] text-right">{c.desc}</span>
          </button>
        );
      })}
    </div>
  );
}

function MatchingHeadingsRenderer({
  question,
  value,
  onChange,
  disabled,
  revealCorrect,
}: ExerciseProps<MatchingHeadingsQuestion>) {
  const currentMap: Record<string, string> =
    typeof value === 'object' && value !== null ? value : {};
  const [pickedHeading, setPickedHeading] = useState<string | null>(null);
  const [pickedPara, setPickedPara] = useState<string | null>(null);

  const assignPair = (para: string, headingId: string) => {
    const next = { ...currentMap };
    // Keep pairings 1-to-1 by clearing previous paragraph if the same heading was used elsewhere
    for (const [k, v] of Object.entries(next)) {
      if (v === headingId && k !== para) {
        delete next[k];
      }
    }
    next[para] = headingId;
    onChange(next);
    setPickedHeading(null);
    setPickedPara(null);
  };

  const clearPara = (para: string) => {
    const next = { ...currentMap };
    delete next[para];
    onChange(next);
  };

  const handleHeadingClick = (headingId: string) => {
    if (disabled) return;
    if (pickedPara) {
      assignPair(pickedPara, headingId);
      return;
    }
    setPickedHeading((prev) => (prev === headingId ? null : headingId));
  };

  const handleParaClick = (para: string) => {
    if (disabled) return;
    if (pickedHeading) {
      assignPair(para, pickedHeading);
      return;
    }
    setPickedPara((prev) => (prev === para ? null : para));
  };

  const headingById = new Map(question.headingPool.map((h) => [h.id, h]));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-[var(--ink-secondary)] flex items-center gap-1.5">
        <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
        <span>
          {pickedHeading
            ? `Sekarang klik Paragraf target untuk heading ${pickedHeading}.`
            : pickedPara
              ? `Sekarang pilih heading yang cocok untuk Paragraf ${pickedPara}.`
              : 'Tap satu heading lalu tap paragraf targetnya (atau sebaliknya).'}
        </span>
      </p>

      {/* Interactive Heading Pool */}
      <div className="flex flex-col gap-2" role="group" aria-label="Pilihan Heading">
        {question.headingPool.map((h) => {
          const pairedPara = Object.entries(currentMap).find(([, hid]) => hid === h.id)?.[0];
          const isActiveHeading = pickedHeading === h.id;

          return (
            <button
              key={h.id}
              type="button"
              disabled={disabled}
              aria-pressed={isActiveHeading}
              onClick={() => handleHeadingClick(h.id)}
              className={`w-full text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                isActiveHeading
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : pairedPara
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]/60 text-[var(--ink)]'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 text-[var(--ink)]'
              } disabled:cursor-default`}
            >
              <span className="flex items-start gap-2.5 text-sm leading-snug">
                <span
                  className={`font-mono-num text-xs font-bold shrink-0 mt-0.5 ${
                    isActiveHeading ? 'opacity-95' : 'text-[var(--accent)]'
                  }`}
                >
                  {h.id}.
                </span>
                <span className="font-medium">{h.text}</span>
              </span>
              {pairedPara && (
                <span
                  className={`font-mono-num text-xs font-bold px-2 py-0.5 rounded-md shrink-0 ${
                    isActiveHeading
                      ? 'bg-white/20 text-[var(--accent-ink)]'
                      : 'bg-[var(--surface)] text-[var(--accent)] border border-[var(--accent)]/30'
                  }`}
                >
                  → {pairedPara}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Paragraph Target Slots */}
      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]" role="group" aria-label="Slot Paragraf">
        {question.targetParagraphs.map((para) => {
          const picked = currentMap[para] ?? '';
          const pairedHeading = picked ? headingById.get(picked) : undefined;
          const expected = question.correctAnswer[para] ?? '';
          const isMatch = revealCorrect && picked === expected;
          const isWrong = revealCorrect && picked !== expected;
          const isAwaiting = pickedPara === para;

          return (
            <div
              key={para}
              className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                isMatch
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/25'
                  : isWrong
                    ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/25'
                    : isAwaiting
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                      : pairedHeading
                        ? 'border-[var(--accent)]/40 bg-[var(--surface)]'
                        : 'border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40'
              }`}
            >
              <button
                type="button"
                disabled={disabled}
                aria-label={`Pasangkan heading untuk Paragraf ${para}`}
                onClick={() => handleParaClick(para)}
                className="flex-1 text-left flex items-center gap-3 min-w-0 py-0.5"
              >
                <span
                  className={`font-mono-num text-xs font-bold px-2 py-1 rounded-lg shrink-0 ${
                    isAwaiting || pairedHeading
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Paragraf {para}
                </span>
                {pairedHeading ? (
                  <span className="text-xs sm:text-sm font-medium text-[var(--ink)] truncate">
                    <strong className="font-mono-num text-[var(--accent)] mr-1">
                      {pairedHeading.id}.
                    </strong>
                    {pairedHeading.text}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--ink-muted)]">
                    {isAwaiting
                      ? 'Pilih heading di atas...'
                      : pickedHeading
                        ? `Tap untuk pasang heading ${pickedHeading}`
                        : 'Tap untuk pilih heading'}
                  </span>
                )}
              </button>

              {pairedHeading && !disabled && (
                <button
                  type="button"
                  onClick={() => clearPara(para)}
                  aria-label={`Hapus pasangan Paragraf ${para}`}
                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-[var(--surface-muted)] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CompletionRenderer({
  question,
  value,
  onChange,
  disabled,
}: ExerciseProps<CompletionQuestion>) {
  const text = typeof value === 'string' ? value : '';
  const words = countWords(text);
  const overLimit = words > question.wordLimit;

  return (
    <div className="flex flex-col gap-3">
      {question.contextText && (
        <div className="rounded-xl bg-[var(--surface-muted)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ink)]">
          {question.contextText}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`input-${question.id}`}
          className="text-xs font-medium text-[var(--ink-secondary)] flex items-center justify-between"
        >
          <span>Ketik jawaban (maks. {question.wordLimit} kata)</span>
          <span
            className={`font-mono-num ${
              overLimit ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-[var(--ink-muted)]'
            }`}
          >
            {words}/{question.wordLimit} kata
          </span>
        </label>
        <input
          id={`input-${question.id}`}
          type="text"
          disabled={disabled}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Salin kata/frasa langsung dari teks..."
          className={`w-full rounded-xl border px-4 py-3 text-sm bg-[var(--surface)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
            overLimit ? 'border-rose-600' : 'border-[var(--border)]'
          }`}
        />
        {overLimit && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            Melebihi batas kata. Ringkas menjadi maksimal {question.wordLimit} kata.
          </p>
        )}
      </div>
    </div>
  );
}

function EvidenceIdentificationRenderer({
  question,
  passage,
  value,
  onChange,
  disabled,
  revealCorrect,
}: ExerciseProps<EvidenceIdentificationQuestion>) {
  const selected = typeof value === 'string' ? value : '';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-[var(--ink-secondary)]">
        Klik langsung paragraf di panel bacaan, atau pilih huruf paragraf di bawah:
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label={question.prompt}>
        {passage.paragraphs.map((p) => {
          const isSelected = selected === p.label;
          const isCorrect = p.label === question.correctAnswer;
          let stateClass =
            'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-muted)]/50';
          if (revealCorrect) {
            if (isCorrect) {
              stateClass = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30';
            } else if (isSelected && !isCorrect) {
              stateClass = 'border-rose-600 bg-rose-50 dark:bg-rose-950/30';
            }
          } else if (isSelected) {
            stateClass =
              'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]';
          }

          return (
            <button
              key={p.label}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(p.label)}
              className={`rounded-xl border px-4 py-3 min-h-[44px] text-sm font-bold text-center transition-colors ${stateClass} disabled:cursor-default`}
            >
              Paragraf {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ExerciseRenderer(props: ExerciseProps) {
  switch (props.question.type) {
    case 'multiple_choice':
    case 'vocabulary_in_context':
      return (
        <MultipleChoiceRenderer
          {...(props as ExerciseProps<MultipleChoiceQuestion>)}
        />
      );
    case 'true_false_not_given':
      return <TfngRenderer {...(props as ExerciseProps<TfngQuestion>)} />;
    case 'matching_headings':
      return (
        <MatchingHeadingsRenderer
          {...(props as ExerciseProps<MatchingHeadingsQuestion>)}
        />
      );
    case 'sentence_completion':
    case 'summary_completion':
    case 'short_answer':
      return (
        <CompletionRenderer {...(props as ExerciseProps<CompletionQuestion>)} />
      );
    case 'evidence_identification':
      return (
        <EvidenceIdentificationRenderer
          {...(props as ExerciseProps<EvidenceIdentificationQuestion>)}
        />
      );
    default:
      return null;
  }
}

export function isMultipleChoiceQuestion(question: Question): boolean {
  return question.type === 'multiple_choice' || question.type === 'vocabulary_in_context';
}

export function isResponseReady(question: Question, response: UserResponse | undefined): boolean {
  if (!response) return false;
  if (question.type === 'matching_headings') {
    if (typeof response !== 'object') return false;
    return question.targetParagraphs.every((p) => Boolean(response[p]?.trim()));
  }
  return typeof response === 'string' && response.trim().length > 0;
}
