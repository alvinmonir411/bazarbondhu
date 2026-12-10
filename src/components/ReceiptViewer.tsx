import { useEffect, useState } from 'react';
import { FileText, X, Download } from 'lucide-react';
import { fetchAuthorizedBlobUrl } from '../lib/api';
import type { ShoppingReceipt } from '../shared/types';
import { formatBDT } from '../shared/types';

interface ReceiptViewerModalProps {
  receipt: ShoppingReceipt | null;
  token: string;
  onClose: () => void;
}

export function ReceiptViewerModal({ receipt, token, onClose }: ReceiptViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!receipt) return;
    let active = true;
    let currentUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchAuthorizedBlobUrl(`/api/receipts/${encodeURIComponent(receipt.filename)}`, token)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load receipt.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [receipt, token]);

  if (!receipt) return null;

  const isPdf = receipt.mimeType === 'application/pdf';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Market receipt from ${receipt.marketName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl max-w-2xl w-full overflow-hidden border border-[#064E27]/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#064E27]/10">
          <div>
            <h3 className="text-base font-semibold text-[#064E27]">{receipt.marketName}</h3>
            <p className="text-xs text-[#064E27]/65 mt-0.5 tabular-nums">
              Amount {formatBDT(receipt.receiptAmount)} · Uploaded by {receipt.uploadedBy}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {blobUrl && (
              <a
                href={blobUrl}
                download={receipt.originalName || receipt.filename}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2]"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-[#F4FAF2] text-[#064E27] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 bg-[#F4FAF2] max-h-[75vh] overflow-auto flex items-center justify-center min-h-[280px]">
          {loading && <p className="text-sm text-[#064E27]/70">Loading receipt securely...</p>}
          {error && <p className="text-sm text-red-700">{error}</p>}
          {!loading && !error && blobUrl && (
            isPdf ? (
              <div className="text-center space-y-3 py-6">
                <FileText className="w-12 h-12 text-[#009A3E] mx-auto" />
                <p className="text-sm font-medium text-[#064E27]">{receipt.originalName}</p>
                <a
                  href={blobUrl}
                  download={receipt.originalName}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#009A3E] rounded-lg hover:bg-[#007B32]"
                >
                  <Download className="w-4 h-4" />
                  Download PDF Receipt
                </a>
              </div>
            ) : (
              <img
                src={blobUrl}
                alt={`Receipt from ${receipt.marketName}`}
                className="max-h-[65vh] w-auto rounded-lg border border-[#064E27]/10 object-contain"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
