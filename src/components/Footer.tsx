import { useState } from 'react';
import { X } from 'lucide-react';
import {
  ASSETS,
  FACEBOOK_URL,
  INSTAGRAM_URL,
  PUBLIC_PHONE_DISPLAY,
  buildWhatsAppUrl,
} from '../lib/assets';
import type { AppRoute } from './Navbar';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
  onJumpToHowItWorks?: () => void;
}

type LegalModalType = 'privacy' | 'terms' | null;

export function Footer({ onNavigate, onJumpToHowItWorks }: FooterProps) {
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  const link = (label: string, route: AppRoute) => (
    <a
      href={route}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(route);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      className="text-sm text-white/75 hover:text-white transition-colors"
    >
      {label}
    </a>
  );

  const handleHowItWorks = () => {
    if (onJumpToHowItWorks) {
      onJumpToHowItWorks();
    } else {
      onNavigate('/');
      setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  return (
    <>
      <footer className="bg-[#183B2B] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
            {/* Brand Identity */}
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                  <img
                    src={ASSETS.brandLogo}
                    alt="BazarBondhu logo"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="text-xl font-bold tracking-tight">
                  BazarBondhu <span className="font-bn font-semibold text-white/85">· বাজারবন্ধু</span>
                </div>
              </div>
              <p className="font-bn text-base text-[#FF861B] font-medium mt-3">
                আপনার বাজার, আমাদের দায়িত্ব।
              </p>
              <p className="text-sm text-white/75 mt-2.5 leading-relaxed max-w-md">
                We don&apos;t sell groceries—we shop for you. BazarBondhu is a personal grocery
                shopping service based in South Banasree, Dhaka. After you approve your order, we
                personally visit local physical markets, hand-pick fresh items to your preferences,
                and deliver them home with actual receipts.
              </p>

              {(FACEBOOK_URL || INSTAGRAM_URL) && (
                <div className="mt-4 flex items-center gap-4 text-sm">
                  {FACEBOOK_URL && (
                    <a
                      href={FACEBOOK_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white/80 hover:text-white underline underline-offset-4 transition-colors"
                    >
                      Facebook
                    </a>
                  )}
                  {INSTAGRAM_URL && (
                    <a
                      href={INSTAGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white/80 hover:text-white underline underline-offset-4 transition-colors"
                    >
                      Instagram
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Navigation Links */}
            <div className="md:col-span-2 flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-white mb-1">Navigation</h3>
              {link('Home', '/')}
              <a
                href="/#how-it-works"
                onClick={(e) => {
                  e.preventDefault();
                  handleHowItWorks();
                }}
                className="text-sm text-white/75 hover:text-white transition-colors"
              >
                How It Works
              </a>
              {link('Our Services', '/services')}
              {link('About Us', '/about')}
              {link('Contact', '/contact')}
              {link('FAQ', '/faq')}
            </div>

            {/* Customer Tools (Existing Features Preserved) */}
            <div className="md:col-span-2 flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-white mb-1">Customer Tools</h3>
              {link('Start Your Bazar', '/order')}
              {link('Track Your Order', '/track')}
              {link('Customer Dashboard', '/dashboard')}
              {link('Market Price Guide', '/catalog')}
              {link('Admin Dashboard', '/admin')}
            </div>

            {/* Contact & Service Area */}
            <div className="md:col-span-3">
              <h3 className="text-sm font-semibold text-white mb-3">South Banasree Service Desk</h3>
              <p className="text-sm text-white/80 leading-relaxed">
                Service Area: South Banasree, Dhaka
              </p>
              <p className="text-sm text-white/75 mt-1.5">
                Evening Delivery: 5:00 PM – 9:30 PM
              </p>
              <p className="text-sm font-mono text-white/95 mt-1.5 tabular-nums">
                Phone / WhatsApp: {PUBLIC_PHONE_DISPLAY}
              </p>
              <a
                href={buildWhatsAppUrl(
                  'Assalamu Alaikum BazarBondhu, I would like to share my grocery list for South Banasree.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center mt-4 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#087A3E] hover:bg-[#066231] text-white transition-colors whitespace-nowrap min-h-[42px]"
              >
                Chat on WhatsApp
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-white/65">
            <p>
              © {new Date().getFullYear()} BazarBondhu (বাজারবন্ধু), South Banasree, Dhaka. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Privacy Policy & Terms Modal */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 bg-[#183B2B]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="bg-white text-[#183B2B] rounded-xl border border-[#183B2B]/15 max-w-2xl w-full max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#183B2B]/10 flex items-center justify-between gap-4">
              <h2 id="legal-modal-title" className="text-lg font-bold text-[#183B2B]">
                {legalModal === 'privacy' ? 'Privacy Policy — BazarBondhu' : 'Terms & Conditions — BazarBondhu'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setLegalModal(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-[#F7FAF5] text-[#183B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm text-[#183B2B]/80 leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    BazarBondhu collects only the details required to personally shop for and deliver
                    your groceries in South Banasree, Dhaka—specifically your name, phone/WhatsApp
                    number, residential delivery address, shopping list, preferences, and payment
                    reference details.
                  </p>
                  <p>
                    Your order details, market receipts, and delivery address are accessible only to
                    our shopping coordinators and to you through your private Order ID and phone
                    verification. We never sell or share customer contact data with third-party
                    advertisers.
                  </p>
                  <p>
                    If you wish to update or delete your saved preferences or order contact details,
                    reach our South Banasree desk at <span className="font-mono">{PUBLIC_PHONE_DISPLAY}</span>.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    BazarBondhu operates strictly as a personal grocery shopping service in South
                    Banasree, Dhaka. We do not maintain warehouse grocery inventory; we purchase
                    items from local physical markets on your behalf only after your order and cost
                    estimate are confirmed.
                  </p>
                  <p>
                    Before shopping begins, an itemized estimate (estimated grocery cost, fixed
                    shopping service fee, and delivery fee) is shared for your approval. Final
                    grocery expenses are reconciled strictly against actual market receipts, and any
                    unused advance balance is transparently refunded.
                  </p>
                  <p>
                    Unavailable items are never substituted without your explicit permission based
                    on your chosen substitution preference. Spending will not exceed your approved
                    budget without your prior approval.
                  </p>
                </>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-[#183B2B]/10 bg-[#F7FAF5] flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#087A3E] hover:bg-[#066231] rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
