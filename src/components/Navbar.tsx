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
  onJumpToHowItWorks?: () => void;
  marketListCount?: number;
}

type NavLinkItem =
  | { kind: 'route'; label: string; route: AppRoute }
  | { kind: 'section'; label: string; href: string };

const PRIMARY_NAV: NavLinkItem[] = [
  { kind: 'route', label: 'Home', route: '/' },
  { kind: 'section', label: 'How It Works', href: '/#how-it-works' },
  { kind: 'route', label: 'Our Services', route: '/services' },
  { kind: 'route', label: 'About Us', route: '/about' },
  { kind: 'route', label: 'Contact', route: '/contact' },
];

export function Navbar({
  currentRoute,
  onNavigate,
  onJumpToHowItWorks,
  marketListCount = 0,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleRoute = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const handleHowItWorks = () => {
    setMobileOpen(false);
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
    <header className="sticky top-0 z-40 bg-[#F7FAF5]/95 backdrop-blur-md border-b border-[#183B2B]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Logo + Single-line Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleRoute('/');
          }}
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#183B2B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087A3E] rounded"
        >
          <img
            src={ASSETS.brandLogo}
            alt="BazarBondhu logo"
            className="w-9 h-9 object-contain shrink-0"
          />
          <span>BazarBondhu</span>
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#183B2B]/75"
        >
          {PRIMARY_NAV.map((item) => {
            if (item.kind === 'section') {
              return (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleHowItWorks();
                  }}
                  className="whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 border-transparent hover:text-[#183B2B] hover:border-[#087A3E]/40"
                >
                  {item.label}
                </a>
              );
            }

            const active = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => {
                  e.preventDefault();
                  handleRoute(item.route);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active
                    ? 'text-[#087A3E] border-[#087A3E] font-semibold'
                    : 'border-transparent hover:text-[#183B2B] hover:border-[#087A3E]/40'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA + mobile hamburger button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleRoute('/order')}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#087A3E] hover:bg-[#066231] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087A3E]"
          >
            Start Your Bazar
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#183B2B]/15 text-[#183B2B] hover:bg-[#183B2B]/5 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Hamburger Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#183B2B]/10 bg-white px-4 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {PRIMARY_NAV.map((item) => {
              if (item.kind === 'section') {
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={handleHowItWorks}
                    className="text-left px-3 py-3 rounded-lg text-sm font-medium text-[#183B2B] hover:bg-[#F7FAF5] min-h-[44px] cursor-pointer"
                  >
                    {item.label}
                  </button>
                );
              }
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleRoute(item.route)}
                  className={`text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                    active ? 'bg-[#F7FAF5] text-[#087A3E] font-semibold' : 'text-[#183B2B] hover:bg-[#F7FAF5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <div className="pt-2 mt-2 border-t border-[#183B2B]/10 space-y-1">
              <button
                type="button"
                onClick={() => handleRoute('/track')}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                  currentRoute === '/track' ? 'bg-[#F7FAF5] text-[#087A3E] font-semibold' : 'text-[#183B2B]/80'
                }`}
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={() => handleRoute('/dashboard')}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                  currentRoute === '/dashboard' ? 'bg-[#F7FAF5] text-[#087A3E] font-semibold' : 'text-[#183B2B]/80'
                }`}
              >
                My Dashboard
              </button>
              <button
                type="button"
                onClick={() => handleRoute('/catalog')}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                  currentRoute === '/catalog' ? 'bg-[#F7FAF5] text-[#087A3E] font-semibold' : 'text-[#183B2B]/80'
                }`}
              >
                Market Price Guide{marketListCount > 0 ? ` (${marketListCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleRoute('/faq')}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                  currentRoute === '/faq' ? 'bg-[#F7FAF5] text-[#087A3E] font-semibold' : 'text-[#183B2B]/80'
                }`}
              >
                FAQ
              </button>
              <button
                type="button"
                onClick={() => handleRoute('/admin')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-[#183B2B]/65 hover:text-[#183B2B] min-h-[44px] cursor-pointer"
              >
                Admin Dashboard
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
