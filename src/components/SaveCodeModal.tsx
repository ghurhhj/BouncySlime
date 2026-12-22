import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Copy, Check, Download } from 'lucide-react';
import { SaveData } from '../types/game';
import { SLIMES } from '../data/slimes';
import { STAGES } from '../data/stages';
import {
  GLOBAL_WIPE_VERSION,
  decodeSaveCode,
  encodeSaveCode,
  getCachedRemoteWipeEpoch,
} from '../utils/storage';
import { soundEngine } from '../utils/soundEngine';

interface SaveCodeModalProps {
  open: boolean;
  save: SaveData;
  remoteWipeEpoch?: number;
  onImportSave: (next: SaveData) => void;
  onClose: () => void;
}

export const SaveCodeModal: React.FC<SaveCodeModalProps> = ({
  open,
  save,
  remoteWipeEpoch,
  onImportSave,
  onClose,
}) => {
  const [importInput, setImportInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const exportRef = useRef<HTMLTextAreaElement | null>(null);

  const liveCode = useMemo(() => encodeSaveCode(save), [save]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setFeedback(null);
      setImportInput('');
    }
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(liveCode);
      setCopied(true);
      setFeedback({ type: 'ok', text: '최신 세이브 코드가 클립보드에 복사되었습니다!' });
    } catch {
      if (exportRef.current) {
        exportRef.current.focus();
        exportRef.current.select();
        try {
          document.execCommand('copy');
          setCopied(true);
          setFeedback({ type: 'ok', text: '최신 세이브 코드가 클립보드에 복사되었습니다!' });
        } catch {
          setFeedback({ type: 'err', text: '자동 복사에 실패했습니다. 위 코드를 직접 선택해 복사해 주세요.' });
        }
      }
    }
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleImport = () => {
    soundEngine.playClick();
    const minEpoch =
      typeof remoteWipeEpoch === 'number' ? remoteWipeEpoch : getCachedRemoteWipeEpoch();
    const res = decodeSaveCode(importInput, minEpoch);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }
    onImportSave(res.data);
    soundEngine.playEvolution();
    setImportInput('');
    setFeedback({
      type: 'ok',
      text: `불러오기 완료! (${res.data.gold.toLocaleString()}G · 슬라임 ${res.data.unlockedSlimes.length}/${SLIMES.length} · 스테이지 ${res.data.unlockedStages.length}/${STAGES.length})`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020617]/80 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#111827] border-[4px] border-[#d97706] shadow-[0_8px_0_#090d16] p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#334155] pb-3">
          <div>
            <h2 className="text-base text-[#fde047] pixel-text-outline-sm">
              💾 세이브 코드 백업 / 복원
            </h2>
            <p className="text-[11px] text-[#94a3b8] mt-0.5">
              진행 상황이 변경될 때마다 브라우저 저장소와 아래 코드가 실시간으로 자동 갱신됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            aria-label="세이브 코드 창 닫기"
            className="pixel-btn bg-[#1e293b] text-[#e2e8f0] p-1.5 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Live snapshot summary */}
        <div className="grid grid-cols-4 gap-2 text-center bg-[#0b101b] border-2 border-[#334155] px-3 py-2 text-[11px]">
          <div>
            <div className="text-[#94a3b8]">골드</div>
            <div className="text-[#fde047] tabular-nums">{save.gold.toLocaleString()} G</div>
          </div>
          <div>
            <div className="text-[#94a3b8]">슬라임</div>
            <div className="text-[#4ade80] tabular-nums">
              {save.unlockedSlimes.length}/{SLIMES.length}
            </div>
          </div>
          <div>
            <div className="text-[#94a3b8]">스테이지</div>
            <div className="text-[#38bdf8] tabular-nums">
              {save.unlockedStages.length}/{STAGES.length}
            </div>
          </div>
          <div>
            <div className="text-[#94a3b8]">버전</div>
            <div className="text-[#cbd5e1] tabular-nums">
              v{remoteWipeEpoch ?? save.lastWipeEpoch ?? GLOBAL_WIPE_VERSION}
            </div>
          </div>
        </div>

        {/* Real-time Export */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs text-[#e2e8f0]">현재 실시간 백업 코드</label>
            <button
              type="button"
              onClick={handleCopy}
              className="pixel-btn bg-[#2563eb] hover:bg-[#3b82f6] text-[#eff6ff] px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? '복사 완료!' : '📋 코드 복사'}
            </button>
          </div>
          <textarea
            ref={exportRef}
            readOnly
            value={liveCode}
            rows={4}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full bg-[#090d16] border-[3px] border-[#334155] px-3 py-2 text-[11px] font-mono text-[#7dd3fc] break-all resize-none focus:outline-none focus:border-[#38bdf8]"
          />
        </div>

        {/* Import */}
        <div className="flex flex-col gap-2 border-t-2 border-[#334155] pt-3">
          <label className="text-xs text-[#e2e8f0]">다른 기기에서 백업한 코드 불러오기</label>
          <textarea
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
            placeholder="SLIME1:... 형식의 세이브 코드를 붙여넣으세요."
            rows={3}
            className="w-full bg-[#090d16] border-[3px] border-[#334155] px-3 py-2 text-[11px] font-mono text-[#fef3c7] break-all resize-none focus:outline-none focus:border-[#d97706]"
          />
          <button
            type="button"
            onClick={handleImport}
            disabled={!importInput.trim()}
            className="pixel-btn w-full bg-[#16a34a] hover:bg-[#22c55e] text-[#fefce8] py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download size={14} />
            📥 코드 불러오기
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`px-3 py-2 text-xs border-2 ${
              feedback.type === 'ok'
                ? 'bg-[#052e16] border-[#22c55e] text-[#bbf7d0]'
                : 'bg-[#450a0a] border-[#ef4444] text-[#fecaca]'
            }`}
          >
            {feedback.type === 'ok' ? '✅ ' : '⚠️ '}
            {feedback.text}
          </div>
        )}
      </div>
    </div>
  );
};
