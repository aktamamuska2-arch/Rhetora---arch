'use client';

import React from 'react';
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
          <span className="font-display italic font-semibold text-[var(--ink)]">
            {question.targetWord}
          </span>
        </p>
      )}
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={question.prompt}>
        {question.options.map((opt) => {
          const isSelected = selected === opt.id;
          const isCorrect = opt.id === question.correctAnswer;
          let stateClass =
            'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]';
          if (revealCorrect) {
            if (isCorrect) {
              stateClass =
                'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-[var(--ink)]';
            } else if (isSelected && !isCorrect) {
              stateClass =
                'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30 text-[var(--ink)]';
            }
          } else if (isSelected) {
            stateClass =
              'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]';
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(opt.id)}
              className={`w-full text-left rounded-lg border px-4 py-3 flex items-start gap-3 transition-colors ${stateClass} disabled:cursor-default`}
            >
              <span
                className={`font-mono-num text-xs font-semibold w-6 h-6 rounded shrink-0 flex items-center justify-center mt-0.5 ${
                  revealCorrect && isCorrect
                    ? 'bg-emerald-600 text-white'
                    : revealCorrect && isSelected && !isCorrect
                      ? 'bg-rose-600 text-white'
                      : isSelected
                        ? 'bg-[var(--accent)] text-white dark:text-slate-950'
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
    { id: 'TRUE', desc: 'Didukung eksplisit oleh teks' },
    { id: 'FALSE', desc: 'Bertentangan langsung dengan teks' },
    { id: 'NOT GIVEN', desc: 'Bukti teks tidak cukup / tidak dibahas' },
  ];

  return (
    <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label={question.prompt}>
      {choices.map((c) => {
        const isSelected = selected === c.id;
        const isCorrect = c.id === question.correctAnswer;
        let stateClass =
          'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]';
        if (revealCorrect) {
          if (isCorrect) {
            stateClass = 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30';
          } else if (isSelected && !isCorrect) {
            stateClass = 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30';
          }
        } else if (isSelected) {
          stateClass = 'border-[var(--accent)] bg-[var(--accent-soft)]';
        }

        return (
          <button
            key={c.id}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(c.id)}
            className={`w-full text-left rounded-lg border px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${stateClass} disabled:cursor-default`}
          >
            <span className="font-mono-num text-sm font-semibold tracking-wide">
              {c.id}
            </span>
            <span className="text-xs text-[var(--ink-muted)] text-right">{c.desc}</span>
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

  const updatePara = (para: string, headingId: string) => {
    onChange({ ...currentMap, [para]: headingId });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-[var(--surface-muted)] rounded-lg p-4">
        <p className="text-xs font-medium text-[var(--ink-muted)] mb-2">
          Daftar Pilihan Heading
        </p>
        <ul className="flex flex-col gap-1.5 text-sm text-[var(--ink)]">
          {question.headingPool.map((h) => (
            <li key={h.id} className="flex gap-2">
              <span className="font-mono-num font-semibold text-[var(--accent)] w-8 shrink-0">
                {h.id}.
              </span>
              <span>{h.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        {question.targetParagraphs.map((para) => {
          const picked = currentMap[para] ?? '';
          const expected = question.correctAnswer[para] ?? '';
          const isMatch = revealCorrect && picked === expected;
          const isWrong = revealCorrect && picked !== expected;

          return (
            <div
              key={para}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-4 py-3 ${
                isMatch
                  ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : isWrong
                    ? 'border-rose-600 bg-rose-50/50 dark:bg-rose-950/20'
                    : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              <label
                htmlFor={`match-${question.id}-${para}`}
                className="text-sm font-semibold text-[var(--ink)] whitespace-nowrap"
              >
                Paragraf {para}
              </label>
              <select
                id={`match-${question.id}-${para}`}
                disabled={disabled}
                value={picked}
                onChange={(e) => updatePara(para, e.target.value)}
                className="sm:max-w-[72%] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="">— Pilih heading —</option>
                {question.headingPool.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.id}. {h.text}
                  </option>
                ))}
              </select>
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
        <div className="rounded-lg bg-[var(--surface-muted)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ink)]">
          {question.contextText}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`input-${question.id}`}
          className="text-xs font-medium text-[var(--ink-secondary)] flex items-center justify-between"
        >
          <span>Ketik jawaban Anda (maks. {question.wordLimit} kata)</span>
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
          className={`w-full rounded-lg border px-4 py-3 text-sm bg-[var(--surface)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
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
      <p className="text-xs text-[var(--ink-muted)]">
        Pilih paragraf bukti langsung pada panel bacaan di kiri, atau klik label paragraf di bawah ini:
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label={question.prompt}>
        {passage.paragraphs.map((p) => {
          const isSelected = selected === p.label;
          const isCorrect = p.label === question.correctAnswer;
          let stateClass =
            'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]';
          if (revealCorrect) {
            if (isCorrect) {
              stateClass = 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30';
            } else if (isSelected && !isCorrect) {
              stateClass = 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30';
            }
          } else if (isSelected) {
            stateClass = 'border-[var(--accent)] bg-[var(--accent-soft)]';
          }

          return (
            <button
              key={p.label}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(p.label)}
              className={`rounded-lg border px-4 py-3 text-sm font-semibold text-center transition-colors ${stateClass} disabled:cursor-default`}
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

export function isResponseReady(question: Question, response: UserResponse | undefined): boolean {
  if (!response) return false;
  if (question.type === 'matching_headings') {
    if (typeof response !== 'object') return false;
    return question.targetParagraphs.every((p) => Boolean(response[p]?.trim()));
  }
  return typeof response === 'string' && response.trim().length > 0;
}
