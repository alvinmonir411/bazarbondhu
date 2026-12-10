import { useState } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  HandHeart,
  Home,
  MapPin,
  MessageCircle,
  Receipt,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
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

const DIFFERENTIATORS = [
  {
    index: '01',
    title: 'Personal Selection',
    bnTitle: 'নিজের হাতে পণ্য নির্বাচন।',
    desc: 'কোনো গুদামের পুরনো স্টক নয়—আমাদের অভিজ্ঞ শপার সরাসরি স্থানীয় কাঁচাবাজারে গিয়ে প্রতিটি সবজি, মাছ ও ফল নিজে দেখে তাজা মান নিশ্চিত করে কেনেন।',
    icon: HandHeart,
  },
  {
    index: '02',
    title: 'Your Preferences',
    bnTitle: 'আপনার পছন্দ অনুযায়ী বাজার।',
    desc: 'সবজির সাইজ, ফলের পাকা-কাঁচা অবস্থা, মাছ কাটার ধরন কিংবা নির্দিষ্ট কোনো ব্র্যান্ড—আপনার প্রতিটি নির্দেশনা মেনে বাজার করা হয়।',
    icon: SlidersHorizontal,
  },
  {
    index: '03',
    title: 'Transparent Expense',
    bnTitle: 'বাজারের প্রকৃত হিসাব ও রসিদ।',
    desc: 'কেনাকাটার আগে সম্ভাব্য হিসাব আপনার অনুমোদনের জন্য পাঠানো হয় এবং বাজার শেষে প্রকৃত রসিদসহ প্রতিটি টাকার পরিষ্কার হিসাব দেওয়া হয়।',
    icon: Receipt,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Send Your List',
    bnDesc: 'আপনার প্রয়োজনীয় সবজি, মাছ, মাংস, ফল ও নিত্যপণ্যের তালিকা এবং পরিমাণ লিখে পাঠান।',
    icon: ClipboardList,
  },
  {
    num: '02',
    title: 'Share Your Preferences',
    bnDesc: 'পণ্যের মান, সাইজ, মাছ-মাংস কাটার ধরন, সম্ভাব্য বাজেট ও বিশেষ নির্দেশনা উল্লেখ করুন।',
    icon: SlidersHorizontal,
  },
  {
    num: '03',
    title: 'We Shop at Local Markets',
    bnDesc: 'আপনার অনুমোদনের পর আমাদের শপার সরাসরি স্থানীয় বাজার থেকে নিজে বেছে তাজা পণ্য কেনেন।',
    icon: ShoppingBasket,
  },
  {
    num: '04',
    title: 'Get Your Bazar at Home',
    bnDesc: 'বাজারের প্রকৃত রসিদ ও স্বচ্ছ হিসাবসহ আপনার দক্ষিণ বনশ্রীর বাসায় পৌঁছে দেওয়া হয়।',
    icon: Home,
  },
];

const SHOPPING_CATEGORIES: {
  title: string;
  bnTitle: string;
  desc: string;
  image: string;
  alt: string;
  serviceType: ServiceType;
}[] = [
  {
    title: 'Fresh Vegetables',
    bnTitle: 'তাজা শাকসবজি',
    desc: 'সকালের স্থানীয় কাঁচাবাজার থেকে কচি শাক, মৌসুমি সবজি, আলু-পেঁয়াজ ও কাঁচামরিচ আপনার পছন্দমতো সাইজ ও মানে বাছাই করা হয়।',
    image: ASSETS.catVegetables,
    alt: 'Fresh Bangladeshi local morning market vegetables in bamboo baskets',
    serviceType: 'DAILY_FRESH',
  },
  {
    title: 'Fresh Fish',
    bnTitle: 'তাজা মাছ',
    desc: 'রুই, কাতলা, পাবদা, টেংরা বা পছন্দের দেশি মাছ—সতেজতা যাচাই করে আপনার নির্দেশনা অনুযায়ী কেটে ও পরিষ্কার করে আনা হয়।',
    image: ASSETS.catFish,
    alt: 'Fresh Bangladeshi river fish laid on ice and banana leaves at a local market',
    serviceType: 'FISH_MEAT',
  },
  {
    title: 'Chicken & Meat',
    bnTitle: 'মুরগি ও মাংস',
    desc: 'দেশি বা সোনালি মুরগি এবং গরুর বা খাসির মাংস—বিশ্বস্ত হালাল দোকান থেকে আপনার বলা কাট ও ওজনে তাজা সংগ্রহ করা হয়।',
    image: ASSETS.catMeat,
    alt: 'Fresh chicken and halal meat cuts prepared to order at a clean local butcher stall',
    serviceType: 'FISH_MEAT',
  },
  {
    title: 'Fruits & Daily Essentials',
    bnTitle: 'ফলমূল ও নিত্যপ্রয়োজনীয়',
    desc: 'মৌসুমি ফল, ফার্মের ডিম, চাল-ডাল, আদা-রসুন, মসলা ও প্রতিদিনের রান্নার প্রয়োজনীয় সব বাজার এক তালিকায়।',
    image: ASSETS.catFruits,
    alt: 'Fresh Bangladeshi seasonal fruits, onions, garlic, ginger and brown eggs in cane baskets',
    serviceType: 'FAMILY_FULL',
  },
];

const PREFERENCE_ITEMS = [
  {
    en: 'Vegetable size and quality preferences',
    bn: 'সবজির সাইজ ও মানের পছন্দ (কচি, মাঝারি বা দেশি জাত)',
  },
  {
    en: 'Fruit ripeness',
    bn: 'ফল আজই খাওয়ার জন্য পাকা নাকি ২–৩ দিন রাখার জন্য আধাপাকা নেবেন',
  },
  {
    en: 'Fish type and preferences',
    bn: 'মাছের ধরন, ওজন, আঁশ ছাড়ানো ও রান্না বা ভাজার কাট নির্ধারণ',
  },
  {
    en: 'Exact quantities',
    bn: 'ঠিক যতটুকু প্রয়োজন (২৫০ গ্রাম, ৫০০ গ্রাম, ১ কেজি বা পিস)',
  },
  {
    en: 'Product selection instructions',
    bn: 'বিশেষ বাছাই নির্দেশনা (যেমন: কম চর্বির মাংস, ডিমওয়ালা মাছ বা ঝাল মরিচ)',
  },
  {
    en: 'Items you do not want',
    bn: 'কোনো নির্দিষ্ট ব্র্যান্ড, অংশ বা পণ্য না চাইলে তা স্পষ্টভাবে বাদ রাখা',
  },
  {
    en: 'Substitution approval preferences',
    bn: 'তালিকার কোনো পণ্য বাজারে না পেলে বিকল্প নেওয়ার আগে আপনার অনুমতি',
  },
];

const WHY_CHOOSE_BENEFITS = [
  {
    title: 'Save time',
    bnTitle: 'সময় বাঁচান',
    desc: 'ব্যস্ত অফিস বা সংসারের মাঝে বাজারে যাওয়া-আসা ও দরদামের বাড়তি ঝামেলা থেকে মুক্ত থাকুন।',
    icon: Clock,
  },
  {
    title: 'Personal grocery selection',
    bnTitle: 'নিজ হাতে বাছাইকৃত পণ্য',
    desc: 'প্রতিটি পণ্য স্টক থেকে নয়, স্থানীয় বাজার ঘুরে একজন অভিজ্ঞ শপার নিজে দেখে নির্বাচন করেন।',
    icon: HandHeart,
  },
  {
    title: 'Customer-approved purchases',
    bnTitle: 'অনুমোদন সাপেক্ষে কেনাকাটা',
    desc: 'সম্ভাব্য বাজারদরের হিসাব আগে আপনাকে জানানো হয়—আপনার সম্মতি ছাড়া কেনাকাটা শুরু হয় না।',
    icon: ShieldCheck,
  },
  {
    title: 'No unauthorized substitutions',
    bnTitle: 'অনুমতি ছাড়া বিকল্প পণ্য নয়',
    desc: 'তালিকার কোনো পণ্য না পাওয়া গেলে আপনার অনুমতি ছাড়া কখনোই অন্য কোনো পণ্য দেওয়া হয় না।',
    icon: Ban,
  },
  {
    title: 'Transparent receipts and accounting',
    bnTitle: 'প্রকৃত রসিদ ও স্বচ্ছ হিসাব',
    desc: 'কেনাকাটার আসল রসিদ ও প্রকৃত খরচের বিবরণ দেওয়া হয়—অগ্রিম টাকা বেঁচে থাকলে ফেরত দেওয়া হয়।',
    icon: Receipt,
  },
  {
    title: 'Convenient home delivery',
    bnTitle: 'সুবিধাজনক হোম ডেলিভারি',
    desc: 'পরিষ্কার ও আলাদাভাবে গুছিয়ে দক্ষিণ বনশ্রীর বাসায় সন্ধ্যায় সময়মতো পৌঁছে দেওয়া হয়।',
    icon: Truck,
  },
];

const HOME_FAQS = [
  {
    q: 'What is BazarBondhu?',
    bnQ: 'বাজারবন্ধু কী?',
    a: 'BazarBondhu (বাজারবন্ধু) is a personal grocery shopping service based in South Banasree, Dhaka. Instead of selling groceries from a warehouse, our shoppers personally visit local physical markets on your behalf to buy fresh vegetables, fish, meat, fruits, and daily essentials according to your list and deliver them to your home.',
  },
  {
    q: 'How does personal grocery shopping work?',
    bnQ: 'ব্যক্তিগত বাজার সেবা কীভাবে কাজ করে?',
    a: 'You submit your grocery list along with quantities, quality preferences, and any cutting or budget instructions. We share an estimated cost breakdown for your approval. Once confirmed, our shopper visits local markets, hand-picks your items, records actual market receipts, and delivers your bazar home in the evening.',
  },
  {
    q: 'Do you keep pre-stocked grocery products?',
    bnQ: 'আপনারা কি নিজেদের স্টকে পণ্য মজুত রাখেন?',
    a: 'No. We do not maintain warehouse stock or pre-packed grocery inventory. Every item is purchased fresh from local physical markets only after your order is received and approved.',
  },
  {
    q: 'Can I specify my own preferences?',
    bnQ: 'আমি কি আমার নিজের পছন্দ ও নির্দেশনা দিতে পারব?',
    a: 'Yes. You can mention vegetable size and freshness expectations, fruit ripeness, fish variety and cutting style, exact weights, items to avoid, and whether you allow substitutions.',
  },
  {
    q: 'How do you calculate grocery expenses?',
    bnQ: 'বাজারের খরচ কীভাবে হিসাব করা হয়?',
    a: 'Your bill is strictly separated into three transparent parts: (1) Actual grocery cost based on physical market receipts with no hidden product markup, (2) our fixed shopping service fee, and (3) the local delivery fee.',
  },
  {
    q: 'Can I approve the estimated cost before shopping?',
    bnQ: 'কেনাকাটা শুরুর আগে কি সম্ভাব্য হিসাব যাচাই ও অনুমোদন করা যাবে?',
    a: 'Yes. Before our shopper heads to the market, we send you an itemized estimated cost. Shopping only begins after you review and approve the estimate, and we never exceed your approved budget without asking you first.',
  },
  {
    q: 'What happens when an item is unavailable?',
    bnQ: 'তালিকার কোনো পণ্য বাজারে না পাওয়া গেলে কী হয়?',
    a: 'We strictly follow your chosen substitution rule. We never make unauthorized substitutions—we either skip the item and refund its cost, or contact you first to ask for approval on a fresh alternative.',
  },
  {
    q: 'Which areas do you currently serve?',
    bnQ: 'আপনারা বর্তমানে কোন এলাকায় সার্ভিস দিচ্ছেন?',
    a: 'We currently serve residential households in South Banasree, Dhaka (Blocks A through M and Main Road) with scheduled evening doorstep delivery between 5:00 PM and 9:30 PM.',
  },
];

export function HomePage({
  servicePackages,
  serviceAreas,
  onNavigate,
  onStartOrderWithService,
}: HomePageProps) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Pull real configured Daily Fresh fee rates when available for the clearly labeled illustrative demo
  const dailyPkg = servicePackages.find((p) => p.code === 'DAILY_FRESH') ?? servicePackages[0];
  const sampleGroceryCost = 1250;
  const sampleServiceFee = dailyPkg ? dailyPkg.serviceFee : 60;
  const sampleDeliveryFee = dailyPkg ? dailyPkg.deliveryFee : 40;
  const sampleTotal = sampleGroceryCost + sampleServiceFee + sampleDeliveryFee;

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-[#F7FAF5] text-[#183B2B]">
      {/* B. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.12em] text-[#087A3E]">
              YOUR PERSONAL BAZAR ASSISTANT
            </p>

            <h1 className="font-bn text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight text-[#183B2B] leading-[1.18] mt-4 [text-wrap:balance]">
              আপনি তালিকা দিন, বাজার করব আমরা।
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[#087A3E] mt-4">
              We don&apos;t sell groceries. We shop for you.
            </p>

            <p className="font-bn text-base sm:text-lg text-[#183B2B]/80 mt-3.5 leading-[1.75] max-w-xl">
              আপনার পরিবারের পছন্দ ও প্রয়োজন অনুযায়ী স্থানীয় বাজার থেকে নিজে বেছে তাজা সবজি, মাছ,
              মাংস ও প্রয়োজনীয় পণ্য কিনে পৌঁছে দেব আপনার দরজায়।
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/order')}
                className="font-bn inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-[#087A3E] hover:bg-[#066231] rounded-xl transition-colors whitespace-nowrap min-h-[48px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087A3E]"
              >
                বাজারের তালিকা দিন
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={scrollToHowItWorks}
                className="font-bn inline-flex items-center justify-center gap-2 px-5 py-3.5 text-base font-semibold text-[#183B2B] bg-white hover:bg-[#183B2B]/5 border border-[#183B2B]/15 rounded-xl transition-colors whitespace-nowrap min-h-[48px] cursor-pointer"
              >
                কীভাবে কাজ করে দেখুন
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#183B2B]/12 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[#183B2B]/70">
              <span>South Banasree, Dhaka</span>
              <span aria-hidden="true">·</span>
              <span>No pre-stocked inventory</span>
              <span aria-hidden="true">·</span>
              <span className="font-bn">আপনার বাজার, আমাদের দায়িত্ব।</span>
            </div>
          </div>

          {/* Right Column: Authentic Personal Market Shopping Photograph */}
          <div className="lg:col-span-6">
            <div className="relative h-80 sm:h-[430px] lg:h-full lg:min-h-[460px] rounded-2xl overflow-hidden border border-[#183B2B]/12 bg-[#183B2B]">
              <ResilientImage
                src={ASSETS.heroShopper}
                alt="BazarBondhu personal shopper hand-selecting fresh vegetables at a local morning market in Dhaka"
                fallbackTitle="Personal Local Market Shopping"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#183B2B]/92 via-[#183B2B]/55 to-transparent p-5 sm:p-6">
                <p className="text-sm sm:text-base font-semibold text-white tracking-tight">
                  Personal Shopping <span className="text-[#FF861B] mx-1">|</span> Customer&apos;s
                  Choice <span className="text-[#FF861B] mx-1">|</span>{' '}
                  <span className="font-bn">Transparent হিসাব</span>
                </p>
                <p className="font-bn text-xs sm:text-sm text-white/85 mt-1">
                  অর্ডার নিশ্চিত হলেই কেবল স্থানীয় বাজার থেকে নিজে বেছে তাজা পণ্য কেনা হয়
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* C. BRAND DIFFERENTIATION SECTION */}
      <section className="bg-white border-y border-[#183B2B]/10 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-[#087A3E]">
              Why BazarBondhu Is Different
            </p>
            <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
              আমরা শুধু বাজার পৌঁছে দিই না, আপনার হয়ে বাজার করি।
            </h2>
            <p className="text-base text-[#183B2B]/75 mt-4 leading-relaxed">
              Traditional grocery delivery apps sell pre-stocked items sitting in warehouses.
              BazarBondhu holds zero inventory—we act as your trusted personal shopper, visiting
              physical local markets only after you confirm your order so every item matches your
              family&apos;s standards.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            {DIFFERENTIATORS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.index}
                  className="bg-[#F7FAF5] border border-[#183B2B]/10 rounded-2xl p-6 sm:p-7 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="w-11 h-11 rounded-xl bg-white border border-[#183B2B]/10 flex items-center justify-center text-[#087A3E]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#FF861B] tabular-nums">
                      {item.index}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#183B2B] mt-5">{item.title}</h3>
                  <p className="font-bn text-base font-semibold text-[#087A3E] mt-1">
                    {item.bnTitle}
                  </p>
                  <p className="font-bn text-sm sm:text-[15px] text-[#183B2B]/75 mt-3 leading-[1.7]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* D. HOW IT WORKS (4-STEP PROCESS) */}
      <section id="how-it-works" className="scroll-mt-20 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#087A3E]">How It Works</p>
            <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
              চারটি সহজ ধাপে আপনার প্রতিদিনের বাজার
            </h2>
            <p className="text-base text-[#183B2B]/75 mt-3 leading-relaxed">
              From sharing your list to inspecting actual market receipts at your doorstep—simple,
              personal, and completely transparent.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {HOW_IT_WORKS_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="bg-white border border-[#183B2B]/10 rounded-2xl p-6 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-sm font-bold text-[#FF861B] tabular-nums">
                        Step {step.num}
                      </span>
                      <div className="w-10 h-10 rounded-xl bg-[#F7FAF5] border border-[#183B2B]/10 flex items-center justify-center text-[#087A3E]">
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                    <h3 className="text-lg font-bold text-[#183B2B] mt-5">{step.title}</h3>
                    <p className="font-bn text-sm sm:text-[15px] text-[#183B2B]/75 mt-2.5 leading-[1.7]">
                      {step.bnDesc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* E. WHAT WE SHOP FOR (SERVICE CATEGORIES — NO PRICES / NO CART / NO STOCK) */}
      <section className="bg-white border-y border-[#183B2B]/10 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-[#087A3E]">What We Shop For</p>
              <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
                আপনার তালিকায় যা থাকবে, স্থানীয় বাজার থেকে তাই কিনে আনব
              </h2>
              <p className="text-sm sm:text-base text-[#183B2B]/70 mt-3 leading-relaxed">
                These are personal shopping service categories—not pre-stocked inventory. Tell us
                what your kitchen needs, and we source it fresh to order.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/services')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087A3E] hover:text-[#066231] whitespace-nowrap cursor-pointer"
            >
              Explore our services
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {SHOPPING_CATEGORIES.map((cat) => (
              <article
                key={cat.title}
                className="group bg-[#F7FAF5] border border-[#183B2B]/10 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <div className="aspect-[4/3] overflow-hidden bg-[#183B2B]/10">
                    <ResilientImage
                      src={cat.image}
                      alt={cat.alt}
                      fallbackTitle={cat.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5">
                    <p className="font-bn text-xs font-semibold text-[#087A3E]">{cat.bnTitle}</p>
                    <h3 className="text-lg font-bold text-[#183B2B] mt-1">{cat.title}</h3>
                    <p className="font-bn text-sm text-[#183B2B]/75 mt-2 leading-[1.65]">
                      {cat.desc}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2">
                  <button
                    type="button"
                    onClick={() => onStartOrderWithService(cat.serviceType)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087A3E] hover:text-[#066231] cursor-pointer"
                  >
                    Include in your list
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* F. PERSONAL PREFERENCE SECTION */}
      <section className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-[#183B2B]/12 bg-white">
                <div className="aspect-[4/3] overflow-hidden">
                  <ResilientImage
                    src={ASSETS.preferenceHands}
                    alt="Personal shopper inspecting mango ripeness and fresh okra beside a handwritten Bengali grocery list"
                    fallbackTitle="Shopped to Your Exact Preferences"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-5 py-4 bg-white border-t border-[#183B2B]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#183B2B]/75">
                  <span className="font-bn font-medium text-[#183B2B]">
                    হাতে লেখা তালিকার মতোই নিখুঁত বাছাই
                  </span>
                  <span>Checked item-by-item at local markets</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <p className="text-sm font-semibold text-[#087A3E]">Shopped Your Way</p>
              <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
                আপনার পছন্দেই হবে আপনার বাজার।
              </h2>
              <p className="text-base text-[#183B2B]/75 mt-3.5 leading-relaxed">
                Every family buys groceries differently. When you submit your list, you stay in
                full control of every detail—just as if you went to the market yourself.
              </p>

              <ul className="mt-7 space-y-3.5">
                {PREFERENCE_ITEMS.map((pref) => (
                  <li
                    key={pref.en}
                    className="flex items-start gap-3 pb-3.5 border-b border-[#183B2B]/8 last:border-b-0 last:pb-0"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#087A3E]/12 text-[#087A3E] inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#183B2B]">{pref.en}</p>
                      <p className="font-bn text-sm text-[#183B2B]/70 mt-0.5">{pref.bn}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* G. TRANSPARENT SHOPPING SECTION */}
      <section className="bg-white border-y border-[#183B2B]/10 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left explanation */}
            <div className="lg:col-span-6">
              <p className="text-sm font-semibold text-[#087A3E]">Transparent Accounting</p>
              <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
                বাজারের হিসাব থাকবে আপনার কাছেই।
              </h2>
              <p className="font-bn text-base text-[#183B2B]/80 mt-4 leading-[1.75]">
                কোনো লুকানো দাম বা বাড়তি মার্কআপ নেই। বাজার শুরুর আগে আমরা আপনাকে সম্ভাব্য খরচের
                একটি পরিষ্কার হিসাব পাঠাই—আপনার অনুমোদন পেলেই কেনাকাটা শুরু হয়।
              </p>
              <p className="text-sm sm:text-base text-[#183B2B]/75 mt-3 leading-relaxed">
                After shopping is completed, we report the exact amount spent at the local market
                along with the actual shopping receipt. Your grocery expense is always kept
                completely separate from our shopping service and delivery fees.
              </p>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F7FAF5] border border-[#183B2B]/10">
                  <p className="text-xs font-semibold text-[#087A3E]">Before Shopping</p>
                  <p className="font-bn text-sm font-semibold text-[#183B2B] mt-1">
                    সম্ভাব্য হিসাব ও অনুমোদন
                  </p>
                  <p className="text-xs text-[#183B2B]/70 mt-1 leading-relaxed">
                    You review and approve the estimated total before our shopper visits the market.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7FAF5] border border-[#183B2B]/10">
                  <p className="text-xs font-semibold text-[#FF861B]">After Shopping</p>
                  <p className="font-bn text-sm font-semibold text-[#183B2B] mt-1">
                    প্রকৃত রসিদ ও চূড়ান্ত হিসাব
                  </p>
                  <p className="text-xs text-[#183B2B]/70 mt-1 leading-relaxed">
                    Actual market receipts are shared and any unused advance balance is refunded.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Clearly Labeled Illustrative Sample Breakdown */}
            <div className="lg:col-span-6">
              <div className="bg-[#F7FAF5] border border-[#183B2B]/12 rounded-2xl p-6 sm:p-8">
                <div className="pb-4 border-b border-[#183B2B]/12">
                  <p className="text-xs font-semibold text-[#FF861B]">
                    Illustrative Example Only · উদাহরণস্বরূপ নমুনা হিসাব
                  </p>
                  <h3 className="text-lg font-bold text-[#183B2B] mt-1">
                    How Your Bazar Expense Is Separated
                  </h3>
                  <p className="text-xs text-[#183B2B]/65 mt-1">
                    Sample figures below are for demonstration only and do not represent real
                    current market prices.
                  </p>
                </div>

                <div className="mt-5 space-y-3.5 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-[#183B2B]">Actual grocery cost</p>
                      <p className="font-bn text-xs text-[#183B2B]/65">
                        প্রকৃত বাজারের খরচ (বাজারের আসল রসিদ অনুযায়ী — নমুনা অঙ্ক)
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#183B2B] tabular-nums shrink-0">
                      {formatBDT(sampleGroceryCost)}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-[#183B2B]">Shopping service fee</p>
                      <p className="font-bn text-xs text-[#183B2B]/65">
                        ব্যক্তিগত শপিং সার্ভিস ফি (নির্ধারিত)
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#183B2B] tabular-nums shrink-0">
                      {formatBDT(sampleServiceFee)}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-[#183B2B]">Delivery fee</p>
                      <p className="font-bn text-xs text-[#183B2B]/65">
                        দক্ষিণ বনশ্রী হোম ডেলিভারি ফি (নির্ধারিত)
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#183B2B] tabular-nums shrink-0">
                      {formatBDT(sampleDeliveryFee)}
                    </span>
                  </div>

                  <div className="pt-4 mt-4 border-t border-[#183B2B]/15 flex items-baseline justify-between gap-4">
                    <div>
                      <p className="text-base font-bold text-[#183B2B]">Total amount</p>
                      <p className="font-bn text-xs text-[#183B2B]/65">
                        মোট হিসাব (নমুনা উদাহরণ)
                      </p>
                    </div>
                    <span className="font-mono text-xl font-bold text-[#087A3E] tabular-nums">
                      {formatBDT(sampleTotal)}
                    </span>
                  </div>
                </div>

                <p className="mt-5 pt-4 border-t border-[#183B2B]/10 text-xs text-[#183B2B]/70 leading-relaxed">
                  You pay only the true market price written on your shopping receipts plus our
                  clearly stated service and delivery fees.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* H. WHY CHOOSE BAZARBONDHU */}
      <section className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#087A3E]">Why Choose BazarBondhu</p>
            <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
              কেন পরিবারের প্রতিদিনের বাজারের জন্য বাজারবন্ধু বেছে নেবেন
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {WHY_CHOOSE_BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <div
                  key={benefit.title}
                  className="bg-white border border-[#183B2B]/10 rounded-2xl p-6 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F7FAF5] border border-[#183B2B]/10 flex items-center justify-center text-[#087A3E]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#183B2B] mt-4">{benefit.title}</h3>
                  <p className="font-bn text-sm font-semibold text-[#087A3E] mt-0.5">
                    {benefit.bnTitle}
                  </p>
                  <p className="font-bn text-sm text-[#183B2B]/75 mt-2.5 leading-[1.7]">
                    {benefit.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Local Service Area Strip */}
          {serviceAreas.length > 0 && (
            <div className="mt-10 bg-white border border-[#183B2B]/10 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#087A3E] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#183B2B]">
                    Currently Serving South Banasree, Dhaka
                  </h3>
                  <p className="text-xs text-[#183B2B]/70 mt-0.5">
                    Focused local neighborhood coverage ensures morning freshness and reliable
                    evening doorstep delivery (5:00 PM – 9:30 PM).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-[#183B2B]/80">
                {serviceAreas.map((area, idx) => (
                  <span key={area.id} className="inline-flex items-center gap-3">
                    <span>{area.block}</span>
                    {idx < serviceAreas.length - 1 && (
                      <span aria-hidden="true" className="text-[#183B2B]/25">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* I. CUSTOMER FEEDBACK (GENUINE EMPTY STATE — ZERO FAKE REVIEWS) */}
      <section className="bg-white border-y border-[#183B2B]/10 py-16 lg:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-[#F7FAF5] border border-[#183B2B]/12 rounded-2xl p-8 sm:p-10 text-center">
            <p className="text-sm font-semibold text-[#087A3E]">Verified Customer Feedback</p>
            <h2 className="font-bn text-2xl sm:text-3xl font-bold text-[#183B2B] mt-2">
              গ্রাহকদের প্রকৃত অভিজ্ঞতা এখানে যুক্ত হবে
            </h2>
            <p className="text-sm sm:text-base text-[#183B2B]/75 mt-3 max-w-2xl mx-auto leading-relaxed">
              We never publish fabricated testimonials or artificial ratings. Verified feedback
              from real South Banasree households will be displayed here as customers complete
              their orders and share their experience.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/order')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#087A3E] hover:bg-[#066231] rounded-xl transition-colors min-h-[44px] cursor-pointer"
              >
                Try Your First Personal Bazar
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={buildWhatsAppUrl(
                  'Assalamu Alaikum BazarBondhu! I would like to share feedback about my order.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#183B2B] bg-white hover:bg-[#183B2B]/5 border border-[#183B2B]/15 rounded-xl transition-colors min-h-[44px]"
              >
                <MessageCircle className="w-4 h-4 text-[#087A3E]" />
                Share Verified Feedback
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* J. FREQUENTLY ASKED QUESTIONS */}
      <section className="py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#087A3E]">Frequently Asked Questions</p>
            <h2 className="font-bn text-3xl sm:text-4xl font-bold tracking-tight text-[#183B2B] mt-2 leading-[1.25] [text-wrap:balance]">
              আপনার সাধারণ কিছু প্রশ্নের উত্তর
            </h2>
            <p className="text-sm sm:text-base text-[#183B2B]/75 mt-3">
              Clear answers about how our personal grocery shopping service works in South
              Banasree.
            </p>
          </div>

          <div className="mt-10 bg-white border border-[#183B2B]/12 rounded-2xl divide-y divide-[#183B2B]/10 overflow-hidden">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-6 py-5 text-left flex items-start justify-between gap-4 hover:bg-[#F7FAF5]/70 transition-colors cursor-pointer"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-[#183B2B]">{item.q}</h3>
                      <p className="font-bn text-xs sm:text-sm text-[#087A3E] mt-1">{item.bnQ}</p>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-[#183B2B]/60 shrink-0 mt-0.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm sm:text-[15px] text-[#183B2B]/80 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* K. FINAL CTA SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-24">
        <div className="bg-[#183B2B] text-white rounded-2xl px-6 py-12 sm:px-12 sm:py-16 text-center">
          <p className="text-xs sm:text-sm font-semibold tracking-[0.1em] text-[#FF861B]">
            SOUTH BANASREE, DHAKA · PERSONAL GROCERY SHOPPING
          </p>
          <h2 className="font-bn text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight mt-3 leading-[1.2] [text-wrap:balance]">
            আজকের বাজারের দায়িত্ব আমাদের দিন।
          </h2>
          <p className="font-bn text-base sm:text-lg text-white/80 mt-4 max-w-xl mx-auto">
            আপনার বাজারের তালিকা পাঠিয়ে শুরু করুন।
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/order')}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-base font-semibold text-white bg-[#FF861B] hover:bg-[#E06E08] rounded-xl transition-colors whitespace-nowrap min-h-[48px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF861B]"
            >
              Start Your Bazar
              <ArrowRight className="w-4 h-4" />
            </button>

            <a
              href={buildWhatsAppUrl(
                'Assalamu Alaikum BazarBondhu! I would like to send my grocery shopping list for South Banasree.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bn inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl transition-colors whitespace-nowrap min-h-[48px]"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp এ যোগাযোগ করুন
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
