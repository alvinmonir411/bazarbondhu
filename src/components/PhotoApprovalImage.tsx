import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface PhotoApprovalImageProps {
  filename: string;
  token: string;
  alt: string;
  className?: string;
}

export function PhotoApprovalImage({ filename, token, alt, className = '' }: PhotoApprovalImageProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setBlobUrl(null);

    fetch(`/api/photos/${encodeURIComponent(filename)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Photo load failed');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [filename, token]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F4FAF2] text-[#064E27]/50 text-xs gap-1.5 ${className}`}
      >
        <ImageIcon className="w-5 h-5" />
        <span>Market photo unavailable</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className={`animate-pulse bg-[#064E27]/8 ${className}`} aria-label="Loading market photo" />
    );
  }

  return <img src={blobUrl} alt={alt} className={className} />;
}
