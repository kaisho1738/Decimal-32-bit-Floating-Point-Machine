import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Header from './components/Header.jsx';
import DecimalInputCard from './components/DecimalInputCard.jsx';
import Decimal32OutputCard from './components/Decimal32OutputCard.jsx';
import EncodingBreakdownCard from './components/EncodingBreakdownCard.jsx';
import RoundingPage from './components/RoundingPage.jsx';
import ArithmeticPage from './components/ArithmeticPage.jsx';
import { encodeDecimal32 } from './engine/decimal32.js';

const INITIAL_INPUT = '-123.45';

export default function App() {
  const [activeTab, setActiveTab] = useState('converter');
  const [input, setInput] = useState(INITIAL_INPUT);
  const [result, setResult] = useState(() => encodeDecimal32(INITIAL_INPUT));
  const [error, setError] = useState('');

  const runConversion = (candidate) => {
    const encoded = encodeDecimal32(candidate);
    if (!encoded.ok) {
      setError(encoded.error);
      setResult(null);
      return;
    }
    setError('');
    setResult(encoded);
  };

  const handleInputChange = (nextValue) => {
    setInput(nextValue);
    if (error) {
      setError('');
    }
  };

  const handleSelectPreset = (preset) => {
    setInput(preset);
    runConversion(preset);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-7 sm:px-6 sm:py-9">
        {activeTab === 'rounding' && <RoundingPage />}
        {activeTab === 'arithmetic' && <ArithmeticPage />}
        {activeTab === 'converter' && (
          <>
            <DecimalInputCard
              value={input}
              onChange={handleInputChange}
              onConvert={() => runConversion(input)}
              onSelectPreset={handleSelectPreset}
              error={error}
            />

            {error ? (
              <section
                role="status"
                aria-live="polite"
                className="rounded-xl border border-rose-200 bg-white p-6 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-200">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Invalid Input Notice
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">{error}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Supported formats: standard decimals (e.g.{' '}
                      <span className="font-mono text-slate-700">-123.45</span>), scientific notation (e.g.{' '}
                      <span className="font-mono text-slate-700">1.25e-4</span>), or special values (
                      <span className="font-mono text-slate-700">Inf</span>,{' '}
                      <span className="font-mono text-slate-700">-Inf</span>,{' '}
                      <span className="font-mono text-slate-700">qNaN</span>,{' '}
                      <span className="font-mono text-slate-700">sNaN</span>).
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <>
                <Decimal32OutputCard result={result} />
                <EncodingBreakdownCard result={result} />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
