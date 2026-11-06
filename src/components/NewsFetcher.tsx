import { useState, useEffect } from 'react';

type Lang = 'en' | 'es';

const NewsFetcher = ({ lang }: { lang: Lang }) => {
  const [news, setNews] = useState<Array<{ title: string; source: string; url: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchNews = async () => {
      setLoading(true);
      try {
        // Ampliamos las palabras clave para capturar el ecosistema completo de ByP Solutions
        const query = encodeURIComponent('(remote work OR outsourcing OR global talent OR AI OR automation OR BPO OR crypto OR web3 OR startups)');
        
        const response = await fetch(
          `https://newsapi.org/v2/everything?q=${query}&language=${lang}&sortBy=publishedAt&pageSize=3&apiKey=32577b6b480548998822c95923d8e952`
        );

        if (!response.ok) {
          throw new Error('API error');
        }

        const data = await response.json();

        if (data.articles && data.articles.length > 0) {
          setNews(
            data.articles.map((a: any) => ({
              title: a.title,
              source: a.source?.name || 'Global Intelligence',
              url: a.url || '#',
            }))
          );
        } else {
          setNews([]);
        }
      } catch (error) {
        console.error('News API Error:', error);
        setNews([]);
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, [lang]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {loading ? (
        // Skeleton loaders mientras carga la API real
        [1, 2, 3].map((i) => (
          <div key={i} className="h-40 bg-slate-100 animate-pulse rounded-2xl border border-slate-200" />
        ))
      ) : news.length > 0 ? (
        news.map((item, idx) => (
          <a
            key={idx}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group block p-6 border border-slate-200 rounded-2xl hover:border-amber-400 transition-all bg-white shadow-sm hover:shadow-md"
          >
            <span className="text-[10px] uppercase tracking-[0.25em] text-amber-700 font-bold">{item.source}</span>
            <h4 className="mt-3 font-serif text-lg leading-snug text-slate-900 group-hover:text-amber-700 transition-colors">
              {item.title}
            </h4>
          </a>
        ))
      ) : (
        <div className="col-span-3 text-center py-10 text-slate-400 text-sm italic">
          {lang === 'en' ? 'No recent news found for this category.' : 'No se encontraron noticias recientes para esta categoría.'}
        </div>
      )}
    </div>
  );
};

export default NewsFetcher;
