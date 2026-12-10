import { useState } from 'react';
import { Download, FileDown, MessageCircle, Printer, X } from 'lucide-react';
import { ASSETS, PUBLIC_PHONE_DISPLAY, buildDirectWhatsAppUrl } from '../lib/assets';
import { COD_EXTRA_FEE, ORDER_STATUS_META, formatBDT, type Order } from '../shared/types';

interface PosThermalReceiptModalProps {
  order: Order;
  onClose: () => void;
}

type PaperSize = '80mm' | '58mm';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCodFee(order: Order): number {
  if (typeof order.pricing.codFee === 'number') return order.pricing.codFee;
  return order.paymentPreference === 'CASH_ON_DELIVERY' ? COD_EXTRA_FEE : 0;
}

function getEstimatedGroceryDisplay(order: Order): number {
  const itemSum = order.items.reduce((s, it) => s + (it.estimatedPrice || 0), 0);
  if (order.pricing.estimatedGroceryCost > 0) return order.pricing.estimatedGroceryCost;
  if (itemSum > 0) return itemSum;
  return order.estimatedBudget;
}

export function buildPosWhatsAppMessage(order: Order): string {
  const codFee = getCodFee(order);
  const estGrocery = getEstimatedGroceryDisplay(order);
  const estTotal =
    order.pricing.estimatedTotal > 0
      ? order.pricing.estimatedTotal
      : estGrocery + order.pricing.serviceFee + order.pricing.deliveryFee + codFee;
  const statusLabel = ORDER_STATUS_META[order.status]?.labelEn || order.status;
  const posNo = order.posReceipt?.posNumber || `POS-${order.orderCode.replace(/^BB-/, '')}`;

  const itemLines = order.items
    .map((it, idx) => {
      const pricePart = it.estimatedPrice > 0 ? ` — ৳${it.estimatedPrice}` : '';
      return `${idx + 1}. ${it.name} (${it.quantity} ${it.unit})${pricePart}`;
    })
    .join('\n');

  const lines = [
    `BazarBondhu (বাজারবন্ধু) — POS Receipt`,
    `Receipt: ${posNo} | Order ID: ${order.orderCode}`,
    `Status: ${statusLabel}`,
    `--------------------------------`,
    `Customer: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Address: ${order.address.fullAddress}`,
    `Delivery: ${order.deliveryDate} (${order.eveningSlot})`,
    `Payment Mode: ${order.paymentPreference === 'CASH_ON_DELIVERY' ? 'Cash on Delivery (+৳50)' : 'Advance Payment'}`,
    `--------------------------------`,
    `Grocery Items:`,
    itemLines,
    `--------------------------------`,
    `Est. Groceries: ৳${estGrocery}`,
    `Service Fee: ৳${order.pricing.serviceFee}`,
    `Delivery Fee: ৳${order.pricing.deliveryFee}`,
    ...(codFee > 0 ? [`Cash on Delivery Charge: ৳${codFee}`] : []),
    `Estimated Total: ৳${estTotal}`,
  ];

  const instructions = [order.preferences, order.additionalNotes].filter(Boolean).join(' | ');
  if (instructions) {
    lines.push(`Instructions: ${instructions}`);
  }
  lines.push(`--------------------------------`);
  lines.push(`South Banasree Service Desk: ${PUBLIC_PHONE_DISPLAY}`);
  return lines.join('\n');
}

export function PosThermalReceiptModal({ order, onClose }: PosThermalReceiptModalProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>(
    order.posReceipt?.defaultPaperSize || '80mm'
  );
  const [exportingImage, setExportingImage] = useState(false);

  const codFee = getCodFee(order);
  const estGrocery = getEstimatedGroceryDisplay(order);
  const estTotal =
    order.pricing.estimatedTotal > 0
      ? order.pricing.estimatedTotal
      : estGrocery + order.pricing.serviceFee + order.pricing.deliveryFee + codFee;
  const posNumber = order.posReceipt?.posNumber || `POS-${order.orderCode.replace(/^BB-/, '')}`;
  const statusLabel = ORDER_STATUS_META[order.status]?.labelEn || order.status;
  const statusBn = ORDER_STATUS_META[order.status]?.labelBn || '';
  const instructions = [order.preferences, order.additionalNotes].filter(Boolean).join(' · ');

  const printThermalReceipt = () => {
    const widthMm = paperSize === '80mm' ? '80mm' : '58mm';
    const fontSize = paperSize === '80mm' ? '11px' : '9.5px';
    const itemRowsHtml = order.items
      .map(
        (it, idx) => `
        <tr>
          <td style="padding:3px 0;vertical-align:top;">
            <div style="font-weight:600;">${idx + 1}. ${escapeHtml(it.name)}</div>
            ${it.preference ? `<div style="font-size:9px;color:#444;">${escapeHtml(it.preference)}</div>` : ''}
          </td>
          <td style="padding:3px 4px;text-align:right;white-space:nowrap;vertical-align:top;">${escapeHtml(String(it.quantity))} ${escapeHtml(it.unit)}</td>
          <td style="padding:3px 0;text-align:right;white-space:nowrap;vertical-align:top;">${it.estimatedPrice > 0 ? `৳${it.estimatedPrice}` : 'Est.'}</td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(posNumber)} — ${escapeHtml(order.orderCode)}</title>
  <style>
    @page { size: ${widthMm} auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 4mm;
      width: ${widthMm};
      font-family: "JetBrains Mono", "Courier New", monospace;
      font-size: ${fontSize};
      line-height: 1.35;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .hr { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; }
    th { border-bottom: 1px dashed #000; padding-bottom: 3px; text-align: left; font-size: 9.5px; }
    .status-box { border: 1px solid #000; padding: 3px 6px; text-align: center; font-weight: 700; margin: 6px 0; }
  </style>
</head>
<body>
  <div class="center">
    <img src="${window.location.origin}${ASSETS.brandLogo}" alt="BazarBondhu" style="width:42px;height:42px;object-fit:contain;margin-bottom:2px;" />
    <div class="bold" style="font-size:14px;">BazarBondhu (বাজারবন্ধু)</div>
    <div>South Banasree, Dhaka</div>
    <div>Phone/WhatsApp: ${escapeHtml(PUBLIC_PHONE_DISPLAY)}</div>
  </div>
  <div class="hr"></div>
  <div class="row"><span>Order ID:</span><span class="bold">${escapeHtml(order.orderCode)}</span></div>
  <div class="row"><span>POS Slip:</span><span>${escapeHtml(posNumber)}</span></div>
  <div class="row"><span>Date:</span><span>${escapeHtml(new Date(order.posReceipt?.generatedAt || order.updatedAt).toLocaleString())}</span></div>
  <div class="status-box">STATUS: ${escapeHtml(statusLabel.toUpperCase())}</div>
  <div class="hr"></div>
  <div><span class="bold">Customer:</span> ${escapeHtml(order.customerName)}</div>
  <div><span class="bold">Phone:</span> ${escapeHtml(order.phone)}</div>
  <div><span class="bold">Address:</span> ${escapeHtml(order.address.fullAddress)} (${escapeHtml(order.address.block)}, ${escapeHtml(order.address.road)}, ${escapeHtml(order.address.floor)})</div>
  <div><span class="bold">Delivery:</span> ${escapeHtml(order.deliveryDate)} · ${escapeHtml(order.eveningSlot)}</div>
  <div><span class="bold">Payment:</span> ${order.paymentPreference === 'CASH_ON_DELIVERY' ? 'Cash on Delivery (+৳50)' : 'Advance Payment'}</div>
  <div class="hr"></div>
  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th style="text-align:right;">Qty</th>
        <th style="text-align:right;">Est.</th>
      </tr>
    </thead>
    <tbody>${itemRowsHtml}</tbody>
  </table>
  <div class="hr"></div>
  <div class="row"><span>Est. Groceries:</span><span>৳${estGrocery}</span></div>
  <div class="row"><span>Service Fee:</span><span>৳${order.pricing.serviceFee}</span></div>
  <div class="row"><span>Delivery Fee:</span><span>৳${order.pricing.deliveryFee}</span></div>
  ${codFee > 0 ? `<div class="row bold"><span>Cash on Delivery Fee:</span><span>৳${codFee}</span></div>` : ''}
  <div class="hr"></div>
  <div class="row bold" style="font-size:13px;"><span>ESTIMATED TOTAL:</span><span>৳${estTotal}</span></div>
  ${
    instructions
      ? `<div class="hr"></div><div><span class="bold">Instructions:</span> ${escapeHtml(instructions)}</div>`
      : ''
  }
  <div class="hr"></div>
  <div class="center" style="font-size:9.5px;">
    <div>আপনার বাজার, আমাদের দায়িত্ব।</div>
    <div>Fresh local market shopping · Original receipts included</div>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 350);
  };

  const downloadReceiptPng = async () => {
    setExportingImage(true);
    try {
      // Exact ESC/POS thermal dot widths (80mm = 576px, 58mm = 384px) scaled cleanly
      const width = paperSize === '80mm' ? 576 : 420;
      const pad = 26;
      const lineH = 22;

      const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
        const words = text.split(/\s+/);
        const lines: string[] = [];
        let cur = '';
        for (const w of words) {
          const test = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(test).width > maxW && cur) {
            lines.push(cur);
            cur = w;
          } else {
            cur = test;
          }
        }
        if (cur) lines.push(cur);
        return lines;
      };

      const canvas = document.createElement('canvas');
      const measureCtx = canvas.getContext('2d');
      if (!measureCtx) return;
      measureCtx.font = '15px "JetBrains Mono", monospace';

      const addrLines = wrapText(
        measureCtx,
        `Address: ${order.address.fullAddress}`,
        width - pad * 2
      );
      const instrLines = instructions
        ? wrapText(measureCtx, `Instructions: ${instructions}`, width - pad * 2)
        : [];
      const itemExtraLines = order.items.reduce((sum, it) => sum + (it.preference ? 1 : 0), 0);

      const estHeight =
        430 +
        (addrLines.length + instrLines.length + order.items.length + itemExtraLines) * lineH +
        (codFee > 0 ? 30 : 0);

      canvas.width = width;
      canvas.height = Math.max(640, estHeight);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let y = 24;
      // Draw logo if loaded
      try {
        const logoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = ASSETS.brandLogo;
        });
        ctx.drawImage(logoImg, (width - 72) / 2, y, 72, 72);
        y += 84;
      } catch {
        y += 10;
      }

      const drawCenter = (text: string, font: string, color = '#064E27') => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText(text, width / 2, y);
        y += lineH;
      };

      const drawDash = () => {
        ctx.strokeStyle = '#064E27';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(pad, y - 6);
        ctx.lineTo(width - pad, y - 6);
        ctx.stroke();
        ctx.setLineDash([]);
        y += 14;
      };

      const drawPair = (left: string, right: string, bold = false, color = '#064E27') => {
        ctx.font = `${bold ? 'bold ' : ''}15px "JetBrains Mono", monospace`;
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.fillText(left, pad, y);
        ctx.textAlign = 'right';
        ctx.fillText(right, width - pad, y);
        y += lineH;
      };

      drawCenter('BazarBondhu · বাজারবন্ধু', 'bold 20px "Inter", sans-serif', '#064E27');
      drawCenter('South Banasree, Dhaka', '13px "Inter", sans-serif', '#064E27');
      drawCenter(`Phone / WhatsApp: ${PUBLIC_PHONE_DISPLAY}`, '13px "JetBrains Mono", monospace', '#009A3E');
      y += 6;
      drawDash();

      drawPair('Order ID:', order.orderCode, true);
      drawPair('POS Receipt:', posNumber);
      drawPair('Paper Size:', `${paperSize} Thermal`);
      drawPair('Status:', statusLabel.toUpperCase(), true, '#009A3E');
      drawDash();

      ctx.textAlign = 'left';
      ctx.font = 'bold 15px "Inter", sans-serif';
      ctx.fillStyle = '#064E27';
      ctx.fillText(`Customer: ${order.customerName}`, pad, y);
      y += lineH;
      ctx.font = '14px "JetBrains Mono", monospace';
      ctx.fillText(`Phone: ${order.phone}`, pad, y);
      y += lineH;
      ctx.fillText(`Delivery: ${order.deliveryDate} (${order.eveningSlot})`, pad, y);
      y += lineH;
      ctx.fillText(
        `Payment: ${order.paymentPreference === 'CASH_ON_DELIVERY' ? 'Cash on Delivery (+৳50)' : 'Advance Payment'}`,
        pad,
        y
      );
      y += lineH;
      ctx.font = '13px "Inter", sans-serif';
      for (const line of addrLines) {
        ctx.fillText(line, pad, y);
        y += lineH - 2;
      }
      y += 4;
      drawDash();

      drawPair('ITEM & QTY', 'EST. PRICE', true);
      for (const [idx, it] of order.items.entries()) {
        const label = `${idx + 1}. ${it.name} (${it.quantity} ${it.unit})`.slice(
          0,
          paperSize === '80mm' ? 38 : 26
        );
        const priceStr = it.estimatedPrice > 0 ? formatBDT(it.estimatedPrice) : 'Est.';
        drawPair(label, priceStr, false);
        if (it.preference) {
          ctx.font = '12px "Inter", sans-serif';
          ctx.fillStyle = '#4B6354';
          ctx.textAlign = 'left';
          ctx.fillText(`   Note: ${it.preference.slice(0, 44)}`, pad, y - 4);
          y += 18;
        }
      }
      drawDash();

      drawPair('Est. Groceries:', formatBDT(estGrocery));
      drawPair('Service Fee:', formatBDT(order.pricing.serviceFee));
      drawPair('Delivery Fee:', formatBDT(order.pricing.deliveryFee));
      if (codFee > 0) {
        drawPair('Cash on Delivery Fee:', formatBDT(codFee), true, '#FF6B00');
      }
      drawDash();
      drawPair('ESTIMATED TOTAL:', formatBDT(estTotal), true, '#009A3E');

      if (instrLines.length > 0) {
        y += 6;
        drawDash();
        ctx.textAlign = 'left';
        ctx.font = '13px "Inter", sans-serif';
        ctx.fillStyle = '#064E27';
        for (const line of instrLines) {
          ctx.fillText(line, pad, y);
          y += lineH - 2;
        }
      }

      y += 12;
      drawDash();
      drawCenter('আপনার বাজার, আমাদের দায়িত্ব।', 'bold 14px "Hind Siliguri", sans-serif', '#009A3E');
      drawCenter('BazarBondhu Personal Shopping Assistant', '12px "Inter", sans-serif', '#4B6354');

      const link = document.createElement('a');
      link.download = `${posNumber}-${paperSize}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setExportingImage(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="POS Thermal Receipt Preview"
    >
      <div className="bg-white rounded-xl border border-[#064E27]/20 w-full max-w-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#064E27]/10 flex flex-wrap items-center justify-between gap-3 bg-[#F4FAF2]">
          <div>
            <h2 className="text-base font-bold text-[#064E27]">
              POS Thermal Receipt · {posNumber}
            </h2>
            <p className="text-xs text-[#064E27]/70">
              Order {order.orderCode} · Ready for 80mm/58mm thermal printing, PDF, PNG & WhatsApp
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* 80mm / 58mm Paper Size Toggle */}
            <div className="inline-flex items-center p-1 bg-white border border-[#064E27]/15 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPaperSize('80mm')}
                className={`px-2.5 py-1 rounded font-mono font-semibold cursor-pointer ${
                  paperSize === '80mm'
                    ? 'bg-[#009A3E] text-white'
                    : 'text-[#064E27]/70 hover:text-[#064E27]'
                }`}
              >
                80mm (Default)
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('58mm')}
                className={`px-2.5 py-1 rounded font-mono font-semibold cursor-pointer ${
                  paperSize === '58mm'
                    ? 'bg-[#009A3E] text-white'
                    : 'text-[#064E27]/70 hover:text-[#064E27]'
                }`}
              >
                58mm
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close POS receipt"
              className="w-9 h-9 rounded-lg border border-[#064E27]/15 bg-white hover:bg-[#064E27]/5 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4 text-[#064E27]" />
            </button>
          </div>
        </div>

        {/* Thermal Slip Preview Area */}
        <div className="p-6 bg-[#EBF3E8] max-h-[62vh] overflow-y-auto flex justify-center">
          <div
            className={`bg-white text-[#064E27] font-mono border border-[#064E27]/15 shadow-sm p-5 transition-all ${
              paperSize === '80mm' ? 'w-full max-w-[340px] text-xs' : 'w-full max-w-[250px] text-[11px]'
            }`}
          >
            <div className="text-center pb-3 border-b border-dashed border-[#064E27]/40">
              <img
                src={ASSETS.brandLogo}
                alt="BazarBondhu"
                className="w-12 h-12 object-contain mx-auto mb-1.5"
              />
              <p className="font-sans text-sm font-bold text-[#064E27]">
                BazarBondhu <span className="font-bn">· বাজারবন্ধু</span>
              </p>
              <p className="text-[11px] text-[#064E27]/75">South Banasree, Dhaka</p>
              <p className="text-[11px] text-[#009A3E] font-semibold">{PUBLIC_PHONE_DISPLAY}</p>
            </div>

            <div className="py-2.5 border-b border-dashed border-[#064E27]/40 space-y-1">
              <div className="flex justify-between gap-2">
                <span>Order ID:</span>
                <span className="font-bold">{order.orderCode}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>POS Slip:</span>
                <span>{posNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Paper:</span>
                <span>{paperSize} Thermal</span>
              </div>
              <div className="mt-1.5 py-1 px-2 border border-[#009A3E] bg-[#009A3E]/8 text-center font-bold text-[#009A3E]">
                {statusLabel.toUpperCase()} {statusBn ? `· ${statusBn}` : ''}
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-[#064E27]/40 space-y-1 font-sans">
              <p>
                <span className="font-semibold">Customer:</span> {order.customerName}
              </p>
              <p className="font-mono">
                <span className="font-sans font-semibold">Phone:</span> {order.phone}
              </p>
              <p>
                <span className="font-semibold">Address:</span> {order.address.fullAddress} (
                {order.address.block}, {order.address.road}, {order.address.floor})
              </p>
              <p>
                <span className="font-semibold">Delivery:</span> {order.deliveryDate} ·{' '}
                {order.eveningSlot}
              </p>
              <p>
                <span className="font-semibold">Payment:</span>{' '}
                {order.paymentPreference === 'CASH_ON_DELIVERY'
                  ? 'Cash on Delivery (+৳50)'
                  : 'Advance Payment'}
              </p>
            </div>

            <div className="py-2.5 border-b border-dashed border-[#064E27]/40">
              <div className="flex justify-between font-bold pb-1 border-b border-dashed border-[#064E27]/25 mb-1.5">
                <span>Item & Qty</span>
                <span>Est. Price</span>
              </div>
              <div className="space-y-1.5">
                {order.items.map((it, idx) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-sans font-medium text-[#064E27] leading-snug">
                        {idx + 1}. {it.name}{' '}
                        <span className="font-mono text-[#064E27]/75">
                          ({it.quantity} {it.unit})
                        </span>
                      </p>
                      {it.preference && (
                        <p className="font-sans text-[10px] text-[#064E27]/65">{it.preference}</p>
                      )}
                    </div>
                    <span className="tabular-nums whitespace-nowrap shrink-0">
                      {it.estimatedPrice > 0 ? formatBDT(it.estimatedPrice) : 'Est.'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-[#064E27]/40 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Est. Groceries</span>
                <span>{formatBDT(estGrocery)}</span>
              </div>
              <div className="flex justify-between">
                <span>Service Fee</span>
                <span>{formatBDT(order.pricing.serviceFee)}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span>{formatBDT(order.pricing.deliveryFee)}</span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between font-semibold text-[#FF6B00]">
                  <span>Cash on Delivery Fee</span>
                  <span>{formatBDT(codFee)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-dashed border-[#064E27]/35 text-[#009A3E]">
                <span>ESTIMATED TOTAL</span>
                <span>{formatBDT(estTotal)}</span>
              </div>
            </div>

            {instructions && (
              <div className="py-2 border-b border-dashed border-[#064E27]/40 font-sans text-[11px]">
                <span className="font-semibold">Customer Instructions:</span> {instructions}
              </div>
            )}

            <div className="pt-2.5 text-center font-sans text-[11px] text-[#064E27]/70">
              <p className="font-bn font-semibold text-[#009A3E]">আপনার বাজার, আমাদের দায়িত্ব।</p>
              <p className="mt-0.5">Bought fresh to order · Original market receipts</p>
            </div>
          </div>
        </div>

        {/* Action Bar: Thermal Print, PDF, PNG Image, WhatsApp Share */}
        <div className="px-5 py-4 border-t border-[#064E27]/10 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={printThermalReceipt}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[40px] cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print {paperSize} Thermal
            </button>
            <button
              type="button"
              onClick={printThermalReceipt}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#064E27] bg-[#F4FAF2] hover:bg-[#064E27]/10 border border-[#064E27]/15 rounded-lg min-h-[40px] cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[#009A3E]" />
              Save Thermal PDF
            </button>
            <button
              type="button"
              onClick={downloadReceiptPng}
              disabled={exportingImage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#064E27] bg-white hover:bg-[#F4FAF2] border border-[#064E27]/15 rounded-lg min-h-[40px] cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#009A3E]" />
              {exportingImage ? 'Generating PNG...' : 'Download PNG Image'}
            </button>
          </div>

          <a
            href={buildDirectWhatsAppUrl(order.whatsapp || order.phone, buildPosWhatsAppMessage(order))}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg min-h-[40px] whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Share on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
