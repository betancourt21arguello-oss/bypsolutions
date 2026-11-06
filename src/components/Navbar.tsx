import { useState, useEffect } from 'react';
import { Menu, X, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState<'EN' | 'ES'>('EN');

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: 'How It Works', href: '#how' },
    { name: 'Services', href: '#services' },
    { name: 'Why Us', href: '#why' },
    { name: 'Pricing', href: '#pricing' },
  ];

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        isScrolled 
          ? 'bg-white/80 backdrop-blur-xl border-b border-slate-200/60 py-3' 
          : 'bg-transparent py-5'
      )}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-6">
        <a href="#" className="flex items-center gap-2">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP Solutions" className="h-10 w-auto" />
          <div className="flex flex-col leading-none">
            <span className="text-slate-900 font-bold text-sm">ByP Solutions</span>
            <span className="text-emerald-600 text-[10px] font-bold tracking-widest">BPO</span>
          </div>
        </a>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-10">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              {link.name}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
          {/* Language toggle */}
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-xs font-semibold">
            <button 
              onClick={() => setLang('EN')}
              className={cn(
                "px-2.5 py-1 rounded-md transition-all",
                lang === 'EN' ? "bg-white shadow-sm text-slate-900" : "text-slate-500"
              )}
            >
              EN
            </button>
            <button 
              onClick={() => setLang('ES')}
              className={cn(
                "px-2.5 py-1 rounded-md transition-all",
                lang === 'ES' ? "bg-white shadow-sm text-slate-900" : "text-slate-500"
              )}
            >
              ES
            </button>
          </div>

          <a 
            href="#contact" 
            className="group inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-all"
          >
            Get Your Free Audit
            <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
          </a>
        </div>

        {/* Mobile Toggle */}
        <button 
          className="md:hidden text-slate-900 p-2"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Menu"
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-white border-b border-slate-200 p-6 flex flex-col gap-4 shadow-lg">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={() => setIsMobileMenuOpen(false)}
              className="text-slate-700 hover:text-slate-900 text-base font-medium py-1"
            >
              {link.name}
            </a>
          ))}
          <a
            href="#contact"
            onClick={() => setIsMobileMenuOpen(false)}
            className="bg-slate-900 text-white text-center px-5 py-3 rounded-xl font-semibold mt-2"
          >
            Get Your Free Audit
          </a>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
