import type { WorkspaceTab } from '../types/mindmap';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onNewSession: () => void;
  historyCount: number;
  savedCount: number;
}

export function HeaderBar({
  activeTab,
  onSelectTab,
  onNewSession,
  historyCount,
  savedCount,
}: HeaderBarProps) {
  const navItems: { id: WorkspaceTab; label: string; count?: number }[] = [
    { id: 'canvas', label: '수렴 캔버스' },
    { id: 'history', label: '질문 기록', count: historyCount },
    { id: 'brief', label: '활용 브리프' },
    { id: 'library', label: '보관함', count: savedCount },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('canvas')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 cursor-pointer"
        >
          역 마인드맵
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="주요 작업 영역">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                  isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="ml-1.5 font-mono-tabular text-xs text-slate-400">
                    {item.count}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-0.5 transition-opacity ${
                    isActive ? 'bg-blue-600 opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewSession}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 active:bg-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            새 아이디어
          </button>
        </div>
      </div>
    </header>
  );
}
