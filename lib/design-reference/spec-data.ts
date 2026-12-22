import type { BankItem } from './helpers';

export type PageId =
  | 'page-01'
  | 'page-02'
  | 'page-03'
  | 'page-04'
  | 'page-05'
  | 'page-06'
  | 'page-07'
  | 'page-08'
  | 'page-09';

export interface PageSpec {
  id: PageId;
  number: string;
  navLabel: string;
  title: string;
  routeNote: string;
  primaryObjective: string;
  desktopComposition: string;
  mobileComposition: string;
  keyInteractions: string[];
  sharedComponents: string[];
  alternativeStates: string[];
  proposalNotes: string[];
}

export const PAGE_SPECS: PageSpec[] = [
  {
    id: 'page-01',
    number: '01',
    navLabel: 'Home',
    title: 'Home / Learning Dashboard',
    routeNote: 'Existing `/` · Redesigned hierarchy',
    primaryObjective:
      'Give the learner immediate clarity on where they stand, their single best next action, today’s spaced-retention queue, and recent learning momentum without turning the screen into a noisy wall of statistics.',
    desktopComposition:
      '12-column editorial grid inside a calm 240px left-rail shell. Top zone pairs an 8-col "Continue Learning" action card (clear primary CTA + current chapter/group context) with a 4-col compact Progress Summary. Below sits a 3-column learning-mode strip (Focused Practice, Retention Queue, Reading Studio) and a 7/5 split for Chapter Path Snapshot + Recent Activity & Attention Items.',
    mobileComposition:
      'Single-column vertical stack prioritized by action urgency: Continue Learning hero action first, followed by Today’s Retention due strip, compact Stage I progress summary, and quick entry shortcuts—anchored by a 5-item bottom navigation bar.',
    keyInteractions: [
      'Direct one-click resume into the exact next deterministic Question Group or Lesson mode',
      'Direct entry to due spaced-retention items (1, 3, 7, 14, 30 day intervals)',
      'Toggle between Active Learner and New Learner Empty State to verify onboarding clarity',
    ],
    sharedComponents: [
      'AppShellFrame (Desktop Rail + Mobile Bottom Nav)',
      'ProgressTrack (Synchronized bar & tabular counter)',
      'ActionButton Hierarchy',
      'MetaLine (Unboxed dot-separated metadata)',
      'EmptyStatePanel',
    ],
    alternativeStates: [
      'New Learner Empty State: replaces empty metrics with a welcoming 3-step orientation and a single primary CTA into Stage I Chapter 01 Discover.',
      'All Retention Caught Up State: replaces urgent review banner with next scheduled review date.',
    ],
    proposalNotes: [
      '[Proposal] Elevates Reading Studio as an explicit top-level card alongside Focused Practice and Retention instead of burying it inside a Practice Hub tab.',
      '[Proposal] Limits above-the-fold stats to 3 essential indicators instead of simultaneous 8-card telemetry grids.',
    ],
  },
  {
    id: 'page-02',
    number: '02',
    navLabel: 'Learning Path',
    title: 'Learning Path',
    routeNote: 'Existing `/path` · Curriculum tree',
    primaryObjective:
      'Visualize Rhetora’s deterministic curriculum hierarchy (Stage → Chapter → Competency → Question Group → Ordered Questions) so learners always understand prerequisites, chapter criteria, and their exact position in the journey.',
    desktopComposition:
      'Top Stage Switcher strip (Stage I Active, Stages II–IV & Writing Path explicitly marked Planned). Main vertical spine renders connected Stage I Chapters (Ch. 01–08) with expandable detail drawers showing learning objectives, difficulty, prerequisite link, competency tags, ordered Question Groups (never shuffled), and the 4 lesson modes.',
    mobileComposition:
      'Compact horizontal Stage tabs above full-width expandable Chapter accordions. Inside an expanded chapter, Question Groups and the 4 Lesson Modes stack cleanly with 44px+ touch targets.',
    keyInteractions: [
      'Expand/collapse any Chapter to inspect Competencies, Question Groups, and Ordered Questions preview',
      'Switch Stage tabs to inspect upcoming Stages II–IV and Future Writing Path without implying they are playable',
      'Launch any Question Group directly into Guided Practice or Mixed Drills',
    ],
    sharedComponents: [
      'ProgressTrack',
      'StatusIndicator (Mastered / In Progress / Planned)',
      'MetaLine',
      'ActionButton',
    ],
    alternativeStates: [
      'Planned / Unavailable Stage State: Stages II–IV and Writing Path (W01–W16) display clear "Planned for next release" framing without fake playable buttons.',
      'Prerequisite Recommended Notice: subtly flags recommended prior chapters without hard-blocking curious learners.',
    ],
    proposalNotes: [
      '[Existing] Preserves deterministic Stage → Chapter → Competency → Question Group → Ordered Questions order without random shuffling.',
      '[Proposal] Replaces disconnected floating chapter cards with a connected vertical progression spine and explicit ordered-question inspection.',
    ],
  },
  {
    id: 'page-03',
    number: '03',
    navLabel: 'Lesson',
    title: 'Lesson Workspace (4 Modes)',
    routeNote: 'Existing `/lesson/[chapterId]/[lessonType]`',
    primaryObjective:
      'Provide one unified yet pedagogically adaptive workspace shell whose visual scaffolding, hint policy, and feedback cadence clearly reflect whether the learner is in Discover, Guided Practice, Mixed Drills, or Mastery Challenge.',
    desktopComposition:
      'Focused header strip (exit link, chapter/group context, mode indicator, synchronized progress bar + question counter). Discover uses a centered single-column annotated concept flow with side-by-side text example; Guided Practice, Mixed Drills, and Mastery Challenge use a balanced 7/5 split-view (Passage on left with font controls & evidence highlight, Question & Strategy panel on right).',
    mobileComposition:
      'Single-column flow with a sticky segmented toggle ("Reading Passage" | "Question & Answer") and a non-intrusive bottom action bar—eliminating tiny split panes that cause constant scrolling.',
    keyInteractions: [
      'Mode switcher demonstrating distinct scaffolding across Discover, Guided Practice, Mixed Drills, and Mastery Challenge',
      'Optional Hint & Strategy disclosure (available in Discover/Guided, deliberately suppressed in Mixed Drills & Mastery Challenge)',
      'Answer submission with synchronized progress counter, text evidence highlight, and contextual next-step CTA',
    ],
    sharedComponents: [
      'ReadingPassageSurface (Font S/M/L + Evidence Highlight)',
      'ProgressTrack (Counter always agrees with bar)',
      'StatusIndicator',
      'ActionButton',
    ],
    alternativeStates: [
      'Discover Concept Phase: annotated example + strategy tip before entering practice items.',
      'Mastery Challenge Mode: unseen-context cue, zero hints, deferred feedback expectation.',
      'Incorrect Answer Feedback State: pairs clear error cue with exact paragraph citation.',
    ],
    proposalNotes: [
      '[Proposal] Visually differentiates the 4 pedagogical modes via scaffolding density, hint controls, and header intent cues—never identical screens with swapped titles.',
      '[Proposal] Mobile segmented passage/question switcher keeps line length comfortable on 390px screens.',
    ],
  },
  {
    id: 'page-04',
    number: '04',
    navLabel: 'Practice',
    title: 'Practice Hub',
    routeNote: 'Existing `/practice` · Split from Reading Studio & Bank',
    primaryObjective:
      'Centralize Focused Practice, Spaced Long-Term Retention (1, 3, 7, 14, 30 days), Skill Remediation, Recent Mistakes, and Upcoming Reviews with transparent reasons why each activity is recommended.',
    desktopComposition:
      'Top summary strip separating Practice vs Long-Term Retention objectives. Main 12-col layout features a dedicated Long-Term Retention Timeline & Queue (showing Due Now, Scheduled 1d/3d/7d/14d/30d, and Strengthened items), paired with a 7/5 grid for Recommended Skill Remediation (with prerequisite links) + Recent Mistakes & Upcoming Sessions.',
    mobileComposition:
      'Segmented filter ("Due Now" | "Remediation" | "Mistakes" | "Schedule") above full-width action cards that explain the recommendation reason before launching.',
    keyInteractions: [
      'Filter between Due Now, Remediation, Recent Mistakes, and Upcoming Retention Schedule',
      'Inspect the 1 · 3 · 7 · 14 · 30 day retention ladder per competency',
      'Toggle Empty Queue State for learners with zero due reviews',
    ],
    sharedComponents: [
      'MetaLine',
      'StatusIndicator',
      'ActionButton',
      'EmptyStatePanel',
    ],
    alternativeStates: [
      'Caught-Up Retention Empty State: confirms interval health and suggests Focused Practice or Reading Studio without fake urgency.',
      'Zero Mistakes State: acknowledges error-free streak without inventing dummy mistakes.',
    ],
    proposalNotes: [
      '[Proposal] Separates Reading Studio (Page 05) and Question Bank (Page 06) into first-class destinations so Practice Hub stays dedicated to deliberate practice and retention.',
      '[Existing] Uses Rhetora’s 1, 3, 7, 14, 30-day retention intervals and prerequisite remediation logic.',
    ],
  },
  {
    id: 'page-05',
    number: '05',
    navLabel: 'Reading Studio',
    title: 'Reading Studio',
    routeNote: 'Proposal: Promoted from `/practice?mode=extensive` to `/studio`',
    primaryObjective:
      'Offer a calm, editorial, uninterrupted academic reading environment where learners inspect paragraph functions, highlight text, reconstruct the main argument in their own words, and verify transfer on unseen passages.',
    desktopComposition:
      'Generous 65ch editorial passage column (7 cols) with paragraph anchor navigation (A, B, C, D), S/M/L serif typography controls, and inline highlight toggle. Adjacent 5-col Reflection & Reconstruction Studio uses tabbed progressive disclosure ("Paragraph Roles" | "Reconstruct" | "Global Check & Transfer") so cards never crowd the text.',
    mobileComposition:
      'Full-width distraction-free reading flow first, with a floating-free inline accordion below or compact sticky top bar tab switching smoothly to Paragraph Analysis and Argument Reconstruction.',
    keyInteractions: [
      'Adjust passage font size (Compact / Editorial / Large) and jump directly to Paragraph A–D',
      'Toggle inline highlight notes and inspect Paragraph Discourse Functions',
      'Submit a Main Argument Reconstruction and inspect the 4-criterion rubric breakdown',
    ],
    sharedComponents: [
      'ReadingPassageSurface',
      'StatusIndicator',
      'ProgressTrack',
      'ActionButton',
    ],
    alternativeStates: [
      'Pure Reading Focus Mode: collapses right-side studio panel to give the passage maximum editorial breathing room.',
      'Post-Evaluation Rubric State: displays deterministic + optional semantic rubric scores across 4 criteria.',
    ],
    proposalNotes: [
      '[Proposal] Dedicated `/studio` route promotes Extensive Reading & Comprehension Reconstruction as Rhetora’s signature differentiator.',
      '[Existing] Uses Rhetora’s real `buildIntensiveAnnotationGuide` paragraph roles and 4-criterion Comprehension Reconstruction rubric.',
    ],
  },
  {
    id: 'page-06',
    number: '06',
    navLabel: 'Question Bank',
    title: 'Question Bank',
    routeNote: 'Proposal: Promoted from `/practice?mode=bank` to `/bank`',
    primaryObjective:
      'Help learners discover, filter, preview, and launch validated questions by keyword, semantic concept, academic domain, exercise type, or difficulty—with full stem visibility and contextual action labels.',
    desktopComposition:
      'Unified search bar with explicit Search Mode selector (Hybrid RRF / Semantic Embedding 2 / Local Keyword) and clean filter row (8 Academic Domains, 8 Exercise Types, CEFR Level). Results render as structured list rows showing Group context, difficulty, expandable full question stem, and contextual button labels (e.g., "Practice TFNG · Ch. 08").',
    mobileComposition:
      'Search input + collapsible filter sheet trigger, stacked result cards with tap-to-expand stems and full-width contextual practice buttons.',
    keyInteractions: [
      'Switch search mode (Hybrid RRF, Semantic, Keyword) and filter by Domain or Exercise Type',
      'Expand/collapse long question stems so nothing is silently truncated',
      'Trigger Zero-Results or Unindexed Semantic Fallback notice',
    ],
    sharedComponents: [
      'MetaLine',
      'ActionButton',
      'EmptyStatePanel',
      'StatusIndicator',
    ],
    alternativeStates: [
      'No Matching Questions Empty State: offers one-click filter reset.',
      'Semantic Index Not Built Notice: transparently explains fallback to local keyword search without exposing developer jargon.',
    ],
    proposalNotes: [
      '[Proposal] Adds expandable stem disclosure and contextual action labels ("Practice TFNG · Ch. 08") replacing generic repeated "Practice" buttons.',
      '[Proposal] Dedicated `/bank` route keeps Practice Hub focused on retention & remediation.',
    ],
  },
  {
    id: 'page-07',
    number: '07',
    navLabel: 'Test Center',
    title: 'Test Center',
    routeNote: 'Existing `/test` · 4-state simulation flow',
    primaryObjective:
      'Deliver a credible, distraction-minimal timed academic reading simulation with unmistakable boundaries between Preparation, Active Exam, Submit Confirmation, and Results Summary.',
    desktopComposition:
      'Preparation shows 3-passage package structure, question group sequence, duration, and internal-indicator disclaimer. Active Exam hides sidebar chrome for a distraction-free split view (Passage + Question Group + right-rail Question Navigator & Countdown). Confirmation uses a focused inline review check. Results displays group accuracy and evidence review.',
    mobileComposition:
      'Preparation cards stack cleanly; Active Exam places compact timer + question-jump drawer trigger in a minimal top bar, keeping passage and active question comfortably readable.',
    keyInteractions: [
      'Step smoothly across all 4 states: Preparation → Active Exam → Submit Confirmation → Results Summary',
      'Navigate between numbered questions and flag items for review during Active Exam',
      'Inspect answered vs unanswered counts on the inline Submission Confirmation screen before finalizing',
    ],
    sharedComponents: [
      'ReadingPassageSurface',
      'ProgressTrack',
      'StatusIndicator',
      'ActionButton',
    ],
    alternativeStates: [
      'Unanswered Questions Warning on Confirmation: highlights skipped items before final submission.',
      'No Prior Test History State on Preparation view.',
    ],
    proposalNotes: [
      '[Proposal] Adds explicit inline Submit Confirmation state and question flagging before grading.',
      '[Existing] Strictly labels estimated bands as internal practice indicators—never official IELTS or CEFR certifications.',
    ],
  },
  {
    id: 'page-08',
    number: '08',
    navLabel: 'Analytics',
    title: 'Analytics & Progress',
    routeNote: 'Existing `/analytics` · Decision-oriented diagnostics',
    primaryObjective:
      'Help learners interpret their learning trajectory, distinguish missing data from zero performance, spot frequent error categories, and take the right next action—without peer leaderboards or decorative charts.',
    desktopComposition:
      '4-card decision summary row (Accuracy Trend, Stage I Completion, Active Retention Health, Internal Practice Indicator). Below: 7/5 split for Chapter Completion & Accuracy Trajectory SVG chart + Skill Mastery Matrix (5 explicit states: Insufficient Data, Not Started, In Progress, Completed, Mastered), followed by Top Error Patterns with direct remediation actions and Recent Activity table.',
    mobileComposition:
      'Vertical narrative flow: 2×2 key summary cards, interactive SVG accuracy sparkline, compact 5-state mastery breakdown, and actionable error diagnosis rows.',
    keyInteractions: [
      'Toggle between Active Learner Data and Insufficient Data / New Learner State',
      'Filter Skill Matrix by mastery state (Insufficient Data, Not Started, In Progress, Completed, Mastered)',
      'Jump directly from any Top Error Pattern to targeted practice',
    ],
    sharedComponents: [
      'ProgressTrack',
      'StatusIndicator',
      'MetaLine',
      'EmptyStatePanel',
    ],
    alternativeStates: [
      'Insufficient Data State: clearly renders "—" and explains minimum 3 items needed before calculating skill accuracy—never shows 0%.',
    ],
    proposalNotes: [
      '[Proposal] Introduces explicit 5-state skill taxonomy (Insufficient Data, Not Started, In Progress, Completed, Mastered) so early learners are never discouraged by misleading 0% bars.',
      '[Proposal] Pairs every error chart row with a concrete next-action link.',
    ],
  },
  {
    id: 'page-09',
    number: '09',
    navLabel: 'Preferences',
    title: 'Preferences',
    routeNote: 'Existing `/settings` · Learner-only preferences separated from Admin/Lab',
    primaryObjective:
      'Provide learners with genuine reading comfort, theme, accessibility, and motivation preferences while cleanly isolating technical AI Gateway, Failover, Embedding, and Intelligence Lab tools into an internal workspace.',
    desktopComposition:
      'Single centered editorial column (max 760px) divided into clean hairline-separated sections: Appearance (Light / Dark), Reading Typography (Font Size & Line Spacing), Accessibility & Motion (Reduced Motion, High-Contrast Focus Ring), and Study Habits (Optional Streak Counter). A calm footer note explains that internal AI tools reside outside learner preferences.',
    mobileComposition:
      'Full-width grouped preference rows with 44px touch targets for toggles and segmented radio controls.',
    keyInteractions: [
      'Live Light / Dark theme toggle updating the preview immediately',
      'Adjust Reading Font Size (Compact / Editorial / Large) with live passage preview',
      'Toggle Optional Streak Counter and Reduced Motion accessibility preference',
    ],
    sharedComponents: [
      'ActionButton',
      'StatusIndicator',
      'ReadingPassageSurface (Live mini-preview)',
    ],
    alternativeStates: [
      'Reduced Motion Enabled State: confirms transitions minimize movement.',
      'Streak Disabled State: hides streak indicators cleanly across Dashboard and Navigation without penalty.',
    ],
    proposalNotes: [
      '[Proposal] Removes AI Question Generator, AI Gateway, Failover Models, Embedding Configuration, and Intelligence Lab from learner-facing `/settings` into an internal `/admin` or `/lab` workspace.',
    ],
  },
];

export const SAMPLE_PASSAGE_VENT = {
  id: 'p01',
  title: 'How Deep-Sea Vent Ecosystems Sustain Life Without Sunlight',
  meta: 'Natural Sciences · Biology · B2+ · 260 words · 4 paragraphs',
  paragraphs: [
    {
      label: 'A',
      role: 'Historical Assumption & Discovery Shift',
      signal: 'That assumption collapsed in 1977',
      text: 'For much of the twentieth century, marine biologists assumed that the ocean floor beyond the reach of sunlight could support only sparse scavengers dependent on organic debris drifting down from above. That assumption collapsed in 1977 when submersible expeditions near the Galapagos Rift observed dense communities of giant tube worms, pale crabs, and clustered mussels thriving around volcanic fissures more than two kilometres beneath the surface.',
    },
    {
      label: 'B',
      role: 'Core Biochemical Mechanism (Chemosynthesis)',
      signal: 'Instead of photosynthesis',
      text: 'Instead of photosynthesis, these ecosystems run on chemosynthesis. Seawater percolates downward through cracks in the oceanic crust, becomes superheated by underlying magma, and dissolves hydrogen sulphide and trace metals from the surrounding basalt. When this mineral-rich fluid erupts through chimney-like vents, specialised bacteria oxidise the sulphide compounds to convert dissolved carbon dioxide into organic sugars.',
    },
    {
      label: 'C',
      role: 'Symbiotic Biological Adaptation',
      signal: 'for example',
      text: 'Most vent animals lack functional digestive tracts as adults and instead harbour symbiotic bacteria directly inside specialised internal organs. The giant tube worm Riftia pachyptila, for example, uses bright red plumes rich in unusual haemoglobin molecules to transport both oxygen and toxic hydrogen sulphide simultaneously without allowing the sulphide to poison its own cells.',
    },
    {
      label: 'D',
      role: 'Habitat Instability & Dispersal Puzzle',
      signal: 'Yet · researchers still debate',
      text: 'Yet vent colonies are inherently ephemeral. Tectonic shifts or mineral clogging can shut down a vent field within a few decades, forcing resident species to disperse rapidly across cold, barren stretches of seafloor. Researchers still debate how tiny larvae locate newly formed vents dozens of kilometres away, though thermal plumes and chemical gradients likely act as distant beacons.',
    },
  ],
};

export const SAMPLE_CHAPTERS_TREE = [
  {
    id: 'ch01',
    number: '01',
    title: 'Anatomy of Academic Texts',
    subtitle: 'Struktur paragraf & organisasi argumen',
    cefr: 'B2+',
    difficulty: '2 / 5',
    prerequisite: 'None (Entry Chapter)',
    criteria: 'Complete 3 of 4 lesson modes with ≥ 70% accuracy',
    progress: 100,
    status: 'mastered' as const,
    objectives: [
      'Distinguish topic sentences from supporting elaborations or quantitative examples.',
      'Identify paragraph functions: introduction, mechanism, counter-evidence, conclusion.',
    ],
    competencies: [
      {
        code: 'structure.anatomy',
        label: 'Paragraph Structural Anatomy',
        groups: [
          {
            id: 'grp-ch01-01',
            sequence: 'Group 01',
            title: 'Paragraph Role & Heading Alignment',
            type: 'Matching Headings',
            phase: 'Long-Term Retention',
            questions: [
              'Q1 · Determine primary purpose of Paragraph A (Historical shift)',
              'Q2 · Distinguish mechanism vs example in Paragraph B',
              'Q3 · Identify qualification signal in Paragraph D',
            ],
          },
        ],
      },
      {
        code: 'structure.topic_sentence',
        label: 'Topic Sentence Isolation',
        groups: [
          {
            id: 'grp-ch01-02',
            sequence: 'Group 02',
            title: 'Claim vs Specific Evidence',
            type: 'Evidence Identification',
            phase: 'Consolidation',
            questions: [
              'Q4 · Locate sentence introducing chemosynthesis shift',
              'Q5 · Identify supporting adaptation example (Riftia pachyptila)',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ch02',
    number: '02',
    title: 'Main Ideas & Supporting Details',
    subtitle: 'Gagasan sentral vs detail pendukung',
    cefr: 'B2+',
    difficulty: '2 / 5',
    prerequisite: 'Ch. 01 Recommended',
    criteria: 'Achieve ≥ 70% on Guided Practice or Mastery Challenge',
    progress: 50,
    status: 'in_progress' as const,
    objectives: [
      'Separate central claims from local illustrations or background statistics.',
      'Evaluate whether a fact supports the main thesis or acts as a concession.',
    ],
    competencies: [
      {
        code: 'comprehension.main_idea',
        label: 'Central Idea Extraction',
        groups: [
          {
            id: 'grp-ch02-01',
            sequence: 'Group 01',
            title: 'Main Claim Over Narrow Detail',
            type: 'Multiple Choice',
            phase: 'Current Focus',
            questions: [
              'Q1 · Reject single-statistic distractors in Paragraph B',
              'Q2 · Identify central thesis in concession structure ("Although X, Y")',
              'Q3 · Match global summary of memory reconsolidation',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ch03',
    number: '03',
    title: 'Strategic Reading',
    subtitle: 'Skimming, scanning & efisiensi lokasi bukti',
    cefr: 'B2+',
    difficulty: '2 / 5',
    prerequisite: 'Ch. 02 Recommended',
    criteria: 'Complete Short Answer & Completion drills ≥ 70%',
    progress: 0,
    status: 'not_started' as const,
    objectives: [
      'Scan using conceptual synonyms rather than identical surface words.',
      'Respect strict word-limit constraints on Short Answer & Completion items.',
    ],
    competencies: [
      {
        code: 'strategy.scanning',
        label: 'Targeted Synonym Scanning',
        groups: [
          {
            id: 'grp-ch03-01',
            sequence: 'Group 01',
            title: 'Exact-Word Extraction (≤ 2 Words)',
            type: 'Short Answer',
            phase: 'Not Started',
            questions: [
              'Q1 · Extract chemical energy source near ocean crust',
              'Q2 · Locate factor shutting down hydrothermal vents',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ch08',
    number: '08',
    title: 'Facts, Claims & Evidence',
    subtitle: 'Verifikasi informasi & True / False / Not Given',
    cefr: 'B2+',
    difficulty: '3 / 5',
    prerequisite: 'Ch. 07 Recommended',
    criteria: 'Pass Stage I Mastery Challenge ≥ 70%',
    progress: 25,
    status: 'in_progress' as const,
    objectives: [
      'Distinguish explicit contradiction (FALSE) from insufficient evidence (NOT GIVEN).',
      'Pinpoint exact evidence paragraphs supporting or refuting a claim.',
    ],
    competencies: [
      {
        code: 'verification.fact_vs_claim',
        label: 'Fact vs Claim Verification',
        groups: [
          {
            id: 'grp-ch08-01',
            sequence: 'Group 01',
            title: 'Ordered TFNG Verification',
            type: 'True / False / Not Given',
            phase: 'Current Focus',
            questions: [
              'Q1 · Verify 1977 Galapagos Rift expedition observation (TRUE)',
              'Q2 · Evaluate adult tube worm digestive tract claim (FALSE)',
              'Q3 · Assess temperature threshold of larval dispersal (NOT GIVEN)',
            ],
          },
        ],
      },
    ],
  },
];

export const RETENTION_ITEMS = [
  {
    id: 'ret-1',
    skill: 'Paragraph Structural Anatomy',
    chapter: 'Ch. 01',
    intervalDays: 7,
    nextIntervalDays: 14,
    status: 'due' as const,
    dueLabel: 'Due Today',
    reason: 'Last practiced 7 days ago in Natural Sciences; ready to verify transfer on Technology & Digital Society.',
    promptToRecall: 'Distinguish a paragraph’s structural role from a specific quantitative example.',
    lastPracticed: '14 Dec 2026',
  },
  {
    id: 'ret-2',
    skill: 'Paraphrase Equivalence',
    chapter: 'Ch. 06',
    intervalDays: 3,
    nextIntervalDays: 7,
    status: 'due' as const,
    dueLabel: 'Due Today',
    reason: 'Quantifier shift ("most" vs "all") caused 1 hesitation 3 days ago; short retrieval check scheduled.',
    promptToRecall: 'Verify modal & quantifier preservation across paraphrased sentences.',
    lastPracticed: '18 Dec 2026',
  },
  {
    id: 'ret-3',
    skill: 'Anaphoric Reference Tracking',
    chapter: 'Ch. 04',
    intervalDays: 14,
    nextIntervalDays: 30,
    status: 'scheduled' as const,
    dueLabel: 'In 5 Days',
    reason: 'Strengthened independently twice; advancing along the 14 → 30 day retention step.',
    promptToRecall: 'Resolve abstract nouns ("this attrition", "such volatility") to prior clauses.',
    lastPracticed: '12 Dec 2026',
  },
  {
    id: 'ret-4',
    skill: 'Fact vs Claim (TFNG)',
    chapter: 'Ch. 08',
    intervalDays: 1,
    nextIntervalDays: 3,
    status: 'strengthened' as const,
    dueLabel: 'Completed Today',
    reason: 'Verified on unseen sleep-neuroscience passage; interval extended from 1d to 3d.',
    promptToRecall: 'Separate explicit contradiction (FALSE) from absent information (NOT GIVEN).',
    lastPracticed: '21 Dec 2026',
  },
];

export const BANK_ITEMS: BankItem[] = [
  {
    id: 'q-bank-1',
    title: 'Adult Tube Worm Digestive Tract Verification',
    stem: 'Do adult Riftia pachyptila tube worms rely on functional digestive tracts to break down organic debris drifting from the ocean surface, or do they depend entirely on internal symbiotic bacteria?',
    domainId: 'natural_sciences',
    domainLabel: 'Natural Sciences & Research',
    exerciseType: 'true_false_not_given',
    exerciseTypeLabel: 'True / False / Not Given',
    cefr: 'B2+',
    difficulty: 2,
    groupContext: 'Ch. 08 · Group 01 · Ordered TFNG Verification',
    chapterLabel: 'Ch. 08',
    actionLabel: 'Practice TFNG · Ch. 08',
  },
  {
    id: 'q-bank-2',
    title: 'Tacit Coordination in Algorithmic Pricing',
    stem: 'Why do competition regulators encounter legal barriers when reinforcement-learning pricing agents converge on elevated price plateaus without exchanging explicit communications?',
    domainId: 'technology_digital',
    domainLabel: 'Technology & Digital Society',
    exerciseType: 'multiple_choice',
    exerciseTypeLabel: 'Multiple Choice',
    cefr: 'C1',
    difficulty: 3,
    groupContext: 'Ch. 02 · Group 02 · Central Argument & Concession',
    chapterLabel: 'Ch. 02',
    actionLabel: 'Practice Multiple Choice · Ch. 02',
  },
  {
    id: 'q-bank-3',
    title: 'Slow-Wave Sleep Sharp-Wave Ripples Function',
    stem: 'Identify the paragraph that explains how hippocampal sharp-wave ripples transfer fragile daytime memories into neocortical schemas during slow-wave sleep.',
    domainId: 'natural_sciences',
    domainLabel: 'Natural Sciences & Research',
    exerciseType: 'evidence_identification',
    exerciseTypeLabel: 'Evidence Identification',
    cefr: 'C1',
    difficulty: 3,
    groupContext: 'Ch. 01 · Group 02 · Claim vs Specific Evidence',
    chapterLabel: 'Ch. 01',
    actionLabel: 'Practice Evidence ID · Ch. 01',
  },
  {
    id: 'q-bank-4',
    title: 'Digital Archive Obsolescence Paradox',
    stem: 'Complete the summary using NO MORE THAN TWO WORDS from the passage explaining why digital files become unreadable far sooner than paper manuscripts despite intact storage media.',
    domainId: 'technology_digital',
    domainLabel: 'Technology & Digital Society',
    exerciseType: 'summary_completion',
    exerciseTypeLabel: 'Summary Completion',
    cefr: 'B2+',
    difficulty: 2,
    groupContext: 'Ch. 06 · Group 01 · Lexical Equivalence',
    chapterLabel: 'Ch. 06',
    actionLabel: 'Practice Summary · Ch. 06',
  },
];

export const REUSE_MATRIX = [
  {
    component: 'AppShellFrame',
    role: 'Global navigation rail (desktop 240px) & bottom bar + secondary sheet (mobile 390px)',
    usedIn: 'Pages 01, 02, 04, 05, 06, 07 (Prep/Results), 08, 09',
  },
  {
    component: 'ReadingPassageSurface',
    role: 'Editorial 65ch serif reader with S/M/L font controls, paragraph anchors, & evidence highlight',
    usedIn: 'Pages 03 (Lesson), 04 (Practice Review), 05 (Reading Studio), 07 (Test Center), 09 (Preview)',
  },
  {
    component: 'ProgressTrack',
    role: 'Synchronized progress bar + tabular-nums counter (guaranteed 1:1 agreement)',
    usedIn: 'Pages 01, 02, 03, 05, 07, 08',
  },
  {
    component: 'MetaLine',
    role: 'Unboxed inline metadata with dot separators (zero-pill clutter discipline)',
    usedIn: 'All 9 pages',
  },
  {
    component: 'StatusIndicator',
    role: 'Dual-coded icon + label badge for Mastery, Retention, & Validation states',
    usedIn: 'Pages 01, 02, 03, 04, 05, 07, 08',
  },
  {
    component: 'EmptyStatePanel',
    role: 'Actionable zero-data / caught-up / insufficient-data container with clear next CTA',
    usedIn: 'Pages 01, 04, 06, 07, 08',
  },
];

export const USER_JOURNEYS = [
  {
    title: 'Journey 1 · New Learner Orientation to First Guided Practice',
    steps: [
      'Home (Page 01 Empty State): sees clear 3-step orientation without intimidating 0% walls.',
      'Learning Path (Page 02): inspects Stage I Ch. 01 structure (Competency → Question Group → Ordered Questions).',
      'Lesson Workspace (Page 03 Discover → Guided Practice): reads annotated topic-sentence card, then solves ordered items with evidence highlight.',
    ],
  },
  {
    title: 'Journey 2 · Spaced Retention & Unseen-Passage Transfer',
    steps: [
      'Home (Page 01): notices "2 reviews due today" in the Retention Queue card.',
      'Practice Hub (Page 04): inspects why Ch. 01 Anatomy is due at the 7-day interval.',
      'Reading Studio / Workspace (Page 05 / 03): proves transfer on a fresh domain passage and extends interval to 14 days.',
    ],
  },
  {
    title: 'Journey 3 · Timed Simulation & Diagnostic Follow-Up',
    steps: [
      'Test Center (Page 07 Prep): selects 3-passage simulation pack and reviews internal-indicator notice.',
      'Test Center (Active → Confirm → Results): completes timed groups in distraction-free mode and verifies unanswered items before submit.',
      'Analytics (Page 08) & Question Bank (Page 06): identifies TFNG scope-shift errors and launches contextual practice.',
    ],
  },
];

export const INTERNAL_WORKSPACES_BOUNDARY = [
  {
    name: 'AI Question Generator & Quality Gate',
    currentRoute: '/generator',
    placement: 'Internal / Educator Studio (Excluded from Learner Primary Nav)',
  },
  {
    name: 'AI Gateway, Provider & Failover Model Config',
    currentRoute: '/settings (mixed)',
    placement: 'Internal / System Admin Drawer (Separated from Learner Preferences Page 09)',
  },
  {
    name: 'Intelligence Lab, Decision 2 & Embedding 2 Experiments',
    currentRoute: '/lab',
    placement: 'Internal R&D Workspace (Excluded from Learner Nav)',
  },
  {
    name: 'Writing Path (16 Chapters Task 1 & 2)',
    currentRoute: 'Planned Roadmap',
    placement: 'Clearly labeled "Planned · Not yet active" in Learning Path — never presented as live',
  },
];
