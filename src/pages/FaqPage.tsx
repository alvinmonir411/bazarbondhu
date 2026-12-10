import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AppRoute } from '../components/Navbar';

interface FaqPageProps {
  onNavigate: (route: AppRoute) => void;
}

const FAQS = [
  {
    q: 'Why is there no product catalog or "Add to Cart" inventory on BazarBondhu?',
    bn: 'বাজারবন্ধুতে সাধারণ ই-কমার্সের মতো স্টক তালিকা নেই কেন?',
    a: 'Because BazarBondhu is a personal grocery shopping service, not a warehouse store. We do not keep vegetables, fish, or meat in storage. We personally visit local markets only after you submit and approve your order so you get the freshest items matching your exact preferences.',
  },
  {
    q: 'How does the estimate and advance payment process work?',
    bn: 'সম্ভাব্য বিল ও অগ্রিম পেমেন্ট কীভাবে কাজ করে?',
    a: 'After you submit your list, our team checks current market rates and sends an itemized estimate (groceries + fixed service fee + delivery fee) to your Order Tracking page. You review and approve it first. Then you send the full estimated advance via bKash, Nagad, Rocket, or Bank Transfer. Once verified, our shopper visits the market.',
  },
  {
    q: 'What happens if the actual market cost is lower than my advance payment?',
    bn: 'বাজারের প্রকৃত খরচ অগ্রিম টাকার চেয়ে কম হলে কী হবে?',
    a: 'Every taka of unused advance is transparently calculated on your final invoice (alongside uploaded market receipts) and refunded back to your preferred bKash/Nagad number or handed back in cash upon evening delivery.',
  },
  {
    q: 'Can the shopper spend more than my approved budget?',
    bn: 'অনুমোদিত বাজেটের বেশি খরচ করা কি সম্ভব?',
    a: 'Never without your permission. If market prices spike unexpectedly on the day of shopping, our team submits a budget increase request on your Order Tracking page (and reaches out via WhatsApp). We only purchase beyond your cap if you explicitly approve it.',
  },
  {
    q: 'What if an item on my list is unavailable at the market?',
    bn: 'তালিকার কোনো পণ্য বাজারে না পাওয়া গেলে কী হবে?',
    a: 'We strictly follow the substitution preference you chose when ordering: if you selected "No Substitutions", we skip the item and refund its cost; if you chose "Ask Me First", we send a substitution proposal to your tracking page for your approval; if you chose "Allow Similar Quality", we pick the closest fresh option within your budget.',
  },
  {
    q: 'Where and when do you deliver?',
    bn: 'কোথায় এবং কখন ডেলিভারি দেওয়া হয়?',
    a: 'We currently serve South Banasree, Dhaka (Blocks A through M and Main Road). All deliveries take place in the evening between 5:00 PM and 9:30 PM across three convenient time slots.',
  },
  {
    q: 'Can I request specific fish cutting or cleaning instructions?',
    bn: 'মাছ বা মাংস কাটার বিশেষ নির্দেশনা দেওয়া যাবে কি?',
    a: 'Yes. Every item row in our order form includes a preference field where you can specify size, variety (deshi/river), cleaning, curry-cut or fry-cut instructions, and separate hygienic packing.',
  },
  {
    q: 'How do I check my order status and receipts?',
    bn: 'আমার অর্ডারের অবস্থা ও বাজারের রসিদ কীভাবে দেখব?',
    a: 'Go to the Track Order page and enter your Order ID (e.g. BB-2026-XXXXXX) along with the phone number used when placing the order. Your tracking portal is private to you—only your Order ID and matching phone number can open it.',
  },
];

export function FaqPage({ onNavigate }: FaqPageProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <p className="text-sm font-medium text-[#009A3E]">Frequently Asked Questions</p>
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-2">
        Everything you should know before placing your first bazar order
      </h1>
      <p className="text-sm text-[#064E27]/75 mt-3">
        Clear answers about our personal shopping workflow, receipts, advance payments, and evening delivery in South Banasree.
      </p>

      <div className="mt-10 divide-y divide-[#064E27]/12 border-y border-[#064E27]/12 bg-white rounded-xl overflow-hidden border">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full px-6 py-5 text-left flex items-start justify-between gap-4 hover:bg-[#F4FAF2]/70 transition-colors cursor-pointer"
              >
                <div>
                  <h2 className="text-base font-semibold text-[#064E27]">{item.q}</h2>
                  <p className="font-bn text-xs text-[#009A3E] mt-1">{item.bn}</p>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#064E27]/60 shrink-0 mt-0.5 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-sm text-[#064E27]/80 leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 bg-white border border-[#064E27]/10 rounded-xl p-6">
        <div>
          <h3 className="text-base font-semibold text-[#064E27]">Still have a specific question?</h3>
          <p className="text-sm text-[#064E27]/70 mt-0.5">
            Message our team directly or submit your grocery list to receive an estimate.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="px-4 py-2.5 text-sm font-semibold text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
          >
            Contact Us
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/order')}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
          >
            Place Order
          </button>
        </div>
      </div>
    </div>
  );
}
