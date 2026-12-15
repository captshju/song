import { useEffect, useMemo, useState, useRef, type WheelEvent, type PointerEvent } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, ArrowRight, Plus, Trash2, Sparkles, ImageDown, Check } from 'lucide-react';
import type { ClusterPillar, RawWord, SessionPhase } from '../types/mindmap';
import {
  CX,
  CY,
  R_CORE,
  R_MID,
  R_OUTER_BASE,
  ROLE_LABELS,
  computeMindMapLayout,
  getInwardCurveControlPoint,
} from '../utils/mindMapLayout';
import { exportMindMapAsPng, exportMindMapAsSvg } from '../utils/exportMindMapImage';

interface ReverseMindMapCanvasProps {
  title: string;
  phase: SessionPhase;
  words: RawWord[];
  clusters: ClusterPillar[];
  coreSentence: string;
  previousCoreSentence: string;
  qaCount: number;
  activeTargetClusterId?: string;
  isProcessing: boolean;
  onDeleteWord: (wordId: string) => void;
  onAddWord: (wordText: string) => void;
  onAskAboutNode: (options: { focusWord?: string; focusClusterId?: string; type: 'concrete' | 'wild' }) => void;
}

export function ReverseMindMapCanvas({
  title,
  phase,
  words,
  clusters,
  coreSentence,
  previousCoreSentence,
  qaCount,
  activeTargetClusterId,
  isProcessing,
  onDeleteWord,
  onAddWord,
  onAskAboutNode,
}: ReverseMindMapCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [fitZoom, setFitZoom] = useState(0.85);
  const [zoom, setZoom] = useState(0.85);
  const hasInitializedZoomRef = useRef(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateFit = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const computed = Math.min(1, (rect.width - 24) / 1040, (rect.height - 24) / 780);
      const clamped = Number(Math.max(0.45, Math.min(1.05, computed)).toFixed(2));
      setFitZoom(clamped);
      if (!hasInitializedZoomRef.current) {
        setZoom(clamped);
        hasInitializedZoomRef.current = true;
      }
    };

    updateFit();
    const observer = new ResizeObserver(updateFit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [hoveredWordId, setHoveredWordId] = useState<string | null>(null);
  const [showPrevComparison, setShowPrevComparison] = useState(false);
  const [quickWord, setQuickWord] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportSavedFormat, setExportSavedFormat] = useState<'png' | 'svg' | null>(null);

  // Compute radial coordinates from outer edge inward using shared geometry
  const { positionedClusters, positionedWords } = useMemo(
    () => computeMindMapLayout(clusters, words),
    [clusters, words]
  );

  const selectedWord = positionedWords.find((w) => w.id === selectedWordId) ?? null;
  const selectedCluster = positionedClusters.find((c) => c.id === selectedClusterId) ?? null;

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      setZoom((prev) => Math.min(1.6, Math.max(0.45, Number((prev + delta).toFixed(2)))));
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, textarea, [data-node="true"]')) {
      return;
    }
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleResetView = () => {
    setZoom(fitZoom);
    setPan({ x: 0, y: 0 });
  };

  const handleQuickWordSubmit = () => {
    const trimmed = quickWord.trim();
    if (!trimmed) return;
    onAddWord(trimmed);
    setQuickWord('');
  };

  const handleExportPng = async () => {
    if (words.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      await exportMindMapAsPng({
        title,
        phase,
        words,
        clusters,
        coreSentence,
        qaCount,
      });
      setExportSavedFormat('png');
      setTimeout(() => setExportSavedFormat((prev) => (prev === 'png' ? null : prev)), 2000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSvg = () => {
    if (words.length === 0) return;
    exportMindMapAsSvg({
      title,
      phase,
      words,
      clusters,
      coreSentence,
      qaCount,
    });
    setExportSavedFormat('svg');
    setTimeout(() => setExportSavedFormat((prev) => (prev === 'svg' ? null : prev)), 2000);
  };

  // Helper for inward curved SVG path from outer point (x1, y1) to inner point (x2, y2)
  const buildInwardPath = (x1: number, y1: number, x2: number, y2: number, pullOffset = 0.25) => {
    const { cxCtrl, cyCtrl } = getInwardCurveControlPoint(x1, y1, x2, y2, pullOffset);
    return `M ${x1} ${y1} Q ${cxCtrl} ${cyCtrl} ${x2} ${y2}`;
  };

  return (
    <section
      aria-label="역 마인드맵 수렴 캔버스"
      className="relative flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden min-h-[640px] lg:h-[calc(100vh-112px)] select-none"
    >
      {/* Top Canvas Header Strip */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">수렴 방향</span>
          <span className="text-slate-300" aria-hidden="true">/</span>
          <span>가장자리 원재료 ({words.length})</span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>중간 묶음 축 ({clusters.length})</span>
          <ArrowRight className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
          <span className="font-medium text-blue-700">중심 한 문장</span>
        </div>

        {/* Inline add word directly onto outer rim */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={quickWord}
            onChange={(e) => setQuickWord(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleQuickWordSubmit();
              }
            }}
            placeholder="가장자리에 단어 추가..."
            aria-label="가장자리에 단어 바로 추가"
            className="w-44 sm:w-52 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
          />
          <button
            type="button"
            onClick={handleQuickWordSubmit}
            disabled={!quickWord.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>투입</span>
          </button>
        </div>
      </div>

      {/* Interactive Radial Stage */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative flex-1 drafting-grid overflow-hidden ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div
          className="w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div className="relative w-[1040px] h-[780px] shrink-0">
            {/* SVG Concentric Rings + Convergent Inward Arrows */}
            <svg
              viewBox="0 0 1040 780"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="arrow-inward-muted"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#94A3B8" />
                </marker>
                <marker
                  id="arrow-inward-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#2563EB" />
                </marker>
              </defs>

              {/* Concentric Guide Circles */}
              <circle
                cx={CX}
                cy={CY}
                r={R_OUTER_BASE}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <circle
                cx={CX}
                cy={CY}
                r={R_MID}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              <circle
                cx={CX}
                cy={CY}
                r={R_CORE + 12}
                fill="none"
                stroke="#DBEAFE"
                strokeWidth="1.5"
              />

              {/* Ring Labels */}
              <text x={CX} y={CY - R_OUTER_BASE - 12} textAnchor="middle" className="fill-slate-400 text-[11px] font-medium">
                가장자리 · 흩어진 단어와 발견된 디테일
              </text>
              <text x={CX} y={CY - R_MID - 10} textAnchor="middle" className="fill-slate-400 text-[11px] font-medium">
                중간 수렴 축
              </text>

              {/* Unorganized dotted inward vectors during initial brain dump */}
              {clusters.length === 0 &&
                positionedWords.map((w) => {
                  const dx = CX - w.x;
                  const dy = CY - w.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const targetX = CX - (dx / dist) * (R_CORE + 18);
                  const targetY = CY - (dy / dist) * (R_CORE + 18);
                  return (
                    <line
                      key={`pre-${w.id}`}
                      x1={w.x}
                      y1={w.y}
                      x2={targetX}
                      y2={targetY}
                      stroke="#CBD5E1"
                      strokeWidth="1.2"
                      strokeDasharray="3 4"
                      markerEnd="url(#arrow-inward-muted)"
                    />
                  );
                })}

              {/* Outer Word -> Middle Cluster Inward Paths */}
              {clusters.length > 0 &&
                positionedWords.map((w) => {
                  const targetCluster =
                    positionedClusters.find((c) => c.id === w.clusterId) ?? positionedClusters[0];
                  if (!targetCluster) return null;

                  const isHighlighted =
                    hoveredWordId === w.id ||
                    selectedWordId === w.id ||
                    selectedClusterId === targetCluster.id ||
                    activeTargetClusterId === targetCluster.id;

                  const dx = targetCluster.x - w.x;
                  const dy = targetCluster.y - w.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const endX = targetCluster.x - (dx / dist) * 42;
                  const endY = targetCluster.y - (dy / dist) * 26;

                  return (
                    <path
                      key={`edge-${w.id}`}
                      d={buildInwardPath(w.x, w.y, endX, endY, 0.18)}
                      fill="none"
                      stroke={isHighlighted ? '#2563EB' : '#CBD5E1'}
                      strokeWidth={isHighlighted ? 2 : 1.25}
                      markerEnd={isHighlighted ? 'url(#arrow-inward-active)' : 'url(#arrow-inward-muted)'}
                      className="transition-colors duration-200"
                    />
                  );
                })}

              {/* Middle Cluster -> Center Core Convergent Trunks */}
              {positionedClusters.map((c) => {
                const isHighlighted =
                  selectedClusterId === c.id || activeTargetClusterId === c.id;
                const dx = CX - c.x;
                const dy = CY - c.y;
                const dist = Math.hypot(dx, dy) || 1;
                const startX = c.x + (dx / dist) * 44;
                const startY = c.y + (dy / dist) * 28;
                const endX = CX - (dx / dist) * (R_CORE + 16);
                const endY = CY - (dy / dist) * (R_CORE + 16);

                return (
                  <line
                    key={`trunk-${c.id}`}
                    x1={startX}
                    y1={startY}
                    x2={endX}
                    y2={endY}
                    stroke={isHighlighted ? '#2563EB' : '#64748B'}
                    strokeWidth={isHighlighted ? 2.5 : 1.75}
                    markerEnd={isHighlighted ? 'url(#arrow-inward-active)' : 'url(#arrow-inward-muted)'}
                    className="transition-colors duration-200"
                  />
                );
              })}
            </svg>

            {/* Outer Rim Word Nodes */}
            {positionedWords.map((w) => {
              const isSelected = selectedWordId === w.id;
              const isDiscovered = w.source === 'answer';
              return (
                <button
                  key={w.id}
                  type="button"
                  data-node="true"
                  onClick={() => {
                    setSelectedWordId(isSelected ? null : w.id);
                    setSelectedClusterId(null);
                  }}
                  onMouseEnter={() => setHoveredWordId(w.id)}
                  onMouseLeave={() => setHoveredWordId(null)}
                  style={{
                    left: `${w.x}px`,
                    top: `${w.y}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute px-3 py-1.5 rounded-md border text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 max-w-[168px] ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 z-20 shadow-sm'
                      : isDiscovered
                        ? 'bg-amber-50/90 text-slate-900 border-amber-300 hover:border-amber-500 z-10'
                        : 'bg-white text-slate-800 border-slate-300 hover:border-blue-600 z-10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-medium leading-snug truncate">
                      {w.text}
                    </span>
                  </div>
                  {isDiscovered && !isSelected && (
                    <span className="block text-[10px] text-amber-700 font-medium leading-none mt-0.5">
                      질문 발견
                    </span>
                  )}
                </button>
              );
            })}

            {/* Middle Ring Cluster Pillars */}
            {positionedClusters.map((c) => {
              const isSelected = selectedClusterId === c.id;
              const isFocusedByQuestion = activeTargetClusterId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  data-node="true"
                  onClick={() => {
                    setSelectedClusterId(isSelected ? null : c.id);
                    setSelectedWordId(null);
                  }}
                  style={{
                    left: `${c.x}px`,
                    top: `${c.y}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute w-36 px-3 py-2 rounded-md border text-center transition-all duration-150 cursor-pointer z-20 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                      : isFocusedByQuestion
                        ? 'bg-blue-50 text-slate-900 border-blue-500'
                        : 'bg-slate-50 text-slate-900 border-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div
                    className={`text-[10px] font-medium mb-0.5 ${
                      isSelected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {ROLE_LABELS[c.role] ?? '수렴 축'}
                  </div>
                  <div className="text-xs font-semibold leading-tight truncate">
                    {c.title}
                  </div>
                </button>
              );
            })}

            {/* Center Core: One-Sentence Idea Synthesis */}
            <div
              data-node="true"
              style={{
                left: `${CX}px`,
                top: `${CY}px`,
                transform: 'translate(-50%, -50%)',
                width: `${R_CORE * 2}px`,
                minHeight: `${R_CORE * 2}px`,
              }}
              className={`absolute rounded-full bg-white border-2 flex flex-col items-center justify-center px-6 py-5 text-center z-30 transition-colors duration-200 ${
                isProcessing
                  ? 'border-blue-400'
                  : phase === 'questioning'
                    ? 'border-blue-600 shadow-sm'
                    : 'border-slate-300'
              }`}
            >
              <span className="font-mono-tabular text-[11px] font-medium text-blue-700 mb-1.5">
                {phase === 'braindump'
                  ? `가장자리 ${words.length}단어`
                  : qaCount === 0
                    ? '잠정 중심 문장'
                    : `수렴 ${qaCount}단계`}
              </span>

              {isProcessing ? (
                <p className="text-xs font-medium text-slate-500 leading-relaxed">
                  가장자리의 단어를 모아
                  <br />
                  중심 문장을 다듬는 중...
                </p>
              ) : coreSentence ? (
                <p className="text-[14px] font-semibold text-slate-900 leading-snug break-keep">
                  {coreSentence}
                </p>
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed break-keep">
                  오른쪽에서 단어를 던지면
                  <br />
                  이곳에 한 문장이 모입니다
                </p>
              )}

              {previousCoreSentence &&
                previousCoreSentence !== coreSentence &&
                !isProcessing && (
                  <button
                    type="button"
                    onClick={() => setShowPrevComparison((v) => !v)}
                    className="mt-2 text-[11px] text-slate-500 hover:text-blue-600 underline underline-offset-2 cursor-pointer"
                  >
                    {showPrevComparison ? '이전 문장 닫기' : '직전 문장과 비교'}
                  </button>
                )}
            </div>
          </div>
        </div>

        {/* Comparison Popover if toggled */}
        {showPrevComparison && previousCoreSentence && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-md w-[90%] bg-white border border-slate-200 rounded-md p-3.5 shadow-sm z-30">
            <div className="text-[11px] font-medium text-slate-500 mb-1">
              직전 중심 문장
            </div>
            <p className="text-xs text-slate-600 line-through decoration-slate-300 mb-2">
              {previousCoreSentence}
            </p>
            <div className="text-[11px] font-medium text-blue-700 mb-1">
              현재 수렴된 문장
            </div>
            <p className="text-xs font-semibold text-slate-900">{coreSentence}</p>
          </div>
        )}

        {/* Bottom-Left Zoom & Image Export Toolbar */}
        <div className="absolute bottom-4 left-4 flex flex-wrap items-center gap-1 bg-white border border-slate-200 rounded-md p-1 z-30 shadow-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
            aria-label="축소"
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono-tabular text-xs text-slate-600 px-1.5 min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
            aria-label="확대"
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="화면 맞추기"
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />

          <button
            type="button"
            disabled={words.length === 0 || isExporting}
            onClick={() => void handleExportPng()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {exportSavedFormat === 'png' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <ImageDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{exportSavedFormat === 'png' ? 'PNG 저장됨' : isExporting ? '생성 중...' : 'PNG 저장'}</span>
          </button>

          <button
            type="button"
            disabled={words.length === 0}
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {exportSavedFormat === 'svg' && <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />}
            <span>{exportSavedFormat === 'svg' ? 'SVG 저장됨' : 'SVG'}</span>
          </button>
        </div>

        {/* Bottom-Right Selected Node Inspector */}
        {(selectedWord || selectedCluster) && (
          <div className="absolute bottom-4 right-4 w-72 bg-white border border-slate-200 rounded-md p-4 shadow-sm z-30">
            {selectedWord && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs text-slate-500">
                    가장자리 단어 · {selectedWord.source === 'answer' ? '질문에서 발견' : '직접 입력'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedWordId(null)}
                    className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    닫기
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-900 mb-3">
                  {selectedWord.text}
                </div>
                <div className="flex items-center gap-2">
                  {phase === 'questioning' && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        onAskAboutNode({ focusWord: selectedWord.text, type: 'wild' });
                        setSelectedWordId(null);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>이 단어로 질문</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteWord(selectedWord.id);
                      setSelectedWordId(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>제거</span>
                  </button>
                </div>
              </div>
            )}

            {selectedCluster && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs text-slate-500">
                    중간 수렴 축 · {ROLE_LABELS[selectedCluster.role] ?? '구조'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedClusterId(null)}
                    className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    닫기
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-900 mb-1">
                  {selectedCluster.title}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  {selectedCluster.summary}
                </p>
                {phase === 'questioning' && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      onAskAboutNode({ focusClusterId: selectedCluster.id, type: 'concrete' });
                      setSelectedClusterId(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>이 축 더 구체화하기</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
