import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { verifyAdminPassphrase } from '../utils/adminGate';
import { soundEngine } from '../utils/soundEngine';

interface AdminAuthModalProps {
  open: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({ open, onSuccess, onClose }) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setInput('');
    setError(null);
    setChecking(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAdminPassphrase(input);
      if (ok) {
        soundEngine.playEvolution();
        setInput('');
        onSuccess();
      } else {
        soundEngine.playPlayerHurt();
        setError('인증 코드가 일치하지 않습니다.');
        setInput('');
      }
    } catch {
      soundEngine.playPlayerHurt();
      setError('인증 처리 중 오류가 발생했습니다.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="pixel-panel w-full max-w-xs p-5 bg-[#121626] flex flex-col gap-3.5 text-center"
        style={{
          boxShadow:
            'inset 0 0 0 2px #c084fc, inset 0 0 0 4px #3b0764, inset 0 4px 0 4px rgba(255,255,255,0.08), 0 5px 0 0 #11131a',
        }}
      >
        <div className="flex flex-col items-center gap-1 border-b-[3px] border-[#11131a] pb-2.5">
          <div className="w-9 h-9 bg-[#3b0764] border-[3px] border-[#11131a] flex items-center justify-center text-[#fde047]">
            <Lock size={16} />
          </div>
          <h2 className="text-base text-[#e9d5ff] tracking-wider pixel-text-outline-sm">
            ADMIN ACCESS
          </h2>
          <p className="text-[11px] text-[#94a3b8]">비밀 인증 코드를 입력하세요</p>
        </div>

        <input
          type="password"
          autoFocus
          autoComplete="off"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (error) setError(null);
          }}
          placeholder="••••"
          className="w-full pixel-input px-3 py-2 text-center text-sm tracking-widest text-[#fefce8] bg-[#0b0d17]"
        />

        {error && (
          <div className="text-[11px] text-[#fca5a5] bg-[#450a0a] border-2 border-[#ef4444] px-2 py-1">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="pixel-btn py-2 bg-[#334155] text-[#f1f5f9] text-xs cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={checking || input.trim().length === 0}
            className="pixel-btn py-2 bg-[#7c3aed] text-[#fefce8] text-xs cursor-pointer disabled:opacity-50"
          >
            {checking ? '확인 중...' : '확인'}
          </button>
        </div>
      </form>
    </div>
  );
};
