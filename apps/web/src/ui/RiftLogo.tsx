export function RiftEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <polygon points="3,3 29,3 29,23 23,29 3,29" fill="#0f131a" stroke="#27303f" strokeWidth="1.5" />
      <polygon points="8,7 19,7 13,25 8,25" fill="#f1f4f8" />
      <polygon points="21,7 25,7 17,25 13,25" fill="#e6b325" />
    </svg>
  );
}

export function RiftWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconCls = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';
  const textCls = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <RiftEmblem className={iconCls} />
      <span className={`rift-display font-extrabold uppercase tracking-[0.2em] text-[var(--rift-text)] leading-none ${textCls}`}>
        RI<span className="text-[var(--rift-accent)]">F</span>T
      </span>
    </div>
  );
}
