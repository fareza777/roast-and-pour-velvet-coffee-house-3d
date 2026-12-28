import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { FloatingBokeh, PhoneMockup } from '../components/PhoneMockup';
import { COLORS, FONTS, GOLD_TEXT_STYLE } from '../theme';

export type PosterIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

interface PosterHeaderProps {
  eyebrow: string;
  line1: string;
  line2: string;
  subtitle: string;
  eyebrowBg?: string;
  eyebrowBorder?: string;
  eyebrowColor?: string;
  lightTitle?: boolean;
}

const PosterHeader: React.FC<PosterHeaderProps> = ({
  eyebrow,
  line1,
  line2,
  subtitle,
  eyebrowBg = 'rgba(30, 107, 58, 0.90)',
  eyebrowBorder = 'rgba(136, 232, 156, 0.58)',
  eyebrowColor = '#F3FFF5',
  lightTitle = true,
}) => (
  <div
    style={{
      position: 'absolute',
      top: 66,
      left: 56,
      right: 56,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      zIndex: 20,
    }}
  >
    <div
      style={{
        padding: '10px 24px',
        borderRadius: 999,
        background: eyebrowBg,
        border: `2px solid ${eyebrowBorder}`,
        fontFamily: FONTS.sans,
        fontSize: 22,
        fontWeight: 900,
        letterSpacing: '0.16em',
        color: eyebrowColor,
        textTransform: 'uppercase',
        boxShadow: '0 10px 24px rgba(0, 0, 0, 0.30)',
        marginBottom: 20,
      }}
    >
      {eyebrow}
    </div>
    <div
      style={{
        fontFamily: FONTS.display,
        fontSize: 96,
        fontWeight: 900,
        lineHeight: 0.95,
        letterSpacing: '-0.02em',
        color: lightTitle ? '#FFF9EE' : '#261408',
        textShadow: lightTitle
          ? '0 10px 30px rgba(15, 7, 2, 0.55)'
          : '0 4px 12px rgba(255, 245, 224, 0.7)',
      }}
    >
      {line1}
      <br />
      <span style={lightTitle ? GOLD_TEXT_STYLE : { color: '#9E6212' }}>{line2}</span>
    </div>
    <div
      style={{
        marginTop: 18,
        fontFamily: FONTS.sans,
        fontSize: 31,
        fontWeight: 700,
        color: lightTitle ? 'rgba(255, 242, 218, 0.92)' : 'rgba(54, 30, 14, 0.85)',
        lineHeight: 1.25,
        maxWidth: 880,
        textShadow: lightTitle ? '0 4px 14px rgba(0,0,0,0.45)' : 'none',
      }}
    >
      {subtitle}
    </div>
  </div>
);

const FloatingPill: React.FC<{
  label: string;
  sub?: string;
  style?: React.CSSProperties;
  variant?: 'gold' | 'emerald' | 'dark' | 'cream';
}> = ({ label, sub, style, variant = 'gold' }) => {
  const palette = {
    gold: {
      bg: 'linear-gradient(135deg, #FBE29D 0%, #D49A37 100%)',
      fg: '#251305',
      border: '2.5px solid #FFF3CE',
    },
    emerald: {
      bg: 'linear-gradient(135deg, #277843 0%, #154A28 100%)',
      fg: '#F4FFF5',
      border: '2.5px solid #86E69A',
    },
    dark: {
      bg: 'rgba(20, 13, 9, 0.90)',
      fg: '#FCE5AE',
      border: '2px solid rgba(244, 198, 108, 0.65)',
    },
    cream: {
      bg: 'rgba(255, 249, 238, 0.95)',
      fg: '#2B1609',
      border: '2.5px solid #D9A54A',
    },
  }[variant];

  return (
    <div
      style={{
        padding: sub ? '14px 24px' : '12px 22px',
        borderRadius: 22,
        background: palette.bg,
        color: palette.fg,
        border: palette.border,
        boxShadow: '0 22px 46px rgba(12, 6, 2, 0.42)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        zIndex: 30,
        ...style,
      }}
    >
      <div
        style={{
          fontFamily: FONTS.sans,
          fontSize: 24,
          fontWeight: 900,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </div>
      {sub && (
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 17,
            fontWeight: 700,
            opacity: 0.85,
            marginTop: 2,
            whiteSpace: 'nowrap',
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
};

export const StorePoster: React.FC<{ index: PosterIndex }> = ({ index }) => {
  const frame = useCurrentFrame();
  const breathe = Math.sin(frame * 0.08) * 6;

  // === POSTER 1: HERO HOOK — POUR PURE PERFECTION ===
  if (index === 1) {
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 75% 22%, #6D421C 0%, #341D0F 44%, #180D07 100%)',
          overflow: 'hidden',
        }}
      >
        {/* Subtle Sunlit Warm Diagonal Light Shafts */}
        <div
          style={{
            position: 'absolute',
            inset: -120,
            background:
              'repeating-linear-gradient(122deg, rgba(255, 224, 150, 0.09) 0px, rgba(255, 224, 150, 0.09) 55px, transparent 55px, transparent 145px)',
          }}
        />
        <FloatingBokeh frame={frame + 18} width={1080} height={1920} count={24} />

        <PosterHeader
          eyebrow="★ #1 3D SPECIALTY BARISTA SIM"
          line1="POUR PURE"
          line2="PERFECTION"
          subtitle="Grind, Extract, Froth & Swirl 52 Halal Specialty Drinks in 60 FPS 3D"
        />

        {/* Hero 3D Tilted Flagship Phone */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -60,
            transform: `translateX(-52%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_03_latte_pour.png"
            width={680}
            height={1435}
            rotateZ={-4.5}
            rotateY={9}
            rotateX={4}
            sheenProgress={0.35}
            glowColor="rgba(255, 198, 96, 0.45)"
          />
        </div>

        {/* Pop-out Nano Banana PERFECT POUR! Callout Banner */}
        <Img
          src={staticFile('gui/badge_perfect_pour.png')}
          style={{
            position: 'absolute',
            right: 28,
            top: 560,
            width: 390,
            transform: 'rotate(7deg)',
            filter: 'drop-shadow(0 24px 40px rgba(10, 5, 2, 0.6))',
            zIndex: 35,
          }}
        />

        {/* Floating App Icon Badge Bottom-Left */}
        <div
          style={{
            position: 'absolute',
            left: 44,
            bottom: 84,
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            padding: '14px 26px 14px 14px',
            borderRadius: 28,
            background: 'rgba(20, 11, 6, 0.90)',
            border: '2.5px solid #ECC067',
            boxShadow: '0 24px 52px rgba(0,0,0,0.55)',
            zIndex: 40,
          }}
        >
          <Img
            src={staticFile('app_icon.png')}
            style={{ width: 92, height: 92, borderRadius: 22, border: '2px solid #FBE19C' }}
          />
          <div>
            <div style={{ fontFamily: FONTS.display, fontSize: 30, fontWeight: 900, color: '#FFF4DA' }}>
              ROAST &amp; POUR
            </div>
            <div style={{ fontFamily: FONTS.sans, fontSize: 18, fontWeight: 800, color: '#F2C56A', letterSpacing: '0.09em' }}>
              VELVET COFFEE HOUSE 3D
            </div>
          </div>
        </div>

        <FloatingPill
          label="1-FINGER TACTILE CRAFT"
          sub="Zero Music · Pure Barista ASMR"
          variant="gold"
          style={{ position: 'absolute', left: 44, top: 610, transform: 'rotate(-5deg)' }}
        />
      </AbsoluteFill>
    );
  }

  // === POSTER 2: NAIL THE 9.0 BAR PULL ===
  if (index === 2) {
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 24% 30%, #7C4A1D 0%, #3A1F0E 48%, #160B06 100%)',
          overflow: 'hidden',
        }}
      >
        <FloatingBokeh frame={frame + 42} width={1080} height={1920} count={20} color="rgba(255, 200, 92, 0.5)" />

        <PosterHeader
          eyebrow="CALIBRATED BRASS ESPRESSO RIG"
          line1="NAIL THE"
          line2="9.0 BAR PULL"
          subtitle="Hit the Emerald Sweet Spot for Tiger-Striped Velvet Crema & Bullseye Zoom"
          eyebrowBg="linear-gradient(135deg, #D99B34, #9E6614)"
          eyebrowBorder="#FCE39E"
          eyebrowColor="#231204"
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -75,
            transform: `translateX(-48%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_02_extract_9bar.png"
            width={675}
            height={1425}
            rotateZ={3.8}
            rotateY={-8}
            rotateX={4}
            sheenProgress={0.62}
            glowColor="rgba(246, 186, 78, 0.45)"
          />
        </div>

        {/* Enlarged Pop-Out Animated Brass 9.0 Bar Pressure Dial */}
        <div
          style={{
            position: 'absolute',
            left: 34,
            top: 635,
            width: 318,
            height: 318,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,222,140,0.35), transparent 72%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            filter: 'drop-shadow(0 28px 46px rgba(10, 5, 2, 0.65))',
            zIndex: 35,
          }}
        >
          <Img src={staticFile('gui/gauge_brass.png')} style={{ width: 296, height: 296, objectFit: 'contain' }} />
          {/* Red Calibration Needle locked cleanly on 9.0 Bar Emerald Bullseye! */}
          <div
            style={{
              position: 'absolute',
              width: 10,
              height: 104,
              top: 60,
              left: '50%',
              marginLeft: -5,
              borderRadius: 6,
              background: 'linear-gradient(180deg, #D43422 0%, #2D180E 100%)',
              transformOrigin: '50% 99px',
              transform: 'rotate(54deg)',
              boxShadow: '0 4px 10px rgba(0,0,0,0.45)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 35%, #FFF0B8, #9A6518)',
              border: '2px solid #3B220B',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 58,
              padding: '4px 14px',
              borderRadius: 99,
              background: '#1E6B3A',
              color: '#F4FFF6',
              fontFamily: FONTS.sans,
              fontSize: 20,
              fontWeight: 900,
              border: '1.5px solid #96F0A8',
            }}
          >
            9.0 BAR!
          </div>
        </div>

        <Img
          src={staticFile('gui/badge_velvet_crema.png')}
          style={{
            position: 'absolute',
            right: 22,
            bottom: 140,
            width: 390,
            transform: 'rotate(-6deg)',
            filter: 'drop-shadow(0 24px 36px rgba(0, 0, 0, 0.65))',
            zIndex: 35,
          }}
        />

        <FloatingPill
          label="+20% BULLSEYE BONUS"
          sub="Micro Hit-Stop & Haptic Detents"
          variant="emerald"
          style={{ position: 'absolute', right: 40, top: 585, transform: 'rotate(4deg)' }}
        />
      </AbsoluteFill>
    );
  }

  // === POSTER 3: SWIRL ARTISAN LATTE ART ===
  if (index === 3) {
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 25%, #F6E6CA 0%, #DFC39B 55%, #B88F5E 100%)',
          overflow: 'hidden',
        }}
      >
        <FloatingBokeh frame={frame + 64} width={1080} height={1920} count={16} color="rgba(255, 250, 236, 0.72)" />

        <PosterHeader
          eyebrow="52° OVER-THE-RIM BARISTA POV"
          line1="SWIRL ARTISAN"
          line2="LATTE ART"
          subtitle="Wiggle Left & Right to Bloom Rosetta, Tulip & Swirl Leaf Microfoam"
          eyebrowBg="#2C180C"
          eyebrowBorder="#E2AC4C"
          eyebrowColor="#FCE2A0"
          lightTitle={false}
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -70,
            transform: `translateX(-58%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_03_latte_pour.png"
            width={655}
            height={1385}
            rotateZ={-3.5}
            rotateY={7}
            sheenProgress={0.42}
            glowColor="rgba(166, 102, 28, 0.35)"
          />
        </div>

        {/* Circular Brass-Rimmed Glass Magnifier Zoom Loupe focused straight on the blooming Latte Art! */}
        <div
          style={{
            position: 'absolute',
            right: 36,
            top: 690,
            width: 390,
            height: 390,
            borderRadius: '50%',
            padding: 11,
            background: 'linear-gradient(145deg, #FFF3CC, #C48A2B, #7B4E12, #F3CF7A)',
            boxShadow: '0 32px 68px rgba(32, 16, 5, 0.52)',
            zIndex: 35,
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              overflow: 'hidden',
              position: 'relative',
              background: '#2E1B10',
            }}
          >
            <Img
              src={staticFile('shots/promo_03_latte_pour.png')}
              style={{
                width: '235%',
                height: '235%',
                objectFit: 'cover',
                position: 'absolute',
                left: '-62%',
                top: '-74%',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                boxShadow: 'inset 0 12px 26px rgba(255, 250, 238, 0.35), inset 0 -14px 28px rgba(20, 10, 4, 0.35)',
              }}
            />
          </div>
          <div
            style={{
              position: 'absolute',
              bottom: -20,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 22px',
              borderRadius: 99,
              background: '#251409',
              border: '2px solid #F0C46B',
              color: '#FCE3A4',
              fontFamily: FONTS.sans,
              fontSize: 20,
              fontWeight: 900,
              whiteSpace: 'nowrap',
            }}
          >
            REAL-TIME SWIRL SHADER
          </div>
        </div>

        {/* 3 Halal Botanical Pattern Badges Stacked Right */}
        <div
          style={{
            position: 'absolute',
            right: 46,
            bottom: 120,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            zIndex: 35,
          }}
        >
          {[
            { name: '🌿 ROSETTA LEAF', active: true },
            { name: '🌷 3-PETAL TULIP', active: true },
            { name: '✿ SWIRL FERN', active: true },
          ].map((m) => (
            <div
              key={m.name}
              style={{
                padding: '13px 24px',
                borderRadius: 18,
                background: 'rgba(255, 250, 240, 0.94)',
                border: '2.5px solid #C89033',
                color: '#291508',
                fontFamily: FONTS.sans,
                fontSize: 22,
                fontWeight: 900,
                boxShadow: '0 14px 28px rgba(32, 16, 5, 0.25)',
              }}
            >
              {m.name}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  // === POSTER 4: DROP CRYSTAL ICE & CEREMONIAL MATCHA ===
  if (index === 4) {
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 78% 28%, #2E7B46 0%, #154527 52%, #0B2515 100%)',
          overflow: 'hidden',
        }}
      >
        <FloatingBokeh frame={frame + 88} width={1080} height={1920} count={24} color="rgba(164, 245, 178, 0.45)" />

        <PosterHeader
          eyebrow="KYOTO CEREMONIAL UJI MATCHA"
          line1="DROP CRYSTAL"
          line2="ICE & MATCHA"
          subtitle="Whisk Jade Microfoam with 32-Tine Bamboo Chasen & Splash Beveled Ice"
          eyebrowBg="linear-gradient(135deg, #F6D27E, #C58A29)"
          eyebrowBorder="#FFF2C6"
          eyebrowColor="#211204"
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -75,
            transform: `translateX(-44%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_04_iced_matcha.png"
            width={660}
            height={1395}
            rotateZ={3.5}
            rotateY={-8}
            sheenProgress={0.55}
            glowColor="rgba(116, 232, 138, 0.45)"
          />
        </div>

        {/* Circular Inset Showcase: Bamboo Chasen W-Whisking inside Chawan! */}
        <div
          style={{
            position: 'absolute',
            left: 34,
            top: 660,
            width: 340,
            height: 340,
            borderRadius: '50%',
            padding: 10,
            background: 'linear-gradient(145deg, #A4F2B2, #2B7D44, #FCE09B)',
            boxShadow: '0 28px 56px rgba(4, 18, 8, 0.62)',
            zIndex: 35,
          }}
        >
          <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', position: 'relative' }}>
            <Img
              src={staticFile('shots/promo_05_matcha_whisk.png')}
              style={{
                width: '190%',
                height: '190%',
                objectFit: 'cover',
                position: 'absolute',
                left: '-45%',
                top: '-48%',
              }}
            />
          </div>
          <div
            style={{
              position: 'absolute',
              bottom: -18,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 20px',
              borderRadius: 99,
              background: '#0F361E',
              border: '2px solid #8CE89E',
              color: '#EEFFF1',
              fontFamily: FONTS.sans,
              fontSize: 19,
              fontWeight: 900,
              whiteSpace: 'nowrap',
            }}
          >
            BAMBOO CHASEN W-WHISK
          </div>
        </div>

        <FloatingPill
          label="PHYSICAL ICE BUOYANCY"
          sub="Chilled Glass Condensation"
          variant="cream"
          style={{ position: 'absolute', left: 38, bottom: 130, transform: 'rotate(-4deg)' }}
        />

        <Img
          src={staticFile('icons/drink_20.png')}
          style={{
            position: 'absolute',
            right: 26,
            top: 560,
            width: 190,
            height: 190,
            filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.5))',
            transform: 'rotate(9deg)',
            zIndex: 36,
          }}
        />
      </AbsoluteFill>
    );
  }

  // === POSTER 5: POUR GOLDEN ARABIC QAHWA ===
  if (index === 5) {
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 28% 24%, #9C5324 0%, #502611 48%, #1C0D06 100%)',
          overflow: 'hidden',
        }}
      >
        <FloatingBokeh frame={frame + 110} width={1080} height={1920} count={22} color="rgba(255, 212, 114, 0.55)" />

        <PosterHeader
          eyebrow="100% HALAL HERITAGE BREWING"
          line1="POUR GOLDEN"
          line2="ARABIC QAHWA"
          subtitle="Hammered Brass Dallah, Green Cardamom Aroma & Terracotta Finjan"
          eyebrowBg="linear-gradient(135deg, #F6CF75, #BA7E1E)"
          eyebrowBorder="#FFF4D0"
          eyebrowColor="#241204"
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -70,
            transform: `translateX(-52%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_06_qahwa_pour.png"
            width={680}
            height={1435}
            rotateZ={-3.5}
            rotateY={8}
            sheenProgress={0.48}
            glowColor="rgba(255, 192, 74, 0.5)"
          />
        </div>

        <FloatingPill
          label="HAMMERED BRASS DALLAH"
          sub="Spiral Bloom & Golden Ripples"
          variant="gold"
          style={{ position: 'absolute', right: 34, top: 585, transform: 'rotate(5deg)' }}
        />

        <FloatingPill
          label="★ 100% HALAL RECIPES"
          sub="Qahwa · Saffron Tea · Spiced Chai"
          variant="dark"
          style={{ position: 'absolute', left: 38, bottom: 115, transform: 'rotate(-3deg)' }}
        />

        <Img
          src={staticFile('icons/drink_18.png')}
          style={{
            position: 'absolute',
            right: 26,
            bottom: 130,
            width: 225,
            height: 225,
            filter: 'drop-shadow(0 20px 36px rgba(0,0,0,0.55))',
            transform: 'rotate(-6deg)',
            zIndex: 36,
          }}
        />
      </AbsoluteFill>
    );
  }

  // === POSTER 6: SCOOP VELVET AFFOGATO · 52 VESSELS ===
  if (index === 6) {
    const iconFan = [
      { src: 'icons/drink_01.png', rot: -16, y: 18 },
      { src: 'icons/drink_05.png', rot: -8, y: 4 },
      { src: 'icons/drink_16.png', rot: 0, y: -8 },
      { src: 'icons/drink_20.png', rot: 8, y: 4 },
      { src: 'icons/drink_36.png', rot: 16, y: 18 },
    ];
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #F4EFE4 0%, #DFD5C3 56%, #B4A288 100%)',
          overflow: 'hidden',
        }}
      >
        <PosterHeader
          eyebrow="360° STUDIO SHOWCASE MODE"
          line1="SCOOP VELVET"
          line2="AFFOGATO"
          subtitle="52 Sculpted Ceramic & Borosilicate Vessels · Halal Pistachio Gelato"
          eyebrowBg="#1D5F36"
          eyebrowBorder="#90E6A0"
          eyebrowColor="#F2FFF4"
          lightTitle={false}
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 475,
            transform: `translateX(-50%) translateY(${breathe}px)`,
            zIndex: 12,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_07_affogato_clean.png"
            width={630}
            height={1170}
            rotateZ={0}
            rotateX={5}
            sheenProgress={0.32}
            glowColor="rgba(96, 168, 76, 0.35)"
          />
        </div>

        <FloatingPill
          label="360° DRAG TO INSPECT"
          sub="Hide UI Clean Photo Mode"
          variant="dark"
          style={{ position: 'absolute', right: 34, top: 565, transform: 'rotate(5deg)' }}
        />

        {/* Bottom Fan of 5 Hand-Painted Specialty Drink Icons */}
        <div
          style={{
            position: 'absolute',
            left: 34,
            right: 34,
            bottom: 48,
            padding: '18px 20px',
            borderRadius: 34,
            background: 'rgba(28, 16, 9, 0.90)',
            border: '2.5px solid #E8BA5D',
            boxShadow: '0 24px 52px rgba(18, 10, 4, 0.45)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            zIndex: 35,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            {iconFan.map((ic) => (
              <Img
                key={ic.src}
                src={staticFile(ic.src)}
                style={{
                  width: 148,
                  height: 148,
                  objectFit: 'contain',
                  transform: `rotate(${ic.rot}deg) translateY(${ic.y}px)`,
                  filter: 'drop-shadow(0 12px 18px rgba(0,0,0,0.45))',
                }}
              />
            ))}
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 23,
              fontWeight: 900,
              letterSpacing: '0.14em',
              color: '#FBE19E',
              marginTop: 4,
            }}
          >
            52 UNIQUE HALAL SPECIALTY RECIPES TO MASTER
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // === POSTER 7: PURE BARISTA ASMR · LIGHT & DARK MODE ===
  if (index === 7) {
    return (
      <AbsoluteFill
        style={{
          background: 'linear-gradient(150deg, #1E1824 0%, #16110E 48%, #2C190C 100%)',
          overflow: 'hidden',
        }}
      >
        {/* Warm Amber Pendant Halo Glow */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 480,
            transform: 'translateX(-50%)',
            width: 900,
            height: 900,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255, 174, 72, 0.30) 0%, rgba(255, 174, 72, 0) 68%)',
          }}
        />
        <FloatingBokeh frame={frame + 135} width={1080} height={1920} count={26} color="rgba(255, 184, 88, 0.55)" />

        <PosterHeader
          eyebrow="ZERO MUSIC · 3D BINAURAL FOLEY"
          line1="PURE BARISTA"
          line2="ASMR MODE"
          subtitle="Switch Instantly Between Sunlit Morning Light & Cozy Rainy Dark Mode"
          eyebrowBg="rgba(255, 174, 72, 0.22)"
          eyebrowBorder="#FFBE63"
          eyebrowColor="#FFE2A8"
        />

        {/* Secondary Morning Light Mode Phone Tucked Left */}
        <div
          style={{
            position: 'absolute',
            left: -42,
            bottom: 130,
            zIndex: 10,
            opacity: 0.94,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_01_grind.png"
            width={500}
            height={1060}
            rotateZ={-9}
            rotateY={12}
            sheenProgress={0.22}
            glowColor="rgba(255, 224, 152, 0.25)"
          />
        </div>

        {/* Hero Rainy Evening Dark Mode Pour Phone Front-Right */}
        <div
          style={{
            position: 'absolute',
            right: 28,
            bottom: -55,
            transform: `translateY(${breathe}px)`,
            zIndex: 18,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_10_darkmode_pour.png"
            width={645}
            height={1360}
            rotateZ={3.5}
            rotateY={-7}
            sheenProgress={0.58}
            darkBezel
            glowColor="rgba(255, 166, 62, 0.52)"
          />
        </div>

        {/* Tactile Acoustic ASMR Sound Chips */}
        <div
          style={{
            position: 'absolute',
            left: 38,
            bottom: 68,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            maxWidth: 460,
            zIndex: 35,
          }}
        >
          {['☕ BURR GRIND', '💨 STEAM HISS', '🧊 ICE CLINK', '🌧 SOFT RAIN'].map((tag) => (
            <div
              key={tag}
              style={{
                padding: '11px 18px',
                borderRadius: 16,
                background: 'rgba(18, 12, 8, 0.92)',
                border: '2px solid rgba(255, 188, 92, 0.65)',
                color: '#FFE6B3',
                fontFamily: FONTS.sans,
                fontSize: 20,
                fontWeight: 900,
                boxShadow: '0 12px 24px rgba(0,0,0,0.55)',
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  // === POSTER 8: BUILD 5 ICONIC CAFÉS & UPGRADE GEAR ===
  const venues = [
    { icon: 'icons/venue_01.png', label: 'Corner Kiosk' },
    { icon: 'icons/venue_02.png', label: 'Hinoki Tea House' },
    { icon: 'icons/venue_03.png', label: 'Glasshouse' },
    { icon: 'icons/venue_04.png', label: 'Coastal Bar' },
    { icon: 'icons/venue_05.png', label: 'Grand Flagship' },
  ];

  return (
    <AbsoluteFill
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #613B1D 0%, #2C180C 52%, #140A05 100%)',
        overflow: 'hidden',
      }}
    >
      <FloatingBokeh frame={frame + 160} width={1080} height={1920} count={22} />

      <PosterHeader
        eyebrow="DEEP BARISTA PROGRESSION"
        line1="BUILD 5"
        line2="ICONIC CAFÉS"
        subtitle="Upgrade Dual-Boiler Gear, Roast Lab Lots, Bar Decor & Offline Cold Brew"
      />

      {/* Secondary Menu 52 Phone Tucked Right */}
      <div style={{ position: 'absolute', right: -30, top: 530, zIndex: 10 }}>
        <PhoneMockup
          shotSrc="shots/promo_08b_menu52_light.png"
          width={500}
          height={1060}
          rotateZ={8}
          rotateY={-10}
          sheenProgress={0.62}
        />
      </div>

      {/* Primary Upgrades & Gear Phone Front-Left */}
      <div
        style={{
          position: 'absolute',
          left: 34,
          top: 475,
          transform: `translateY(${breathe}px)`,
          zIndex: 16,
        }}
      >
        <PhoneMockup
          shotSrc="shots/promo_08_upgrades_light.png"
          width={590}
          height={1160}
          rotateZ={-3}
          rotateY={6}
          sheenProgress={0.36}
          glowColor="rgba(246, 198, 96, 0.45)"
        />
      </div>

      {/* 5 Iconic Cafe Venues Progression Strip */}
      <div
        style={{
          position: 'absolute',
          left: 32,
          right: 32,
          bottom: 44,
          padding: '18px 18px 16px',
          borderRadius: 30,
          background: 'rgba(24, 14, 8, 0.94)',
          border: '2.5px solid #ECC067',
          boxShadow: '0 24px 54px rgba(0,0,0,0.65)',
          zIndex: 35,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {venues.map((v, i) => (
            <div key={v.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div
                style={{
                  width: 132,
                  height: 132,
                  borderRadius: 24,
                  background: i === 4 ? 'linear-gradient(135deg, #F6D27D, #B97E22)' : 'rgba(255, 246, 228, 0.12)',
                  border: i === 4 ? '2.5px solid #FFF3CA' : '1.5px solid rgba(240, 198, 110, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 8,
                }}
              >
                <Img src={staticFile(v.icon)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontFamily: FONTS.sans,
                  fontSize: 16,
                  fontWeight: 800,
                  color: i === 4 ? '#FCE09B' : '#F4E6CE',
                }}
              >
                {v.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
