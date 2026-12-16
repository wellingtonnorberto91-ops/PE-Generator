import { useState, useRef, useId, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';

export interface HelpTooltipProps {
  title: string;
  description: string;
  tip?: string;
  placement?: 'top' | 'bottom' | 'right' | 'left';
  children?: ReactNode;
  showIcon?: boolean;
  className?: string;
  widthClass?: string;
}

interface FloatingCoords {
  top: number;
  left: number;
  transform: string;
}

/**
 * Caixa suspensa de orientação ao passar o mouse (hover) ou focar via teclado.
 * Usa posicionamento fixo calculado via viewport para nunca cortar dentro de
 * sidebars, tabelas ou cards com overflow.
 */
export function HelpTooltip({
  title,
  description,
  tip,
  placement = 'top',
  children,
  showIcon = false,
  className = '',
  widthClass = 'w-72',
}: HelpTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<FloatingCoords>({
    top: 0,
    left: 0,
    transform: 'translate(-50%, -100%)',
  });
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const computeCoords = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 10;
    const estWidth = 288;
    const estHeight = 130;

    let effPlacement = placement;
    if (placement === 'right' && rect.right + estWidth + gap > vw) effPlacement = 'bottom';
    if (placement === 'left' && rect.left - estWidth - gap < 0) effPlacement = 'bottom';
    if (placement === 'top' && rect.top - estHeight - gap < 0) effPlacement = 'bottom';
    if (placement === 'bottom' && rect.bottom + estHeight + gap > vh) effPlacement = 'top';

    if (effPlacement === 'right') {
      const clampedTop = Math.min(Math.max(rect.top + rect.height / 2, 76), vh - 76);
      setCoords({
        top: clampedTop,
        left: Math.min(rect.right + gap, vw - estWidth - 12),
        transform: 'translateY(-50%)',
      });
      return;
    }

    if (effPlacement === 'left') {
      const clampedTop = Math.min(Math.max(rect.top + rect.height / 2, 76), vh - 76);
      setCoords({
        top: clampedTop,
        left: Math.max(rect.left - gap, estWidth + 12),
        transform: 'translate(-100%, -50%)',
      });
      return;
    }

    const centerX = Math.min(Math.max(rect.left + rect.width / 2, estWidth / 2 + 12), vw - estWidth / 2 - 12);
    if (effPlacement === 'bottom') {
      setCoords({
        top: rect.bottom + gap,
        left: centerX,
        transform: 'translateX(-50%)',
      });
    } else {
      setCoords({
        top: rect.top - gap,
        left: centerX,
        transform: 'translate(-50%, -100%)',
      });
    }
  };

  const handleOpen = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    computeCoords();
    setOpen(true);
  };

  const handleClose = () => {
    timerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 80);
  };

  return (
    <div
      ref={triggerRef}
      className={`relative inline-flex items-center ${className}`.trim()}
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
    >
      {children ? (
        <div
          aria-describedby={open ? tooltipId : undefined}
          className="inline-flex items-center w-full"
        >
          {children}
          {showIcon && (
            <span
              className="ml-1.5 inline-flex items-center justify-center text-secondary hover:text-primary transition-colors cursor-help shrink-0"
              aria-label={`Ajuda sobre ${title}`}
            >
              <HelpCircle size={14} />
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          aria-label={`Orientação: ${title}`}
          aria-describedby={open ? tooltipId : undefined}
          className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface-container hover:bg-primary-fixed text-secondary hover:text-primary transition-colors cursor-help shrink-0"
        >
          <HelpCircle size={13} />
        </button>
      )}

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            transform: coords.transform,
          }}
          className={`pointer-events-none fixed z-[120] ${widthClass} max-w-[85vw] rounded-xl bg-inverse-surface text-inverse-on-surface p-3.5 shadow-2xl border border-outline-variant/25 text-left print:hidden`}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
            <p className="text-xs font-bold tracking-tight text-white leading-snug">{title}</p>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-200 font-normal">{description}</p>
          {tip && (
            <p className="mt-2 pt-1.5 border-t border-white/15 text-[10.5px] leading-snug text-amber-200 font-medium">
              Dica: {tip}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
