import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Copy, Check, Loader2, ShieldCheck, X, QrCode, AlertCircle } from 'lucide-react';

export interface PixUnlockResult {
  unlockToken: string;
  orderId: string;
  protocol: string;
  productId: string;
}

interface PixCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  productId: string;
  productTitle: string;
  productSubtitle: string;
  priceLabel: string;
  resourceId?: string;
  onUnlocked: (result: PixUnlockResult) => void;
}

const PIX_DURATION_SECONDS = 30 * 60;

export default function PixCheckoutModal({
  open,
  onClose,
  productId,
  productTitle,
  productSubtitle,
  priceLabel,
  resourceId = 'contrato',
  onUnlocked,
}: PixCheckoutModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'form' | 'qr' | 'approved'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState('');
  const [qrCodeBase64, setQrCodeBase64] = useState('');
  const [orderToken, setOrderToken] = useState('');
  const [orderId, setOrderId] = useState('');
  const [protocol, setProtocol] = useState('');
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(PIX_DURATION_SECONDS);

  const isPollingInFlightRef = useRef(false);
  const hasApprovedOnceRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else {
      if (dialog.open) dialog.close();
      setStep('form');
      setError(null);
      setQrCode('');
      setQrCodeBase64('');
      setOrderToken('');
      setOrderId('');
      setProtocol('');
      setTimeLeft(PIX_DURATION_SECONDS);
      isPollingInFlightRef.current = false;
      hasApprovedOnceRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open || step !== 'qr' || !orderToken) return;

    const countdown = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    const poll = window.setInterval(async () => {
      if (isPollingInFlightRef.current || hasApprovedOnceRef.current) return;
      isPollingInFlightRef.current = true;
      try {
        const res = await fetch(`/api/pix/status?orderToken=${encodeURIComponent(orderToken)}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.isApproved && data?.unlockToken && !hasApprovedOnceRef.current) {
          hasApprovedOnceRef.current = true;
          const approvedProtocol = data.protocol || `TB-${String(data.orderId || orderId).slice(0, 8).toUpperCase()}`;
          setProtocol(approvedProtocol);
          setStep('approved');
          onUnlocked({
            unlockToken: data.unlockToken,
            orderId: data.orderId || orderId,
            protocol: approvedProtocol,
            productId,
          });
        }
      } catch {
        // Retry silently
      } finally {
        isPollingInFlightRef.current = false;
      }
    }, 4000);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(poll);
    };
  }, [open, step, orderToken, orderId, productId, onUnlocked]);

  const handleGeneratePix = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Informe um e-mail válido para emissão do comprovante.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/pix/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, resourceId, email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.qrCode || !data?.orderToken) {
        setError(data?.error || 'Não foi possível gerar o QR Code PIX no momento.');
        return;
      }

      setQrCode(data.qrCode);
      setQrCodeBase64(data.qrCodeBase64 || '');
      setOrderToken(data.orderToken);
      setOrderId(data.orderId || '');
      setTimeLeft(PIX_DURATION_SECONDS);
      hasApprovedOnceRef.current = false;
      setStep('qr');
    } catch {
      setError('Falha de comunicação ao gerar o PIX. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!qrCode) return;
    try {
      await navigator.clipboard.writeText(qrCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Selecione e copie o código PIX manualmente.');
    }
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const seconds = String(timeLeft % 60).padStart(2, '0');

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="tb-pix-title"
      className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-0 shadow-2xl border border-slate-200 dark:border-slate-700 backdrop:bg-slate-950/65"
    >
      <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3 rounded-t-2xl">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PIX Seguro • Mercado Pago</span>
          </div>
          <h2 id="tb-pix-title" className="text-base font-black leading-tight mt-0.5 truncate">
            {productTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela PIX"
          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4 font-sans text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-700 dark:text-slate-300 leading-snug">{productSubtitle}</div>
          <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 shrink-0">{priceLabel}</div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {step === 'form' && (
          <form onSubmit={handleGeneratePix} className="space-y-3.5">
            <div>
              <label htmlFor="tb-pix-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Seu E-mail (comprovante e protocolo) *
              </label>
              <input
                id="tb-pix-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@exemplo.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm shadow-md transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Gerando QR Code PIX...</span>
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  <span>Gerar QR Code PIX ({priceLabel})</span>
                </>
              )}
            </button>
          </form>
        )}

        {step === 'qr' && (
          <div className="space-y-4 text-center">
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl py-2 px-3">
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Aguardando pagamento PIX • Expira em {minutes}:{seconds}</span>
            </div>

            {qrCodeBase64 && (
              <div className="flex justify-center">
                <img
                  src={qrCodeBase64}
                  alt="QR Code PIX Mercado Pago"
                  width={210}
                  height={210}
                  className="rounded-xl border border-slate-200 p-2 bg-white shadow-xs"
                />
              </div>
            )}

            <div className="text-left">
              <label htmlFor="tb-pix-code" className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Código PIX Copia e Cola:
              </label>
              <div className="flex gap-2">
                <input
                  id="tb-pix-code"
                  type="text"
                  readOnly
                  value={qrCode}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" aria-hidden="true" />
              <span>Liberando Parecer PRO automaticamente após confirmação...</span>
            </div>
          </div>
        )}

        {step === 'approved' && (
          <div className="text-center py-4 space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-black">Parecer PRO Desbloqueado!</h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Protocolo oficial: <strong className="font-mono">{protocol}</strong>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
            >
              Ver Parecer Completo
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
