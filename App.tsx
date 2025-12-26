
import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import ProductInput from './components/ProductInput';
import ScriptDisplay from './components/ScriptDisplay';
import SettingsModal from './components/SettingsModal';
import { GenerateParams, ProductScript, SavedScript, ScriptSegment } from './types';
import { analyzeProductWithVisual, generateContextualImage } from './services/geminiService';

const STORAGE_KEY = 'lookchin_oden_history_v2';

const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [script, setScript] = useState<ProductScript | null>(null);
  const [heroImage, setHeroImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedScript[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { 
        setHistory(JSON.parse(saved)); 
      } catch (e) { 
        console.error("Failed to load history:", e);
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    
    // Auto-open settings if no key found
    const savedKey = localStorage.getItem('gemini_api_key');
    if (!savedKey) {
      setTimeout(() => setIsSettingsOpen(true), 1500);
    }
  }, []);

  const saveHistoryToStorage = (newHistory: SavedScript[]) => {
    try {
      const slimHistory = newHistory.map(item => ({
        ...item,
        params: { ...item.params, productImage: undefined },
        script: {
          ...item.script,
          segments: item.script.segments.map((s: ScriptSegment) => ({ ...s, imageUrl: undefined }))
        }
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slimHistory));
    } catch (e) {
      console.error("History compression error:", e);
      if (newHistory.length > 1) saveHistoryToStorage(newHistory.slice(0, -1));
    }
  };

  const handleGenerate = async (params: GenerateParams) => {
    // Check key before starting
    const currentKey = localStorage.getItem('gemini_api_key');
    if (!currentKey || currentKey.trim() === "") {
      setError('ไม่พบ API Key: กรุณากรอก Key ในหน้าการตั้งค่าก่อนเริ่มผลิตงาน');
      setIsSettingsOpen(true);
      return;
    }

    setIsLoading(true);
    setError(null);
    setHeroImage(params.productImage || null);
    try {
      const { script: scriptResult, heroImageBase64 } = await analyzeProductWithVisual(params);
      setScript(scriptResult);
      if (heroImageBase64) setHeroImage(heroImageBase64);
      
      setTimeout(() => {
        const el = document.getElementById('script-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 500);

      const updatedSegments = [...scriptResult.segments];
      const visualReference = heroImageBase64 || params.productImage;
      
      for (let i = 0; i < updatedSegments.length; i++) {
        try {
          const imageUrl = await generateContextualImage(
            updatedSegments[i].imagePrompt, 
            scriptResult.visualSpecs,
            visualReference
          );
          updatedSegments[i] = { ...updatedSegments[i], imageUrl };
          setScript({ ...scriptResult, segments: [...updatedSegments] });
        } catch (imgErr) {
          console.error(`Visual sync failed for segment ${i}`);
        }
      }

      const newEntry: SavedScript = {
        id: Math.random().toString(36).substring(7),
        timestamp: Date.now(),
        params,
        script: { ...scriptResult, segments: updatedSegments },
      };
      
      const updatedHistory = [newEntry, ...history.slice(0, 9)];
      setHistory(updatedHistory);
      saveHistoryToStorage(updatedHistory);

    } catch (err: any) {
      console.error(err);
      if (err.message === "API_KEY_MISSING") {
        setError('กรุณาตั้งค่า API Key ก่อนเริ่มใช้งาน');
        setIsSettingsOpen(true);
      } else if (err.message?.includes("API key") || err.message?.includes("invalid")) {
        setError('API Key ไม่ถูกต้อง: กรุณาตรวจสอบ Key ของคุณในหน้าการตั้งค่า');
        setIsSettingsOpen(true);
      } else {
        setError('เกิดข้อผิดพลาดในการเชื่อมต่อ: กรุณาลองใหมีกครั้งหรือตรวจสอบอินเทอร์เน็ต');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadFromHistory = (item: SavedScript) => {
    setScript(item.script);
    setHeroImage(item.params.productImage || null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      const el = document.getElementById('script-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 500);
  };

  const clearHistory = () => {
    if (confirm('คุณต้องการล้างคลังสคริปต์ทั้งหมดใช่หรือไม่?')) {
      setHistory([]);
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  return (
    <div className="min-h-screen selection:bg-amber-500 selection:text-black pb-20 overflow-x-hidden">
      <div className="container mx-auto max-w-7xl relative">
        <Header onOpenSettings={() => setIsSettingsOpen(true)} />
        
        <main className="px-6">
          <ProductInput onGenerate={handleGenerate} isLoading={isLoading} />

          {error && (
            <div className="max-w-2xl mx-auto mb-24 p-10 luxury-surface border-red-500/20 rounded-[3rem] text-red-500 text-[10px] uppercase tracking-[0.5em] font-black text-center animate-bounce">
              {error}
            </div>
          )}

          <div id="script-section" className="scroll-mt-32">
            {script && <ScriptDisplay script={script} heroImage={heroImage || undefined} />}
          </div>

          {history.length > 0 && (
            <div className="max-w-5xl mx-auto mt-48 pb-20">
              <div className="flex items-center gap-8 mb-16">
                <h3 className="text-[11px] font-black uppercase tracking-[0.6em] text-zinc-600 whitespace-nowrap">Archives / คลังผลงาน</h3>
                <div className="h-px w-full bg-zinc-900"></div>
                <button 
                  onClick={clearHistory}
                  className="text-[9px] font-black uppercase tracking-widest text-zinc-800 hover:text-red-500 transition-all"
                >
                  ล้างคลัง
                </button>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {history.map((item) => (
                  <div key={item.id} onClick={() => loadFromHistory(item)} className="luxury-surface p-8 rounded-[3rem] cursor-pointer group hover:border-amber-500/30 transition-all duration-700 hover:-translate-y-2">
                    <div className="space-y-6">
                      <div className="aspect-video w-full rounded-[2rem] bg-zinc-950 overflow-hidden border border-white/5 relative">
                        {item.params.productImage ? (
                          <img src={item.params.productImage} className="w-full h-full object-cover grayscale opacity-40 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-1000" alt="History" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-900">
                             <div className="h-1 w-12 bg-current rounded-full"></div>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent"></div>
                        <div className="absolute bottom-4 left-6 text-[8px] font-black uppercase tracking-widest text-zinc-500">{item.params.tone.split(' ')[0]}</div>
                      </div>
                      <div className="px-2 space-y-4">
                        <h4 className="text-sm font-black text-zinc-100 truncate uppercase tracking-widest">{item.script.title}</h4>
                        <div className="flex justify-between items-center text-[8px] uppercase font-black tracking-[0.3em] text-zinc-700">
                          <span>{new Date(item.timestamp).toLocaleDateString('th-TH')}</span>
                          <span className="text-amber-500/30">REF_{item.id.toUpperCase()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      <footer className="mt-40 py-32 border-t border-white/5 text-center px-6 relative overflow-hidden">
        {/* Glow behind footer */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-px bg-gradient-to-r from-transparent via-amber-500/20 to-transparent"></div>
        
        <div className="space-y-10">
           <div className="inline-block">
              <div className="text-xs font-black gold-highlight uppercase tracking-[1em] mb-4">
                ฟาร์มคลิปลูกชิ้นโอเด้ง 1.0
              </div>
              <div className="h-0.5 w-full bg-amber-500/20 rounded-full"></div>
           </div>
           <p className="text-[10px] font-bold text-zinc-700 uppercase tracking-[0.5em] max-w-sm mx-auto leading-loose italic">
             Unleashing the apex of visual storytelling<br/>
             powered by secure owner intelligence.
           </p>
           <div className="pt-20 flex justify-center gap-12 text-zinc-800 text-[9px] font-black tracking-[0.4em] uppercase">
             <span>Terms</span>
             <span>Privacy</span>
             <span>&copy; 2025</span>
           </div>
        </div>
      </footer>

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
};

export default App;
