import { useState, type KeyboardEvent } from 'react';
import { ArrowRight, RefreshCw, SkipForward, X, CheckCircle2, FileText } from 'lucide-react';
import { MAX_QUESTIONS, STARTER_PRESETS } from '../data/presets';
import type { MindQuestion, QARecord, RawWord, SessionPhase } from '../types/mindmap';

interface IdeationConsoleProps {
  phase: SessionPhase;
  words: RawWord[];
  currentQuestion: MindQuestion | null;
  latestRecord: QARecord | null;
  qaCount: number;
  isProcessing: boolean;
  errorMessage: string | null;
  onAddWordsBatch: (rawInput: string) => void;
  onRemoveWord: (wordId: string) => void;
  onApplyPreset: (words: string[]) => void;
  onStartOrganizing: (preferredType?: 'concrete' | 'wild') => void;
  onSubmitAnswer: (answer: string) => void;
  onReframeQuestion: (type: 'concrete' | 'wild') => void;
  onGoToBrief: () => void;
  onDismissError: () => void;
}

export function IdeationConsole({
  phase,
  words,
  currentQuestion,
  latestRecord,
  qaCount,
  isProcessing,
  errorMessage,
  onAddWordsBatch,
  onRemoveWord,
  onApplyPreset,
  onStartOrganizing,
  onSubmitAnswer,
  onReframeQuestion,
  onGoToBrief,
  onDismissError,
}: IdeationConsoleProps) {
  const [wordDraft, setWordDraft] = useState('');
  const [answerDraft, setAnswerDraft] = useState('');

  const handleWordKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.key === 'Enter' && !e.shiftKey) || e.key === ',') {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      if (wordDraft.trim()) {
        onAddWordsBatch(wordDraft);
        setWordDraft('');
      }
    }
  };

  const handleCommitDraftWords = () => {
    if (!wordDraft.trim()) return;
    onAddWordsBatch(wordDraft);
    setWordDraft('');
  };

  const handleAnswerSubmit = () => {
    if (!answerDraft.trim() || isProcessing) return;
    onSubmitAnswer(answerDraft.trim());
    setAnswerDraft('');
  };

  const handleAnswerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleAnswerSubmit();
    }
  };

  return (
    <aside
      aria-label="사고 정리 콘솔"
      className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden lg:h-[calc(100vh-112px)]"
    >
      {/* Error Alert Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex items-start justify-between gap-3 text-xs text-rose-800"
        >
          <p className="leading-relaxed">{errorMessage}</p>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="오류 닫기"
            className="text-rose-500 hover:text-rose-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {phase === 'braindump' ? (
        <div className="flex-1 flex flex-col p-6 overflow-y-auto">
          <div className="mb-5">
            <div className="font-mono-tabular text-xs font-medium text-slate-500 mb-1.5">
              1단계 · 단어 뱉어내기
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-snug mb-2">
              정리 안 된 단어를 먼저 꺼내놓으세요
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              문장이 되지 않아도 좋습니다. 떠오르는 감정, 대상, 상황, 어설픈 비유를 마구 적으면
              가장자리에 배치하고 스무고개 질문으로 중심을 찾아드립니다.
            </p>
          </div>

          {/* Word Input Box */}
          <div className="mb-4">
            <label htmlFor="braindump-input" className="block text-xs font-medium text-slate-700 mb-2">
              단어 또는 짧은 구절 입력 (Enter나 쉼표로 바로 추가)
            </label>
            <textarea
              id="braindump-input"
              rows={3}
              value={wordDraft}
              onChange={(e) => setWordDraft(e.target.value)}
              onKeyDown={handleWordKeyDown}
              placeholder="예: 새벽 산책, 익명 편지, 동네 고양이, 폰 끄고 싶음..."
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-md placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors resize-none"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                현재 가장자리 단어 <strong className="font-mono-tabular text-slate-900">{words.length}</strong>개
              </span>
              <button
                type="button"
                onClick={handleCommitDraftWords}
                disabled={!wordDraft.trim()}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                목록에 넣기
              </button>
            </div>
          </div>

          {/* Collected Raw Words List (clean rectangular tokens, no pill capsules) */}
          {words.length > 0 && (
            <div className="mb-6 pb-5 border-b border-slate-100">
              <div className="flex flex-wrap gap-2">
                {words.map((w) => (
                  <span
                    key={w.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded"
                  >
                    <span>{w.text}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveWord(w.id)}
                      aria-label={`${w.text} 삭제`}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Starter Presets */}
          <div className="mb-6">
            <div className="text-xs font-medium text-slate-500 mb-2.5">
              빈칸이 막막하다면 예시 단어로 바로 시작해보세요
            </div>
            <div className="space-y-2">
              {STARTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.words)}
                  className="w-full text-left px-3.5 py-2.5 rounded-md border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                      {preset.label}
                    </span>
                    <span className="text-[11px] text-slate-400">{preset.hint}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 truncate">
                    {preset.words.join(' · ')}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Primary Start Action */}
          <div className="mt-auto pt-4 border-t border-slate-200 space-y-2.5">
            <button
              type="button"
              disabled={words.length < 2 || isProcessing}
              onClick={() => onStartOrganizing('concrete')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <span>
                {isProcessing
                  ? '가장자리 단어 정리 중...'
                  : words.length < 2
                    ? '단어를 2개 이상 넣어주세요'
                    : '가장자리 묶고 첫 질문 받기'}
              </span>
              {!isProcessing && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-6 overflow-y-auto">
          {/* Progress & Question Type Line (unboxed text metadata with · separator) */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 mb-5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono-tabular font-semibold text-slate-900">
                질문 {String(currentQuestion?.round ?? qaCount + 1).padStart(2, '0')} / {MAX_QUESTIONS}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  currentQuestion?.type === 'wild' ? 'text-amber-700' : 'text-blue-700'
                }`}
              >
                {currentQuestion?.type === 'wild' ? '엉뚱한 질문' : '구체화 질문'}
              </span>
            </div>

            {qaCount >= 2 && (
              <button
                type="button"
                onClick={onGoToBrief}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-blue-700 underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>정리 브리프 보기</span>
              </button>
            )}
          </div>

          {/* Current Single Question */}
          {currentQuestion && (
            <div className="mb-5">
              <h2 className="text-[18px] font-bold text-slate-900 leading-snug tracking-tight mb-2.5 break-keep">
                {currentQuestion.question}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                질문 의도: {currentQuestion.whyAsked}
              </p>

              {/* Reframe Question Mode Controls */}
              <div className="flex flex-wrap items-center gap-2 mb-5">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() =>
                    onReframeQuestion(currentQuestion.type === 'wild' ? 'concrete' : 'wild')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {currentQuestion.type === 'wild'
                      ? '구체화 질문으로 바꾸기'
                      : '엉뚱한 질문 던져달라기'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onReframeQuestion(currentQuestion.type)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>다른 질문 보기</span>
                </button>
              </div>

              {/* Quick Provocative Angle Starters */}
              {currentQuestion.quickAngles.length > 0 && (
                <div className="mb-4">
                  <div className="text-[11px] font-medium text-slate-500 mb-2">
                    답이 바로 안 떠오르면 아래 방향을 눌러 수정해보세요
                  </div>
                  <div className="space-y-1.5">
                    {currentQuestion.quickAngles.map((angle, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setAnswerDraft((prev) => (prev.trim() ? `${prev.trim()} — ${angle}` : angle))
                        }
                        className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-800 border border-slate-200 hover:border-blue-300 rounded-md transition-colors cursor-pointer"
                      >
                        {angle}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Answer Input */}
              <div className="mb-3">
                <label htmlFor="qa-answer-input" className="sr-only">
                  질문에 대한 답변
                </label>
                <textarea
                  id="qa-answer-input"
                  rows={4}
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  onKeyDown={handleAnswerKeyDown}
                  placeholder="생각나는 대로 편하게 답해보세요. (Ctrl/Cmd + Enter로 바로 반영)"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-blue-600 transition-colors resize-none"
                />
              </div>

              <button
                type="button"
                disabled={!answerDraft.trim() || isProcessing}
                onClick={handleAnswerSubmit}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <span>{isProcessing ? '발견한 디테일 수렴 중...' : '답변 반영하고 중심 다듬기'}</span>
                {!isProcessing && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          )}

          {/* Latest Discovery Feedback */}
          {latestRecord && (
            <div className="mt-auto pt-4 border-t border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 mb-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>직전 라운드에서 발견한 것</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-2">
                {latestRecord.discoveryNote}
              </p>
              {latestRecord.extractedWords.length > 0 && (
                <div className="text-xs text-slate-500">
                  가장자리 추가: <span className="font-medium text-amber-700">{latestRecord.extractedWords.join(' · ')}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
