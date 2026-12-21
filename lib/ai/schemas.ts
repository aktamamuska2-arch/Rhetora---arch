export const GENERATED_CONTENT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    passage: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Concise academic passage title.' },
        subtitle: { type: 'string', description: 'Domain and subtopic label.' },
        subtopic: { type: 'string' },
        paragraphs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'Single uppercase letter A, B, C, D, ...' },
              text: { type: 'string', description: 'Authentic academic English paragraph.' },
            },
            required: ['label', 'text'],
          },
        },
      },
      required: ['title', 'subtitle', 'subtopic', 'paragraphs'],
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'multiple_choice',
              'true_false_not_given',
              'matching_headings',
              'sentence_completion',
              'summary_completion',
              'short_answer',
              'vocabulary_in_context',
              'evidence_identification',
            ],
          },
          skillId: { type: 'string' },
          skillLabel: { type: 'string' },
          prompt: { type: 'string' },
          explanationId: {
            type: 'string',
            description: 'Clear explanation in Bahasa Indonesia citing passage evidence.',
          },
          hintId: {
            type: 'string',
            description: 'Brief reading strategy hint in Bahasa Indonesia.',
          },
          evidenceParagraph: { type: 'string', description: 'Single uppercase paragraph label.' },
          evidenceQuote: {
            type: 'string',
            description: 'EXACT verbatim substring copied from evidenceParagraph.',
          },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
          correctAnswer: {
            type: 'string',
            description:
              'For MCQ/vocab: option ID A-D. For TFNG: TRUE, FALSE, or NOT GIVEN. For evidence_identification: paragraph letter. For completion/short_answer: short exact phrase. For matching_headings: JSON string mapping paragraph letters to heading ids.',
          },
          wordLimit: { type: 'integer' },
          contextText: { type: 'string', description: 'Must include ____ for completion questions.' },
          acceptableAnswers: {
            type: 'array',
            items: { type: 'string' },
          },
          headingPool: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
          targetParagraphs: {
            type: 'array',
            items: { type: 'string' },
          },
          targetWord: { type: 'string' },
        },
        required: [
          'type',
          'skillId',
          'skillLabel',
          'prompt',
          'explanationId',
          'hintId',
          'evidenceParagraph',
          'evidenceQuote',
          'correctAnswer',
        ],
      },
    },
  },
  required: ['passage', 'questions'],
};

export const AI_REVIEW_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    flaggedIds: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['id', 'reason'],
      },
    },
  },
  required: ['summary', 'flaggedIds'],
};
