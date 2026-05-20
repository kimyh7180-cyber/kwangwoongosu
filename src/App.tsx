import KwangwoonGosu from './components/KwangwoonGosu';

export default function App() {
  return (
    <div className="min-h-screen w-full bg-[#030712] text-slate-100 flex flex-col justify-between selection:bg-red-500/35 selection:text-white">
      {/* Decorative top lighting */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-red-600/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-[120px] pointer-events-none"></div>

      {/* Main Game Frame */}
      <main className="flex-1 flex items-center justify-center p-4 md:p-8 z-10 w-full max-w-7xl mx-auto">
        <div className="w-full">
          <KwangwoonGosu />
        </div>
      </main>

      {/* Clean Aesthetic Footer */}
      <footer className="w-full py-6 mt-8 border-t border-slate-900 bg-slate-950/40 text-center text-[11px] font-mono text-slate-500 tracking-wider">
        <p>© 2026 KWANGWOON GOSU. ALL RIGHTS RESCRIED BY ELECTRONICS ADVENTURERS.</p>
      </footer>
    </div>
  );
}

