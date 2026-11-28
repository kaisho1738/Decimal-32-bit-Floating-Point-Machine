import { Cpu } from 'lucide-react';

const TABS = [
  { id: 'converter', label: 'Converter', enabled: true },
  { id: 'rounding', label: 'Rounding', enabled: false },
  { id: 'arithmetic', label: 'Arithmetic', enabled: false },
];

export default function Header({ activeTab, onSelectTab }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <Cpu className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              Decimal32 FP Machine
            </h1>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
              IEEE 754
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-6" aria-label="Machine modes">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            if (!tab.enabled) {
              return (
                <span
                  key={tab.id}
                  aria-disabled="true"
                  title="Scheduled for a later phase"
                  className="inline-flex cursor-not-allowed items-center gap-1.5 border-b-2 border-transparent py-2 text-sm font-medium text-slate-400 select-none"
                >
                  {tab.label}
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-400">
                    Soon
                  </span>
                </span>
              );
            }

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`border-b-2 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
