export type MemoryEvidenceLabel =
  | 'recorded'
  | 'documented'
  | 'inferred'
  | 'observed'
  | 'hypothetical';

export type InferenceEvidence = 'recorded' | 'documented' | 'inferred';
export type OutcomeEvidence = 'observed' | 'documented' | 'hypothetical';
export type MadeBy = 'company' | 'ours' | 'gemini';
export type InferenceScope = 'within' | 'cross';
export type VerdictValue = 'matches' | 'wrong' | 'cant_tell' | 'missing_context';

export interface MemoryMeta {
  name: string;
  tagline: string;
  question: string;
  framework: string[];
  week: string;
  timezone: string;
  exported_hour: number;
  hours_note: string;
  privacy: string;
  not_contest: string;
}

export interface MemoryMechanism {
  id: string;
  name: string;
  question: string;
  changes: string;
}

export interface MemoryApp {
  id: string;
  name: string;
  memory: string;
  colour: string;
}

export interface MemorySignal {
  id: string;
  app: string;
  name: string;
  hours: Record<string, number>;
}

export interface RecordOutsideWeek {
  id: string;
  app: string;
  text: string;
  evidence: MemoryEvidenceLabel;
}

export interface MemoryInference {
  id: string;
  app: string | null;
  scope: InferenceScope;
  made_by: MadeBy;
  statement: string;
  evidence: InferenceEvidence;
  mechanisms: string[];
  fed_by: Array<[string, MemoryEvidenceLabel]>;
  links?: string[];
  outcomes: Array<[string, OutcomeEvidence]>;
  sensitive: boolean;
  verdict: VerdictValue | null;
  verdict_note?: string;
  contest_at_source: string | null;
  both_hours?: number[];
  isDraft?: boolean;
}

export interface MemoryCut {
  app: string;
  date: string;
  label: string;
  by: string;
}

export interface MemoryOpenThread {
  app: string;
  since: string | null;
  label: string;
  evidence: MemoryEvidenceLabel;
}

export interface CorrectionLogEntry {
  date: string;
  what: string;
  fix: string;
}

export interface GenerativeMemoryData {
  meta: MemoryMeta;
  evidence_labels: Record<MemoryEvidenceLabel, string>;
  mechanisms: MemoryMechanism[];
  apps: MemoryApp[];
  signals: MemorySignal[];
  records_outside_week: RecordOutsideWeek[];
  inferences: MemoryInference[];
  cuts: MemoryCut[];
  open_threads: MemoryOpenThread[];
  corrections_log: CorrectionLogEntry[];
}

export interface MemoryChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}
