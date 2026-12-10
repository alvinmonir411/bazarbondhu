import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ASSETS } from '../lib/assets';

export type AppRoute =
  | '/'
  | '/catalog'
  | '/dashboard'
  | '/services'
  | '/order'
  | '/track'
  | '/about'
  | '/faq'
  | '/contact'
  | '/admin';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  marketListCount?: number;
}

const NAV_ITEMS: { label: string; route: AppRoute }[] = [
  { label: 'Market Catalog', route: '/catalog' },
  { label: 'My Dashboard', route: '/dashboard' },
  { label: 'Services', route: '/services' },
  { label: 'Track Order', route: '/track' },
  { label: 'Contact', route: '/contact' },
];

export function Navbar({ currentRoute, onNavigate, marketListCount = 0 }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F4FAF2]/95 backdrop-blur-sm border-b border-[#064E27]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Logo + Single-line Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#064E27] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009A3E] rounded"
        >
          <img
            src={ASSETS.brandLogo}
            alt="BazarBondhu logo"
            className="w-10 h-10 object-contain shrink-0"
          />
          <span>BazarBondhu</span>
        </a>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#064E27]/75"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.route);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active
                    ? 'text-[#009A3E] border-[#009A3E] font-semibold'
                    : 'border-transparent hover:text-[#064E27] hover:border-[#064E27]/25'
                }`}
              >
                {item.label}
                {item.route === '/catalog' && marketListCount > 0 ? ` (${marketListCount})` : ''}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA + mobile drawer button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('/order')}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009A3E]"
          >
            Place Order
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#064E27]/15 text-[#064E27] hover:bg-[#064E27]/5 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#064E27]/10 bg-white px-4 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            <button
              type="button"
              onClick={() => handleNav('/')}
              className={`text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                currentRoute === '/' ? 'bg-[#F4FAF2] text-[#009A3E] font-semibold' : 'text-[#064E27]'
              }`}
            >
              Home
            </button>
            {NAV_ITEMS.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                  currentRoute === item.route
                    ? 'bg-[#F4FAF2] text-[#009A3E] font-semibold'
                    : 'text-[#064E27]'
                }`}
              >
                {item.label}
                {item.route === '/catalog' && marketListCount > 0 ? ` (${marketListCount})` : ''}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav('/about')}
              className={`text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                currentRoute === '/about' ? 'bg-[#F4FAF2] text-[#009A3E] font-semibold' : 'text-[#064E27]'
              }`}
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => handleNav('/faq')}
              className={`text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                currentRoute === '/faq' ? 'bg-[#F4FAF2] text-[#009A3E] font-semibold' : 'text-[#064E27]'
              }`}
            >
              FAQ
            </button>
            <div className="pt-2 mt-2 border-t border-[#064E27]/10">
              <button
                type="button"
                onClick={() => handleNav('/admin')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-[#064E27]/70 hover:text-[#064E27] min-h-[44px]"
              >
                Team & Admin Dashboard
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
