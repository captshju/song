import { useState } from 'react';
import { Copy, Check, Download, RefreshCw, ArrowRight, ImageDown } from 'lucide-react';
import type { ActionBrief, ClusterPillar, RawWord, SessionPhase } from '../types/mindmap';
import { exportMindMapAsPng } from '../utils/exportMindMapImage';

interface BriefViewProps {
  title: string;
  phase: SessionPhase;
  coreSentence: string;
  clusters: ClusterPillar[];
  words: RawWord[];
  brief: ActionBrief | null;
  qaCount: number;
  isGenerating: boolean;
  errorMessage: string | null;
  onGenerateBrief: () => void;
  onBackToCanvas: () => void;
}

export function BriefView({
  title,
  phase,
  coreSentence,
  clusters,
  words,
  brief,
  qaCount,
  isGenerating,
  errorMessage,
  onGenerateBrief,
  onBackToCanvas,
}: BriefViewProps) {
  const [copied, setCopied] = useState(false);
  const [imageSaved, setImageSaved] = useState(false);

  const buildMarkdown = () => {
    const activeCore = brief?.coreSentence || coreSentence;
    const lines: string[] = [
      `# ${title || '역 마인드맵 아이디어 정리'}`,
      '',
      `## 중심 한 문장`,
      `${activeCore}`,
      '',
    ];

    if (brief) {
      lines.push(
        `## 한눈에 설명하기`,
        brief.elevatorPitch,
        '',
        `## 핵심 구조`,
        `- **첫 사용자 / 대상**: ${brief.targetAudience}`,
        `- **해결하려는 문제**: ${brief.coreProblem}`,
        `- **발견된 차별점**: ${brief.uniqueTwist}`,
        ''
      );
    }

    if (clusters.length > 0) {
      lines.push(`## 가장자리에서 수렴된 축`);
      clusters.forEach((c) => {
        const cWords = words.filter((w) => w.clusterId === c.id).map((w) => w.text);
        lines.push(`- **${c.title}** (${c.summary}): ${cWords.join(', ')}`);
      });
      lines.push('');
    }

    if (brief?.nextSteps?.length) {
      lines.push(`## 당장 해볼 수 있는 다음 행동`);
      brief.nextSteps.forEach((step, idx) => {
        lines.push(`${idx + 1}. ${step}`);
      });
    }

    return lines.join('\n');
  };

  const handleCopy = async () => {
    const md = buildMarkdown();
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const md = buildMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'reverse-mindmap').replace(/\s+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canGenerate = clusters.length > 0 && Boolean(coreSentence);

  const handleExportImage = async () => {
    await exportMindMapAsPng({
      title,
      phase,
      words,
      clusters,
      coreSentence: brief?.coreSentence || coreSentence,
      qaCount,
    });
    setImageSaved(true);
    setTimeout(() => setImageSaved(false), 2000);
  };

  return (
    <div className="max-w-[960px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-1.5">
            활용 브리프
          </h1>
          <p className="text-sm text-slate-600">
            수렴된 중심 한 문장과 가장자리 단어를 기획·공유·실행에 바로 쓸 수 있는 문서로 정리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canGenerate && (
            <>
              <button
                type="button"
                onClick={() => void handleExportImage()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {imageSaved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ImageDown className="w-3.5 h-3.5" />}
                <span>{imageSaved ? '이미지 저장됨' : '마인드맵 PNG 저장'}</span>
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={onGenerateBrief}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{brief ? '브리프 다시 정리' : '브리프 생성하기'}</span>
              </button>
            </>
          )}
          {brief && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '복사됨' : '마크다운 복사'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md 저장</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMessage && (
        <div role="alert" className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
          {errorMessage}
        </div>
      )}

      {!canGenerate ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm text-slate-600 mb-4">
            먼저 캔버스에서 단어를 묶고 중심 한 문장을 만들어야 활용 브리프를 생성할 수 있습니다.
          </p>
          <button
            type="button"
            onClick={onBackToCanvas}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <span>캔버스로 이동</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : !brief ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10">
          <div className="text-xs text-slate-500 mb-2">현재 중심 한 문장 · 질문 {qaCount}회 반영</div>
          <p className="text-xl font-bold text-slate-900 leading-snug mb-6 break-keep">
            {coreSentence}
          </p>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateBrief}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-md transition-colors cursor-pointer"
          >
            <span>{isGenerating ? '문서 구조화 중...' : '지금 상태로 활용 브리프 만들기'}</span>
            {!isGenerating && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Core One-Sentence Card */}
          <section className="bg-white border border-slate-200 rounded-lg p-7">
            <div className="text-xs font-medium text-blue-700 mb-2">
              중심 한 문장 · {title}
            </div>
            <h2 className="text-2xl font-bold text-slate-900 leading-snug tracking-tight mb-4 break-keep">
              {brief.coreSentence}
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed pt-4 border-t border-slate-100">
              {brief.elevatorPitch}
            </p>
          </section>

          {/* 3 Structural Dimensions */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-medium text-slate-500 mb-2">누가 가장 반길까</div>
              <p className="text-sm text-slate-900 leading-relaxed">{brief.targetAudience}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-medium text-slate-500 mb-2">해결하는 핵심 결핍</div>
              <p className="text-sm text-slate-900 leading-relaxed">{brief.coreProblem}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-medium text-amber-700 mb-2">발견된 의외의 한 끗</div>
              <p className="text-sm text-slate-900 leading-relaxed">{brief.uniqueTwist}</p>
            </div>
          </section>

          {/* Converged Pillars Matrix */}
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-4">가장자리 단어 수렴 구조</h3>
            <div className="divide-y divide-slate-100">
              {clusters.map((cluster) => {
                const clusterWords = words.filter((w) => w.clusterId === cluster.id);
                return (
                  <div key={cluster.id} className="py-3.5 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{cluster.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{cluster.summary}</div>
                    </div>
                    <div className="md:col-span-2 text-xs text-slate-700 leading-relaxed flex items-center">
                      {clusterWords.map((w) => w.text).join(' · ') || '연결된 단어 없음'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Next 3 Concrete Actions */}
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-4">바로 실행해볼 3가지 실험</h3>
            <ol className="space-y-3">
              {brief.nextSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-slate-800 leading-relaxed">
                  <span className="font-mono-tabular text-xs font-semibold text-blue-700 mt-0.5">
                    0{idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
