import { useEffect, useState } from 'react';
import { LineChart, Plus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatBDT,
  type CatalogProduct,
  type PriceHistoryEntry,
} from '../shared/types';

interface PriceHistoryResponse {
  product: CatalogProduct;
  history: PriceHistoryEntry[];
  stats: {
    min: number;
    max: number;
    avg: number;
    changePct: number;
    points: number;
  };
}

interface PriceHistoryModalProps {
  product: CatalogProduct | null;
  onClose: () => void;
  onAddProduct?: (product: CatalogProduct) => void;
}

export function PriceHistoryModal({
  product,
  onClose,
  onAddProduct,
}: PriceHistoryModalProps) {
  const [data, setData] = useState<PriceHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) {
      setData(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<PriceHistoryResponse>(`/api/catalog/${encodeURIComponent(product.id)}/price-history`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load price history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [product]);

  if (!product) return null;

  const history = data?.history || [];
  const stats = data?.stats;

  // Build responsive SVG polyline coordinates (viewBox 560 x 210)
  const W = 560;
  const H = 210;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const prices = history.map((h) => h.price);
  const minVal = prices.length > 0 ? Math.min(...prices) : product.estimatedPrice;
  const maxVal = prices.length > 0 ? Math.max(...prices) : product.estimatedPrice;
  const span = Math.max(10, maxVal - minVal);
  const yMin = Math.max(0, Math.floor(minVal - span * 0.15));
  const yMax = Math.ceil(maxVal + span * 0.15);
  const ySpan = Math.max(1, yMax - yMin);

  const coords = history.map((h, i) => {
    const x =
      history.length === 1
        ? padL + plotW / 2
        : padL + (i / (history.length - 1)) * plotW;
    const y = padT + plotH - ((h.price - yMin) / ySpan) * plotH;
    return { x, y, entry: h };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Price history for ${product.nameEn}`}
      className="fixed inset-0 z-50 bg-[#064E27]/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#064E27]/15 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#064E27]/12 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#009A3E] inline-flex items-center gap-1.5">
              <LineChart className="w-3.5 h-3.5" />
              Dhaka Market Price History · <span className="font-bn">বাজারদরের ইতিহাস</span>
            </p>
            <h2 className="text-lg font-bold text-[#064E27] mt-0.5">
              {product.nameEn}{' '}
              <span className="font-bn text-base font-medium text-[#009A3E]">
                ({product.nameBn})
              </span>
            </h2>
            <p className="text-xs text-[#064E27]/65 mt-0.5">
              Unit: {product.unit} · Today’s Estimate:{' '}
              <span className="font-mono font-bold text-[#064E27]">
                {formatBDT(product.estimatedPrice)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close price history"
            className="p-2 text-[#064E27]/70 hover:text-[#064E27] hover:bg-[#F4FAF2] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="h-52 rounded-xl bg-[#F4FAF2] animate-pulse" />
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          ) : (
            <>
              {/* Stats Strip */}
              {stats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10">
                    <p className="text-[11px] text-[#064E27]/65">Lowest Recorded</p>
                    <p className="font-mono text-base font-bold text-[#009A3E] mt-0.5 tabular-nums">
                      {formatBDT(stats.min)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10">
                    <p className="text-[11px] text-[#064E27]/65">Highest Recorded</p>
                    <p className="font-mono text-base font-bold text-[#064E27] mt-0.5 tabular-nums">
                      {formatBDT(stats.max)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10">
                    <p className="text-[11px] text-[#064E27]/65">Period Average</p>
                    <p className="font-mono text-base font-bold text-[#064E27] mt-0.5 tabular-nums">
                      {formatBDT(stats.avg)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10">
                    <p className="text-[11px] text-[#064E27]/65">Trend Change</p>
                    <p
                      className={`font-mono text-base font-bold mt-0.5 tabular-nums inline-flex items-center gap-1 ${
                        stats.changePct > 0
                          ? 'text-[#FF6B00]'
                          : stats.changePct < 0
                            ? 'text-[#009A3E]'
                            : 'text-[#064E27]'
                      }`}
                    >
                      {stats.changePct > 0 ? (
                        <TrendingUp className="w-4 h-4" />
                      ) : stats.changePct < 0 ? (
                        <TrendingDown className="w-4 h-4" />
                      ) : null}
                      {stats.changePct > 0 ? `+${stats.changePct}%` : `${stats.changePct}%`}
                    </p>
                  </div>
                </div>
              )}

              {/* SVG Line Chart */}
              <div className="bg-[#F4FAF2] border border-[#064E27]/10 rounded-xl p-4">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto block"
                  role="img"
                  aria-label={`Price trend chart for ${product.nameEn}`}
                >
                  <defs>
                    <linearGradient id="bbPriceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#009A3E" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#009A3E" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines */}
                  {[0, 0.5, 1].map((ratio) => {
                    const y = padT + plotH * ratio;
                    const labelVal = Math.round(yMax - ySpan * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={W - padR}
                          y2={y}
                          stroke="#064E27"
                          strokeOpacity="0.12"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fontFamily="monospace"
                          fill="#064E27"
                          fillOpacity="0.65"
                        >
                          ৳{labelVal}
                        </text>
                      </g>
                    );
                  })}

                  {areaPath && <path d={areaPath} fill="url(#bbPriceGrad)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#009A3E"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {coords.map((c, idx) => {
                    const dateLabel = new Date(c.entry.recordedAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                    });
                    const showLabel =
                      coords.length <= 8 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0;
                    return (
                      <g key={c.entry.id}>
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={idx === coords.length - 1 ? 5 : 3.5}
                          fill={idx === coords.length - 1 ? '#FF6B00' : '#009A3E'}
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        {showLabel && (
                          <text
                            x={c.x}
                            y={H - 10}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontFamily="monospace"
                            fill="#064E27"
                            fillOpacity="0.65"
                          >
                            {dateLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Tabular Log */}
              <div className="border border-[#064E27]/10 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-[#064E27]/70">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Source</th>
                      <th className="py-2 px-3 text-right">Market Range</th>
                      <th className="py-2 px-3 text-right">Est. Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#064E27]/10 font-mono tabular-nums">
                    {[...history].reverse().map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-3 text-[#064E27]">
                          {new Date(h.recordedAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-2 px-3 font-sans text-[#064E27]/70">
                          {h.source === 'ADMIN_UPDATE' ? 'Admin Price Update' : 'Market Guide'}
                        </td>
                        <td className="py-2 px-3 text-right text-[#064E27]/65">
                          {typeof h.minMarketPrice === 'number' &&
                          typeof h.maxMarketPrice === 'number'
                            ? `${formatBDT(h.minMarketPrice)}–${formatBDT(h.maxMarketPrice)}`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#064E27]">
                          {formatBDT(h.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#064E27]/10">
            <p className="text-[11px] text-[#064E27]/60">
              Updated dynamically whenever our South Banasree team adjusts daily market rates.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {onAddProduct && (
                <button
                  type="button"
                  onClick={() => {
                    onAddProduct(product);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Market List
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
