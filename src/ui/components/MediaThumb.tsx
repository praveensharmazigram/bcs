// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useState } from 'react';

export function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function ImgBlob({ blob, alt, className, onClick }: { blob?: Blob; alt: string; className?: string; onClick?: () => void }) {
  const url = useObjectUrl(blob);
  return url ? <img src={url} alt={alt} className={className} onClick={onClick} /> : <div className={'ph ' + (className ?? '')} />;
}

export function AudioBlob({ blob }: { blob: Blob }) {
  const url = useObjectUrl(blob);
  // v0.14: return url ? <audio controls src={url} preload="none" /> : null;
  // v0.15: load the length up front so the player shows it, and fill the width
  return url ? <audio className="voice-player" controls src={url} preload="metadata" /> : null;
}
