// Siope's signal arcs: solid while the network is up, dotted when it is shut down.
export function Arcs({ off = false, className = "", label }: { off?: boolean; className?: string; label?: string }) {
  return (
    <svg
      className={`arcs${off ? " off" : ""}${className ? ` ${className}` : ""}`}
      viewBox="0 0 48 28"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d="M18.6 19.5A7 7 0 0 1 29.4 19.5" />
      <path d="M14 15.6A13 13 0 0 1 34 15.6" />
      <path d="M9.4 11.8A19 19 0 0 1 38.6 11.8" />
      <circle cx="24" cy="24" r="2.6" />
    </svg>
  );
}
