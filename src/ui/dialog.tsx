"use client";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import "./controls.css";

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The buttons at the lower edge, always in sight. */
  foot?: ReactNode;
  className?: string;
};

/** A window over the page. It opens when it is rendered. */
export function Dialog({ title, onClose, children, foot, className = "" }: Props) {
  const id = useId();
  const window = useRef<HTMLDialogElement>(null);
  /** The pointer went down outside the paper. Text that is selected beyond its edge does not close the window. */
  const outside = useRef(false);
  useEffect(() => {
    const dialog = window.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself
    <dialog
      ref={window}
      className={`dialog ${className}`}
      aria-labelledby={id}
      onClose={onClose}
      onPointerDown={(event) => {
        outside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (outside.current && event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="dialog-paper">
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => window.current?.close()}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  );
}
