import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react';
import { Icon } from './art/icons.js';
import type { VisualAssetProvider } from './art/assets.js';
import type { PackFiles } from './art/packs.js';
import type { LocalSession } from './practice/storage.js';
import type { Practice, Preferences, Setup } from './practice/session.js';
import type { Locale } from './locale.js';

export interface UI extends Locale {
  data: Practice;
  store: LocalSession;
  art: VisualAssetProvider;
  packName: string;
  change: (patch: Partial<Preferences>) => void;
  go: (path: string, replace?:boolean) => void;
  install: (files: PackFiles | null) => Promise<void>;
  start: (setup: Setup) => void;
  setup: Setup;
}
export const Context = createContext<UI | null>(null);
export const useUI = () => useContext(Context)!;

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useUI();
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const el = ref.current!;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close?.();
      }}
    >
      <section className="dialogBody">
        <header>
          <h2>{title}</h2>
          {close && (
            <button aria-label={t.close} onClick={close}>
              <Icon name="close" />
            </button>
          )}
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function ArtCanvas({
  draw,
  animate = false,
  width,
  height,
  label,
}: {
  draw: (ctx: CanvasRenderingContext2D, ms: number) => void;
  animate?: boolean;
  width: number;
  height: number;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    let frame = 0;
    function paint(ms: number) {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      draw(ctx, ms);
      ctx.restore();
      if (animate) frame = requestAnimationFrame(paint);
    }
    paint(0);
    return () => cancelAnimationFrame(frame);
  }, [draw, animate, width, height]);
  return (
    <canvas
      width={width * 2}
      height={height * 2}
      ref={ref}
      aria-hidden={!label}
      aria-label={label}
      style={{ width, maxWidth: '100%', height: 'auto' }}
    />
  );
}
