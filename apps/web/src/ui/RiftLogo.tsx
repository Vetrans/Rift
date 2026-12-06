export function RiftEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M17.5 3L5 18L13.5 33L16 20L10.5 18L17.5 3Z"
        fill="url(#rift-cyan)"
      />
      <path
        d="M19 3L31 18L22.5 33L20 20L25.5 18L19 3Z"
        fill="url(#rift-violet)"
      />
      <defs>
        <linearGradient id="rift-cyan" x1="5" y1="3" x2="17.5" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67e8f9" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
        <linearGradient id="rift-violet" x1="19" y1="3" x2="31" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c084fc" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function RiftWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconCls = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  const textCls =
    size === 'lg'
      ? 'text-4xl tracking-[0.28em]'
      : size === 'sm'
        ? 'text-lg tracking-[0.22em]'
        : 'text-xl tracking-[0.26em]';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <RiftEmblem className={iconCls} />
      <span className={`font-black text-white ${textCls}`}>
        RI<span className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-transparent">FT</span>
      </span>
    </div>
  );
}
