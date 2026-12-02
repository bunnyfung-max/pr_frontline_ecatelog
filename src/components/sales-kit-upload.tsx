'use client';
import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FileText, Film, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import type { Content } from '@/lib/types';
import { upload } from '@/lib/client';
import { MAX_UPLOAD_BYTES } from '@/lib/upload-policy';
import { matchesUploadMime } from '@/lib/storage/validate-client';
import {
  IMAGE_MIMES,
  KIT_MIMES,
  KIT_PREVIEW_LABELS,
  KIT_RESERVED,
  KIT_SLOTS,
  MAX_KIT_FILES,
  fileKind,
  kitFiles,
  moveKitExtra,
  setKitSlot,
} from '@/lib/sales-kit';
import { validPins } from '@/lib/product-pins';
import { PinButton } from './cms/pin-editor';
import { Thumb } from './ui';

function KitSlotThumb({ index, src }: { index: number; src: string }) {
  const label = KIT_PREVIEW_LABELS[index] ?? `圖 ${index + 1}`;
  if (!src || src.startsWith('/demo/sales-kit-')) {
    return (
      <div className="kit-slot-preview" aria-label={`${label}預覽`}>
        <span>{label}</span>
      </div>
    );
  }
  return <Thumb src={src} alt={`${label}預覽`} fallbackLabel={label} />;
}

export function SalesKitUpload({
  value,
  setValue,
  demo,
  onBusy,
  onError,
  legacy,
  requiredCount,
  part = 'all',
  onTag,
}: {
  value: Content;
  setValue: React.Dispatch<React.SetStateAction<Content>>;
  demo: boolean;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  legacy: boolean;
  requiredCount: number;
  /** The editor shows the fixed slots and the extra attachments in separate sections. */
  part?: 'all' | 'slots' | 'extras';
  /** Open the product-tagging window for a picture. */
  onTag: (ref: string) => void;
}) {
  const locked = useRef(false);
  const [progress, setProgress] = useState('');
  const files = kitFiles(value.files);
  const pins = validPins(value);
  const pinCount = (ref: string) => pins.filter((pin) => pin.ref === ref).length;
  async function select(selected: File[], slot?: number) {
    if (!selected.length || locked.current) return;
    locked.current = true;
    onBusy(true);
    onError('');
    try {
      const allowed = slot === undefined ? KIT_MIMES : IMAGE_MIMES;
      if (selected.some((file) => !matchesUploadMime(file, allowed)))
        throw new Error(
          slot === undefined
            ? '只支援 JPG、PNG、WebP、PDF、MP4 或 WebM。'
            : '此位置只接受 JPG、PNG 或 WebP 圖片。',
        );
      if (selected.some((file) => file.size === 0 || file.size > MAX_UPLOAD_BYTES))
        throw new Error('每個檔案須大於 0 bytes，並且不超過 50 MB。');
      if (slot !== undefined && selected.length !== 1)
        throw new Error('每個圖片位置只接受一張圖片。');
      if (slot === undefined && files.length + selected.length > MAX_KIT_FILES)
        throw new Error('每份 Sales Kit 最多 5 個圖片位置及 35 份額外檔案。');
      for (const [i, file] of selected.entries()) {
        setProgress(`正在上載 ${i + 1} / ${selected.length}：${file.name}`);
        const ref = await upload(file);
        // Retain successful uploads even if a subsequent file fails.
        setValue((old) => ({
          ...old,
          files:
            slot === undefined ? [...kitFiles(old.files), ref] : setKitSlot(old.files, slot, ref),
          fileName: [old.fileName, file.name].filter(Boolean).join(', ').slice(0, 1000),
          name: old.name || file.name.replace(/\.[^.]+$/, ''),
        }));
      }
    } catch (error) {
      onError((error as Error).message);
    } finally {
      locked.current = false;
      onBusy(false);
      setProgress('');
    }
  }
  const extras = files.slice(KIT_RESERVED).filter(Boolean).length;
  const slots = (
    <>
      {legacy && (
        <p className="notice">
          原有圖片暫按舊次序放入下列位置，請核對用途及必填位置。儲存前不會改動原有內容。
        </p>
      )}
      {/* Design: five tiles side by side, required ones starred; empty tiles are dashed. */}
      <ol className="kit-slots kit-tiles">
        {KIT_SLOTS.map((label, i) => (
          <li key={label} className={`kit-slot ${files[i] ? 'has-file' : ''}`}>
            <span className={`kit-tile-label${i < requiredCount ? ' is-required' : ''}`}>
              {label.replace(' Floor Plan', '')}
            </span>
            <label className="kit-tile" title={i < requiredCount ? '發布時必填' : '選填'}>
              {files[i] ? (
                <>
                  <span className="kit-thumb"><KitSlotThumb index={i} src={files[i]} /></span>
                  <span className="kit-tile-action">更換</span>
                </>
              ) : (
                <span className="kit-tile-empty">
                  <Plus size={20} aria-hidden="true" />
                  點擊上載
                </span>
              )}
              <input
                type="file"
                accept={IMAGE_MIMES.join(',')}
                aria-label={`上載第 ${i + 1} 張：${label}`}
                onChange={(event) => {
                  void select(Array.from(event.target.files || []), i);
                  event.target.value = '';
                }}
              />
            </label>
            {files[i] && (
              <button
                type="button"
                className="kit-tile-remove"
                aria-label={`移除第 ${i + 1} 張：${label}`}
                onClick={() =>
                  setValue((old) => ({ ...old, files: setKitSlot(old.files, i, '') }))
                }
              >
                <X size={14} />
              </button>
            )}
            {files[i] && (
              <PinButton label={label} count={pinCount(files[i])} onClick={() => onTag(files[i])} />
            )}
          </li>
        ))}
      </ol>
    </>
  );
  const attachments = (
    <>
      <label
        className="upload-zone kit-extra-upload attachment-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void select(Array.from(event.dataTransfer.files || []));
        }}
      >
        <UploadCloud size={20} aria-hidden="true" />
        <span>
          <strong>拖曳檔案到此處，或點擊上載</strong>
          <small>圖片、PDF、MP4、WebM · 每個上限 50 MB</small>
        </span>
        <input
          type="file"
          aria-label="加入 Sales Kit 額外檔案"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf,.pdf,video/mp4,video/webm,.mp4,.webm,.mov,.m4v"
          onChange={(event) => {
            void select(Array.from(event.target.files || []));
            event.target.value = '';
          }}
        />
      </label>
      <div className="upload-list kit-extras">
        {files.slice(KIT_RESERVED).map((file, i) => {
          const index = i + KIT_RESERVED;
          const kind = fileKind(file);
          return (
            <div key={`${index}-${file}`}>
              <span>
                {kind === 'image' ? (
                  <Thumb src={file} />
                ) : kind === 'pdf' ? (
                  <FileText size={28} />
                ) : (
                  <Film size={28} />
                )}
                額外 {i + 1} · {kind === 'image' ? '圖片' : kind === 'pdf' ? 'PDF' : '影片'}
              </span>
              <div>
                {kind === 'image' && (
                  <PinButton label={`額外 ${i + 1}`} count={pinCount(file)} onClick={() => onTag(file)} />
                )}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`額外檔案 ${i + 1} 上移`}
                  disabled={!i}
                  onClick={() =>
                    setValue((old) => ({ ...old, files: moveKitExtra(old.files, index, -1) }))
                  }
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`額外檔案 ${i + 1} 下移`}
                  disabled={index === files.length - 1}
                  onClick={() =>
                    setValue((old) => ({ ...old, files: moveKitExtra(old.files, index, 1) }))
                  }
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`移除額外檔案 ${i + 1}`}
                  onClick={() =>
                    setValue((old) => ({ ...old, files: old.files.filter((_, n) => n !== index) }))
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="attachment-count">
        {extras} / {MAX_KIT_FILES - KIT_RESERVED} 個附件 · 排在展示素材之後，PDF 逐頁展示，影片獨立展示
      </p>
    </>
  );
  return (
    <section className="kit-upload" aria-label={part === 'extras' ? 'Sales Kit 其他附件' : 'Sales Kit 檔案及展示次序'}>
      {part !== 'extras' && slots}
      {part !== 'slots' && attachments}
      {progress && <p role="status">{progress}</p>}
    </section>
  );
}
