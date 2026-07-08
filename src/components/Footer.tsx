import { Send, Globe, Share2, Mail } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="bg-white border-t border-slate-200/70 pt-16 pb-8">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-2 mb-5">
              <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP Solutions" className="h-10 w-auto" />
              <div className="flex flex-col leading-none">
                <span className="text-slate-900 font-bold text-sm">ByP Solutions</span>
                <span className="text-emerald-600 text-[10px] font-bold tracking-widest">BPO</span>
              </div>
            </div>
            <p className="text-slate-600 max-w-sm leading-relaxed mb-5 text-sm">
              Elite, AI-powered operational support for the next generation of Web3 ventures.
            </p>
            <div className="flex gap-2">
              {[
                { icon: <Send size={16} />, href: '#' },
                { icon: <Globe size={16} />, href: '#' },
                { icon: <Share2 size={16} />, href: '#' },
                { icon: <Mail size={16} />, href: 'mailto:contact@bypsolutionsbpo.com' },
              ].map((s, i) => (
                <a 
                  key={i} 
                  href={s.href} 
                  className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-900 hover:text-white transition-colors flex items-center justify-center"
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>
          
          <div>
            <h4 className="text-slate-900 font-bold mb-4 text-sm">Product</h4>
            <ul className="space-y-3 text-slate-600 text-sm">
              <li><a href="#services" className="hover:text-emerald-600 transition-colors">Services</a></li>
              <li><a href="#pricing" className="hover:text-emerald-600 transition-colors">Pricing</a></li>
              <li><a href="#how" className="hover:text-emerald-600 transition-colors">How it works</a></li>
              <li><a href="#faq" className="hover:text-emerald-600 transition-colors">FAQ</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-slate-900 font-bold mb-4 text-sm">Company</h4>
            <ul className="space-y-3 text-slate-600 text-sm">
              <li><a href="#" className="hover:text-emerald-600 transition-colors">About</a></li>
              <li><a href="#" className="hover:text-emerald-600 transition-colors">Contact</a></li>
              <li><a href="#" className="hover:text-emerald-600 transition-colors">Privacy</a></li>
              <li><a href="#" className="hover:text-emerald-600 transition-colors">Terms</a></li>
            </ul>
          </div>
        </div>
        
        <div className="pt-6 border-t border-slate-200/70 flex flex-col md:flex-row justify-between items-center gap-3">
          <p className="text-slate-500 text-xs">
            © {new Date().getFullYear()} ByP Solutions BPO. All rights reserved.
          </p>
          <p className="text-slate-500 text-xs">
            Built for <span className="text-emerald-600 font-semibold">Web3 founders</span>.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
