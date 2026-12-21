import type {
  CanonicalCompetencyGraph,
  CanonicalEntity,
  CanonicalRelationship,
  RelationshipType,
} from './types';

export const CANONICAL_GRAPH_VERSION = '1.0.0';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

const ENTITIES: CanonicalEntity[] = [
  // ---- Domains ----
  {
    id: 'domain:reading',
    type: 'domain',
    label: 'IELTS Academic Reading',
    labelId: 'Reading Akademik',
    description: 'Kemampuan memahami, menafsirkan, dan memverifikasi teks akademik panjang.',
    domainIds: ['domain:reading'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'domain:writing',
    type: 'domain',
    label: 'IELTS Academic Writing',
    labelId: 'Writing Akademik',
    description: 'Kemampuan menyajikan analisis visual (Task 1) dan argumen esai akademik (Task 2).',
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },

  // ---- Official Assessment Dimensions (STRICTLY separate from competencies) ----
  {
    id: 'dim:reading_precision',
    type: 'assessment_dimension',
    label: 'Reading Precision & Verification',
    labelId: 'Presisi & Verifikasi Reading',
    description: 'Dimensi evaluasi ketepatan pemahaman literal, parafrase, dan bukti teks Reading.',
    isOfficialAssessmentDimension: true,
    domainIds: ['domain:reading'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'dim:writing_task_response',
    type: 'assessment_dimension',
    label: 'Task Response / Achievement',
    labelId: 'Task Response / Achievement (IELTS)',
    description: 'Dimensi rubrik resmi IELTS untuk relevansi posisi dan pengembangan argumen/fitur.',
    isOfficialAssessmentDimension: true,
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'dim:writing_coherence_cohesion',
    type: 'assessment_dimension',
    label: 'Coherence and Cohesion',
    labelId: 'Coherence and Cohesion (IELTS)',
    description: 'Dimensi rubrik resmi IELTS untuk alur logis, paragraf, dan penanda kohesi.',
    isOfficialAssessmentDimension: true,
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'dim:writing_lexical_resource',
    type: 'assessment_dimension',
    label: 'Lexical Resource',
    labelId: 'Lexical Resource (IELTS)',
    description: 'Dimensi rubrik resmi IELTS untuk keluasan, presisi, dan kolokasi kosakata.',
    isOfficialAssessmentDimension: true,
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'dim:writing_grammar',
    type: 'assessment_dimension',
    label: 'Grammatical Range and Accuracy',
    labelId: 'Grammatical Range and Accuracy (IELTS)',
    description: 'Dimensi rubrik resmi IELTS untuk ragam struktur kalimat dan akurasi tata bahasa.',
    isOfficialAssessmentDimension: true,
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },

  // ---- Competencies (Cross-Domain Shared — NO duplicate Reading/Writing nodes) ----
  {
    id: 'comp:vocab.context',
    type: 'competency',
    label: 'Contextual Vocabulary Usage',
    labelId: 'Kosakata Kontekstual',
    description: 'Menafsirkan dan memilih makna kata akademik secara akurat berdasarkan konteks.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'vocab.context',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:vocab.collocation',
    type: 'competency',
    label: 'Collocation & Lexical Precision',
    labelId: 'Kolokasi & Presisi Leksikal',
    description: 'Mengenali dan memakai pasangan kata akademik yang tepat, alami, dan sesuai register.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'vocab.collocation',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:paraphrase.recognition',
    type: 'competency',
    label: 'Paraphrase & Semantic Equivalence',
    labelId: 'Pengenalan Parafrase & Kesetaraan Makna',
    description: 'Memetakan kesetaraan makna lintas struktur kalimat dan mendeteksi pergeseran cakupan.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'paraphrase.recognition',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:syntax.clauses',
    type: 'competency',
    label: 'Complex Clause Control',
    labelId: 'Kontrol Klausa Kompleks',
    description: 'Mengurai maupun menyusun kalimat bertingkat, klausa relatif, dan subordinasi dengan tepat.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'syntax.clauses',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:cohesion.reference',
    type: 'competency',
    label: 'Reference & Cohesive Tracking',
    labelId: 'Referensi & Kohesi Antarkalimat',
    description: 'Melacak serta membangun rujukan anaforis, pronomina, dan transisi logis antarkalimat.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'cohesion.reference',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:structure.anatomy',
    type: 'competency',
    label: 'Argument & Paragraph Structure',
    labelId: 'Struktur Paragraf & Argumen',
    description: 'Membedakan kalimat topik, klaim utama, dan pengembangan bukti pendukung.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'structure.anatomy',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:comprehension.main_idea',
    type: 'competency',
    label: 'Main Idea Extraction',
    labelId: 'Identifikasi Gagasan Utama',
    description: 'Memisahkan gagasan sentral teks dari detail sekunder atau contoh ilustratif.',
    domainIds: ['domain:reading'],
    curriculumSkillId: 'comprehension.main_idea',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:verification.fact_vs_claim',
    type: 'competency',
    label: 'Fact vs Claim Verification (TFNG)',
    labelId: 'Verifikasi Fakta vs Klaim',
    description: 'Membedakan pernyataan eksplisit, kontradiksi, dan bukti yang tidak memadai.',
    domainIds: ['domain:reading'],
    curriculumSkillId: 'verification.fact_vs_claim',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'comp:evidence.selection',
    type: 'competency',
    label: 'Evidence Selection & Attribution',
    labelId: 'Pemilihan & Atribusi Bukti',
    description: 'Menunjukkan paragraf/kutipan eksak yang mendukung atau membatasi suatu klaim.',
    crossDomain: true,
    domainIds: ['domain:reading', 'domain:writing'],
    curriculumSkillId: 'evidence.selection',
    version: CANONICAL_GRAPH_VERSION,
  },

  // ---- Observable Indicators ----
  {
    id: 'ind:distinguish_quantifier_shift',
    type: 'indicator',
    label: 'Detects quantifier & hedging shifts',
    labelId: 'Mendeteksi pergeseran kuantifier & hedging',
    description: 'Mampu membedakan "some/may" dari "all/proves" saat membandingkan parafrase.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'ind:word_meaning_in_context',
    type: 'indicator',
    label: 'Infers meaning of polysemous words',
    labelId: 'Menafsirkan makna kata polisemis sesuai konteks',
    description: 'Memilih arti akademik yang tepat dari kata bermakna ganda lewat petunjuk kalimat.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'ind:natural_academic_collocation',
    type: 'indicator',
    label: 'Uses accurate academic collocations',
    labelId: 'Memilih kolokasi akademik yang akurat',
    description: 'Menghindari pasangan kata canggung dan memilih istilah yang tepat secara register.',
    domainIds: ['domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'ind:topic_vs_detail_separation',
    type: 'indicator',
    label: 'Separates central claim from example',
    labelId: 'Memisahkan klaim utama dari contoh',
    description: 'Tidak memilih detail angka/ilustrasi sempit sebagai judul keseluruhan paragraf.',
    domainIds: ['domain:reading'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'ind:exact_evidence_citation',
    type: 'indicator',
    label: 'Cites supporting paragraph accurately',
    labelId: 'Menunjuk paragraf bukti secara tepat',
    description: 'Mengidentifikasi lokasi teks spesifik yang mendukung atau menyanggah pernyataan.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'ind:parse_nested_clauses',
    type: 'indicator',
    label: 'Resolves subject-verb across embedded clauses',
    labelId: 'Melacak subjek–predikat di klausa sisipan',
    description: 'Tetap menangkap inti klaim walau terpisah oleh klausa relatif atau koma sisipan.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },

  // ---- Error Patterns (reusing existing adaptive.ts ErrorCategory IDs) ----
  {
    id: 'err:paraphrase_gap',
    type: 'error_pattern',
    label: 'Paraphrase gap',
    labelId: 'Belum menangkap parafrase teks',
    description: 'Gagal mengenali kesetaraan makna atau tertipu kesamaan kata permukaan.',
    domainIds: ['domain:reading', 'domain:writing'],
    errorCategory: 'paraphrase_gap',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'err:vocabulary_nuance',
    type: 'error_pattern',
    label: 'Vocabulary nuance confusion',
    labelId: 'Nuansa kosakata kontekstual',
    description: 'Memilih arti literal sehari-hari atau salah membedakan sinonim dekat.',
    domainIds: ['domain:reading', 'domain:writing'],
    errorCategory: 'vocabulary_nuance',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'err:tfng_false_vs_not_given',
    type: 'error_pattern',
    label: 'FALSE vs NOT GIVEN confusion',
    labelId: 'Tertukar antara FALSE dan NOT GIVEN',
    description: 'Menganggap ketiadaan bukti sebagai kontradiksi eksplisit.',
    domainIds: ['domain:reading'],
    errorCategory: 'tfng_false_vs_not_given',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'err:evidence_mismatch',
    type: 'error_pattern',
    label: 'Evidence mismatch',
    labelId: 'Salah memilih paragraf bukti',
    description: 'Menautkan klaim pada paragraf yang hanya berbagi kata kunci tanpa mendukung isi.',
    domainIds: ['domain:reading', 'domain:writing'],
    errorCategory: 'evidence_mismatch',
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'err:heading_main_vs_detail',
    type: 'error_pattern',
    label: 'Main idea vs narrow detail trap',
    labelId: 'Memilih detail sempit alih-alih ide paragraf',
    description: 'Tertarik pada fakta menonjol lokal dibanding tujuan retoris seluruh paragraf.',
    domainIds: ['domain:reading'],
    errorCategory: 'heading_main_vs_detail',
    version: CANONICAL_GRAPH_VERSION,
  },

  // ---- Interventions ----
  {
    id: 'int:paraphrase_contrast_drill',
    type: 'intervention',
    label: 'Quantifier & Paraphrase Contrast Drill',
    labelId: 'Latihan Kontras Parafrase & Kuantifier',
    description: 'Membandingkan pasangan kalimat setara vs bergeser cakupan dari teks baru.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'int:polysemy_context_drill',
    type: 'intervention',
    label: 'Academic Context & Collocation Drill',
    labelId: 'Latihan Konteks Kosakata & Kolokasi',
    description: 'Latihan pilihan makna dalam kalimat autentik lintas domain akademik.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'int:tfng_evidence_audit',
    type: 'intervention',
    label: 'TFNG Evidence Verification Drill',
    labelId: 'Audit Bukti TRUE / FALSE / NOT GIVEN',
    description: 'Menentukan kalimat sanggahan eksak sebelum memilih FALSE vs NOT GIVEN.',
    domainIds: ['domain:reading'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'int:paragraph_function_mapping',
    type: 'intervention',
    label: 'Paragraph Function & Heading Drill',
    labelId: 'Pemetaan Fungsi Paragraf & Heading',
    description: 'Mengklasifikasikan peran struktural tiap paragraf sebelum memilih judul.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
  {
    id: 'int:clause_deconstruction',
    type: 'intervention',
    label: 'Nested Clause Deconstruction Drill',
    labelId: 'Dekonstruksi Klausa Bertingkat',
    description: 'Memisahkan klausa sisipan untuk mengidentifikasi subjek, predikat, dan kausalitas.',
    domainIds: ['domain:reading', 'domain:writing'],
    version: CANONICAL_GRAPH_VERSION,
  },
];

const rel = (
  id: string,
  type: RelationshipType,
  fromId: string,
  toId: string,
  rationale: string,
  applicableContext: string[],
  isHypothesisOnly = false
): CanonicalRelationship => ({
  id,
  type,
  fromId,
  toId,
  rationale,
  provenance: 'curriculum_canonical',
  validationStatus: 'validated',
  applicableContext,
  isHypothesisOnly,
  evidenceRefs: ['curriculum:stage1-v1'],
  version: CANONICAL_GRAPH_VERSION,
});

const RELATIONSHIPS: CanonicalRelationship[] = [
  // Official assessment dimensions measured_by competencies
  rel('rel:dim_lex_vocab_ctx', 'measured_by', 'dim:writing_lexical_resource', 'comp:vocab.context', 'Lexical Resource menilai ketepatan makna kosakata sesuai konteks.', ['writing']),
  rel('rel:dim_lex_colloc', 'measured_by', 'dim:writing_lexical_resource', 'comp:vocab.collocation', 'Kolokasi dan presisi leksikal merupakan aspek inti Lexical Resource.', ['writing']),
  rel('rel:dim_cc_cohesion', 'measured_by', 'dim:writing_coherence_cohesion', 'comp:cohesion.reference', 'Penanda rujukan dan transisi membangun kohesi paragraf.', ['writing']),
  rel('rel:dim_cc_struct', 'measured_by', 'dim:writing_coherence_cohesion', 'comp:structure.anatomy', 'Organisasi paragraf menentukan progresi logis tulisan.', ['writing']),
  rel('rel:dim_tr_struct', 'measured_by', 'dim:writing_task_response', 'comp:structure.anatomy', 'Kejelasan klaim utama memengaruhi kekuatan Task Response.', ['writing']),
  rel('rel:dim_tr_evidence', 'measured_by', 'dim:writing_task_response', 'comp:evidence.selection', 'Dukungan bukti relevan memperkuat pengembangan argumen.', ['writing']),
  rel('rel:dim_gra_clauses', 'measured_by', 'dim:writing_grammar', 'comp:syntax.clauses', 'Kontrol klausa kompleks menentukan variasi dan akurasi sintaksis.', ['writing']),
  rel('rel:dim_read_tfng', 'measured_by', 'dim:reading_precision', 'comp:verification.fact_vs_claim', 'Presisi Reading mencakup pembedaan fakta, kontradiksi, dan ketiadaan bukti.', ['reading']),
  rel('rel:dim_read_main', 'measured_by', 'dim:reading_precision', 'comp:comprehension.main_idea', 'Memisahkan ide pokok dari detail adalah kompetensi inti Reading.', ['reading']),
  rel('rel:dim_read_para', 'measured_by', 'dim:reading_precision', 'comp:paraphrase.recognition', 'Sebagian besar soal Reading menguji pengenalan parafrase.', ['reading']),

  // Competency -> observable indicators
  rel('rel:ind_para_quant', 'has_indicator', 'comp:paraphrase.recognition', 'ind:distinguish_quantifier_shift', 'Pergeseran kuantifier membedakan parafrase tepat vs jebakan.', ['reading', 'writing']),
  rel('rel:ind_vocab_poly', 'has_indicator', 'comp:vocab.context', 'ind:word_meaning_in_context', 'Pemahaman kata polisemis menunjukkan penguasaan makna kontekstual.', ['reading', 'writing']),
  rel('rel:ind_colloc_nat', 'has_indicator', 'comp:vocab.collocation', 'ind:natural_academic_collocation', 'Penggunaan kolokasi alami mencerminkan presisi leksikal.', ['writing']),
  rel('rel:ind_main_sep', 'has_indicator', 'comp:comprehension.main_idea', 'ind:topic_vs_detail_separation', 'Menghindari jebakan detail sempit adalah indikator gagasan utama.', ['reading']),
  rel('rel:ind_ev_cite', 'has_indicator', 'comp:evidence.selection', 'ind:exact_evidence_citation', 'Ketepatan rujukan paragraf mengamati atribusi bukti.', ['reading', 'writing']),
  rel('rel:ind_syn_nested', 'has_indicator', 'comp:syntax.clauses', 'ind:parse_nested_clauses', 'Kemampuan mengurai klausa sisipan menandakan kontrol sintaksis.', ['reading', 'writing']),

  // Competency -> error patterns
  rel('rel:err_para_gap', 'has_error_pattern', 'comp:paraphrase.recognition', 'err:paraphrase_gap', 'Kelemahan parafrase terlihat dari ketergantungan pada kata kembar.', ['reading']),
  rel('rel:err_vocab_nuance', 'has_error_pattern', 'comp:vocab.context', 'err:vocabulary_nuance', 'Salah menafsirkan nuansa konteks sering memicu error leksikal.', ['reading', 'writing']),
  rel('rel:err_tfng_fng', 'has_error_pattern', 'comp:verification.fact_vs_claim', 'err:tfng_false_vs_not_given', 'Kebingungan FALSE vs NOT GIVEN adalah pola kesalahan utama TFNG.', ['reading']),
  rel('rel:err_ev_mismatch', 'has_error_pattern', 'comp:evidence.selection', 'err:evidence_mismatch', 'Pemilihan paragraf bukti yang keliru mengindikasikan lemahnya atribusi.', ['reading']),
  rel('rel:err_heading_detail', 'has_error_pattern', 'comp:comprehension.main_idea', 'err:heading_main_vs_detail', 'Memilih contoh sempit sebagai heading paragraf.', ['reading']),

  // Pedagogical prerequisites & contributions (NOT mere correlation)
  rel('rel:pre_vocab_para', 'prerequisite_of', 'comp:vocab.context', 'comp:paraphrase.recognition', 'Makna kata dalam konteks mendukung pengenalan sinonim/parafrase.', ['reading', 'writing']),
  rel('rel:pre_syntax_para', 'prerequisite_of', 'comp:syntax.clauses', 'comp:paraphrase.recognition', 'Memahami struktur klausa diperlukan untuk melihat kesetaraan aktif–pasif.', ['reading', 'writing']),
  rel('rel:pre_ev_tfng', 'prerequisite_of', 'comp:evidence.selection', 'comp:verification.fact_vs_claim', 'Menemukan bukti eksak mendahului penilaian TRUE/FALSE/NOT GIVEN.', ['reading']),
  rel('rel:con_cohesion_main', 'contributes_to', 'comp:cohesion.reference', 'comp:comprehension.main_idea', 'Pelacakan transisi membantu memetakan ide pokok paragraf.', ['reading']),
  rel('rel:con_struct_ev', 'contributes_to', 'comp:structure.anatomy', 'comp:evidence.selection', 'Mengetahui fungsi paragraf mempercepat pencarian bukti.', ['reading', 'writing']),

  // Cross-process sharing & transfer
  rel('rel:share_para_ev', 'shares_process_with', 'comp:paraphrase.recognition', 'comp:verification.fact_vs_claim', 'Verifikasi TFNG dan parafrase berbagi pemrosesan kesetaraan semantik.', ['reading']),
  rel('rel:trans_vocab_rw', 'supports_transfer_to', 'comp:vocab.context', 'dim:writing_lexical_resource', 'Penguatan makna kontekstual saat membaca dapat mendukung ketepatan diksi menulis.', ['reading', 'writing']),
  rel('rel:trans_struct_rw', 'supports_transfer_to', 'comp:structure.anatomy', 'dim:writing_coherence_cohesion', 'Analisis struktur paragraf bacaan mendukung organisasi esai.', ['reading', 'writing']),

  // Diagnostic hypotheses (explicitly marked isHypothesisOnly = true)
  rel('rel:hyp_vocab_explains_tfng', 'may_explain', 'comp:vocab.context', 'err:tfng_false_vs_not_given', 'Salah memahami kata kualifikasi/hedging dapat memicu salah tafsir FALSE vs NOT GIVEN.', ['reading'], true),
  rel('rel:hyp_para_explains_tfng', 'may_explain', 'comp:paraphrase.recognition', 'err:tfng_false_vs_not_given', 'Kegagalan mengenali parafrase klaim dapat membuat bukti tampak tidak cocok.', ['reading'], true),
  rel('rel:hyp_syntax_explains_main', 'may_explain', 'comp:syntax.clauses', 'err:heading_main_vs_detail', 'Klausa konsesi panjang ("Although X, Y") sering membuat pembaca memilih X sebagai ide utama.', ['reading'], true),

  // Targeted interventions
  rel('rel:add_para', 'addressed_by', 'comp:paraphrase.recognition', 'int:paraphrase_contrast_drill', 'Latihan kontras kuantifier langsung melatih pembedaan parafrase.', ['reading', 'writing']),
  rel('rel:add_vocab', 'addressed_by', 'comp:vocab.context', 'int:polysemy_context_drill', 'Latihan konteks polisemis membangun presisi kosakata.', ['reading', 'writing']),
  rel('rel:add_colloc', 'addressed_by', 'comp:vocab.collocation', 'int:polysemy_context_drill', 'Latihan kolokasi akademik memperkuat Lexical Resource.', ['writing']),
  rel('rel:add_tfng', 'addressed_by', 'comp:verification.fact_vs_claim', 'int:tfng_evidence_audit', 'Audit kalimat sanggahan memutus kebingungan FALSE vs NOT GIVEN.', ['reading']),
  rel('rel:add_main', 'addressed_by', 'comp:comprehension.main_idea', 'int:paragraph_function_mapping', 'Pemetaan peran paragraf mengurangi jebakan detail sempit.', ['reading']),
  rel('rel:add_struct', 'addressed_by', 'comp:structure.anatomy', 'int:paragraph_function_mapping', 'Struktur paragraf diperkuat lewat identifikasi klaim vs elaborasi.', ['reading', 'writing']),
  rel('rel:add_syntax', 'addressed_by', 'comp:syntax.clauses', 'int:clause_deconstruction', 'Dekonstruksi klausa sisipan melatih pembacaan & penulisan kalimat padat.', ['reading', 'writing']),
];

export const CANONICAL_COMPETENCY_GRAPH: CanonicalCompetencyGraph = deepFreeze({
  version: CANONICAL_GRAPH_VERSION,
  updatedAt: '2026-12-21T00:00:00.000Z',
  entities: ENTITIES,
  relationships: RELATIONSHIPS,
});

export function getCanonicalEntity(id: string): CanonicalEntity | undefined {
  return CANONICAL_COMPETENCY_GRAPH.entities.find((e) => e.id === id);
}

export function getCanonicalEntityBySkillId(skillId: string): CanonicalEntity | undefined {
  return CANONICAL_COMPETENCY_GRAPH.entities.find(
    (e) => e.type === 'competency' && e.curriculumSkillId === skillId
  );
}

export function getCanonicalErrorPatternByCategory(category: string): CanonicalEntity | undefined {
  return CANONICAL_COMPETENCY_GRAPH.entities.find(
    (e) => e.type === 'error_pattern' && e.errorCategory === category
  );
}

export function getRelationshipsForEntity(
  entityId: string,
  direction: 'outgoing' | 'incoming' | 'both' = 'both',
  types?: RelationshipType[]
): CanonicalRelationship[] {
  return CANONICAL_COMPETENCY_GRAPH.relationships.filter((r) => {
    const dirMatch =
      direction === 'outgoing'
        ? r.fromId === entityId
        : direction === 'incoming'
          ? r.toId === entityId
          : r.fromId === entityId || r.toId === entityId;
    if (!dirMatch) return false;
    if (types && types.length > 0 && !types.includes(r.type)) return false;
    return true;
  });
}

export function getCrossDomainCompetencies(): CanonicalEntity[] {
  return CANONICAL_COMPETENCY_GRAPH.entities.filter(
    (e) => e.type === 'competency' && Boolean(e.crossDomain)
  );
}

export function getPrerequisitesFor(competencyId: string): CanonicalEntity[] {
  return CANONICAL_COMPETENCY_GRAPH.relationships
    .filter((r) => r.type === 'prerequisite_of' && r.toId === competencyId)
    .map((r) => getCanonicalEntity(r.fromId))
    .filter((e): e is CanonicalEntity => Boolean(e));
}

export function getInterventionsFor(competencyId: string): CanonicalEntity[] {
  return CANONICAL_COMPETENCY_GRAPH.relationships
    .filter((r) => r.type === 'addressed_by' && r.fromId === competencyId)
    .map((r) => getCanonicalEntity(r.toId))
    .filter((e): e is CanonicalEntity => Boolean(e));
}

export function validateCanonicalGraph(graph: CanonicalCompetencyGraph): {
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  const entityIds = new Set<string>();
  for (const e of graph.entities) {
    if (!e.id || !e.id.trim()) issues.push('Entitas memiliki ID kosong.');
    if (entityIds.has(e.id)) issues.push(`ID entitas duplikat: ${e.id}`);
    entityIds.add(e.id);
    if (e.type === 'assessment_dimension' && !e.isOfficialAssessmentDimension) {
      issues.push(`Assessment dimension ${e.id} harus ditandai isOfficialAssessmentDimension.`);
    }
  }
  const relIds = new Set<string>();
  for (const r of graph.relationships) {
    if (relIds.has(r.id)) issues.push(`ID relasi duplikat: ${r.id}`);
    relIds.add(r.id);
    if (!entityIds.has(r.fromId)) issues.push(`Relasi ${r.id} merujuk fromId tidak dikenal: ${r.fromId}`);
    if (!entityIds.has(r.toId)) issues.push(`Relasi ${r.id} merujuk toId tidak dikenal: ${r.toId}`);
    if (r.type === 'may_explain' && !r.isHypothesisOnly) {
      issues.push(`Relasi may_explain ${r.id} wajib ditandai isHypothesisOnly: true.`);
    }
  }
  return { valid: issues.length === 0, issues };
}
