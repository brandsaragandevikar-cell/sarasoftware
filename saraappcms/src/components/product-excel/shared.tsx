import { useRef, type ReactNode } from 'react';
import { AlertTriangle, FileType, Loader2, UploadCloud } from 'lucide-react';

export function FilePicker({ file, onChoose, accept, hint, disabled }: { file: File | null; onChoose: (file: File) => void; accept: string; hint: string; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const choose = (next: File | undefined) => next && !disabled && onChoose(next);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Choose a file"
      className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center text-center transition cursor-pointer ${
        file ? 'border-info-500 bg-info-500/5' : 'border-fg/20 hover:border-info-400 hover:bg-fg/5'
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        choose(e.dataTransfer.files?.[0]);
      }}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          input.current?.click();
        }
      }}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = ''; // the same file can be chosen again after it was corrected
        }}
      />
      {file ? <FileType className="w-8 h-8 text-info-400 mb-3" /> : <UploadCloud className="w-8 h-8 text-ink-400 mb-3" />}
      <p className="text-base font-medium text-ink-300">{file ? file.name : 'Click to browse or drag and drop'}</p>
      <p className="text-sm text-ink-500 mt-1">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : hint}</p>
    </div>
  );
}

const TONES = {
  info: 'bg-info-600 hover:bg-info-700',
  success: 'bg-success-600 hover:bg-success-700',
};
export function BigButton({ tone, busy, disabled, onClick, icon, children }: { tone: keyof typeof TONES; busy: boolean; disabled: boolean; onClick: () => void; icon?: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={`w-full ${TONES[tone]} text-on-color font-semibold rounded-xl px-6 py-4 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
    >
      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : icon}
      <span>{children}</span>
    </button>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="bg-danger-500/10 border border-danger-500/20 rounded-xl p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-danger-400 shrink-0 mt-0.5" />
      <div className="text-sm text-danger-400">{message}</div>
    </div>
  );
}

export function Stat({ label, value, danger = false }: { label: string; value: number | string; danger?: boolean }) {
  return (
    <div className="bg-canvas border border-fg/5 rounded-lg p-3">
      <p className="text-xs text-ink-400 uppercase font-semibold">{label}</p>
      <p className={`text-xl font-bold mt-1 ${danger ? 'text-danger-400' : 'text-heading'}`}>{value}</p>
    </div>
  );
}
