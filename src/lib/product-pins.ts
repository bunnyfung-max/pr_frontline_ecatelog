import type { Content, ProductPin } from './types';
import { splitProductTitleDimensions } from './product-title-dimensions';
import { fileKind } from './sales-kit';

export const MAX_PRODUCT_PINS = 100;

/**
 * Tags that still make sense: their picture is part of the content and their product is
 * still linked. Replacing a picture or removing a product quietly retires its tags.
 */
export function validPins(
  content: Pick<Content, 'files' | 'type' | 'eshopProducts' | 'productPins'>,
): ProductPin[] {
  if (content.type === 'link') return [];
  const urls = new Set((content.eshopProducts ?? []).map((product) => product.url));
  return (content.productPins ?? [])
    .filter((pin) => pin.ref && content.files.includes(pin.ref) && fileKind(pin.ref) === 'image')
    .map((pin) => ({ ...pin, urls: [...new Set(pin.urls)].filter((url) => urls.has(url)) }))
    .filter((pin) => pin.urls.length > 0);
}

/**
 * Short names to tell the products of one tag apart: the colour when only that differs
 * ("… - 奶油白"), the size when the names are the same, otherwise the whole name.
 */
export function pinOptionLabels(titles: string[]): string[] {
  const parts = titles.map(splitProductTitleDimensions);
  const names = parts.map((part) => part.displayTitle);
  if (new Set(names).size === 1) return parts.map((part, i) => part.dimensions ?? titles[i]);
  const split = names.map((name) => name.match(/^(.+)\s[-–—]\s*(.+)$/));
  const sameItem = split.every(Boolean) && new Set(split.map((match) => match![1].trim())).size === 1;
  return sameItem ? split.map((match) => match![2]) : names;
}

export type Box = { left: number; top: number; width: number; height: number };

/** Where an `object-fit: contain` picture is really drawn inside its element. */
export function containedBox(
  box: Box,
  natural: { width: number; height: number },
  position: { x: number; y: number } = { x: 0.5, y: 0.5 },
): Box | null {
  if (!box.width || !box.height || !natural.width || !natural.height) return null;
  const fit = Math.min(box.width / natural.width, box.height / natural.height);
  const width = natural.width * fit;
  const height = natural.height * fit;
  return {
    left: box.left + (box.width - width) * position.x,
    top: box.top + (box.height - height) * position.y,
    width,
    height,
  };
}
