import { useState } from 'react';
import { HelpCircle, ChevronDown, Search } from 'lucide-react';
import { faqItems } from '../data/troubleshooting';

export default function FAQ() {
  const [search, setSearch] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filtered = faqItems.filter(item =>
    search === '' ||
    item.question.toLowerCase().includes(search.toLowerCase()) ||
    item.answer.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-sky-600 mb-2">
          <HelpCircle className="w-4 h-4" />
          <span>Preguntas Frecuentes</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Preguntas y Respuestas Frecuentes
        </h1>
        <p className="text-gray-500">
          Todo lo que necesitas saber sobre pagos, límites, derechos y operación.
        </p>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Buscar pregunta..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      {/* FAQ Items */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="text-center py-12">
            <div className="text-4xl mb-3">🤔</div>
            <p className="text-gray-500">No se encontraron preguntas para "{search}"</p>
          </div>
        )}
        {filtered.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <div
              key={i}
              className="bg-white rounded-2xl border border-blue-100/50 overflow-hidden hover:shadow-sm transition-all"
            >
              <button
                onClick={() => setOpenIndex(isOpen ? null : i)}
                className="w-full flex items-start gap-3 p-5 text-left hover:bg-blue-50/30 transition-colors"
              >
                <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <HelpCircle className="w-4 h-4 text-blue-500" />
                </div>
                <span className="flex-1 font-semibold text-gray-900 text-sm lg:text-base">{item.question}</span>
                <ChevronDown className={`w-5 h-5 text-gray-400 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="px-5 pb-5 animate-fade-in">
                  <div className="ml-11 bg-blue-50 rounded-xl p-4">
                    <p className="text-sm text-gray-700 leading-relaxed">{item.answer}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Not Found Banner */}
      <div className="mt-8 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl p-6 text-center">
        <div className="text-3xl mb-3">💬</div>
        <h3 className="font-bold text-gray-900 mb-2">¿No encontraste tu respuesta?</h3>
        <p className="text-sm text-gray-600 max-w-md mx-auto">
          Contacta a tu organización o escríbenos a <strong>contact@useminute.app</strong>.
          También puedes revisar los términos en <strong>useminute.app/terms</strong>.
        </p>
      </div>
    </div>
  );
}
