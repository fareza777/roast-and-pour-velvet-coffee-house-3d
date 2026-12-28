import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { COLORS, FONTS, GOLD_TEXT_STYLE } from '../theme';

/**
 * Exact 1024x500 Google Play Store Feature Graphic Banner
 * High-contrast sunlit walnut left typography zone + ultra-sharp right barista hero bar showcase.
 */
export const FeatureBanner: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.espressoDark, overflow: 'hidden' }}>
      {/* Hero Studio 3D Barista Artwork (Right 62% Showcase, Left 38% Sunlit Walnut Slats) */}
      <Img
        src={staticFile('feature_banner_art.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '72% center',
          filter: 'contrast(1.06) saturate(1.12)',
        }}
      />

      {/* Sculpted Warm Espresso Gradient Vignette strictly over Left Typography Canvas */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(92deg, rgba(18, 9, 4, 0.90) 0%, rgba(24, 13, 6, 0.78) 32%, rgba(24, 13, 6, 0.28) 54%, rgba(24, 13, 6, 0.0) 74%)',
        }}
      />

      {/* Subtle Warm Golden Sunbeam Glow */}
      <div
        style={{
          position: 'absolute',
          left: -60,
          top: -80,
          width: 480,
          height: 360,
          background: 'radial-gradient(circle, rgba(252, 206, 112, 0.24) 0%, rgba(252, 206, 112, 0) 70%)',
        }}
      />

      {/* Crisp Left Brand & Hook Stack */}
      <div
        style={{
          position: 'absolute',
          left: 44,
          top: 38,
          bottom: 36,
          width: 465,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Top Row: Mini App Icon + Studio Eyebrow */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Img
            src={staticFile('app_icon.png')}
            style={{
              width: 68,
              height: 68,
              borderRadius: 17,
              border: '2.5px solid #F4CF7B',
              boxShadow: '0 10px 24px rgba(0, 0, 0, 0.55)',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: '0.20em',
                color: '#F5CE7A',
                textTransform: 'uppercase',
              }}
            >
              F7 DEVELOPER · 3D BARISTA SIM
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '4px 11px',
                borderRadius: 99,
                background: 'rgba(30, 107, 58, 0.88)',
                border: '1px solid rgba(140, 232, 158, 0.55)',
                width: 'fit-content',
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: '0.09em',
                  color: '#F2FFF4',
                }}
              >
                ★ 100% HALAL · PURE BARISTA ASMR
              </span>
            </div>
          </div>
        </div>

        {/* Center Hero Typography */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: 70,
              fontWeight: 900,
              lineHeight: 0.94,
              letterSpacing: '-0.015em',
              ...GOLD_TEXT_STYLE,
            }}
          >
            ROAST
            <br />
            &amp; POUR
          </div>
          <div
            style={{
              marginTop: 8,
              fontFamily: FONTS.sans,
              fontSize: 21,
              fontWeight: 800,
              letterSpacing: '0.16em',
              color: '#FFF6E4',
              textShadow: '0 4px 14px rgba(0, 0, 0, 0.65)',
            }}
          >
            VELVET COFFEE HOUSE 3D
          </div>
          <div
            style={{
              marginTop: 6,
              fontFamily: FONTS.sans,
              fontSize: 15,
              fontWeight: 600,
              color: 'rgba(255, 240, 212, 0.88)',
              lineHeight: 1.35,
              maxWidth: 420,
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.6)',
            }}
          >
            Grind, Pull 9.0 Bar Espresso, Swirl Latte Art &amp; Pour Matcha &amp; Arabic Qahwa
          </div>
        </div>

        {/* Bottom Feature Badges Strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {[
            { label: '52 DRINKS', bg: 'linear-gradient(135deg, #F5D281, #C58B2A)', fg: '#231305' },
            { label: '5 ICONIC CAFÉS', bg: 'rgba(255, 247, 232, 0.16)', fg: '#FFF6E5' },
            { label: 'ZERO MUSIC · ASMR', bg: 'rgba(255, 247, 232, 0.16)', fg: '#FFF6E5' },
          ].map((b) => (
            <div
              key={b.label}
              style={{
                padding: '7px 13px',
                borderRadius: 99,
                background: b.bg,
                border: '1px solid rgba(246, 206, 118, 0.55)',
                fontFamily: FONTS.sans,
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: '0.07em',
                color: b.fg,
                boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
              }}
            >
              {b.label}
            </div>
          ))}
        </div>
      </div>

      {/* Subtle Crisp Inner Gold Border Hairline */}
      <div
        style={{
          position: 'absolute',
          inset: 10,
          borderRadius: 10,
          border: '1.5px solid rgba(248, 212, 130, 0.34)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
