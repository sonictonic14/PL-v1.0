export type ThreadState = 'tracked' | 'linked' | 'not_linked' | 'on_device' | 'none';

export interface StateMeta {
  value: number;
  meaning: string;
}

export interface RetentionOption {
  retention_days: number;
  label: string;
}

export interface WarpAppSpec {
  id: string;
  app: string;
  owner: string;
  kind_of_information: string;
  what_it_takes: string;
  manifests_into: string[];
  label: {
    tracked: string[];
    linked: string[];
    not_linked: string[];
    on_device: string[];
  };
  retention_toggle?: {
    training_on: RetentionOption;
    training_off: RetentionOption;
  };
  notes: string[];
  density: string;
  source: string;
  verified: boolean;
}

export interface BridgeSpec {
  from: string;
  to: string;
  condition: string;
  effect: string;
  verified: boolean;
  note?: string;
}

export interface WeftSlot {
  hour: number;
  apps: string[];
  action: string;
}

export interface WeftEvent {
  day: string;
  hour: number;
  apps: string[];
  action: string;
}

export interface WeftConfig {
  persona: string;
  unit: string;
  days: string[];
  templates: {
    weekday: WeftSlot[];
    weekend: WeftSlot[];
  };
  schedule: Record<string, 'weekday' | 'weekend'>;
  events: WeftEvent[];
}

export interface EvalPrompt {
  id: string;
  input: string;
  expect: string;
}

export interface LoomBaseline {
  meta: {
    project: string;
    version: string;
    retrieved: string;
    source_note: string;
    states: Record<ThreadState, StateMeta>;
    categories: string[];
  };
  weave_rule: {
    type: string;
    warp: string;
    weft: string;
    lift: string;
    accumulation: string;
    cut: string;
  };
  warp: WarpAppSpec[];
  bridges: BridgeSpec[];
  weft: WeftConfig;
  eval_prompts: EvalPrompt[];
}

export interface WarpThread {
  index: number;
  appId: string;
  appName: string;
  owner: string;
  category: string;
  categoryIndex: number;
  state: ThreadState;
  declaredStates: ThreadState[];
  value: number;
  isHollow: boolean;
  hollowNote: string | null;
}

export interface CutRule {
  id: string;
  appId: string;
  category: string;
  fromRow: number;
}

export type HealthBridgeMode = 'auto' | 'open' | 'closed';

export interface WeaveOptions {
  wovenRows: number;
  activeAppIds: string[];
  cuts: CutRule[];
  claudeTraining: boolean;
  improveHealthAndActivity: boolean;
  metaAccountsBridge: boolean;
  healthClaudeBridgeMode: HealthBridgeMode;
  customWeft?: WeftConfig;
}

export interface ActiveBridgeHit {
  from: string;
  to: string;
  category: string;
  condition: string;
}

export interface WovenCell {
  row: number;
  threadIndex: number;
  appId: string;
  category: string;
  lifted: boolean;
  state: ThreadState;
  declaredStates: ThreadState[];
  hollow: boolean;
  hollowNote: string | null;
  wasCut: boolean;
  isCutOrigin: boolean;
  bridgedFrom: string | null;
}

export interface WovenRow {
  row: number;
  day: string;
  dayIndex: number;
  hour: number;
  timeLabel: string;
  activeApps: string[];
  actions: string[];
  isSpecialEvent: boolean;
  eventApps: string[];
  activeBridges: ActiveBridgeHit[];
  liftedCount: number;
  hollowCount: number;
  cells: WovenCell[];
}

export interface AppThreadSummary {
  appId: string;
  appName: string;
  owner: string;
  kindOfInformation: string;
  density: string;
  source: string;
  verified: boolean;
  trackedCategories: string[];
  linkedCategories: string[];
  notLinkedCategories: string[];
  onDeviceEntries: string[];
  totalLabelThreads: number;
  totalLiftsWoven: number;
  trackedLiftsWoven: number;
  linkedLiftsWoven: number;
  notLinkedLiftsWoven: number;
  hollowLiftsWoven: number;
  cutSuppressedLifts: number;
  bridgedInLifts: number;
  activeHoursWoven: number;
}

export interface ClothState {
  warpThreads: WarpThread[];
  rows: WovenRow[];
  totalRows: number;
  wovenRows: number;
  summaries: AppThreadSummary[];
  healthBridgeOpenRow: number | null;
}

export interface SelectedThreadRef {
  row: number;
  appId: string;
  category: string;
}

export interface PendingCutProposal {
  appId: string;
  appName: string;
  category: string;
  fromRow: number;
  fromTimeLabel: string;
  alreadyWovenLifts: number;
  futureSuppressedLifts: number;
}

export interface ReaderMessage {
  id: string;
  role: 'reader' | 'user';
  text: string;
  timestamp: string;
  kind?: 'greeting' | 'thread' | 'cloth' | 'cut_proposal' | 'answer' | 'error';
  selectedRef?: SelectedThreadRef;
  pendingCut?: PendingCutProposal;
  isError?: boolean;
}
