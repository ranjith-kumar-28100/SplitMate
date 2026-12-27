import { useEffect, useRef, type ReactNode } from "react";
import { initials } from "../helpers";

const PATHS = {
  home: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z",
  receipt: "M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8.5h6M9 12.5h6",
  people: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.8 3.5 5.6",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "M7 10l5 5 5-5",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Avatar({ id, name }: { id: number; name: string }) {
  return (
    <span className="avatar" data-hue={id % 8} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

interface ModalProps {
  title: string;
  onClose: () => void;
  /** Something was typed: ask before throwing it away. */
  dirty?: boolean;
  busy?: boolean;
  /** Fills the screen on phones. Other pop-ups slide up from the bottom. */
  full?: boolean;
  error?: string | null;
  /** Any edit, so an old error can be cleared. */
  onEdit?: () => void;
  footer?: ReactNode;
  onSubmit?: () => void;
  children: ReactNode;
}

/** A native <dialog>, so the browser handles focus, Esc and the page behind it. */
export function Modal({ title, onClose, dirty, busy, full, error, onEdit, footer, onSubmit, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    document.documentElement.classList.add("locked");
    return () => {
      dialog.close();
      document.documentElement.classList.remove("locked");
    };
  }, []);

  function requestClose() {
    if (busy) return;
    if (dirty && !window.confirm("Discard what you've entered?")) return;
    onClose();
  }

  return (
    <dialog
      ref={ref}
      className={`modal ${full ? "full" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        // File pickers also fire "cancel", and it bubbles up to here.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onClose={() => !ref.current?.open && onClose()}
      onMouseDown={(e) => {
        // A click outside closes it, unless that would lose what was typed.
        if (e.target === e.currentTarget && !dirty) requestClose();
      }}
    >
      <form
        noValidate
        onChange={onEdit}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit?.();
        }}
      >
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {(footer || error) && (
          <footer className="modal-foot">
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {footer && <div className="modal-actions">{footer}</div>}
          </footer>
        )}
      </form>
    </dialog>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface ToastMessage {
  id: number;
  text: string;
  error: boolean;
}

/** A popover sits in the browser's top layer, so an open dialog can't cover it. */
export function Toast({ toast }: { toast: ToastMessage }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.setAttribute("popover", "manual");
    el.showPopover?.();
  }, []);
  return (
    <div ref={ref} className={`toast ${toast.error ? "bad" : ""}`} role={toast.error ? "alert" : "status"}>
      {toast.text}
    </div>
  );
}
