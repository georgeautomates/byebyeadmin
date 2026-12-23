import Link from 'next/link';
import { C, DISPLAY, FONT, MONO } from '@/lib/constants';

const FOOTER_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/assessment', label: 'Assess My Fleet' },
  { href: '/contact', label: 'Contact' },
];

export function Footer() {
  return (
    <footer style={{ background: C.bgDark, borderTop: '1px solid rgba(245,242,239,0.1)', padding: '56px max(5vw, 24px) 36px' }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 28 }}>
          <div>
            <div style={{ fontFamily: DISPLAY, fontStretch: '66%', textTransform: 'uppercase', fontWeight: 900, fontSize: 'clamp(2.6rem, 7vw, 5rem)', lineHeight: 0.9, color: '#F5F2EF' }}>
              Bye Bye <span style={{ color: C.accent }}>Admin</span>
            </div>
            <div style={{ color: 'rgba(245,242,239,0.6)', fontSize: '1rem', marginTop: 14, fontFamily: FONT }}>
              AI automation for UK haulage operations
            </div>
          </div>
          <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                style={{ color: 'rgba(245,242,239,0.78)', fontSize: '0.95rem', fontWeight: 700, textDecoration: 'none', fontFamily: FONT }}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid rgba(245,242,239,0.1)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontFamily: MONO, fontSize: '0.76rem', letterSpacing: '0.08em', color: 'rgba(245,242,239,0.5)' }}>
          <a href="mailto:george@byebyeadmin.com" style={{ color: 'inherit', textDecoration: 'none' }}>george@byebyeadmin.com</a>
          <span>Kent, UK</span>
        </div>
      </div>
    </footer>
  );
}
