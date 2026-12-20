import React from 'react';

export interface AvatarCircleProps {
  src?: string | null;
  alt?: string;
  sizeClass?: string;
  className?: string;
  imgClassName?: string;
  frameSrc?: string | null;
  frameScale?: string;
  fallbackText?: string;
  borderClass?: string;
  online?: boolean;
  onlineDotClass?: string;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Reusable circular avatar component guaranteeing a true 1:1 aspect ratio,
 * clean circular masking, crisp object-cover center alignment, and optional
 * centered circular frame overlay across all surfaces.
 */
export const AvatarCircle: React.FC<AvatarCircleProps> = ({
  src,
  alt = 'User avatar',
  sizeClass = 'w-11 h-11',
  className = '',
  imgClassName = '',
  frameSrc,
  frameScale = 'scale-[1.28]',
  fallbackText,
  borderClass = '',
  online,
  onlineDotClass = 'w-2.5 h-2.5 right-0 bottom-0',
  onClick,
}) => {
  const initial = (fallbackText || alt || 'U').trim().charAt(0).toUpperCase() || 'U';
  const hasSrc = Boolean(src && src.trim().length > 0);

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center rounded-full select-none ${sizeClass} ${className}`}
    >
      <div
        className={`h-full w-full aspect-square overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center ${borderClass}`}
      >
        {hasSrc ? (
          <img
            src={src!}
            alt={alt}
            loading="lazy"
            draggable={false}
            className={`h-full w-full rounded-full object-cover object-center block ${imgClassName}`}
          />
        ) : (
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {initial}
          </span>
        )}
      </div>
      {frameSrc && (
        <img
          src={frameSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${frameScale}`}
        />
      )}
      {online && (
        <span
          className={`pointer-events-none absolute rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#12101F] ${onlineDotClass}`}
        />
      )}
    </div>
  );
};

export default AvatarCircle;
