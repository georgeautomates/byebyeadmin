'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { C, DISPLAY, FONT } from '@/lib/constants';

const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/assessment', label: 'Assess My Fleet' },
  { href: '/contact', label: 'Contact' },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile, { passive: true });
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    fn();
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  // The home page story hero is a night scene for its first half; it asks for
  // the dark bar by dispatching `bba:nav-theme` (see components/fable/StoryHero).
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const fn = (e: Event) => setDark((e as CustomEvent<string>).detail === 'dark');
    window.addEventListener('bba:nav-theme', fn);
    return () => window.removeEventListener('bba:nav-theme', fn);
  }, []);

  return (
    <nav
      style={{
        // Mobile: sticky (keeps its place in the flow on every page, but never
        // scrolls away). It used to be position: relative, so on the homepage
        // it scrolled off the top and the hero's sticky viewport (z-index 99)
        // covered the space for the whole 550vh hero.
        position: isMobile ? 'sticky' : 'fixed',
        top: 0,
        left: isMobile ? undefined : 0,
        right: isMobile ? undefined : 0,
        zIndex: 999,
        background: dark
          ? 'rgba(11,17,32,0.7)'
          : scrolled
            ? 'rgba(245,242,239,0.95)'
            : 'rgba(245,242,239,0.8)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: dark
          ? '1px solid rgba(255,255,255,0.06)'
          : `1px solid ${scrolled ? C.border : 'transparent'}`,
        transition: 'all 0.4s ease',
        padding: '0 24px',
      }}
    >
      <div
        style={{
          maxWidth: 1320,
          margin: '0 auto',
          padding: '0 max(calc(5vw - 24px), 0px)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          height: 60,
        }}
      >
        {/* Logo */}
        <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 2 }}>
          <span style={{ fontFamily: DISPLAY, fontStretch: '72%', textTransform: 'uppercase', fontSize: '1.45rem', fontWeight: 900, color: dark ? '#F5F2EF' : C.text, transition: 'color 0.4s ease' }}>Bye&nbsp;Bye</span>
          <span style={{ fontFamily: DISPLAY, fontStretch: '72%', textTransform: 'uppercase', fontSize: '1.45rem', fontWeight: 900, color: C.accent, marginLeft: 6 }}>Admin</span>
        </Link>

        {/* Desktop nav links */}
        {!isMobile && (
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              const cta = item.href === '/assessment';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  style={{
                    fontFamily: FONT,
                    fontSize: '0.86rem',
                    color: cta
                      ? '#FFFFFF'
                      : dark
                        ? (active ? C.accent : 'rgba(245,242,239,0.78)')
                        : (active ? C.accent : C.textMid),
                    background: cta ? C.accent : 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: cta ? '9px 18px' : '7px 14px',
                    marginLeft: cta ? 10 : 0,
                    borderRadius: 999,
                    fontWeight: cta ? 800 : 700,
                    transition: 'all 0.2s',
                    textDecoration: 'none',
                    order: cta ? 2 : 0,
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        {/* Mobile hamburger button */}
        {isMobile && (
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '11px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 5,
              marginRight: -8,
            }}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? (
              <span style={{ fontFamily: FONT, fontSize: '1.6rem', lineHeight: 1, color: dark ? '#F5F2EF' : C.text, display: 'block', width: 22, textAlign: 'center' }}>×</span>
            ) : (
              <>
                <span style={{ display: 'block', width: 22, height: 2, background: dark ? '#F5F2EF' : C.text, borderRadius: 1 }} />
                <span style={{ display: 'block', width: 22, height: 2, background: dark ? '#F5F2EF' : C.text, borderRadius: 1 }} />
                <span style={{ display: 'block', width: 22, height: 2, background: dark ? '#F5F2EF' : C.text, borderRadius: 1 }} />
              </>
            )}
          </button>
        )}
      </div>

      {/* Mobile menu overlay */}
      {isMobile && menuOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(11,17,32,0.98)',
            zIndex: 998,
            display: 'flex',
            flexDirection: 'column',
            padding: '8px 24px 40px',
            overflowY: 'auto',
          }}
        >
          {NAV_ITEMS.filter((item) => item.href !== '/assessment').map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                style={{
                  fontFamily: FONT,
                  fontSize: '1.15rem',
                  fontWeight: active ? 800 : 600,
                  color: active ? C.accent : '#F5F2EF',
                  textDecoration: 'none',
                  padding: '18px 0',
                  borderBottom: '1px solid rgba(245,242,239,0.08)',
                  display: 'block',
                }}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/assessment"
            onClick={() => setMenuOpen(false)}
            style={{
              display: 'block',
              marginTop: 32,
              background: C.accent,
              color: '#FFFFFF',
              textAlign: 'center',
              padding: '16px',
              borderRadius: 8,
              fontFamily: FONT,
              fontWeight: 700,
              fontSize: '1rem',
              textDecoration: 'none',
            }}
          >
            Assess My Fleet →
          </Link>
        </div>
      )}
    </nav>
  );
}
