import { forwardRef, useEffect, useImperativeHandle, useRef, type PointerEvent } from "react";

export interface SignaturePadHandle {
  clear: () => void;
  /** PNG de la signature, ou null si rien n'a été tracé. */
  toDataUrl: () => string | null;
}

/** Zone de signature tactile (doigt, stylet ou souris), haute densité. */
export const SignaturePad = forwardRef<SignaturePadHandle, { label: string; onChange?: (hasInk: boolean) => void; disabled?: boolean }>(
  function SignaturePad({ label, onChange, disabled }, ref) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const drawing = useRef(false);
    const inked = useRef(false);

    useEffect(() => {
      const c = canvas.current!;
      c.width = 760;
      c.height = 300;
      const ctx = c.getContext("2d")!;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#123466";
    }, []);

    const point = (e: PointerEvent<HTMLCanvasElement>) => {
      const c = canvas.current!;
      const r = c.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
    };

    useImperativeHandle(ref, () => ({
      clear() {
        const c = canvas.current!;
        c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
        inked.current = false;
        onChange?.(false);
      },
      toDataUrl() {
        return inked.current ? canvas.current!.toDataURL("image/png") : null;
      },
    }));

    return (
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={`sig-canvas h-36 w-full rounded-lg border border-slate-300 bg-white ${disabled ? "pointer-events-none opacity-60" : ""}`}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const p = point(e);
          const ctx = canvas.current!.getContext("2d")!;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.1, p.y + 0.1);
          ctx.stroke();
          if (!inked.current) {
            inked.current = true;
            onChange?.(true);
          }
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const p = point(e);
          const ctx = canvas.current!.getContext("2d")!;
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
    );
  },
);
