import { ArrowRight, Check, ClipboardList, Receipt, ShieldCheck, Truck } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { ASSETS, buildWhatsAppUrl } from '../lib/assets';
import type { AppRoute } from '../components/Navbar';
import type { ServiceArea, ServicePackage, ServiceType } from '../shared/types';
import { formatBDT } from '../shared/types';

interface HomePageProps {
  servicePackages: ServicePackage[];
  serviceAreas: ServiceArea[];
  loadingConfig: boolean;
  onNavigate: (route: AppRoute) => void;
  onStartOrderWithService: (serviceType: ServiceType) => void;
}

const PROCESS_STEPS = [
  {
    num: '01',
    title: 'Submit Your Bazar List',
    bn: 'আপনার বাজারের তালিকা পাঠান',
    desc: 'Write your exact vegetables, fish, meat, fruits, and essentials with quantities, cutting preferences, and your budget cap.',
  },
  {
    num: '02',
    title: 'Review & Approve Estimate',
    bn: 'সম্ভাব্য বিল যাচাই ও অনুমোদন',
    desc: 'Our team reviews current morning market rates and sends an itemized estimate with fixed service and delivery fees for your approval.',
  },
  {
    num: '03',
    title: 'Confirm Advance Payment',
    bn: 'অগ্রিম পেমেন্ট নিশ্চিত করুন',
    desc: 'Once you approve the estimate, send the advance via bKash, Nagad, or bank transfer. Shopping begins only after payment verification.',
  },
  {
    num: '04',
    title: 'Personal Morning Market Visit',
    bn: 'সরাসরি বাজার থেকে তাজা পণ্য নির্বাচন',
    desc: 'A dedicated BazarBondhu shopper visits local markets to hand-pick fresh items strictly according to your instructions—no warehouse stock.',
  },
  {
    num: '05',
    title: 'Market Receipts & Final Invoice',
    bn: 'রসিদসহ স্বচ্ছ চূড়ান্ত হিসাব',
    desc: 'Actual purchased weights, prices, and market receipts are uploaded to your order tracker. Any unused advance is transparently refunded.',
  },
  {
    num: '06',
    title: 'Evening Doorstep Delivery',
    bn: 'সন্ধ্যায় বাসায় পৌঁছে দেওয়া',
    desc: 'Your hygienically packed groceries arrive at your South Banasree apartment during your chosen evening slot (5:00 PM – 9:30 PM).',
  },
];

export function HomePage({
  servicePackages,
  serviceAreas,
  loadingConfig,
  onNavigate,
  onStartOrderWithService,
}: HomePageProps) {
  return (
    <div className="bg-[#F4FAF2]">
      {/* Hero Section: Balanced 2-Column Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#009A3E] mb-3">
              South Banasree, Dhaka · Personal Grocery Shopping Assistant
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#064E27] leading-[1.12] [text-wrap:balance]">
              Fresh local market bazar, hand-picked to your list.
            </h1>
            <p className="font-bn text-xl sm:text-2xl font-semibold text-[#009A3E] mt-4">
              বাজারবন্ধু — আপনার বাজার, আমাদের দায়িত্ব।
            </p>
            <p className="text-base text-[#064E27]/80 mt-4 leading-relaxed max-w-xl">
              We are not an inventory warehouse. Submit your household grocery list, approve a
              transparent cost estimate, and let our shoppers personally buy fresh vegetables,
              fish, meat, and daily essentials from Dhaka markets for evening doorstep delivery.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/order')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
              >
                Submit Your Bazar List
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/catalog')}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-[#064E27] bg-white hover:bg-[#064E27]/5 border border-[#064E27]/15 rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
              >
                Today&apos;s Market Price Catalog
              </button>
            </div>

            <div className="mt-7 pt-6 border-t border-[#064E27]/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#064E27]/70">
              <span>Zero stored inventory</span>
              <span aria-hidden="true">·</span>
              <span>Original market receipts</span>
              <span aria-hidden="true">·</span>
              <span>Unused advance refunded</span>
              <span aria-hidden="true">·</span>
              <span>Evening delivery in South Banasree</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-[#064E27]/10 bg-[#064E27]">
              <ResilientImage
                src={ASSETS.heroBazar}
                alt="Fresh Bangladeshi morning market produce in bamboo baskets"
                fallbackTitle="Fresh Morning Market Produce"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#064E27]/90 via-[#064E27]/45 to-transparent p-6">
                <p className="text-sm font-semibold text-white">
                  Purchased fresh only after you confirm your order
                </p>
                <p className="text-xs text-white/80 mt-1">
                  Hand-selected produce, river fish, meat cuts, and kitchen essentials
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-pillar commitment strip below hero split */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-5">
            <ClipboardList className="w-5 h-5 text-[#009A3E] mb-3" />
            <h2 className="text-sm font-semibold text-[#064E27]">Bought Strictly to Order</h2>
            <p className="text-xs text-[#064E27]/70 mt-1.5 leading-relaxed">
              No cold-storage warehouse stock. Every item is bought fresh after your confirmation.
            </p>
          </div>
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-5">
            <ShieldCheck className="w-5 h-5 text-[#009A3E] mb-3" />
            <h2 className="text-sm font-semibold text-[#064E27]">Estimate & Budget Control</h2>
            <p className="text-xs text-[#064E27]/70 mt-1.5 leading-relaxed">
              You approve the estimated total first. We never exceed your budget or substitute without asking.
            </p>
          </div>
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-5">
            <Receipt className="w-5 h-5 text-[#FF6B00] mb-3" />
            <h2 className="text-sm font-semibold text-[#064E27]">Receipts & Unused Refund</h2>
            <p className="text-xs text-[#064E27]/70 mt-1.5 leading-relaxed">
              Actual market receipts are shared on your order page, and any remaining advance is returned.
            </p>
          </div>
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-5">
            <Truck className="w-5 h-5 text-[#009A3E] mb-3" />
            <h2 className="text-sm font-semibold text-[#064E27]">South Banasree Evening Slot</h2>
            <p className="text-xs text-[#064E27]/70 mt-1.5 leading-relaxed">
              Delivered neatly separated to Blocks A–M and Main Road between 5:00 PM and 9:30 PM.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="bg-white border-y border-[#064E27]/10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#009A3E]">How BazarBondhu Works</p>
            <h2 className="text-3xl font-bold tracking-tight text-[#064E27] mt-2 [text-wrap:balance]">
              From your grocery list to your kitchen table in six transparent steps
            </h2>
            <p className="font-bn text-base text-[#064E27]/70 mt-2">
              স্বচ্ছ হিসাব, অনুমোদিত বাজেট এবং সরাসরি বাজার থেকে নির্বাচিত তাজা পণ্য।
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {PROCESS_STEPS.map((step) => (
              <div key={step.num} className="pt-5 border-t border-[#064E27]/15">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-sm font-semibold text-[#FF6B00] tabular-nums">
                    {step.num}.
                  </span>
                  <span className="font-bn text-xs text-[#064E27]/60">{step.bn}</span>
                </div>
                <h3 className="text-lg font-semibold text-[#064E27] mt-2">{step.title}</h3>
                <p className="text-sm text-[#064E27]/75 mt-2 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Services Showcase (Real DB Service Packages) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#009A3E]">Personal Shopping Services</p>
            <h2 className="text-3xl font-bold tracking-tight text-[#064E27] mt-2 [text-wrap:balance]">
              Choose the bazar service that fits your kitchen schedule
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/services')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#009A3E] hover:text-[#007B32] whitespace-nowrap cursor-pointer"
          >
            View all service details & fees
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Editorial Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="rounded-xl overflow-hidden border border-[#064E27]/10 bg-white">
            <div className="aspect-[4/3] overflow-hidden">
              <ResilientImage
                src={ASSETS.freshVegetables}
                alt="Hand-picked fresh vegetables and herbs in woven basket"
                fallbackTitle="Daily Fresh Vegetables"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#064E27]/60">Morning Produce Selection</p>
              <h3 className="text-base font-semibold text-[#064E27] mt-1">
                Crisp seasonal vegetables & leafy greens
              </h3>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-[#064E27]/10 bg-white">
            <div className="aspect-[4/3] overflow-hidden">
              <ResilientImage
                src={ASSETS.fishMeat}
                alt="Fresh river fish on clean crushed ice with lime and herbs"
                fallbackTitle="Fresh Fish & Meat"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#064E27]/60">Inspected for Freshness</p>
              <h3 className="text-base font-semibold text-[#064E27] mt-1">
                River fish, poultry & butcher cuts cleaned to order
              </h3>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-[#064E27]/10 bg-white">
            <div className="aspect-[4/3] overflow-hidden">
              <ResilientImage
                src={ASSETS.eveningDelivery}
                alt="Reusable green canvas tote bag filled with fresh groceries at evening doorstep"
                fallbackTitle="Evening Doorstep Delivery"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#064E27]/60">South Banasree Doorstep</p>
              <h3 className="text-base font-semibold text-[#064E27] mt-1">
                Hygienically separated evening home delivery
              </h3>
            </div>
          </div>
        </div>

        {/* Live Service Fee Cards from Database */}
        {loadingConfig ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 bg-white border border-[#064E27]/10 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {servicePackages.map((pkg) => (
              <div
                key={pkg.id}
                className="bg-white border border-[#064E27]/10 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <p className="font-bn text-xs text-[#009A3E] font-medium">{pkg.nameBn}</p>
                  <h3 className="text-lg font-bold text-[#064E27] mt-1">{pkg.nameEn}</h3>
                  <p className="text-sm text-[#064E27]/75 mt-2 leading-relaxed">{pkg.tagline}</p>
                  <div className="mt-4 pt-4 border-t border-[#064E27]/10 space-y-1.5 text-sm">
                    <div className="flex justify-between text-[#064E27]/80">
                      <span>Service fee</span>
                      <span className="font-mono font-semibold text-[#064E27] tabular-nums">
                        {formatBDT(pkg.serviceFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#064E27]/80">
                      <span>Delivery fee</span>
                      <span className="font-mono font-semibold text-[#064E27] tabular-nums">
                        {formatBDT(pkg.deliveryFee)}
                      </span>
                    </div>
                    <p className="text-xs text-[#064E27]/60 pt-1">
                      + Actual market cost (verified by receipts)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartOrderWithService(pkg.code)}
                  className="mt-6 w-full px-4 py-2.5 text-sm font-semibold text-[#009A3E] bg-[#F4FAF2] hover:bg-[#009A3E] hover:text-white border border-[#009A3E]/25 rounded-lg transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
                >
                  Order {pkg.nameEn}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Coverage & Transparency Section */}
      <section className="bg-white border-t border-[#064E27]/10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6">
            <p className="text-sm font-medium text-[#009A3E]">Our Operating Promise</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#064E27] mt-2 [text-wrap:balance]">
              Built around honesty, clear receipts, and zero surprises
            </h2>
            <ul className="mt-6 space-y-4">
              {[
                'You approve the itemized market estimate before any shopping starts.',
                'Full advance payment protects your order and ensures dedicated market sourcing.',
                'We never substitute an unavailable item unless you explicitly gave permission.',
                'We never spend beyond your approved grocery budget without asking you first.',
                'Original market receipts are saved on your order page with exact weights and prices.',
                'Every taka of unused advance is transparently calculated and refunded to you.',
              ].map((rule) => (
                <li key={rule} className="flex items-start gap-3 text-sm text-[#064E27]/85 leading-relaxed">
                  <Check className="w-4 h-4 text-[#009A3E] shrink-0 mt-1" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6 bg-[#F4FAF2] border border-[#064E27]/10 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#009A3E]">Active Service Coverage</p>
              <h3 className="text-xl font-bold text-[#064E27] mt-1">South Banasree, Dhaka</h3>
              <p className="text-sm text-[#064E27]/75 mt-2">
                We currently serve residential blocks across South Banasree with scheduled evening
                doorstep delivery (5:00 PM – 9:30 PM).
              </p>

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                {serviceAreas.map((area) => (
                  <div
                    key={area.id}
                    className="py-2 px-3 bg-white border border-[#064E27]/10 rounded-lg text-[#064E27] font-medium truncate"
                    title={`${area.name} — ${area.block}`}
                  >
                    {area.block}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#064E27]/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#064E27]">Have a question before ordering?</p>
                <p className="text-xs text-[#064E27]/70 mt-0.5">Reach our South Banasree coordinator directly.</p>
              </div>
              <a
                href={buildWhatsAppUrl('Assalamu Alaikum BazarBondhu! I live in South Banasree and want to ask about placing a bazar order.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg transition-colors whitespace-nowrap min-h-[42px]"
              >
                Message on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
