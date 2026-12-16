import { CharacterId } from '../game/types';

interface CharacterAvatarProps {
  character: CharacterId;
  size?: number;
}

export function CharacterAvatar({ character, size = 64 }: CharacterAvatarProps) {
  if (character === 'jen') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill="#1E293B" />
        <circle cx="32" cy="34" r="21.5" fill="#FFFFFF" />
        <circle cx="32" cy="34" r="19" fill="#FF7EB6" />
        <path d="M13 31C13 20.5 21.5 15 32 15C42.5 15 51 20.5 51 31H13Z" fill="#EC4899" />
        <rect x="15" y="25" width="34" height="6" rx="3" fill="#FFFFFF" />
        <circle cx="25.5" cy="34" r="4.5" fill="#FFFFFF" />
        <circle cx="38.5" cy="34" r="4.5" fill="#FFFFFF" />
        <circle cx="26.5" cy="34" r="2.3" fill="#1E293B" />
        <circle cx="39.5" cy="34" r="2.3" fill="#1E293B" />
        <path d="M27 42C29.5 45 34.5 45 37 42" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M24 16L32 5L40 16H24Z" fill="#D97706" />
      <circle cx="32" cy="34" r="24" fill="#1E293B" />
      <circle cx="32" cy="34" r="21.5" fill="#FFFFFF" />
      <circle cx="32" cy="34" r="19" fill="#FFE047" />
      <rect x="13.5" y="23.5" width="37" height="7" rx="3.5" fill="#FF534D" />
      <circle cx="25.5" cy="34" r="4.5" fill="#FFFFFF" />
      <circle cx="38.5" cy="34" r="4.5" fill="#FFFFFF" />
      <circle cx="26.5" cy="34" r="2.3" fill="#1E293B" />
      <circle cx="39.5" cy="34" r="2.3" fill="#1E293B" />
      <path d="M27 42C29.5 45 34.5 45 37 42" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
