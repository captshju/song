import { useEffect, useState } from 'react';
import { BriefView } from './components/BriefView';
import { HeaderBar } from './components/HeaderBar';
import { HistoryView } from './components/HistoryView';
import { IdeationConsole } from './components/IdeationConsole';
import { LibraryView } from './components/LibraryView';
import { ReverseMindMapCanvas } from './components/ReverseMindMapCanvas';
import type {
  ActionBrief,
  ClusterPillar,
  MindMapSession,
  MindQuestion,
  QARecord,
  QuestionType,
  RawWord,
  WorkspaceTab,
} from './types/mindmap';

const STORAGE_KEY = 'reverse_mindmap_sessions_v1';

function createEmptySession(): MindMapSession {
  return {
    id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: '새로운 아이디어',
    phase: 'braindump',
    words: [],
    clusters: [],
    coreSentence: '',
    previousCoreSentence: '',
    currentQuestion: null,
    qaHistory: [],
    brief: null,
    updatedAt: Date.now(),
  };
}

function makeWord(text: string, source: RawWord['source'], clusterId?: string): RawWord {
  return {
    id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    source,
    clusterId,
    createdAt: Date.now(),
  };
}

async function parseJsonResponse(res: Response, fallbackError: string) {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new Error(fallbackError);
      }
      throw new Error('서버 응답 형식을 해석하지 못했습니다.');
    }
  }
  if (!res.ok) {
    const errText = typeof data.error === 'string' && data.error ? data.error : fallbackError;
    throw new Error(errText);
  }
  return data;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function postMindMapJson(url: string, body: unknown, fallbackError: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 48000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return await parseJsonResponse(res, fallbackError);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('응답 대기 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function loadInitialSessions(): MindMapSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MindMapSession[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt localStorage and start fresh
  }
  return [createEmptySession()];
}

export default function App() {
  const [sessions, setSessions] = useState<MindMapSession[]>(() => loadInitialSessions());
  const [activeSessionId, setActiveSessionId] = useState<string>(() => sessions[0].id);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('canvas');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // Ignore storage quota issues
    }
  }, [sessions]);

  const updateActiveSession = (updater: (prev: MindMapSession) => MindMapSession) => {
    setSessions((prevList) =>
      prevList.map((s) =>
        s.id === activeSession.id ? { ...updater(s), updatedAt: Date.now() } : s
      )
    );
  };

  const handleNewSession = () => {
    const fresh = createEmptySession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setActiveTab('canvas');
    setErrorMessage(null);
  };

  const handleAddWordsBatch = (rawInput: string) => {
    const tokens = rawInput
      .split(/[\n,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    updateActiveSession((prev) => {
      const existingLower = new Set(prev.words.map((w) => w.text.toLowerCase()));
      const newOnes = tokens
        .filter((t) => !existingLower.has(t.toLowerCase()))
        .map((t) => makeWord(t, prev.phase === 'braindump' ? 'initial' : 'manual'));

      if (newOnes.length === 0) return prev;
      return {
        ...prev,
        words: [...prev.words, ...newOnes],
      };
    });
  };

  const handleAddSingleWord = (text: string) => {
    handleAddWordsBatch(text);
  };

  const handleRemoveWord = (wordId: string) => {
    updateActiveSession((prev) => ({
      ...prev,
      words: prev.words.filter((w) => w.id !== wordId),
    }));
  };

  const handleApplyPreset = (presetWords: string[]) => {
    updateActiveSession((prev) => ({
      ...prev,
      words: presetWords.map((t) => makeWord(t, 'initial')),
    }));
    setErrorMessage(null);
  };

  const handleStartOrganizing = async (preferredType: QuestionType = 'concrete') => {
    if (activeSession.words.length < 2) return;
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const data = await postMindMapJson(
        '/api/mindmap/organize',
        {
          words: activeSession.words,
          preferredQuestionType: preferredType,
        },
        '단어를 정리하는 중 문제가 발생했습니다.'
      );

      const assignmentMap = new Map<string, string>();
      (data.wordAssignments as Array<{ wordId: string; clusterId: string }> | undefined)?.forEach(
        (a) => assignmentMap.set(a.wordId, a.clusterId)
      );

      const clusters = (data.clusters as ClusterPillar[]) ?? [];
      const fallbackClusterId = clusters[0]?.id;

      const nextQuestion: MindQuestion = {
        id: `q_${Date.now()}`,
        round: 1,
        type: data.firstQuestion?.type === 'wild' ? 'wild' : 'concrete',
        question: data.firstQuestion?.question ?? '',
        whyAsked: data.firstQuestion?.whyAsked ?? '',
        targetClusterId: data.firstQuestion?.targetClusterId ?? fallbackClusterId,
        quickAngles: data.firstQuestion?.quickAngles ?? [],
      };

      updateActiveSession((prev) => ({
        ...prev,
        title: data.sessionTitle || prev.title,
        phase: 'questioning',
        clusters,
        coreSentence: data.coreSentence || prev.coreSentence,
        previousCoreSentence: '',
        currentQuestion: nextQuestion,
        words: prev.words.map((w) => ({
          ...w,
          clusterId: assignmentMap.get(w.id) ?? w.clusterId ?? fallbackClusterId,
        })),
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '요청 처리 중 오류가 발생했습니다.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitAnswer = async (answer: string) => {
    if (!activeSession.currentQuestion) return;
    setIsProcessing(true);
    setErrorMessage(null);

    const askedQuestion = activeSession.currentQuestion;
    const prevCore = activeSession.coreSentence;

    try {
      const data = await postMindMapJson(
        '/api/mindmap/step',
        {
          words: activeSession.words,
          clusters: activeSession.clusters,
          coreSentence: activeSession.coreSentence,
          qaHistory: activeSession.qaHistory,
          currentQuestion: askedQuestion,
          answer,
        },
        '답변을 반영하는 중 오류가 발생했습니다.'
      );

      const clusters = (data.clusters as ClusterPillar[]) ?? activeSession.clusters;
      const fallbackClusterId = clusters[0]?.id;
      const assignmentByText = new Map<string, string>();
      (data.wordAssignments as Array<{ wordText: string; clusterId: string }> | undefined)?.forEach(
        (a) => assignmentByText.set(a.wordText.trim().toLowerCase(), a.clusterId)
      );

      const extractedTexts = ((data.extractedWords as string[]) ?? [])
        .map((t) => t.trim())
        .filter(Boolean);

      const existingLower = new Set(activeSession.words.map((w) => w.text.toLowerCase()));
      const newDiscoveredWords = extractedTexts
        .filter((t) => !existingLower.has(t.toLowerCase()))
        .map((t) =>
          makeWord(
            t,
            'answer',
            assignmentByText.get(t.toLowerCase()) ?? askedQuestion.targetClusterId ?? fallbackClusterId
          )
        );

      const updatedWords = activeSession.words.map((w) => ({
        ...w,
        clusterId:
          assignmentByText.get(w.text.toLowerCase()) ?? w.clusterId ?? fallbackClusterId,
      }));

      const nextRound = askedQuestion.round + 1;
      const nextQuestion: MindQuestion = {
        id: `q_${Date.now()}`,
        round: nextRound,
        type: data.nextQuestion?.type === 'wild' ? 'wild' : 'concrete',
        question: data.nextQuestion?.question ?? '',
        whyAsked: data.nextQuestion?.whyAsked ?? '',
        targetClusterId: data.nextQuestion?.targetClusterId ?? fallbackClusterId,
        quickAngles: data.nextQuestion?.quickAngles ?? [],
      };

      const record: QARecord = {
        id: `qa_${Date.now()}`,
        round: askedQuestion.round,
        type: askedQuestion.type,
        question: askedQuestion.question,
        answer,
        extractedWords: extractedTexts,
        coreSentenceBefore: prevCore,
        coreSentenceAfter: data.coreSentence || prevCore,
        discoveryNote: data.discoveryNote || '',
        timestamp: Date.now(),
      };

      updateActiveSession((prev) => ({
        ...prev,
        title: data.sessionTitle || prev.title,
        clusters,
        words: [...updatedWords, ...newDiscoveredWords],
        previousCoreSentence: prevCore,
        coreSentence: data.coreSentence || prevCore,
        currentQuestion: nextQuestion,
        qaHistory: [...prev.qaHistory, record],
        brief: null,
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '답변 반영 중 오류가 발생했습니다.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReframeQuestion = async (
    requestedType: QuestionType,
    focusOptions?: { focusWord?: string; focusClusterId?: string }
  ) => {
    setIsProcessing(true);
    setErrorMessage(null);

    const focusCluster = focusOptions?.focusClusterId
      ? activeSession.clusters.find((c) => c.id === focusOptions.focusClusterId)
      : undefined;

    try {
      const data = await postMindMapJson(
        '/api/mindmap/reframe-question',
        {
          words: activeSession.words,
          clusters: activeSession.clusters,
          coreSentence: activeSession.coreSentence,
          qaHistory: activeSession.qaHistory,
          requestedType,
          focusClusterTitle: focusCluster?.title,
          focusWord: focusOptions?.focusWord,
          previousQuestion: activeSession.currentQuestion?.question,
        },
        '새 질문을 생성하는 중 오류가 발생했습니다.'
      );

      const nextQuestion: MindQuestion = {
        id: `q_${Date.now()}`,
        round: activeSession.currentQuestion?.round ?? activeSession.qaHistory.length + 1,
        type: data.type === 'wild' ? 'wild' : 'concrete',
        question: data.question ?? '',
        whyAsked: data.whyAsked ?? '',
        targetClusterId:
          focusOptions?.focusClusterId ??
          data.targetClusterId ??
          activeSession.clusters[0]?.id,
        quickAngles: data.quickAngles ?? [],
      };

      updateActiveSession((prev) => ({
        ...prev,
        currentQuestion: nextQuestion,
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '질문 전환 중 오류가 발생했습니다.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateBrief = async () => {
    setIsGeneratingBrief(true);
    setErrorMessage(null);
    try {
      const data = await postMindMapJson(
        '/api/mindmap/brief',
        {
          words: activeSession.words,
          clusters: activeSession.clusters,
          coreSentence: activeSession.coreSentence,
          qaHistory: activeSession.qaHistory,
        },
        '브리프를 생성하는 중 오류가 발생했습니다.'
      );
      updateActiveSession((prev) => ({
        ...prev,
        brief: data as ActionBrief,
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '브리프 생성 중 오류가 발생했습니다.');
    } finally {
      setIsGeneratingBrief(false);
    }
  };

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    setActiveTab('canvas');
    setErrorMessage(null);
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== sessionId);
      if (filtered.length === 0) {
        const fresh = createEmptySession();
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (sessionId === activeSessionId) {
        setActiveSessionId(filtered[0].id);
      }
      return filtered;
    });
  };

  const latestRecord =
    activeSession.qaHistory.length > 0
      ? activeSession.qaHistory[activeSession.qaHistory.length - 1]
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f8fa] text-slate-900">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewSession={handleNewSession}
        historyCount={activeSession.qaHistory.length}
        savedCount={sessions.length}
      />

      <main className="flex-1 w-full">
        {activeTab === 'canvas' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-8">
                <ReverseMindMapCanvas
                  title={activeSession.title}
                  phase={activeSession.phase}
                  words={activeSession.words}
                  clusters={activeSession.clusters}
                  coreSentence={activeSession.coreSentence}
                  previousCoreSentence={activeSession.previousCoreSentence}
                  qaCount={activeSession.qaHistory.length}
                  activeTargetClusterId={activeSession.currentQuestion?.targetClusterId}
                  isProcessing={isProcessing}
                  onDeleteWord={handleRemoveWord}
                  onAddWord={handleAddSingleWord}
                  onAskAboutNode={({ focusWord, focusClusterId, type }) =>
                    handleReframeQuestion(type, { focusWord, focusClusterId })
                  }
                />
              </div>

              <div className="lg:col-span-4">
                <IdeationConsole
                  phase={activeSession.phase}
                  words={activeSession.words}
                  currentQuestion={activeSession.currentQuestion}
                  latestRecord={latestRecord}
                  qaCount={activeSession.qaHistory.length}
                  isProcessing={isProcessing}
                  errorMessage={errorMessage}
                  onAddWordsBatch={handleAddWordsBatch}
                  onRemoveWord={handleRemoveWord}
                  onApplyPreset={handleApplyPreset}
                  onStartOrganizing={handleStartOrganizing}
                  onSubmitAnswer={handleSubmitAnswer}
                  onReframeQuestion={(type) => handleReframeQuestion(type)}
                  onGoToBrief={() => {
                    setActiveTab('brief');
                    if (!activeSession.brief && !isGeneratingBrief) {
                      void handleGenerateBrief();
                    }
                  }}
                  onDismissError={() => setErrorMessage(null)}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryView
            qaHistory={activeSession.qaHistory}
            onBackToCanvas={() => setActiveTab('canvas')}
          />
        )}

        {activeTab === 'brief' && (
          <BriefView
            title={activeSession.title}
            phase={activeSession.phase}
            coreSentence={activeSession.coreSentence}
            clusters={activeSession.clusters}
            words={activeSession.words}
            brief={activeSession.brief}
            qaCount={activeSession.qaHistory.length}
            isGenerating={isGeneratingBrief}
            errorMessage={errorMessage}
            onGenerateBrief={() => void handleGenerateBrief()}
            onBackToCanvas={() => setActiveTab('canvas')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            sessions={sessions}
            activeSessionId={activeSession.id}
            onSelectSession={handleSelectSession}
            onDeleteSession={handleDeleteSession}
            onNewSession={handleNewSession}
          />
        )}
      </main>
    </div>
  );
}
