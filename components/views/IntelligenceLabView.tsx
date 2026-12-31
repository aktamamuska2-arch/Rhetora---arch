'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { useRhetora } from '@/components/AppContext';
import { DecisionLabTab } from '@/components/lab/DecisionLabTab';
import { SemanticLabTab } from '@/components/lab/SemanticLabTab';
import { EvaluationTab } from '@/components/lab/EvaluationTab';
import { CompetencyGraphTab } from '@/components/lab/CompetencyGraphTab';

interface LabStatusResponse {
  sdk: string;
  apiVersion: string;
  decision: { model: string; status: string; configured: boolean };
  embedding: { model: string; status: string; configured: boolean };
}

export function IntelligenceLabView() {
  const { intelligenceConfig, saveExperiment } = useRhetora();
  const [tab, setTab] = useState<'decision' | 'semantic' | 'evaluation' | 'graph'>('decision');
  const [status, setStatus] = useState<LabStatusResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/intelligence/status')
      .then((r) => r.json())
      .then((data: LabStatusResponse) => {
        if (active) setStatus(data);
      })
      .catch(() => {
        if (active) setStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-6"
    >
      <header className="flex flex-col gap-4 border-b border-[var(--border)] pb-6">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
              Rhetora V1.3 · Reliability Hardening &amp; Adaptive Reading Intelligence
            </p>
            <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
              Intelligence Lab
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl leading-relaxed">
              Ruang eksperimen terpisah untuk menguji <strong>Gemini Decision 2</strong>, <strong>Gemini Embedding 2</strong>, dan <strong>Governed Competency Graph</strong> (canonical read-only, diagnostik pelajar terisolasi, serta proposal registry) tanpa mengganggu jalur belajar utama.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap sm:flex-nowrap items-center p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
              {(
                [
                  ['decision', 'Decision Lab'],
                  ['semantic', 'Semantic Lab'],
                  ['evaluation', 'Evaluation'],
                  ['graph', 'Competency Graph'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    tab === key
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)] font-mono-num">
          <span>
            Decision 2:{' '}
            <strong className="text-[var(--ink)]">
              {!intelligenceConfig.decisionEnabled
                ? 'Nonaktif'
                : status?.decision.configured
                  ? 'Siap (Preview · v1beta)'
                  : 'Memeriksa / Belum ada kunci'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Embedding 2:{' '}
            <strong className="text-[var(--ink)]">
              {!intelligenceConfig.embeddingEnabled
                ? 'Nonaktif'
                : status?.embedding.configured
                  ? `Siap (GA · ${intelligenceConfig.embeddingDimension}d)`
                  : 'Memeriksa / Belum ada kunci'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <Link to="/settings" className="text-[var(--accent)] hover:underline font-sans">
            Atur feature flag →
          </Link>
        </div>
      </header>

      {tab === 'decision' && (
        <DecisionLabTab
          enabled={intelligenceConfig.decisionEnabled}
          onSaveExperiment={saveExperiment}
        />
      )}
      {tab === 'semantic' && (
        <SemanticLabTab enabled={intelligenceConfig.embeddingEnabled} />
      )}
      {tab === 'evaluation' && (
        <EvaluationTab
          decisionEnabled={intelligenceConfig.decisionEnabled}
          embeddingEnabled={intelligenceConfig.embeddingEnabled}
        />
      )}
      {tab === 'graph' && <CompetencyGraphTab />}
    </motion.div>
  );
}
