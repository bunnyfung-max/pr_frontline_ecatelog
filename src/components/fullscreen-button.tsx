'use client';

import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

/** Hides the browser bars on tablets; browsers only allow this after a tap. */
export function FullscreenButton({ className = '' }: { className?: string }) {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    setSupported(Boolean(document.fullscreenEnabled));
    const sync = () => setActive(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  if (!supported) return null;

  const toggle = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
  };

  const Icon = active ? Minimize : Maximize;
  return (
    <button type="button" className={className} aria-pressed={active} onClick={toggle}>
      <Icon size={18} aria-hidden="true" />
      {active ? '離開全螢幕' : '全螢幕'}
    </button>
  );
}
