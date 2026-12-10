import { ArrowRight, Check } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { ASSETS } from '../lib/assets';
import type { ServiceArea, ServicePackage, ServiceType } from '../shared/types';
import { formatBDT } from '../shared/types';

interface ServicesPageProps {
  servicePackages: ServicePackage[];
  serviceAreas: ServiceArea[];
  loading: boolean;
  onStartOrderWithService: (serviceType: ServiceType) => void;
}

const SERVICE_IMAGE_MAP: Record<ServiceType, string> = {
  DAILY_FRESH: ASSETS.freshVegetables,
  FISH_MEAT: ASSETS.fishMeat,
  FAMILY_FULL: ASSETS.heroBazar,
  CUSTOM: ASSETS.eveningDelivery,
};

export function ServicesPage({
  servicePackages,
  serviceAreas,
  loading,
  onStartOrderWithService,
}: ServicesPageProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="max-w-3xl">
        <p className="text-sm font-medium text-[#009A3E]">Services & Transparent Fee Structure</p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-2 [text-wrap:balance]">
          Personal grocery shopping tailored to how your home cooks
        </h1>
        <p className="text-base text-[#064E27]/75 mt-4 leading-relaxed">
          BazarBondhu does not hold product stock or sell marked-up warehouse goods. You pay the
          exact market receipt price for every item we buy, plus a clear fixed service fee and
          evening delivery fee.
        </p>
      </div>

      {/* Pricing formula strip */}
      <div className="mt-8 bg-white border border-[#064E27]/10 rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <p className="text-xs font-medium text-[#009A3E]">01. Actual Market Cost</p>
          <p className="text-base font-semibold text-[#064E27] mt-1">Zero Product Markup</p>
          <p className="text-sm text-[#064E27]/70 mt-1">
            Paid strictly as per local market rates with uploaded shopping receipts.
          </p>
        </div>
        <div className="md:border-l md:border-[#064E27]/10 md:pl-6">
          <p className="text-xs font-medium text-[#009A3E]">02. Fixed Shopping & Delivery Fee</p>
          <p className="text-base font-semibold text-[#064E27] mt-1">Clear Upfront Rates</p>
          <p className="text-sm text-[#064E27]/70 mt-1">
            Shown clearly in your estimate before you approve or send advance payment.
          </p>
        </div>
        <div className="md:border-l md:border-[#064E27]/10 md:pl-6">
          <p className="text-xs font-medium text-[#FF6B00]">03. Unused Advance Guarantee</p>
          <p className="text-base font-semibold text-[#064E27] mt-1">100% Transparent Refund</p>
          <p className="text-sm text-[#064E27]/70 mt-1">
            If actual market prices are lower or an item is unavailable, remaining advance is returned.
          </p>
        </div>
      </div>

      {/* 4 Service Categories */}
      <div className="mt-12 space-y-8">
        {loading ? (
          <div className="space-y-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-64 bg-white border border-[#064E27]/10 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          servicePackages.map((pkg, index) => (
            <article
              key={pkg.id}
              className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
            >
              <div className={`lg:col-span-5 ${index % 2 === 1 ? 'lg:order-2' : ''}`}>
                <div className="h-60 lg:h-full min-h-[260px]">
                  <ResilientImage
                    src={SERVICE_IMAGE_MAP[pkg.code]}
                    alt={`${pkg.nameEn} personal grocery service`}
                    fallbackTitle={pkg.nameEn}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#064E27]/65">
                    <span className="font-mono font-semibold text-[#FF6B00]">
                      0{index + 1}.
                    </span>
                    <span className="font-bn text-[#009A3E] font-medium text-sm">{pkg.nameBn}</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.maxItemsGuidance}</span>
                  </div>

                  <h2 className="text-2xl font-bold text-[#064E27] mt-2">{pkg.nameEn}</h2>
                  <p className="text-sm text-[#064E27]/80 mt-3 leading-relaxed">
                    {pkg.description}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-sm text-[#064E27]/80">
                    <Check className="w-4 h-4 text-[#009A3E] shrink-0" />
                    <span>Ideal for: {pkg.idealFor}</span>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-[#064E27]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-6">
                    <div>
                      <p className="text-xs text-[#064E27]/60">Service Fee</p>
                      <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                        {formatBDT(pkg.serviceFee)}
                      </p>
                    </div>
                    <div className="pl-6 border-l border-[#064E27]/10">
                      <p className="text-xs text-[#064E27]/60">Evening Delivery</p>
                      <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                        {formatBDT(pkg.deliveryFee)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartOrderWithService(pkg.code)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
                  >
                    Start {pkg.nameEn} Order
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {/* South Banasree Coverage Summary */}
      <div className="mt-14 bg-white border border-[#064E27]/10 rounded-xl p-6 sm:p-8">
        <h3 className="text-lg font-bold text-[#064E27]">
          Current Evening Delivery Zones — South Banasree, Dhaka
        </h3>
        <p className="text-sm text-[#064E27]/70 mt-1">
          All listed blocks are eligible for same-day or scheduled evening delivery (5:00 PM – 9:30 PM).
        </p>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#064E27]/85">
          {serviceAreas.map((area, i) => (
            <span key={area.id} className="inline-flex items-center gap-2">
              {i > 0 && <span className="text-[#064E27]/25" aria-hidden="true">·</span>}
              <span>
                {area.block}
                {typeof area.deliveryFeeOverride === 'number'
                  ? ` (${formatBDT(area.deliveryFeeOverride)} delivery)`
                  : ''}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
