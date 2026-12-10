import { useState } from 'react';
import { ShoppingBasket } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#064E27] via-[#009A3E] to-[#064E27] text-white p-6 text-center ${className}`}
      >
        <ShoppingBasket className="w-10 h-10 text-[#FF6B00] mb-2" aria-hidden="true" />
        <p className="text-sm font-semibold">{fallbackTitle || alt}</p>
        <p className="text-xs text-white/75 mt-1 font-bn">বাজারবন্ধু · South Banasree</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
