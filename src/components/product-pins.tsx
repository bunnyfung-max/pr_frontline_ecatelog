'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';
import { Plus } from 'lucide-react';
import type { EshopProductLink, ProductPin } from '@/lib/types';
import { containedBox, type Box } from '@/lib/product-pins';
import { splitProductTitleDimensions } from '@/lib/product-title-dimensions';

/** Orange "+" tags over a showroom picture (Figma frame 14); a tap opens that product. */
export function ProductPins({
  imageRef,
  ready,
  layoutKey,
  pins,
  products,
  scale,
  activeId,
  onSelect,
}: {
  imageRef: RefObject<HTMLImageElement | null>;
  ready: boolean;
  /** Changes when the picture may move without resizing, e.g. left to right page. */
  layoutKey: string;
  pins: ProductPin[];
  products: EshopProductLink[];
  scale: number;
  activeId?: string;
  onSelect: (pin: ProductPin) => void;
}) {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const image = imageRef.current;
    if (!image || !ready) return;
    const measure = () => {
      const [x, y] = getComputedStyle(image).objectPosition.split(' ').map((part) => parseFloat(part) / 100);
      // offset* ignores the zoom transform, so tags stay put while the picture is enlarged.
      setBox(
        containedBox(
          { left: image.offsetLeft, top: image.offsetTop, width: image.offsetWidth, height: image.offsetHeight },
          { width: image.naturalWidth, height: image.naturalHeight },
          { x, y },
        ),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(image);
    return () => observer.disconnect();
  }, [imageRef, ready, layoutKey]);

  if (!ready || !box) return null;
  return (
    <div className="product-pins" style={box}>
      {pins.map((pin) => {
        const product = products.find((item) => item.url === pin.urls[0]);
        if (!product) return null;
        return (
          <button
            key={pin.id}
            type="button"
            className={`product-pin${activeId === pin.id ? ' is-active' : ''}`}
            style={{
              left: `${pin.x * 100}%`,
              top: `${pin.y * 100}%`,
              transform: `translate(-50%, -50%) scale(${1 / scale})`,
            }}
            data-pin-id={pin.id}
            aria-label={`查看 ${splitProductTitleDimensions(product.title).displayTitle}${pin.urls.length > 1 ? `，共 ${pin.urls.length} 款` : ''}`}
            onClick={() => onSelect(pin)}
          >
            <span><Plus size={18} strokeWidth={1.5} aria-hidden="true" /></span>
          </button>
        );
      })}
    </div>
  );
}
