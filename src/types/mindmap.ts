export type WordSource = 'initial' | 'answer' | 'manual';

export type ClusterRole = 'target' | 'problem' | 'mechanism' | 'twist' | 'value';

export type QuestionType = 'concrete' | 'wild';

export type SessionPhase = 'braindump' | 'questioning';

export type WorkspaceTab = 'canvas' | 'history' | 'brief' | 'library';

export interface RawWord {
  id: string;
  text: string;
  source: WordSource;
  clusterId?: string;
  createdAt: number;
  note?: string;
}

export interface ClusterPillar {
  id: string;
  title: string;
  summary: string;
  role: ClusterRole;
}

export interface MindQuestion {
  id: string;
  round: number;
  type: QuestionType;
  question: string;
  whyAsked: string;
  targetClusterId?: string;
  quickAngles: string[];
}

export interface QARecord {
  id: string;
  round: number;
  type: QuestionType;
  question: string;
  answer: string;
  extractedWords: string[];
  coreSentenceBefore: string;
  coreSentenceAfter: string;
  discoveryNote: string;
  timestamp: number;
}

export interface ActionBrief {
  coreSentence: string;
  elevatorPitch: string;
  targetAudience: string;
  coreProblem: string;
  uniqueTwist: string;
  nextSteps: string[];
}

export interface MindMapSession {
  id: string;
  title: string;
  phase: SessionPhase;
  words: RawWord[];
  clusters: ClusterPillar[];
  coreSentence: string;
  previousCoreSentence: string;
  currentQuestion: MindQuestion | null;
  qaHistory: QARecord[];
  brief: ActionBrief | null;
  updatedAt: number;
}
