import { ArrowRight, Check } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { ASSETS } from '../lib/assets';
import type { AppRoute } from '../components/Navbar';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-16">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-sm font-medium text-[#009A3E]">About BazarBondhu · বাজারবন্ধু</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-2 [text-wrap:balance]">
            A trustworthy personal shopper for busy families in South Banasree
          </h1>
          <p className="font-bn text-lg text-[#009A3E] font-medium mt-3">
            আপনার বাজার, আমাদের দায়িত্ব।
          </p>
          <p className="text-base text-[#064E27]/80 mt-4 leading-relaxed">
            Going to the morning kacha bazar takes time, negotiation, and a sharp eye for freshness.
            Warehouse grocery apps often store produce for days and charge hidden markups.
            BazarBondhu was built as a transparent personal assistant instead—we go to the local
            market on your behalf only after your order is confirmed.
          </p>
          <p className="text-base text-[#064E27]/80 mt-4 leading-relaxed">
            Every shopper follows your exact cutting, weight, and freshness notes, keeps original
            market receipts, respects your approved budget cap, and delivers cleanly to your
            doorstep in the evening.
          </p>
        </div>

        <div className="lg:col-span-6">
          <div className="h-72 sm:h-96 lg:h-full rounded-xl overflow-hidden border border-[#064E27]/10">
            <ResilientImage
              src={ASSETS.eveningDelivery}
              alt="Neatly packed reusable green grocery bag at evening home entryway"
              fallbackTitle="BazarBondhu Personal Delivery"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <section className="bg-white border border-[#064E27]/10 rounded-xl p-6 sm:p-10">
        <h2 className="text-2xl font-bold text-[#064E27]">How Personal Shopping Differs from Inventory Apps</h2>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#064E27]/15 text-[#064E27]/65">
                <th className="py-3 pr-4 font-semibold">Aspect</th>
                <th className="py-3 px-4 font-semibold text-[#009A3E]">BazarBondhu Personal Shopper</th>
                <th className="py-3 pl-4 font-semibold">Traditional Warehouse Grocery App</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#064E27]/10 text-[#064E27]/85">
              <tr>
                <td className="py-3.5 pr-4 font-medium text-[#064E27]">Freshness Source</td>
                <td className="py-3.5 px-4">Hand-picked fresh from local morning markets after confirmation</td>
                <td className="py-3.5 pl-4 text-[#064E27]/65">Pre-packed warehouse or cold-storage inventory</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-medium text-[#064E27]">Pricing Transparency</td>
                <td className="py-3.5 px-4">Exact market receipt prices + fixed service & delivery fee</td>
                <td className="py-3.5 pl-4 text-[#064E27]/65">Built-in retail markup on every catalog item</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-medium text-[#064E27]">Custom Preferences</td>
                <td className="py-3.5 px-4">Exact fish cutting, deshi varieties, ripeness & weight notes</td>
                <td className="py-3.5 pl-4 text-[#064E27]/65">Fixed SKUs with minimal customization</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-medium text-[#064E27]">Unused Advance</td>
                <td className="py-3.5 px-4">Transparently calculated on final invoice and refunded</td>
                <td className="py-3.5 pl-4 text-[#064E27]/65">Often locked into store credit</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-6 sm:p-8">
          <h3 className="text-xl font-bold text-[#064E27]">Non-Negotiable Service Rules</h3>
          <ul className="mt-4 space-y-3 text-sm text-[#064E27]/80">
            {[
              'Estimate approval is always required before advance payment or shopping.',
              'Full advance payment confirms your slot and lets us buy directly at local stalls.',
              'Zero unauthorized substitutions—we follow your explicit substitution setting.',
              'Zero unapproved overspending—budget increases require your consent.',
              'Every market receipt is logged and viewable on your private order page.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#009A3E] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#064E27] text-white rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#FF6B00]">Ready to Save Your Morning?</p>
            <h3 className="text-2xl font-bold mt-2">Let us handle your next South Banasree bazar</h3>
            <p className="text-sm text-white/75 mt-3 leading-relaxed">
              Submit your grocery list in two minutes and review a clear market estimate before
              spending a single taka.
            </p>
          </div>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => onNavigate('/order')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors cursor-pointer"
            >
              Place Your Bazar Order
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
