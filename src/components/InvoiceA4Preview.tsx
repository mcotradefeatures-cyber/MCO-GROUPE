import React, { useEffect, useRef, useState } from 'react';
import { CompanySettings, InvoiceRecord } from '../types/invoice';
import { calculateTotals, formatDateFR, formatMoney } from '../utils/invoice';
import { CompanyLogo } from './CompanyLogo';

interface InvoiceA4PreviewProps {
  invoice: InvoiceRecord;
  company: CompanySettings;
  printAreaRef: React.RefObject<HTMLDivElement | null>;
}

const SHEET_PX_WIDTH = (297 * 96) / 25.4; // ~1122.5px
const SHEET_PX_HEIGHT = (210 * 96) / 25.4; // ~793.7px

function A5HalfCopy({
  invoice,
  company,
}: {
  invoice: InvoiceRecord;
  company: CompanySettings;
}) {
  const totals = calculateTotals(invoice);
  const currency = invoice.currency || 'Ar';
  const isCompact = invoice.items.length >= 7;
  const cellPad = isCompact ? 'py-1' : 'py-1.5';

  const contactParts = [company.phone, company.email].filter(Boolean);
  const taxParts: string[] = [];
  if (company.nif) taxParts.push(`NIF: ${company.nif}`);
  if (company.stat) taxParts.push(`STAT: ${company.stat}`);
  if (company.rcs) taxParts.push(`RCS: ${company.rcs}`);

  const hasBank = Boolean((company.bankDetails || '').trim());

  return (
    <div className="a5-copy-half p-[9mm] text-zinc-900">
      <div>
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b-2 border-zinc-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-[19mm] h-[19mm] flex-shrink-0 flex items-center justify-center">
              <CompanyLogo
                name={company.name}
                tagline={company.tagline}
                customLogoDataUrl={company.customLogoDataUrl}
              />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-[13px] font-bold tracking-tight text-zinc-950 uppercase leading-[1.3] pb-0.5 break-words">
                {company.name || 'MCO GROUPE'}
              </h2>
              {company.tagline && (
                <p className="text-[7.5px] uppercase tracking-wider text-zinc-500 font-medium leading-[1.35]">
                  {company.tagline}
                </p>
              )}
              <div className="pt-1 text-[8px] text-zinc-600 leading-[1.4]">
                {company.address && <p>{company.address}</p>}
                {contactParts.length > 0 && <p>{contactParts.join(' • ')}</p>}
                {company.website && (
                  <p className="text-zinc-500">{company.website}</p>
                )}
                {taxParts.length > 0 && (
                  <p className="text-zinc-500">{taxParts.join(' • ')}</p>
                )}
              </div>
            </div>
          </div>

          <div className="text-right flex-shrink-0">
            <span className="inline-block text-[16px] font-light tracking-[0.16em] uppercase text-zinc-950 leading-none">
              FACTURE
            </span>
            <p className="font-mono-num text-[10px] font-semibold text-zinc-900 mt-1">
              {invoice.number || 'FAC-000'}
            </p>
            <div className="mt-2 space-y-0.5 text-[8px] text-zinc-600">
              <p>
                Émise le :{' '}
                <span className="font-medium text-zinc-900">
                  {formatDateFR(invoice.date)}
                </span>
              </p>
              {invoice.dueDate && (
                <p>
                  Échéance :{' '}
                  <span className="font-medium text-zinc-900">
                    {formatDateFR(invoice.dueDate)}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3.5 mb-3.5">
          <div className="bg-zinc-50/90 border border-zinc-200/90 rounded-lg px-3.5 py-2.5 w-full">
            <p className="text-[7.5px] uppercase tracking-widest text-zinc-400 font-semibold mb-0.5">
              Facturé à
            </p>
            <p className="text-[10.5px] font-bold text-zinc-900">
              {(invoice.clientName || '').trim() || 'Client Passager'}
            </p>
            {(invoice.clientAddress ||
              invoice.clientPhone ||
              invoice.clientEmail) && (
              <div className="text-[8.5px] text-zinc-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                {invoice.clientAddress && <span>{invoice.clientAddress}</span>}
                {invoice.clientPhone && <span>{invoice.clientPhone}</span>}
                {invoice.clientEmail && <span>{invoice.clientEmail}</span>}
              </div>
            )}
          </div>
        </div>

        <div className="mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-zinc-900 text-[8px] uppercase tracking-wider text-zinc-500">
                <th className="py-1.5 font-semibold w-[50%]">Désignation</th>
                <th className="py-1.5 font-semibold text-center w-[12%]">
                  Qté
                </th>
                <th className="py-1.5 font-semibold text-right w-[19%]">
                  P.U.
                </th>
                <th className="py-1.5 font-semibold text-right w-[19%]">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/80 text-[9px]">
              {invoice.items.map((item, idx) => {
                const lineTotal =
                  (Number(item.qty) || 0) * (Number(item.price) || 0);
                return (
                  <tr key={idx}>
                    <td
                      className={`${cellPad} pr-2 text-zinc-900 font-medium break-words`}
                    >
                      {item.description || '—'}
                    </td>
                    <td
                      className={`${cellPad} text-center font-mono-num text-zinc-700`}
                    >
                      {item.qty || 0}
                    </td>
                    <td
                      className={`${cellPad} text-right font-mono-num text-zinc-700`}
                    >
                      {formatMoney(item.price, currency)}
                    </td>
                    <td
                      className={`${cellPad} text-right font-mono-num font-semibold text-zinc-950`}
                    >
                      {formatMoney(lineTotal, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div
        className={`${
          invoice.items.length >= 6 ? 'mt-5' : 'mt-10'
        } pt-3 border-t border-zinc-200`}
      >
        <div className="flex justify-between items-start gap-3">
          <div className="w-[50%] text-[8px] text-zinc-500 leading-relaxed space-y-1.5">
            <div>
              <p className="font-semibold text-zinc-700 uppercase tracking-wider text-[7.5px] mb-0.5">
                Conditions &amp; Notes
              </p>
              <p className="whitespace-pre-line">{invoice.notes}</p>
            </div>
            {hasBank && (
              <div className="pt-1 border-t border-zinc-100">
                <p className="font-semibold text-zinc-700 uppercase tracking-wider text-[7px]">
                  Banque / Mobile Money
                </p>
                <p className="font-mono-num text-[7.5px] text-zinc-600 whitespace-pre-line">
                  {company.bankDetails}
                </p>
              </div>
            )}
          </div>

          <div className="w-[50%] flex flex-col items-end">
            <div className="pb-4 pr-1 min-h-[60px] w-full flex items-center justify-end overflow-visible">
              <div className="relative inline-flex items-center justify-center">
                {invoice.status !== 'Brouillon' && (
                  <div
                    className={`invoice-stamp py-1.5 px-3 ${
                      invoice.status === 'Payée'
                        ? 'invoice-stamp-paid'
                        : 'invoice-stamp-pending'
                    }`}
                  >
                    <span className="text-[8.5px] leading-[1.25] block">
                      {invoice.status === 'Payée'
                        ? 'PAYÉE'
                        : 'EN ATTENTE, paiement en échéant ou partiel'}
                    </span>
                    <span className="text-[6.5px] tracking-[0.12em] font-semibold leading-[1.3] mt-0.5 block">
                      {invoice.status === 'Payée'
                        ? `${company.name || 'MCO GROUPE'} • ${formatDateFR(
                            invoice.date
                          )}`
                        : company.name || 'MCO GROUPE'}
                    </span>
                  </div>
                )}
                <img
                  src="/signature-mco.png"
                  alt="Signature RAKOTONIAINA Marcello"
                  className={
                    invoice.status !== 'Brouillon'
                      ? 'pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[42%] h-[15.5mm] max-w-[50mm] w-auto object-contain z-10 opacity-95 -rotate-2'
                      : 'pointer-events-none select-none h-[14mm] max-w-[50mm] w-auto object-contain opacity-95 -rotate-2'
                  }
                />
              </div>
            </div>

            <div className="w-full space-y-1 text-[8.5px]">
              <div className="flex justify-between text-zinc-600">
                <span>Sous-total</span>
                <span className="font-mono-num font-medium text-zinc-900">
                  {formatMoney(totals.subtotal, currency)}
                </span>
              </div>
              {totals.discountRate > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>Remise ({totals.discountRate}%)</span>
                  <span className="font-mono-num text-zinc-900">
                    - {formatMoney(totals.discountAmount, currency)}
                  </span>
                </div>
              )}
              {totals.taxRate > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>TVA ({totals.taxRate}%)</span>
                  <span className="font-mono-num text-zinc-900">
                    + {formatMoney(totals.taxAmount, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-baseline border-t-2 border-zinc-900 pt-1.5 mt-1">
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-950">
                  Total Net
                </span>
                <span className="font-mono-num text-[11.5px] font-bold text-zinc-950">
                  {formatMoney(totals.total, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 pt-2 pb-0.5 border-t border-zinc-100 flex items-center justify-between gap-2 text-[7px] leading-[1.45] text-zinc-400">
          <span className="max-w-[78%] break-words">
            {company.footerNote || company.name || 'MCO GROUPE'}
          </span>
          <span className="font-mono-num flex-shrink-0">Format A5</span>
        </div>
      </div>
    </div>
  );
}

export function InvoiceA4Preview({
  invoice,
  company,
  printAreaRef,
}: InvoiceA4PreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availableWidth = el.clientWidth;
      if (availableWidth > 0) {
        const nextScale = Math.min(1, availableWidth / SHEET_PX_WIDTH);
        setScale(nextScale);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="print-reset w-full flex justify-center overflow-hidden pb-2"
    >
      <div
        className="print-reset relative"
        style={{
          width: `${Math.round(SHEET_PX_WIDTH * scale)}px`,
          height: `${Math.round(SHEET_PX_HEIGHT * scale)}px`,
        }}
      >
        <div
          ref={printAreaRef}
          id="invoice-print-area"
          data-testid="invoice-a4-sheet"
          className="a4-landscape-sheet shadow-lg border border-zinc-200/80 rounded-sm origin-top-left"
          style={{
            transform: `scale(${scale})`,
          }}
        >
          <A5HalfCopy invoice={invoice} company={company} />
          <A5HalfCopy invoice={invoice} company={company} />
        </div>
      </div>
    </div>
  );
}
