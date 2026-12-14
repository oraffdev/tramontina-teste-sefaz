'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Clock,
  FlaskConical,
  Link2,
  Loader2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { scanSefazQrCodeAction } from '@/app/actions/scan-receipt.action';
import { useScannerModal } from '@/components/providers/app-providers';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';

export function QrScannerSheet() {
  const { isOpen, closeScanner } = useScannerModal();
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();

  const [manualUrl, setManualUrl] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const processingLockRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleProcessQrUrl = useCallback(
    async (qrUrl: string) => {
      if (processingLockRef.current || !qrUrl.trim()) return;
      processingLockRef.current = true;
      stopCamera();
      setIsSubmitting(true);
      setErrorMsg(null);
      setStatusNote('Consultando SEFAZ (timeout rápido de 3s)...');

      try {
        const result = await scanSefazQrCodeAction(qrUrl.trim());

        if (!result.ok) {
          setErrorMsg(result.error);
          setStatusNote(null);
          return;
        }

        // Hidrata o cache do TanStack Query ANTES de navegar -> Zero Piscar de Dados!
        tsrQueryClient.receipts.getById.setQueryData(
          QUERY_KEYS.receiptDetail(result.receipt.id),
          {
            status: 200,
            body: result.receipt,
            headers: new Headers(),
          },
        );

        await Promise.all([
          tsrQueryClient.invalidateQueries({ queryKey: QUERY_KEYS.receiptsRoot }),
          tsrQueryClient.invalidateQueries({ queryKey: ['analytics'] }),
        ]);

        setManualUrl('');
        setStatusNote(null);
        closeScanner();
        router.push(`/receipts/${result.receipt.id}`);
        router.refresh();
      } catch {
        setErrorMsg('Falha inesperada ao processar QR Code. Tente novamente.');
        setStatusNote(null);
      } finally {
        setIsSubmitting(false);
        processingLockRef.current = false;
      }
    },
    [closeScanner, router, stopCamera, tsrQueryClient],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setErrorMsg(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Câmera não disponível neste navegador/contexto. Cole a URL do QR Code abaixo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
              void handleProcessQrUrl(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraError('Permissão de câmera negada ou indisponível. Use o campo de URL abaixo.');
      setCameraActive(false);
    }
  }, [handleProcessQrUrl]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setErrorMsg(null);
      setStatusNote(null);
    }
    return () => stopCamera();
  }, [isOpen, stopCamera]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center lg:p-4 justify-center bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-[480px] lg:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-white p-4 xs:p-5 lg:p-6 pb-safe lg:pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base xs:text-lg font-bold text-slate-900">
              Escanear NFC-e da SEFAZ
            </h2>
            <p className="text-xs text-slate-500">
              Consulta rápida em até 3s • Fila automática se a SEFAZ demorar
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={closeScanner}
            aria-label="Fechar leitor"
            className="h-10 w-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visor de Camera Mobile */}
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] mb-4 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-48 h-48 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
            </div>
          )}

          {!cameraActive && (
            <div className="text-center px-5 py-6">
              <Camera className="h-10 w-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-xs text-slate-300 mb-3">
                Aponte a câmera do celular para o QR Code impresso no cupom fiscal (DANFE NFC-e)
              </p>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={startCamera}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition"
              >
                <Camera className="h-4 w-4" />
                Ativar câmera traseira
              </button>
              {cameraError && (
                <p className="text-[11px] text-amber-300 mt-2.5">{cameraError}</p>
              )}
            </div>
          )}

          {cameraActive && (
            <button
              type="button"
              onClick={stopCamera}
              className="absolute top-3 right-3 rounded-xl bg-slate-900/80 text-white px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
            >
              <CameraOff className="h-3.5 w-3.5" />
              Pausar
            </button>
          )}
        </div>

        {statusNote && (
          <div className="mb-3 rounded-2xl bg-emerald-50 ring-1 ring-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin shrink-0 text-emerald-600" />
            <span>{statusNote}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 rounded-2xl bg-rose-50 ring-1 ring-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Entrada Manual de URL ou Chave de 44 digitos */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleProcessQrUrl(manualUrl);
          }}
          className="space-y-2.5"
        >
          <label className="block text-xs font-semibold text-slate-700">
            Ou cole a URL do QR Code / Chave de 44 dígitos (RJ, RS e SVRS)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Link2 className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                disabled={isSubmitting}
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://www4.fazenda.rj.gov.br/consultaNFCe/..."
                className="w-full h-11 rounded-xl border border-slate-200 pl-9 pr-3 text-xs xs:text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !manualUrl.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0 flex items-center gap-1.5"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar'}
            </button>
          </div>
        </form>

        {/* Simuladores Rapidos de Teste (Fast Path 3s vs Fila 10s vs Cooldown 5 min) */}
        <div className="mt-4 pt-3.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-2">
            <FlaskConical className="h-3.5 w-3.5 text-emerald-600" />
            Simulador de Cenários SEFAZ (1 toque)
          </div>
          <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleProcessQrUrl(`sefaz-mock://fast-healthy?t=${Date.now()}`)}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 p-2.5 text-left transition"
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <Zap className="h-3.5 w-3.5" /> Rápida (&lt;3s)
              </div>
              <p className="text-[10px] text-emerald-700 mt-0.5 leading-snug">
                Cesta saudável • Salva na hora sem piscar
              </p>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleProcessQrUrl(`sefaz-mock://fast-mixed?t=${Date.now()}`)}
              className="rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 p-2.5 text-left transition"
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-800">
                <Sparkles className="h-3.5 w-3.5" /> Mista (&lt;3s)
              </div>
              <p className="text-[10px] text-indigo-700 mt-0.5 leading-snug">
                Com ultraprocessados + sugestões IA
              </p>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleProcessQrUrl(`sefaz-mock://slow-6s?t=${Date.now()}`)}
              className="rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 p-2.5 text-left transition"
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-sky-800">
                <Clock className="h-3.5 w-3.5" /> Fila (6s)
              </div>
              <p className="text-[10px] text-sky-700 mt-0.5 leading-snug">
                Estoura 3s no front e conclui na fila (10s)
              </p>
            </button>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleProcessQrUrl(`sefaz-mock://timeout-15s?t=${Date.now()}`)}
            className="mt-2 w-full rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 px-3 py-2 text-left transition flex items-center justify-between gap-2"
          >
            <div>
              <span className="text-[11px] font-bold text-amber-900">
                Simular SEFAZ Fora do Ar (&gt;10s Timeout)
              </span>
              <p className="text-[10px] text-amber-800">
                Ativa flag de espera e agenda retry no BullMQ para +5 minutos
              </p>
            </div>
            <Clock className="h-4 w-4 text-amber-700 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
