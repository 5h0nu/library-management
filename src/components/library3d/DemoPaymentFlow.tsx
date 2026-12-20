import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, QrCode, ShieldAlert } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { PaymentMethod } from '../../types/library';

interface DemoPaymentFlowProps {
  title: string;
  subtitle: string;
  amount: number;
  submitting: boolean;
  onConfirmCash: () => Promise<void>;
  onConfirmOnlineDemo: () => Promise<void>;
  onCancel?: () => void;
}

export const DemoPaymentFlow: React.FC<DemoPaymentFlowProps> = ({
  title,
  subtitle,
  amount,
  submitting,
  onConfirmCash,
  onConfirmOnlineDemo,
  onCancel,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('CASH');
  const demoTxnRef = useMemo(
    () => `DEMO-TXN-${Math.floor(100000 + Math.random() * 899999)}`,
    []
  );

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        system: 'LIBRAVERSE_DEMO_ONLY',
        notice: 'NO_REAL_MONEY_TRANSFER',
        txnRef: demoTxnRef,
        amountINR: amount,
      }),
    [amount, demoTxnRef]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-cyan-500/25 bg-slate-900/80 p-3.5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
          SELECT PAYMENT METHOD
        </p>
        <div className="mt-1 flex items-baseline justify-between">
          <div>
            <p className="font-display text-sm font-bold text-white">{title}</p>
            <p className="text-[11px] text-slate-400">{subtitle}</p>
          </div>
          <p className="font-display text-2xl font-bold text-cyan-300">
            ₹{amount}
          </p>
        </div>
      </div>

      {/* Method Selector */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setSelectedMethod('CASH')}
          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
            selectedMethod === 'CASH'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <Banknote className="h-4 w-4" />
          Cash Counter
        </button>
        <button
          type="button"
          onClick={() => setSelectedMethod('ONLINE_DEMO')}
          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
            selectedMethod === 'ONLINE_DEMO'
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <QrCode className="h-4 w-4" />
          Online QR (Demo)
        </button>
      </div>

      {selectedMethod === 'CASH' ? (
        <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Payment Method</span>
            <span className="font-semibold text-white">Cash at Library Desk</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Total Payable</span>
            <span className="font-mono font-bold text-emerald-300">
              ₹{amount}
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void onConfirmCash()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-display text-xs font-bold tracking-wider text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'PROCESSING...' : 'CONFIRM CASH PAYMENT'}
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-4 text-center text-xs">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 font-mono text-[10px] font-bold text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            DEMO PAYMENT ONLY – NO REAL MONEY TRANSFER
          </div>

          <div className="mx-auto inline-flex rounded-2xl bg-white p-3 shadow-lg">
            <QRCodeSVG value={qrPayload} size={132} level="M" />
          </div>

          <div className="space-y-1 text-[11px] text-slate-300">
            <p>
              Amount Payable:{' '}
              <strong className="font-mono text-cyan-300">₹{amount}</strong>
            </p>
            <p>
              Demo Ref: <span className="font-mono text-slate-200">{demoTxnRef}</span>
            </p>
            <p className="text-slate-400">
              Scan simulation QR and click below to record demo online payment in MySQL.
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void onConfirmOnlineDemo()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wider text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'VERIFYING...' : 'SIMULATE PAYMENT SUCCESS'}
          </button>
        </div>
      )}

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full rounded-xl border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5"
        >
          Back
        </button>
      )}
    </div>
  );
};
