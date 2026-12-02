'use client';

import { useRef, useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import type { Content, EshopProductLink, ProductPin } from '@/lib/types';
import { assetUrl } from '@/lib/client';
import { fetchEshopSnapshot } from '@/lib/eshop-product-client';
import { MAX_ESHOP_PRODUCTS } from '@/lib/eshop-product-limits';
import { extractPriceriteProductUrls } from '@/lib/eshop-product-import';
import { MAX_PRODUCT_PINS, validPins } from '@/lib/product-pins';
import { splitProductTitleDimensions } from '@/lib/product-title-dimensions';
import { Modal, Thumb } from '../ui';
import { makeId } from './utils';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Tap a spot on the picture, then say which eShop products stand there (one or more). */
export function PinEditor({
  imageRef,
  value,
  setValue,
  close,
}: {
  imageRef: string;
  value: Content;
  setValue: React.Dispatch<React.SetStateAction<Content>>;
  close: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  // The tag being filled in. It is only stored once it has a product.
  const [editing, setEditing] = useState<{ id: string; x: number; y: number } | null>(null);
  const [links, setLinks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const products = value.eshopProducts ?? [];
  const allPins = validPins(value);
  const pins = allPins.filter((pin) => pin.ref === imageRef);
  const current = pins.find((pin) => pin.id === editing?.id);

  const pointAt = (event: { clientX: number; clientY: number }) => {
    const rect = frame.current!.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    };
  };
  const changePins = (change: (pins: ProductPin[]) => ProductPin[]) =>
    setValue((old) => ({ ...old, productPins: change(validPins(old)) }));
  const edit = (next: typeof editing) => {
    setEditing(next);
    setLinks('');
    setError('');
  };

  const attach = (product: EshopProductLink) => {
    if (!editing) return;
    const { id, x, y } = current ?? editing;
    setValue((old) => {
      const eshopProducts = old.eshopProducts.some((item) => item.url === product.url)
        ? old.eshopProducts
        : [...old.eshopProducts, product];
      const stored = validPins(old);
      return {
        ...old,
        eshopProducts,
        productPins: stored.some((pin) => pin.id === id)
          ? stored.map((pin) => (pin.id === id ? { ...pin, urls: [...new Set([...pin.urls, product.url])] } : pin))
          : [...stored, { id, ref: imageRef, urls: [product.url], x, y }],
      };
    });
  };
  const detach = (url: string) => {
    // Keep the spot, so unticking the only product does not close the tag being edited.
    if (current) setEditing({ id: current.id, x: current.x, y: current.y });
    changePins((all) =>
      all
        .map((pin) => (pin.id === editing?.id ? { ...pin, urls: pin.urls.filter((item) => item !== url) } : pin))
        .filter((pin) => pin.urls.length > 0),
    );
  };

  const addLinks = async () => {
    if (!links.trim() || busy) return;
    setError('');
    const urls = extractPriceriteProductUrls(links);
    if (!urls.length) {
      setError('只接受 Pricerite eShop 產品 HTTPS 連結。');
      return;
    }
    setBusy(true);
    const known = new Map(products.map((product) => [product.url, product]));
    const failed: string[] = [];
    let reason = '';
    for (const url of urls) {
      try {
        const product = known.get(url) ?? (await fetchEshopSnapshot(url));
        if (!known.has(product.url) && known.size >= MAX_ESHOP_PRODUCTS)
          throw new Error(`每份內容最多 ${MAX_ESHOP_PRODUCTS} 個產品連結。`);
        known.set(product.url, product);
        attach(product);
      } catch (cause) {
        failed.push(url);
        reason = cause instanceof Error ? cause.message : '無法讀取產品資料。';
      }
    }
    // Links that could not be read stay in the box to correct or retry.
    setLinks(failed.join('\n'));
    if (failed.length) setError(`${failed.length} 條連結未能加入：${reason}`);
    setBusy(false);
  };

  return (
    <Modal
      title={
        <span className="editor-title">
          <MapPin size={20} aria-hidden="true" />
          在圖片標記產品
        </span>
      }
      close={() => { if (!busy) close(); }}
      wide
      className="pin-editor-modal"
    >
      <div className="pin-editor">
        <div className="pin-editor-stage">
          <div
            className="pin-editor-frame"
            ref={frame}
            onClick={(event) => {
              if (busy || (event.target as Element).closest('button')) return;
              if (allPins.length >= MAX_PRODUCT_PINS) {
                setError(`每份內容最多 ${MAX_PRODUCT_PINS} 個產品標記。`);
                return;
              }
              edit({ id: makeId(), ...pointAt(event) });
            }}
          >
            <img src={assetUrl(imageRef)} alt="要標記產品的圖片" draggable={false} />
            {pins.map((pin, index) => (
              <button
                key={pin.id}
                type="button"
                className={`pin-marker${pin.id === editing?.id ? ' is-editing' : ''}`}
                style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
                aria-label={`標記 ${index + 1}，點擊編輯，拖動移位`}
                disabled={busy}
                onClick={() => edit({ id: pin.id, x: pin.x, y: pin.y })}
                onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  const next = pointAt(event);
                  changePins((all) => all.map((item) => (item.id === pin.id ? { ...item, ...next } : item)));
                }}
              >
                {index + 1}
              </button>
            ))}
            {editing && !current && (
              <span className="pin-marker is-new" style={{ left: `${editing.x * 100}%`, top: `${editing.y * 100}%` }}>
                <Plus size={16} aria-hidden="true" />
              </span>
            )}
          </div>
        </div>
        <aside className="pin-editor-side">
          {editing ? (
            <section aria-label="選擇產品">
              <h3>{current ? `標記 ${pins.indexOf(current) + 1}：${current.urls.length} 件產品` : '這個位置是哪件產品？'}</h3>
              <label>
                eShop 產品連結
                <textarea
                  autoFocus
                  rows={3}
                  value={links}
                  disabled={busy}
                  placeholder={'https://www.pricerite.com.hk/…\n同款有幾隻色，可每行貼一條連結'}
                  onChange={(event) => setLinks(event.target.value)}
                />
              </label>
              <div className="pin-editor-buttons">
                <button type="button" className="secondary" disabled={busy || !links.trim()} onClick={() => void addLinks()}>
                  {busy ? '讀取中…' : '加入產品'}
                </button>
              </div>
              {products.length > 0 && (
                <>
                  <p className="muted">剔選屬於這個標記的產品，可選多於一件</p>
                  <ul className="pin-product-list">
                    {products.map((product) => (
                      <li key={product.url}>
                        <label className="pin-product-choice">
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={Boolean(current?.urls.includes(product.url))}
                            onChange={(event) => (event.target.checked ? attach(product) : detach(product.url))}
                          />
                          <Thumb src={product.image} fallbackLabel={product.brand || '產品'} />
                          <ProductName product={product} />
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          ) : (
            <section aria-label="已標記產品">
              <h3>已有標記（{pins.length}）</h3>
              <p className="muted">點一下圖片上的產品位置來加入標記。點擊標記可修改產品，拖動可移位。</p>
              <ol className="pin-product-list">
                {pins.map((pin, index) => {
                  const product = products.find((item) => item.url === pin.urls[0])!;
                  return (
                    <li key={pin.id} className="pin-product-row">
                      <b>{index + 1}</b>
                      <button type="button" className="pin-product-edit" aria-label={`修改標記 ${index + 1}`} onClick={() => edit({ id: pin.id, x: pin.x, y: pin.y })}>
                        <ProductName product={product} more={pin.urls.length - 1} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`移除標記 ${index + 1}：${product.title}`}
                        onClick={() => changePins((all) => all.filter((item) => item.id !== pin.id))}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="pin-editor-done">
            {editing ? (
              <button type="button" className="primary" disabled={busy} onClick={() => edit(null)}>
                {current ? '完成這個標記' : '取消'}
              </button>
            ) : (
              <>
                <small className="muted">完成後請在編輯視窗儲存或發布。</small>
                <button type="button" className="primary" onClick={close}>完成</button>
              </>
            )}
          </div>
        </aside>
      </div>
    </Modal>
  );
}

function ProductName({ product, more = 0 }: { product: EshopProductLink; more?: number }) {
  return (
    <span className="pin-product-name">
      <strong>{splitProductTitleDimensions(product.title).displayTitle}</strong>
      <small>{[product.brand, product.sku, more > 0 && `另有 ${more} 件`].filter(Boolean).join(' · ')}</small>
    </span>
  );
}

/** Opens the tagging window for one picture; shows how many tags it already carries. */
export function PinButton({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <button type="button" className={`pin-open${count ? ' has-pins' : ''}`} aria-label={`標記產品：${label}`} onClick={onClick}>
      <MapPin size={14} aria-hidden="true" />
      {count ? `已有 ${count} 個標記` : '標記產品'}
    </button>
  );
}
