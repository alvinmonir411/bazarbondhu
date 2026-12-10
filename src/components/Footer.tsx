import { ASSETS, PUBLIC_PHONE_DISPLAY, buildWhatsAppUrl } from '../lib/assets';
import type { AppRoute } from './Navbar';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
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

  return (
    <footer className="bg-[#064E27] text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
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
            <p className="font-bn text-base text-[#65C41D] mt-3">আপনার বাজার, আমাদের দায়িত্ব।</p>
            <p className="text-sm text-white/75 mt-2.5 leading-relaxed max-w-md">
              A personal grocery shopping assistant serving South Banasree, Dhaka. We hold no
              warehouse stock—every order is hand-picked fresh from local morning markets after
              you approve your estimate and delivered home in the evening.
            </p>
          </div>

          <div className="md:col-span-2 flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-white mb-1">Explore</h3>
            {link('Home', '/')}
            {link('Market Price Catalog', '/catalog')}
            {link('Customer Dashboard', '/dashboard')}
            {link('Services & Fees', '/services')}
            {link('Place Bazar Order', '/order')}
            {link('Track Your Order', '/track')}
          </div>

          <div className="md:col-span-2 flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-white mb-1">Company</h3>
            {link('About Us', '/about')}
            {link('FAQ', '/faq')}
            {link('Contact & WhatsApp', '/contact')}
            {link('Admin Dashboard', '/admin')}
          </div>

          <div className="md:col-span-3">
            <h3 className="text-sm font-semibold text-white mb-3">South Banasree Service Desk</h3>
            <p className="text-sm text-white/75 leading-relaxed">
              Coverage: South Banasree Blocks A–M & Main Road, Dhaka
            </p>
            <p className="text-sm text-white/75 mt-1.5">
              Evening Delivery: 5:00 PM – 9:30 PM
            </p>
            <p className="text-sm font-mono text-white/90 mt-1.5 tabular-nums">
              Phone / WhatsApp: {PUBLIC_PHONE_DISPLAY}
            </p>
            <a
              href={buildWhatsAppUrl('Assalamu Alaikum BazarBondhu, I would like to inquire about placing a grocery order in South Banasree.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center mt-4 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#009A3E] hover:bg-[#007B32] text-white transition-colors whitespace-nowrap"
            >
              Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-white/60">
          <p>© {new Date().getFullYear()} BazarBondhu (বাজারবন্ধু), South Banasree, Dhaka. All rights reserved.</p>
          <p>Transparent receipts · Approved budgets · Zero warehouse inventory</p>
        </div>
      </div>
    </footer>
  );
}
