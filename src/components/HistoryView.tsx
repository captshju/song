import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { QARecord, QuestionType } from '../types/mindmap';

interface HistoryViewProps {
  qaHistory: QARecord[];
  onBackToCanvas: () => void;
}

export function HistoryView({ qaHistory, onBackToCanvas }: HistoryViewProps) {
  const [filter, setFilter] = useState<'all' | QuestionType>('all');

  const filtered = qaHistory.filter((item) =>
    filter === 'all' ? true : item.type === filter
  );

  return (
    <div className="max-w-[960px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-1.5">
            스무고개 질문 및 수렴 기록
          </h1>
          <p className="text-sm text-slate-600">
            질문에 답할 때마다 가장자리에 어떤 단어가 추가되고 중심 문장이 어떻게 뾰족해졌는지 확인합니다.
          </p>
        </div>

        {/* Interactive Filter Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'concrete', label: '구체화 질문' },
              { id: 'wild', label: '엉뚱한 질문' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm text-slate-600 mb-4">
            {qaHistory.length === 0
              ? '아직 진행된 질문 기록이 없습니다. 캔버스에서 단어를 묶고 첫 질문에 답해보세요.'
              : '선택한 유형의 질문 기록이 아직 없습니다.'}
          </p>
          <button
            type="button"
            onClick={onBackToCanvas}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <span>캔버스로 돌아가기</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((record) => (
            <article
              key={record.id}
              className="bg-white border border-slate-200 rounded-lg p-6"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2.5">
                <span className="font-mono-tabular font-semibold text-slate-900">
                  라운드 {String(record.round).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    record.type === 'wild' ? 'text-amber-700' : 'text-blue-700'
                  }`}
                >
                  {record.type === 'wild' ? '엉뚱한 질문' : '구체화 질문'}
                </span>
                {record.extractedWords.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      발견된 단어: <strong className="text-slate-800">{record.extractedWords.join(', ')}</strong>
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-base font-bold text-slate-900 mb-2">
                {record.question}
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed mb-4">
                {record.answer}
              </p>

              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="block text-slate-400 mb-1">핵심 발견</span>
                  <p className="text-slate-700 leading-relaxed">{record.discoveryNote}</p>
                </div>
                <div>
                  <span className="block text-blue-700 font-medium mb-1">수렴된 중심 문장</span>
                  <p className="text-slate-900 font-semibold leading-relaxed">
                    {record.coreSentenceAfter}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
