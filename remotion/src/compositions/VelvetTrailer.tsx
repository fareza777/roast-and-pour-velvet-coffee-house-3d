import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FloatingBokeh, PhoneMockup } from '../components/PhoneMockup';
import { COLORS, FONTS, GOLD_TEXT_STYLE } from '../theme';

interface TrailerProps {
  orientation: 'portrait' | 'landscape';
}

/**
 * Flagship 22-second (660 frames @ 30 FPS) Remotion Promo Trailer
 * Supports BOTH Portrait (1080x1920, 9:16) and Landscape (1920x1080, 16:9).
 * Audio: 100% Pure Halal Barista ASMR Foley (ZERO music, ZERO musical instruments!).
 *
 * Scene Timeline (660 frames total):
 *  - Scene 1 (0..75,    0.0s–2.5s):  0-SECOND HOOK — "CRAVE THAT PERFECT POUR?" + Velvet Latte Pour
 *  - Scene 2 (75..180,  2.5s–6.0s):  GRIND -> TAMP -> LIVE ANIMATED 9.0 BAR BULLSEYE PULL!
 *  - Scene 3 (180..300, 6.0s–10.0s): 52° SILKY POUR & BOTANICAL LATTE ART + PERFECT POUR! STAMP
 *  - Scene 4 (300..420, 10.0s–14.0s): RAPID-FIRE GLOBAL HALAL SPECIALTIES (Matcha -> Qahwa -> Affogato)
 *  - Scene 5 (420..525, 14.0s–17.5s): DAY TO RAINY NIGHT DARK MODE WIPE · PURE BARISTA ASMR
 *  - Scene 6 (525..660, 17.5s–22.0s): HERO APP ICON + ROAST & POUR CTA + F7 DEVELOPER END-CARD
 */
export const VelvetTrailer: React.FC<TrailerProps> = ({ orientation }) => {
  const isP = orientation === 'portrait';
  const { width, height, fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.espressoDark, overflow: 'hidden' }}>
      {/* Frame-Accurate 48kHz Stereo Pure Barista ASMR Foley (ZERO Music / ZERO Instruments) */}
      <Audio src={staticFile('asmr_trailer.wav')} volume={1.0} />

      <Sequence from={0} durationInFrames={75}>
        <Scene1Hook isP={isP} width={width} height={height} fps={fps} />
      </Sequence>

      <Sequence from={75} durationInFrames={105}>
        <Scene2NineBar isP={isP} width={width} height={height} fps={fps} />
      </Sequence>

      <Sequence from={180} durationInFrames={120}>
        <Scene3LatteArt isP={isP} width={width} height={height} fps={fps} />
      </Sequence>

      <Sequence from={300} durationInFrames={120}>
        <Scene4GlobalHalal isP={isP} width={width} height={height} fps={fps} />
      </Sequence>

      <Sequence from={420} durationInFrames={105}>
        <Scene5DayToNightASMR isP={isP} width={width} height={height} fps={fps} />
      </Sequence>

      <Sequence from={525} durationInFrames={135}>
        <Scene6GrandFinale isP={isP} width={width} height={height} fps={fps} />
      </Sequence>
    </AbsoluteFill>
  );
};

interface SceneProps {
  isP: boolean;
  width: number;
  height: number;
  fps: number;
}

// === SCENE 1 (0..75): 0-SECOND HOOK — INSTANT KINETIC POUR ===
const Scene1Hook: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  const slam = spring({ frame: f, fps, config: { damping: 14, stiffness: 180 } });
  const textIn = spring({ frame: Math.max(0, f - 5), fps, config: { damping: 15, stiffness: 150 } });
  const zoom = interpolate(f, [0, 75], [1.0, 1.12]);
  const sheen = interpolate(f, [0, 75], [0.0, 1.1]);
  const exitFade = interpolate(f, [64, 75], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 65% 30%, #6A3E1A 0%, #2B160B 55%, #120804 100%)',
        opacity: exitFade,
      }}
    >
      {/* Subtle Background Hero Art */}
      <Img
        src={staticFile('feature_banner_art.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.24,
          transform: `scale(${zoom})`,
          filter: 'blur(6px) saturate(1.2)',
        }}
      />
      <FloatingBokeh frame={f} width={width} height={height} count={24} />

      {/* Layout adapts seamlessly for Portrait 9:16 vs Landscape 16:9 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isP ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: isP ? 'flex-start' : 'center',
          gap: isP ? 28 : 90,
          padding: isP ? '92px 48px 0' : '0 95px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isP ? 'center' : 'flex-start',
            textAlign: isP ? 'center' : 'left',
            transform: `translateY(${(1 - textIn) * 44}px) scale(${0.92 + textIn * 0.08})`,
            opacity: textIn,
            maxWidth: isP ? 960 : 820,
          }}
        >
          <div
            style={{
              padding: '10px 24px',
              borderRadius: 99,
              background: 'rgba(30, 107, 58, 0.92)',
              border: '2px solid #8BE89C',
              color: '#F2FFF4',
              fontFamily: FONTS.sans,
              fontSize: isP ? 24 : 20,
              fontWeight: 900,
              letterSpacing: '0.16em',
              marginBottom: 18,
            }}
          >
            ★ TURN SOUND ON · PURE BARISTA ASMR
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 104 : 96,
              fontWeight: 900,
              lineHeight: 0.94,
              color: '#FFF9EE',
              textShadow: '0 12px 34px rgba(0,0,0,0.6)',
            }}
          >
            CRAVE THAT
            <br />
            <span style={GOLD_TEXT_STYLE}>PERFECT POUR?</span>
          </div>
          <div
            style={{
              marginTop: 18,
              fontFamily: FONTS.sans,
              fontSize: isP ? 32 : 28,
              fontWeight: 700,
              color: '#FBE5BE',
            }}
          >
            1-Finger 3D Specialty Coffee, Matcha &amp; Arabic Qahwa
          </div>
        </div>

        <div
          style={{
            transform: `translateY(${(1 - slam) * 140}px) scale(${0.84 + slam * 0.16})`,
            marginTop: isP ? 14 : 0,
          }}
        >
          <PhoneMockup
            shotSrc="shots/promo_03_latte_pour.png"
            width={isP ? 620 : 410}
            height={isP ? 1310 : 865}
            rotateZ={interpolate(f, [0, 75], [-6, -2])}
            rotateY={interpolate(f, [0, 75], [14, 4])}
            sheenProgress={sheen}
            imageZoom={interpolate(f, [0, 75], [1.0, 1.07])}
            glowColor="rgba(255, 198, 96, 0.55)"
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

// === SCENE 2 (75..180): GRIND -> TAMP -> ANIMATED 9.0 BAR BULLSEYE PULL! ===
const Scene2NineBar: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  const isExtract = f >= 38;
  const enter = spring({ frame: f, fps, config: { damping: 14, stiffness: 165 } });
  const swap = spring({ frame: Math.max(0, f - 38), fps, config: { damping: 13, stiffness: 190 } });

  // Live Needle Sweep: 0 bar (-135deg) -> 9.0 bar (+54deg) locking at frame 76 with micro hit-stop punch!
  const needleDeg = interpolate(f, [40, 74, 78, 105], [-135, 58, 54, 54], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const bullseyeHit = f >= 74;
  const bullseyeSpring = spring({ frame: Math.max(0, f - 74), fps, config: { damping: 11, stiffness: 240 } });
  const hitShakeX = f >= 74 && f <= 81 ? Math.sin(f * 3.8) * 11 : 0;
  const hitShakeY = f >= 74 && f <= 81 ? Math.cos(f * 4.2) * 8 : 0;

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 30% 30%, #78471C 0%, #341B0D 52%, #130905 100%)',
        transform: `translate(${hitShakeX}px, ${hitShakeY}px)`,
      }}
    >
      <FloatingBokeh frame={f + 75} width={width} height={height} count={20} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isP ? 'column' : 'row-reverse',
          alignItems: 'center',
          justifyContent: isP ? 'flex-start' : 'center',
          gap: isP ? 26 : 95,
          padding: isP ? '84px 48px 0' : '0 95px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isP ? 'center' : 'flex-start',
            textAlign: isP ? 'center' : 'left',
            maxWidth: isP ? 960 : 790,
          }}
        >
          <div
            style={{
              padding: '10px 24px',
              borderRadius: 99,
              background: isExtract ? 'linear-gradient(135deg, #F6CF75, #BA7E1E)' : 'rgba(255,244,224,0.16)',
              border: '2px solid #FCE29E',
              color: isExtract ? '#221104' : '#FCE5B2',
              fontFamily: FONTS.sans,
              fontSize: isP ? 22 : 19,
              fontWeight: 900,
              letterSpacing: '0.16em',
              marginBottom: 16,
            }}
          >
            {isExtract ? 'STAGE 2 · CALIBRATED BRASS LEVER' : 'STAGE 1 · FRESH BURR GRIND & TAMP'}
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 102 : 92,
              fontWeight: 900,
              lineHeight: 0.94,
              color: '#FFF9EE',
              textShadow: '0 10px 30px rgba(0,0,0,0.55)',
            }}
          >
            {isExtract ? (
              <>
                HIT THE
                <br />
                <span style={GOLD_TEXT_STYLE}>9.0 BAR PULL!</span>
              </>
            ) : (
              <>
                GRIND FRESH
                <br />
                <span style={GOLD_TEXT_STYLE}>ROAST BEANS</span>
              </>
            )}
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONTS.sans,
              fontSize: isP ? 30 : 25,
              fontWeight: 700,
              color: '#FBE5BE',
            }}
          >
            {isExtract
              ? 'Pull Twin Tiger-Striped Crema & Trigger Bullseye Zoom'
              : 'Dynamic Light, Medium & Dark Roast Grounds + Calibrated Tamper'}
          </div>

          {/* Live Animated 9.0 Bar Pressure Dial in Landscape right below text */}
          {!isP && isExtract && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 28, marginTop: 32 }}>
              <AnimatedGauge needleDeg={needleDeg} bullseyeHit={bullseyeHit} size={230} />
              {bullseyeHit && (
                <Img
                  src={staticFile('gui/badge_velvet_crema.png')}
                  style={{
                    width: 340,
                    transform: `scale(${bullseyeSpring}) rotate(-4deg)`,
                    filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.65))',
                  }}
                />
              )}
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }}>
          <PhoneMockup
            shotSrc={isExtract ? 'shots/promo_02_extract_9bar.png' : 'shots/promo_01_grind.png'}
            width={isP ? 635 : 420}
            height={isP ? 1340 : 885}
            rotateZ={isExtract ? interpolate(swap, [0, 1], [-8, 3]) : interpolate(enter, [0, 1], [10, -2])}
            rotateY={isExtract ? -7 : 8}
            sheenProgress={interpolate(f, [0, 105], [0.1, 0.95])}
            imageZoom={bullseyeHit ? 1.07 : 1.0}
            glowColor={bullseyeHit ? 'rgba(104, 240, 128, 0.55)' : 'rgba(246, 186, 78, 0.45)'}
          />

          {/* Portrait Pop-Out Animated Pressure Dial + Bullseye Stamp */}
          {isP && isExtract && (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: -140,
                  top: 170,
                  transform: `scale(${swap})`,
                  zIndex: 35,
                }}
              >
                <AnimatedGauge needleDeg={needleDeg} bullseyeHit={bullseyeHit} size={275} />
              </div>
              {bullseyeHit && (
                <Img
                  src={staticFile('gui/badge_velvet_crema.png')}
                  style={{
                    position: 'absolute',
                    right: -135,
                    top: 390,
                    width: 390,
                    transform: `scale(${bullseyeSpring}) rotate(6deg)`,
                    filter: 'drop-shadow(0 22px 38px rgba(0,0,0,0.65))',
                    zIndex: 38,
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const AnimatedGauge: React.FC<{ needleDeg: number; bullseyeHit: boolean; size: number }> = ({
  needleDeg,
  bullseyeHit,
  size,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: bullseyeHit
        ? '0 0 60px rgba(98, 240, 126, 0.65), 0 24px 44px rgba(0,0,0,0.6)'
        : '0 22px 40px rgba(0,0,0,0.55)',
    }}
  >
    <Img src={staticFile('gui/gauge_brass.png')} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    <div
      style={{
        position: 'absolute',
        width: Math.max(7, size * 0.032),
        height: size * 0.34,
        top: size * 0.17,
        left: '50%',
        marginLeft: -Math.max(3.5, size * 0.016),
        borderRadius: 6,
        background: 'linear-gradient(180deg, #D93422 0%, #26140A 100%)',
        transformOrigin: `50% ${size * 0.33}px`,
        transform: `rotate(${needleDeg}deg)`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        width: size * 0.095,
        height: size * 0.095,
        borderRadius: '50%',
        background: 'radial-gradient(circle at 35% 35%, #FFF1BA, #986216)',
        border: '2px solid #351D09',
      }}
    />
    <div
      style={{
        position: 'absolute',
        bottom: size * 0.17,
        padding: '4px 12px',
        borderRadius: 99,
        background: bullseyeHit ? '#1E703B' : '#2E1A0C',
        border: `2px solid ${bullseyeHit ? '#98F5AC' : '#E2AC4C'}`,
        color: '#FFFDF5',
        fontFamily: FONTS.sans,
        fontSize: Math.round(size * 0.075),
        fontWeight: 900,
      }}
    >
      {bullseyeHit ? '9.0 BAR ★' : 'PULLING...'}
    </div>
  </div>
);

// === SCENE 3 (180..300): SILKY POUR & BOTANICAL LATTE ART ===
const Scene3LatteArt: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  const pop = spring({ frame: f, fps, config: { damping: 14, stiffness: 150 } });
  const stamp = spring({ frame: Math.max(0, f - 52), fps, config: { damping: 11, stiffness: 220 } });
  const wiggle = Math.sin(f * 0.25) * 4.5;

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 25%, #F7EAD3 0%, #DFC195 55%, #B48955 100%)',
      }}
    >
      <FloatingBokeh frame={f + 180} width={width} height={height} count={18} color="rgba(255, 250, 236, 0.72)" />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isP ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: isP ? 'flex-start' : 'center',
          gap: isP ? 22 : 90,
          padding: isP ? '84px 48px 0' : '0 95px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isP ? 'center' : 'flex-start',
            textAlign: isP ? 'center' : 'left',
            maxWidth: isP ? 960 : 780,
          }}
        >
          <div
            style={{
              padding: '10px 24px',
              borderRadius: 99,
              background: '#271509',
              border: '2px solid #E3AC4C',
              color: '#FCE2A0',
              fontFamily: FONTS.sans,
              fontSize: isP ? 22 : 19,
              fontWeight: 900,
              letterSpacing: '0.15em',
              marginBottom: 16,
            }}
          >
            STAGE 3 · 52° OVER-THE-RIM POUR
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 100 : 90,
              fontWeight: 900,
              lineHeight: 0.94,
              color: '#251307',
            }}
          >
            SWIRL ARTISAN
            <br />
            <span style={{ color: '#9D5E0F' }}>LATTE ART</span>
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONTS.sans,
              fontSize: isP ? 30 : 25,
              fontWeight: 700,
              color: 'rgba(48, 26, 12, 0.88)',
            }}
          >
            Wiggle 1 Finger to Bloom Rosetta, Tulip &amp; Swirl Leaf Microfoam
          </div>

          <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap', justifyContent: isP ? 'center' : 'flex-start' }}>
            {['🌿 ROSETTA', '🌷 TULIP', '✿ SWIRL LEAF'].map((p) => (
              <div
                key={p}
                style={{
                  padding: '10px 20px',
                  borderRadius: 99,
                  background: 'rgba(255, 251, 243, 0.95)',
                  border: '2px solid #C89033',
                  color: '#2B1608',
                  fontFamily: FONTS.sans,
                  fontSize: isP ? 22 : 19,
                  fontWeight: 900,
                  boxShadow: '0 8px 18px rgba(32,16,4,0.16)',
                }}
              >
                {p}
              </div>
            ))}
          </div>

          {!isP && f >= 52 && (
            <Img
              src={staticFile('gui/badge_perfect_pour.png')}
              style={{
                width: 380,
                marginTop: 30,
                transform: `scale(${stamp}) rotate(-3deg)`,
                filter: 'drop-shadow(0 18px 34px rgba(30,15,4,0.45))',
              }}
            />
          )}
        </div>

        <div style={{ position: 'relative', transform: `scale(${0.88 + pop * 0.12})` }}>
          <PhoneMockup
            shotSrc="shots/promo_03_latte_pour.png"
            width={isP ? 635 : 420}
            height={isP ? 1340 : 885}
            rotateZ={wiggle * 0.45}
            rotateY={wiggle * 1.4}
            sheenProgress={interpolate(f, [0, 120], [0.15, 0.95])}
            imageZoom={interpolate(f, [0, 120], [1.0, 1.09])}
            glowColor="rgba(166, 102, 28, 0.35)"
          />
          {isP && f >= 52 && (
            <Img
              src={staticFile('gui/badge_perfect_pour.png')}
              style={{
                position: 'absolute',
                right: -115,
                top: 170,
                width: 410,
                transform: `scale(${stamp}) rotate(7deg)`,
                filter: 'drop-shadow(0 24px 40px rgba(20,10,4,0.55))',
                zIndex: 35,
              }}
            />
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// === SCENE 4 (300..420): RAPID-FIRE GLOBAL HALAL SPECIALTIES (Matcha -> Qahwa -> Affogato) ===
const Scene4GlobalHalal: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  // 3 snappy 40-frame (~1.33s) rhythmic showcases!
  const idx = f < 40 ? 0 : f < 80 ? 1 : 2;
  const localF = f - idx * 40;
  const pop = spring({ frame: localF, fps, config: { damping: 13, stiffness: 210 } });

  const slides = [
    {
      bg: 'radial-gradient(circle at 70% 25%, #2D7A45 0%, #134024 55%, #092012 100%)',
      eyebrow: 'KYOTO CEREMONIAL MATCHA',
      title1: 'DROP CRYSTAL',
      title2: 'ICED MATCHA',
      sub: 'Bamboo Chasen W-Whisk & Floating Beveled Ice Cubes',
      shot: 'shots/promo_04_iced_matcha.png',
      icon: 'icons/drink_20.png',
      glow: 'rgba(116, 232, 138, 0.5)',
    },
    {
      bg: 'radial-gradient(circle at 30% 25%, #9B5223 0%, #4E2410 55%, #1A0B05 100%)',
      eyebrow: 'HERITAGE ARABIC CRAFT',
      title1: 'POUR GOLDEN',
      title2: 'ARABIC QAHWA',
      sub: 'Hammered Brass Dallah, Cardamom Spiral Bloom & Finjan',
      shot: 'shots/promo_06_qahwa_pour.png',
      icon: 'icons/drink_18.png',
      glow: 'rgba(255, 198, 78, 0.52)',
    },
    {
      bg: 'radial-gradient(circle at 50% 25%, #5E4226 0%, #2C1B10 55%, #140B07 100%)',
      eyebrow: '52 SCULPTED 3D VESSELS',
      title1: 'SCOOP VELVET',
      title2: 'AFFOGATO',
      sub: 'Halal Pistachio Gelato Scoop in Crystal Stemmed Coupe',
      shot: 'shots/promo_07_affogato_clean.png',
      icon: 'icons/drink_16.png',
      glow: 'rgba(164, 224, 128, 0.45)',
    },
  ][idx];

  return (
    <AbsoluteFill style={{ background: slides.bg }}>
      <FloatingBokeh frame={f + 300} width={width} height={height} count={24} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isP ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: isP ? 'flex-start' : 'center',
          gap: isP ? 22 : 95,
          padding: isP ? '84px 48px 0' : '0 95px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isP ? 'center' : 'flex-start',
            textAlign: isP ? 'center' : 'left',
            transform: `translateX(${(1 - pop) * (isP ? 0 : -65)}px) translateY(${(1 - pop) * (isP ? -30 : 0)}px)`,
            opacity: pop,
            maxWidth: isP ? 960 : 790,
          }}
        >
          <div
            style={{
              padding: '10px 24px',
              borderRadius: 99,
              background: 'linear-gradient(135deg, #F6CF75, #BD8121)',
              border: '2px solid #FFF2C8',
              color: '#221204',
              fontFamily: FONTS.sans,
              fontSize: isP ? 22 : 19,
              fontWeight: 900,
              letterSpacing: '0.15em',
              marginBottom: 16,
            }}
          >
            {slides.eyebrow} · 52 HALAL DRINKS
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 100 : 92,
              fontWeight: 900,
              lineHeight: 0.94,
              color: '#FFF9EE',
              textShadow: '0 10px 30px rgba(0,0,0,0.55)',
            }}
          >
            {slides.title1}
            <br />
            <span style={GOLD_TEXT_STYLE}>{slides.title2}</span>
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONTS.sans,
              fontSize: isP ? 30 : 25,
              fontWeight: 700,
              color: '#FBE6C2',
            }}
          >
            {slides.sub}
          </div>

          {!isP && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 28 }}>
              <Img
                src={staticFile(slides.icon)}
                style={{ width: 132, height: 132, filter: 'drop-shadow(0 14px 24px rgba(0,0,0,0.5))' }}
              />
              <div style={{ fontFamily: FONTS.sans, fontSize: 22, fontWeight: 800, color: '#FCE09B' }}>
                {idx + 1} / 3 FEATURED CRAFT STYLES
                <div style={{ fontSize: 17, opacity: 0.8, color: '#FFF3DA', marginTop: 4 }}>
                  100% Halal · Zero Alcohol · Zero Music
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ position: 'relative', transform: `scale(${0.86 + pop * 0.14})` }}>
          <PhoneMockup
            shotSrc={slides.shot}
            width={isP ? 635 : 420}
            height={isP ? 1340 : 885}
            rotateZ={idx === 1 ? -4 : 3.5}
            rotateY={idx === 1 ? 8 : -8}
            sheenProgress={interpolate(localF, [0, 40], [0.1, 0.95])}
            imageZoom={interpolate(localF, [0, 40], [1.0, 1.07])}
            glowColor={slides.glow}
          />
          {isP && (
            <Img
              src={staticFile(slides.icon)}
              style={{
                position: 'absolute',
                right: -95,
                top: 120,
                width: 215,
                height: 215,
                transform: `scale(${pop}) rotate(8deg)`,
                filter: 'drop-shadow(0 20px 34px rgba(0,0,0,0.6))',
                zIndex: 35,
              }}
            />
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// === SCENE 5 (420..525): DAY TO RAINY EVENING DARK MODE · PURE BARISTA ASMR ===
const Scene5DayToNightASMR: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  const enter = spring({ frame: f, fps, config: { damping: 14, stiffness: 150 } });
  // Smooth diagonal wipe transition revealing Rainy Dark Mode!
  const wipePct = interpolate(f, [18, 56], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(145deg, #101520 0%, #16100C 50%, #2D1A0D 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '45%',
          transform: 'translate(-50%, -50%)',
          width: 960,
          height: 960,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255, 174, 72, 0.28) 0%, rgba(255, 174, 72, 0) 68%)',
        }}
      />
      <FloatingBokeh frame={f + 420} width={width} height={height} count={26} color="rgba(255, 186, 88, 0.55)" />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isP ? 'column' : 'row-reverse',
          alignItems: 'center',
          justifyContent: isP ? 'flex-start' : 'center',
          gap: isP ? 26 : 95,
          padding: isP ? '84px 48px 0' : '0 95px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isP ? 'center' : 'flex-start',
            textAlign: isP ? 'center' : 'left',
            maxWidth: isP ? 960 : 800,
          }}
        >
          <div
            style={{
              padding: '10px 24px',
              borderRadius: 99,
              background: 'rgba(255, 174, 72, 0.20)',
              border: '2px solid #FFBD60',
              color: '#FFE3AC',
              fontFamily: FONTS.sans,
              fontSize: isP ? 22 : 19,
              fontWeight: 900,
              letterSpacing: '0.16em',
              marginBottom: 16,
            }}
          >
            SUNLIT LIGHT &amp; RAINY DARK MODE
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 98 : 90,
              fontWeight: 900,
              lineHeight: 0.94,
              color: '#FFF9EE',
              textShadow: '0 10px 30px rgba(0,0,0,0.6)',
            }}
          >
            PURE BARISTA
            <br />
            <span style={GOLD_TEXT_STYLE}>ASMR FOLEY</span>
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONTS.sans,
              fontSize: isP ? 30 : 25,
              fontWeight: 700,
              color: '#FBE5BE',
            }}
          >
            Zero Music · Crisp Ceramic Clinks, Steam Wand Purr &amp; Soft Evening Rain
          </div>

          <div
            style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
              marginTop: 24,
              justifyContent: isP ? 'center' : 'flex-start',
            }}
          >
            {['☕ BURR GRIND', '💨 STEAM HISS', '🧊 ICE CLINK', '🌧 SOFT RAIN'].map((chip, i) => {
              const chipIn = spring({ frame: Math.max(0, f - 15 - i * 7), fps, config: { damping: 14, stiffness: 180 } });
              return (
                <div
                  key={chip}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 16,
                    background: 'rgba(24, 15, 10, 0.92)',
                    border: '2px solid rgba(255, 188, 92, 0.65)',
                    color: '#FFE7B5',
                    fontFamily: FONTS.sans,
                    fontSize: isP ? 21 : 18,
                    fontWeight: 900,
                    transform: `scale(${chipIn})`,
                  }}
                >
                  {chip}
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamic Day -> Rainy Night Wipe Inside the Smartphone Frame */}
        <div
          style={{
            position: 'relative',
            width: isP ? 635 : 420,
            height: isP ? 1340 : 885,
            transform: `scale(${0.88 + enter * 0.12})`,
          }}
        >
          {/* Base Light Mode Phone */}
          <div style={{ position: 'absolute', inset: 0 }}>
            <PhoneMockup
              shotSrc="shots/promo_03_latte_pour.png"
              width={isP ? 635 : 420}
              height={isP ? 1340 : 885}
              rotateZ={-2.5}
              rotateY={6}
              sheenProgress={0.3}
            />
          </div>
          {/* Wiped Dark Mode Overlay Phone */}
          <div
            style={{
              position: 'absolute',
              inset: -40,
              padding: 40,
              clipPath: `inset(0 0 ${100 - wipePct}% 0)`,
            }}
          >
            <PhoneMockup
              shotSrc="shots/promo_10_darkmode_pour.png"
              width={isP ? 635 : 420}
              height={isP ? 1340 : 885}
              rotateZ={-2.5}
              rotateY={6}
              sheenProgress={interpolate(f, [20, 105], [0.1, 0.95])}
              darkBezel
              glowColor="rgba(255, 168, 64, 0.58)"
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// === SCENE 6 (525..660): GRAND FINALE CTA + APP ICON + 5 CAFÉS + F7 DEVELOPER ===
const Scene6GrandFinale: React.FC<SceneProps> = ({ isP, width, height, fps }) => {
  const f = useCurrentFrame();
  const iconPop = spring({ frame: f, fps, config: { damping: 12, stiffness: 170 } });
  const titlePop = spring({ frame: Math.max(0, f - 10), fps, config: { damping: 14, stiffness: 150 } });
  const ctaPop = spring({ frame: Math.max(0, f - 24), fps, config: { damping: 13, stiffness: 175 } });
  const pulse = 1 + Math.sin(f * 0.18) * 0.025;

  return (
    <AbsoluteFill style={{ backgroundColor: '#140B06', overflow: 'hidden' }}>
      {/* Hero Feature Banner Studio Artwork Subtle Backdrop */}
      <Img
        src={staticFile('feature_banner_art.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.34,
          transform: `scale(${interpolate(f, [0, 135], [1.06, 1.0])})`,
          filter: 'blur(3px) saturate(1.15)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 42%, rgba(28, 15, 7, 0.55) 0%, rgba(16, 8, 4, 0.92) 78%)',
        }}
      />
      <FloatingBokeh frame={f + 525} width={width} height={height} count={28} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: isP ? '0 64px' : '0 120px',
          gap: isP ? 28 : 20,
        }}
      >
        {/* Flagship App Icon with Gleaming Gold Frame */}
        <div
          style={{
            transform: `scale(${iconPop})`,
            padding: 10,
            borderRadius: isP ? 62 : 50,
            background: 'linear-gradient(145deg, #FFF3CB, #E0A847, #8D5B15, #F8DB8F)',
            boxShadow: '0 32px 72px rgba(0,0,0,0.65), 0 0 80px rgba(248, 198, 94, 0.38)',
          }}
        >
          <Img
            src={staticFile('app_icon.png')}
            style={{
              width: isP ? 270 : 210,
              height: isP ? 270 : 210,
              borderRadius: isP ? 54 : 42,
              display: 'block',
            }}
          />
        </div>

        {/* Title Stack */}
        <div
          style={{
            transform: `translateY(${(1 - titlePop) * 34}px)`,
            opacity: titlePop,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: isP ? 106 : 92,
              fontWeight: 900,
              lineHeight: 0.95,
              ...GOLD_TEXT_STYLE,
            }}
          >
            ROAST &amp; POUR
          </div>
          <div
            style={{
              marginTop: 10,
              fontFamily: FONTS.sans,
              fontSize: isP ? 34 : 28,
              fontWeight: 800,
              letterSpacing: '0.18em',
              color: '#FFF6E4',
            }}
          >
            VELVET COFFEE HOUSE 3D
          </div>
          <div
            style={{
              marginTop: 12,
              fontFamily: FONTS.sans,
              fontSize: isP ? 26 : 22,
              fontWeight: 700,
              color: '#F4CE80',
            }}
          >
            52 Halal Drinks · 5 Iconic Cafés · Pure Barista ASMR
          </div>
        </div>

        {/* Download CTA Pill */}
        <div
          style={{
            marginTop: 8,
            transform: `scale(${ctaPop * pulse})`,
            padding: isP ? '22px 58px' : '18px 50px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #2B8449 0%, #17542D 100%)',
            border: '3px solid #96F0A8',
            boxShadow: '0 24px 52px rgba(0,0,0,0.55), 0 0 44px rgba(102, 232, 134, 0.35)',
            fontFamily: FONTS.sans,
            fontSize: isP ? 32 : 27,
            fontWeight: 900,
            letterSpacing: '0.10em',
            color: '#F6FFF7',
          }}
        >
          ▶ DOWNLOAD ON GOOGLE PLAY
        </div>

        {/* Subtle Official F7 Developer Signature */}
        <div
          style={{
            marginTop: isP ? 36 : 16,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            opacity: ctaPop * 0.92,
          }}
        >
          <Img src={staticFile('brand/f7_mark.svg')} style={{ width: 46, height: 46 }} />
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: isP ? 22 : 19,
              fontWeight: 800,
              letterSpacing: '0.16em',
              color: '#F2D6A2',
            }}
          >
            ENGINEERED BY F7 DEVELOPER
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
