import React, { useEffect, useMemo, useRef, useState } from "react";

// ============================
// ⚠️ AVISO IMPORTANTE
// Este exemplo é SOMENTE EDUCACIONAL.
// Navegadores não conseguem minerar Bitcoin de forma prática/lucrativa.
// Ele apenas executa hashes SHA-256 em Web Workers para demonstrar
// como seria uma prova de trabalho client-side com consentimento do usuário.
// ============================

// Utilitário: cria um Worker a partir de um código string
function createInlineWorker(workerCode) {
  const blob = new Blob([workerCode], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  return new Worker(url);
}

// Código do Worker (string). Faz SHA-256 de nonces aleatórios e reporta H/s
const workerScript = `
  let running = false;
  let throttleMs = 0; // descanso entre iterações para economizar CPU

  // Usa SubtleCrypto do próprio Worker (em Workers modernos, disponível)
  async function sha256(msg) {
    const enc = new TextEncoder();
    const data = enc.encode(msg);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return new Uint8Array(hashBuffer);
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  self.onmessage = async (e) => {
    const { type, throttle } = e.data || {};
    if (type === 'start') {
      running = true;
      if (typeof throttle === 'number') throttleMs = throttle;
      let hashes = 0;
      let lastTs = performance.now();
      while (running) {
        // Gera um nonce aleatório curto
        const nonce = Math.random().toString(36).slice(2) + Date.now();
        await sha256(nonce);
        hashes++;
        const now = performance.now();
        if (now - lastTs >= 1000) {
          self.postMessage({ type: 'progress', hps: hashes / ((now - lastTs)/1000) });
          hashes = 0;
          lastTs = now;
        }
        if (throttleMs > 0) {
          await sleep(throttleMs);
        }
      }
      self.postMessage({ type: 'stopped' });
    } else if (type === 'stop') {
      running = false;
    } else if (type === 'throttle') {
      if (typeof throttle === 'number') throttleMs = throttle;
    }
  };
`;

export default function BrowserMinerDemo() {
  const [threads, setThreads] = useState(2);
  const [throttle, setThrottle] = useState(10); // ms de descanso por iteração
  const [consent, setConsent] = useState(false);
  const [running, setRunning] = useState(false);
  const [totalHps, setTotalHps] = useState(0);

  const workersRef = useRef([]);
  const hpsRef = useRef([]);

  useEffect(() => {
    // Limpeza ao desmontar
    return () => {
      workersRef.current.forEach(w => w.terminate());
      workersRef.current = [];
    };
  }, []);

  // (Re)cria workers quando número de threads muda (se não estiver rodando)
  useEffect(() => {
    if (running) return; // não alterar em execução
    workersRef.current.forEach(w => w.terminate());
    workersRef.current = Array.from({ length: threads }, () => createInlineWorker(workerScript));
    hpsRef.current = Array(threads).fill(0);
  }, [threads, running]);

  // Agrega H/s para exibir total
  useEffect(() => {
    const id = setInterval(() => {
      setTotalHps(hpsRef.current.reduce((a, b) => a + b, 0));
    }, 500);
    return () => clearInterval(id);
  }, []);

  const start = () => {
    if (!consent) return;
    setRunning(true);
    hpsRef.current = hpsRef.current.map(() => 0);
    workersRef.current.forEach((w, idx) => {
      w.onmessage = (e) => {
        const { type, hps } = e.data;
        if (type === 'progress') {
          hpsRef.current[idx] = hps;
        }
      };
      w.postMessage({ type: 'start', throttle });
    });
  };

  const stop = () => {
    workersRef.current.forEach(w => w.postMessage({ type: 'stop' }));
    setRunning(false);
  };

  const applyThrottle = (val) => {
    setThrottle(val);
    workersRef.current.forEach(w => w.postMessage({ type: 'throttle', throttle: val }));
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
      <div className="max-w-3xl mx-auto">
        <header className="mb-6">
          <h1 className="text-3xl md:text-4xl font-bold">Minerador no Navegador (Demo Educacional)</h1>
          <p className="text-neutral-400 mt-2">Executa hashes SHA-256 em Web Workers para ilustrar prova de trabalho com consentimento. Não minera Bitcoin de verdade.</p>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="p-5 rounded-2xl bg-neutral-900 shadow">
            <h2 className="text-xl font-semibold mb-3">Configurações</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm mb-1">Threads: {threads}</label>
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={threads}
                  onChange={(e) => setThreads(Number(e.target.value))}
                  className="w-full"
                  disabled={running}
                />
              </div>

              <div>
                <label className="block text-sm mb-1">Descanso por iteração (ms): {throttle}</label>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={throttle}
                  onChange={(e) => applyThrottle(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="flex items-center gap-2">
                <input id="consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <label htmlFor="consent" className="text-sm text-neutral-300">
                  Eu concordo em usar recursos do meu dispositivo enquanto esta demo estiver em execução.
                </label>
              </div>

              <div className="flex gap-3">
                {!running ? (
                  <button onClick={start} disabled={!consent} className="px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition">
                    Iniciar
                  </button>
                ) : (
                  <button onClick={stop} className="px-4 py-2 rounded-2xl bg-rose-600 hover:bg-rose-500 transition">
                    Parar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-900 shadow">
            <h2 className="text-xl font-semibold mb-3">Desempenho</h2>
            <div className="text-4xl font-mono">{totalHps.toFixed(0)} H/s</div>
            <p className="text-neutral-400 mt-2">Soma de todos os workers. Varia conforme CPU, abas abertas e throttling do navegador.</p>
            <ul className="mt-4 text-sm space-y-1">
              {hpsRef.current.map((v, i) => (
                <li key={i} className="flex justify-between"><span>Thread #{i + 1}</span><span className="font-mono">{v.toFixed(0)} H/s</span></li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 p-5 rounded-2xl bg-neutral-900">
          <h3 className="text-lg font-semibold mb-2">Boas práticas e monetização ética</h3>
          <ul className="list-disc pl-5 space-y-2 text-neutral-300 text-sm">
            <li><span className="font-semibold">Consentimento explícito</span>: nunca rode hashes sem o usuário aceitar. Explique impacto em bateria/CPU.</li>
            <li><span className="font-semibold">Limites</span>: ofereça controles (threads, pausa automática ao ficar em segundo plano).</li>
            <li><span className="font-semibold">Transparência</span>: mostre H/s, tempo e desligue ao sair da página.</li>
            <li><span className="font-semibold">Alternativas</span>: use Lightning (LNURL-Pay), doações, paywalls, anúncios — minerar no navegador raramente paga os custos.</li>
          </ul>
        </div>

        <footer className="mt-8 text-neutral-500 text-sm">
          © {new Date().getFullYear()} Demo educacional. Sem garantia de ganhos.
        </footer>
      </div>
    </div>
  );
}
