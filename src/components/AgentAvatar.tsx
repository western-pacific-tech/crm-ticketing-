import { useState } from 'react';
import { getInitials } from '../utils/formatters';

interface AgentAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md';
}

const SIZE_CLASSES = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-6 h-6 text-[11px]',
  md: 'w-8 h-8 text-xs',
};

export function AgentAvatar({ name, avatarUrl, size = 'sm' }: AgentAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!avatarUrl || imgFailed) {
    return (
      <span
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-full bg-obsidian-800 border border-gold-500/35 font-medium text-gold-300 select-none`}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover ring-1 ring-gold-500/35`}
    />
  );
}
