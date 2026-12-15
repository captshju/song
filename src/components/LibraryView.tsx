import { Trash2, ArrowRight } from 'lucide-react';
import type { MindMapSession } from '../types/mindmap';

interface LibraryViewProps {
  sessions: MindMapSession[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onNewSession: () => void;
}

export function LibraryView({
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onNewSession,
}: LibraryViewProps) {
  return (
    <div className="max-w-[960px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-1.5">
            아이디어 보관함
          </h1>
          <p className="text-sm text-slate-600">
            이 브라우저에 자동 저장된 역 마인드맵 작업 내역입니다. 언제든 이어서 질문을 진행할 수 있습니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewSession}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          새 아이디어 시작
        </button>
      </div>

      <div className="space-y-3">
        {sessions.map((s) => {
          const isCurrent = s.id === activeSessionId;
          const dateLabel = new Date(s.updatedAt).toLocaleString('ko-KR', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          return (
            <div
              key={s.id}
              className={`bg-white border rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                isCurrent ? 'border-blue-600' : 'border-slate-200'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  {isCurrent && (
                    <>
                      <span className="font-semibold text-blue-700">현재 작업 중</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="font-mono-tabular">단어 {s.words.length}개</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">질문 {s.qaHistory.length}회</span>
                  <span aria-hidden="true">·</span>
                  <span>{dateLabel}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {s.title || '제목 없는 아이디어'}
                </h2>
                <p className="text-sm text-slate-600 mt-1 line-clamp-1">
                  {s.coreSentence || s.words.map((w) => w.text).join(', ') || '아직 입력된 단어가 없습니다.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectSession(s.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isCurrent ? '캔버스로 이동' : '불러오기'}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteSession(s.id)}
                    aria-label={`${s.title || '아이디어'} 삭제`}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
