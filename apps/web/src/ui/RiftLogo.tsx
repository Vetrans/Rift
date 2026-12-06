export function RiftEmblem({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <img
      src="/rift-logo.jpg"
      alt="RIFT Emblem"
      draggable={false}
      className={`${className} shrink-0 rounded-md object-contain mix-blend-screen`}
    />
  );
}

export function RiftWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconCls = size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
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
