'use client';
import { useEffect, useState } from 'react';
import {
  UploadCloud,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  Eye,
  Save,
  Check,
  FileText,
  Film,
  PencilLine,
  Trash2,
} from 'lucide-react';
import type { Catalog, Content, ContentType, Status } from '@/lib/types';
import { TYPE_LABEL } from '@/lib/types';
import { descendants, trail } from '@/lib/catalog';
import { save, upload } from '@/lib/client';
import {
  MAX_CONTENT_PAGES,
  acceptForContentType,
  mimesForContentType,
} from '@/lib/upload-policy';
import { matchesUploadMime } from '@/lib/storage/validate-client';
import { Modal, Thumb } from '../ui';
import { Viewer } from '../viewer';
import { SalesKitUpload } from '../sales-kit-upload';
import { fileKind, kitFiles, kitComplete, KIT_REQUIRED, KIT_RESERVED, HOUSING_KIT_REQUIRED } from '@/lib/sales-kit';
import { prefetchContent } from '@/lib/content-prefetch';
import { makeId } from './utils';
import { TagField } from './fields/tag-field';
import { EshopProductField } from './fields/eshop-product-field';
import { ImageField } from './fields/image-field';
import { PinButton, PinEditor } from './pin-editor';
import { validPins } from '@/lib/product-pins';
import './photo-caption.css';
import { productTagsForContent } from '@/lib/product-browse';

export function ContentEditor({
  data,
  folderId,
  content,
  demo,
  close,
  saved,
}: {
  data: Catalog;
  folderId: string;
  content?: Content;
  demo: boolean;
  close: () => void;
  saved: () => void;
}) {
  const housing = trail(data.folders, folderId).some((folder) => folder.id === 'housing');
  const [value, setValue] = useState<Content>(() => {
    const initial: Content = {
      ...(content || {
        id: makeId(),
        folderId,
        name: '',
        type: 'image',
        files: [],
        fileName: '',
        cover: '',
        keywords: '',
        tags: [],
        eshopProducts: [],
        productIds: [],
        storeUrl: '',
        eshopUrl: '',
        status: 'draft',
        order: 0,
        updatedAt: '',
      }),
      tags: content?.tags ?? [],
      productTags: content?.productTags ?? [],
      eshopProducts: content?.eshopProducts ?? [],
      productIds: content?.productIds ?? [],
    };
    return housing && initial.type === 'image'
      ? { ...initial, salesKit: true, files: kitFiles(initial.files) }
      : initial;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<'landscape' | 'portrait' | null>(null);
  const [taggingRef, setTaggingRef] = useState('');
  const [initialSnapshot] = useState(() => JSON.stringify(value));
  const dirty = JSON.stringify(value) !== initialSnapshot;
  const requiredCount = trail(data.folders, value.folderId).some((folder) => folder.id === 'housing')
    ? HOUSING_KIT_REQUIRED
    : KIT_REQUIRED;
  const kitReady = !value.salesKit || kitComplete(value.files, requiredCount);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const requestClose = () => {
    if (busy || uploading) return;
    if (dirty && !window.confirm('有未儲存的變更。要放棄變更並關閉嗎？')) return;
    close();
  };
  const destinations = descendants(data.folders, folderId);
  const update = <K extends keyof Content>(key: K, v: Content[K]) =>
    setValue((old) => ({ ...old, [key]: v }));
  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    setUploading(true);
    try {
      const selected = Array.from(files);
      if (value.type !== 'image' && selected.length > 1)
        throw new Error('此類型只可上載一個檔案。');
      if (value.type === 'image' && value.files.length + selected.length > MAX_CONTENT_PAGES)
        throw new Error(`每份圖片目錄最多 ${MAX_CONTENT_PAGES} 頁。`);
      const allowed = mimesForContentType(value.type);
      if (selected.some((f) => !matchesUploadMime(f, allowed)))
        throw new Error('所選檔案與內容類型不符。');
      const uploaded: string[] = [];
      for (const file of selected) uploaded.push(await upload(file));
      setValue((old) => ({
        ...old,
        files: old.type === 'image' ? [...old.files, ...uploaded] : uploaded,
        fileName: [old.fileName, ...selected.map((f) => f.name)]
          .filter(Boolean)
          .join(', ')
          .slice(0, 1000),
        name: old.name || selected[0].name.replace(/\.[^.]+$/, ''),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  const attemptPreview = (orientation: 'portrait' | 'landscape') => {
    if (!value.files.some(Boolean)) {
      setError('請先上載檔案或填寫 URL。');
      return;
    }
    prefetchContent({ ...value, id: content?.id ?? 'draft-preview' });
    setPreview(orientation);
  };
  const isKit = Boolean(value.salesKit);
  const pins = validPins(value);
  const attachmentCount = isKit ? kitFiles(value.files).slice(KIT_RESERVED).filter(Boolean).length : 0;
  const productCount = (value.eshopProducts?.length ?? 0) + (value.productIds?.length ?? 0);
  const statusLabel = value.status === 'published' ? '已發布' : value.status === 'archived' ? '已下架' : '草稿';
  return (
    <Modal
      title={
        <span className="editor-title">
          <PencilLine size={20} aria-hidden="true" />
          {content ? '編輯內容' : '上載內容'}
          <span className={`editor-status status ${value.status}`}>{statusLabel}</span>
          {value.name && <span className="editor-title-name">{value.name}</span>}
        </span>
      }
      close={requestClose}
      dismissible={false}
      wide
      className="content-editor-modal"
    >
      <form
        className="content-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
          try {
            await save(
              'content',
              { ...value, photoRefs: value.photoRefs?.filter((ref) => value.files.includes(ref)), productPins: validPins(value), status: action || value.status },
              folderId,
              content?.updatedAt,
            );
            saved();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy || uploading} className="editor-fields editor-sections">
          <EditorSection title="基本資料">
            <div className="editor-grid">
              <label>
                <span className="required">所在目錄（上載目的地）</span>
                <select value={value.folderId} onChange={(e) => update('folderId', e.target.value)}>
                  {data.folders
                    .filter((f) => destinations.has(f.id))
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {trail(data.folders, f.id)
                          .map((p) => p.name)
                          .join(' / ')}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                <span className="required">內容名稱（顯示名稱）</span>
                <input
                  required
                  maxLength={200}
                  value={value.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="例如：兩房單位家居配搭"
                />
              </label>
              <label>
                <span className="required">內容類型</span>
                <select
                  value={value.type}
                  onChange={(e) => {
                    if (
                      value.files.some(Boolean) &&
                      !confirm('切換類型會清除本次表格內的檔案選擇，繼續嗎？')
                    )
                      return;
                    setValue((v) => ({
                      ...v,
                      type: e.target.value as ContentType,
                      salesKit: housing && e.target.value === 'image',
                      files: housing && e.target.value === 'image' ? kitFiles([]) : [],
                      fileName: '',
                    }));
                  }}
                >
                  {Object.entries(TYPE_LABEL).map(([id, name]) => (
                    <option key={id} value={id}>
                      {housing && id === 'image' ? 'Sales Kit' : name}
                    </option>
                  ))}
                </select>
              </label>
              {value.type === 'link' && (
                <label>
                  <span className="required">目的地 URL</span>
                  <input
                    type="url"
                    required
                    placeholder="https://…"
                    value={value.files[0] || ''}
                    onChange={(e) => update('files', [e.target.value])}
                  />
                </label>
              )}
            </div>
          </EditorSection>
          {value.type !== 'link' && (
            <EditorSection
              title="展示素材"
              note={
                isKit
                  ? requiredCount === HOUSING_KIT_REQUIRED
                    ? '發布時需有平面圖及效果圖，其餘素材可選'
                    : '發布時需有平面圖，其餘素材可選'
                  : value.type === 'image'
                    ? '圖片、PDF、影片可混合上載及調整次序'
                    : value.type === 'pdf'
                      ? 'PDF 自動逐頁展示'
                      : 'MP4 / WebM 瀏覽器播放'
              }
            >
              {isKit ? (
                <SalesKitUpload
                  value={value}
                  setValue={setValue}
                  demo={demo}
                  onBusy={setUploading}
                  onError={setError}
                  legacy={!!content && !content.salesKit && content.type === 'image'}
                  requiredCount={requiredCount}
                  part="slots"
                  onTag={setTaggingRef}
                />
              ) : (
                <>
                  <label className="upload-zone attachment-drop">
                    <UploadCloud size={20} aria-hidden="true" />
                    <span>
                      <strong>
                        {uploading
                          ? '上載中，請稍候…'
                          : value.files.length && value.type !== 'image'
                            ? '選擇檔案以替換'
                            : '拖曳檔案到此處，或點擊上載'}
                      </strong>
                      <small>
                        {value.type === 'image' ? '圖片 / PDF / MP4 / WebM' : value.type === 'pdf' ? 'PDF' : 'MP4 / WebM'} · 每個上限 50 MB
                      </small>
                    </span>
                    <input
                      type="file"
                      aria-label="上載素材"
                      multiple={value.type === 'image'}
                      accept={acceptForContentType(value.type)}
                      onChange={(e) => {
                        void addFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="upload-list">
                    {value.files.map((file, i) => {
                      const kind = fileKind(file);
                      const kindLabel =
                        kind === 'image' ? '圖片' : kind === 'pdf' ? 'PDF' : kind === 'video' ? '影片' : '連結';
                      return (
                        <div key={`${file}-${i}`}>
                          <span>
                            {kind === 'image' ? (
                              <Thumb src={file} />
                            ) : kind === 'pdf' ? (
                              <FileText size={28} />
                            ) : kind === 'video' ? (
                              <Film size={28} />
                            ) : null}
                            第 {i + 1} 項 · {kindLabel}
                          </span>
                          <div>
                            {kind === 'image' && (
                              <PinButton
                                label={`第 ${i + 1} 項`}
                                count={pins.filter((pin) => pin.ref === file).length}
                                onClick={() => setTaggingRef(file)}
                              />
                            )}
                            {value.type === 'image' && (
                              <>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  disabled={!i}
                                  aria-label={`第 ${i + 1} 項上移`}
                                  onClick={() => {
                                    const a = [...value.files];
                                    [a[i], a[i - 1]] = [a[i - 1], a[i]];
                                    update('files', a);
                                  }}
                                >
                                  <ArrowUp size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  disabled={i === value.files.length - 1}
                                  aria-label={`第 ${i + 1} 項下移`}
                                  onClick={() => {
                                    const a = [...value.files];
                                    [a[i], a[i + 1]] = [a[i + 1], a[i]];
                                    update('files', a);
                                  }}
                                >
                                  <ArrowDown size={15} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`移除第 ${i + 1} 份檔案選擇`}
                              onClick={() =>
                                update(
                                  'files',
                                  value.files.filter((_, n) => n !== i),
                                )
                              }
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </EditorSection>
          )}
          <EditorSection
            title={isKit ? '其他附件與封面' : '內容封面'}
            collapsible
            summary={`${isKit ? `${attachmentCount} 個附件 · ` : ''}${value.cover ? '已設定封面' : '未設定封面'}`}
          >
            <div className={isKit ? 'editor-attachments' : undefined}>
              {isKit && (
                <SalesKitUpload
                  value={value}
                  setValue={setValue}
                  demo={demo}
                  onBusy={setUploading}
                  onError={setError}
                  legacy={false}
                  requiredCount={requiredCount}
                  part="extras"
                  onTag={setTaggingRef}
                />
              )}
              <ImageField
                label="內容封面"
                value={value.cover}
                onChange={(ref) => update('cover', ref)}
                onBusy={setUploading}
              />
            </div>
          </EditorSection>
          <EditorSection title="產品與連結" collapsible summary={`${productCount} 項產品`}>
            <EshopProductField
              products={value.eshopProducts ?? []}
              onChange={(eshopProducts) => update('eshopProducts', eshopProducts)}
              onError={setError}
            />
            <div className="editor-grid" role="group" aria-label="本份內容的購物連結">
              <label>
                自在購連結（選填）
                <input
                  type="url"
                  maxLength={2000}
                  placeholder="https://…"
                  value={value.storeUrl || ''}
                  onChange={(e) => update('storeUrl', e.target.value)}
                />
              </label>
              <label>
                eShop 連結（選填）
                <input
                  type="url"
                  maxLength={2000}
                  placeholder="https://…"
                  value={value.eshopUrl || ''}
                  onChange={(e) => update('eshopUrl', e.target.value)}
                />
              </label>
            </div>
            <small className="muted">產品資料自動帶入，價格在展示時更新；購物連結只用於本份內容，須以 https:// 開頭。</small>
          </EditorSection>
          <EditorSection title="搜尋與發布設定" collapsible summary={statusLabel}>
            <label>
              關鍵字
              <textarea
                value={value.keywords}
                onChange={(e) => update('keywords', e.target.value)}
                rows={2}
                placeholder="搜尋關鍵字，例如：兩房、收納、小空間"
                maxLength={2000}
              />
            </label>
            <TagField tags={value.tags ?? []} onChange={(tags) => update('tags', tags)} />
            <TagField
              label="產品標籤"
              help="只輸入產品或產品類別，例如「梳化」「衣櫃」；房型、空間、顏色或風格請放在一般標籤。"
              tags={value.productTags ?? []}
              onChange={(tags) => update('productTags', tags)}
            />
            {(value.tags ?? []).filter((tag) => !productTagsForContent(data, value).includes(tag)).length > 0 && (
              <div className="tag-suggest">
                <small className="muted">從一般標籤加入產品標籤：</small>
                <div className="tag-list">
                  {(value.tags ?? []).filter((tag) => !productTagsForContent(data, value).includes(tag)).map((tag) => (
                    <button
                      type="button"
                      className="tag-chip"
                      key={tag}
                      disabled={(value.productTags ?? []).length >= 30}
                      onClick={() => update('productTags', [...(value.productTags ?? []), tag])}
                    >+ {tag}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="editor-grid">
              <label>
                排列次序
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={value.order}
                  onChange={(e) => update('order', Number(e.target.value))}
                />
              </label>
              <label>
                內容狀態
                <select
                  aria-label="狀態"
                  value={value.status}
                  onChange={(e) => update('status', e.target.value as Status)}
                >
                  <option value="draft">草稿</option>
                  <option value="published">已發布</option>
                  <option value="archived">已下架</option>
                </select>
              </label>
            </div>
          </EditorSection>
        </fieldset>
        {error && (
          <p className="error form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions editor-actions">
          <span className="muted">
            {uploading
              ? '素材上載中…'
              : !kitReady && requiredCount === HOUSING_KIT_REQUIRED
                ? '發布前請上載平面圖及效果圖；可先儲存草稿。'
                : '草稿及下架內容不會出現在前端'}
          </span>
          <button type="button" className="subtle" onClick={() => attemptPreview('landscape')}>
            <Eye size={17} />
            預覽
          </button>
          <button type="button" className="text-btn" onClick={() => attemptPreview('portrait')}>
            直向預覽
          </button>
          <button
            className="secondary"
            value={value.status === 'archived' ? 'archived' : 'draft'}
            disabled={busy || uploading}
          >
            <Save size={16} />
            {value.status === 'archived' ? '儲存並下架' : '儲存草稿'}
          </button>
          <button
            className="primary"
            value="published"
            disabled={
              busy ||
              uploading ||
              !value.files.some(Boolean) ||
              !kitReady
            }
          >
            <Check size={17} />
            {busy ? '儲存中…' : '發布內容'}
          </button>
        </div>
      </form>
      {taggingRef && (
        <PinEditor imageRef={taggingRef} value={value} setValue={setValue} close={() => setTaggingRef('')} />
      )}
      {preview && (
        <Viewer
          content={value}
          data={data}
          previewOrientation={preview}
          close={() => setPreview(null)}
        />
      )}
    </Modal>
  );
}

/** One card of the editor (Figma 管理员视图 02–05); later cards can be folded to a summary. */
function EditorSection({
  title,
  note,
  summary,
  collapsible = false,
  children,
}: {
  title: string;
  note?: string;
  summary?: string;
  collapsible?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className={`editor-card${open ? '' : ' is-collapsed'}`}>
      <header className="editor-card-head">
        <h3>{title}</h3>
        {collapsible ? (
          <button
            type="button"
            className="editor-card-toggle"
            aria-expanded={open}
            aria-label={open ? `收起${title}` : `展開${title}`}
            onClick={() => setOpen(!open)}
          >
            {open ? '收起' : summary}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        ) : (
          note && <span className="editor-card-note">{note}</span>
        )}
      </header>
      <div className="editor-card-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
