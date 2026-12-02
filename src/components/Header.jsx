const TABS = [
  { id: 'converter', label: 'Converter' },
  { id: 'rounding', label: 'Rounding' },
  { id: 'arithmetic', label: 'Arithmetic' },
];

export default function Header({ activeTab, onSelectTab }) {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-3 px-4 pt-4 pb-0 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5 pb-1 sm:pb-3.5">
          <h1 className="text-base font-semibold tracking-tight text-zinc-900 sm:text-lg">
            Decimal32 FP Machine
          </h1>
          <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
            IEEE 754-2008 · DPD
          </span>
        </div>

        <nav className="flex items-center gap-6" aria-label="Machine modes">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
                className={`cursor-pointer border-b-2 pt-1 pb-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-zinc-900 text-zinc-900'
                    : 'border-transparent text-zinc-600 hover:text-zinc-900'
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
