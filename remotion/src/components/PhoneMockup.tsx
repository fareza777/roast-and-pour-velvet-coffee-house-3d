import React from 'react';
import { Img, staticFile } from 'remotion';

interface PhoneMockupProps {
  shotSrc: string;
  width?: number;
  height?: number;
  rotateZ?: number;
  rotateY?: number;
  rotateX?: number;
  scale?: number;
  sheenProgress?: number; // 0..1 diagonal specular glass streak
  glowColor?: string;
  imageZoom?: number;
  imageOffsetY?: number;
  darkBezel?: boolean;
  style?: React.CSSProperties;
}

export const PhoneMockup: React.FC<PhoneMockupProps> = ({
  shotSrc,
  width = 560,
  height = 1190,
  rotateZ = 0,
  rotateY = 0,
  rotateX = 0,
  scale = 1,
  sheenProgress = 0.25,
  glowColor = 'rgba(242, 190, 96, 0.35)',
  imageZoom = 1.0,
  imageOffsetY = 0,
  darkBezel = false,
  style,
}) => {
  const radius = Math.round(width * 0.112);
  const innerRadius = radius - 10;

  return (
    <div
      style={{
        width,
        height,
        position: 'relative',
        transform: `perspective(1600px) scale(${scale}) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg)`,
        transformStyle: 'preserve-3d',
        borderRadius: radius,
        padding: 12,
        background: darkBezel
          ? 'linear-gradient(145deg, #3A302A 0%, #1B1613 42%, #4A392C 78%, #1C1714 100%)'
          : 'linear-gradient(145deg, #F8E2B0 0%, #C6933E 32%, #7D551C 62%, #EED08B 100%)',
        boxShadow: `0 46px 96px rgba(15, 8, 3, 0.52), 0 14px 30px rgba(15, 8, 3, 0.36), 0 0 85px ${glowColor}, inset 0 2px 3px rgba(255, 252, 238, 0.72)`,
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {/* Inner dark OLED bezel ring */}
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: innerRadius,
          background: '#0F0B09',
          padding: 7,
          boxSizing: 'border-box',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Screen Viewport */}
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: innerRadius - 5,
            overflow: 'hidden',
            position: 'relative',
            background: '#17110D',
          }}
        >
          <Img
            src={staticFile(shotSrc)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${imageZoom}) translateY(${imageOffsetY}px)`,
              transformOrigin: 'center center',
            }}
          />

          {/* Dynamic Diagonal Specular Glass Reflection Sheen */}
          <div
            style={{
              position: 'absolute',
              inset: -80,
              background:
                'linear-gradient(115deg, rgba(255,255,255,0) 36%, rgba(255,250,238,0.22) 48%, rgba(255,255,255,0.06) 54%, rgba(255,255,255,0) 64%)',
              transform: `translateX(${(sheenProgress - 0.5) * 140}%)`,
              pointerEvents: 'none',
            }}
          />

          {/* Subtle Top Camera Pill */}
          <div
            style={{
              position: 'absolute',
              top: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              width: Math.round(width * 0.16),
              height: 16,
              borderRadius: 99,
              background: 'rgba(12, 9, 7, 0.85)',
              boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.12)',
            }}
          />
        </div>
      </div>
    </div>
  );
};

interface FloatingParticlesProps {
  frame: number;
  count?: number;
  color?: string;
  width: number;
  height: number;
}

export const FloatingBokeh: React.FC<FloatingParticlesProps> = ({
  frame,
  count = 18,
  color = 'rgba(255, 224, 152, 0.55)',
  width,
  height,
}) => {
  const items = Array.from({ length: count }, (_, i) => {
    const seed = (i * 137.5) % 100;
    const x = ((seed * 11.3 + i * 73) % 100) * (width / 100);
    const baseY = ((seed * 7.7 + i * 51) % 100) * (height / 100);
    const speed = 0.55 + (i % 4) * 0.35;
    const y = (baseY - frame * speed + height * 2) % height;
    const size = 6 + (i % 5) * 5;
    const alpha = 0.25 + 0.45 * Math.abs(Math.sin(frame * 0.04 + i));
    return { x, y, size, alpha };
  });

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {items.map((p, idx) => (
        <div
          key={idx}
          style={{
            position: 'absolute',
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${color} 0%, rgba(255,224,152,0) 72%)`,
            opacity: p.alpha,
          }}
        />
      ))}
    </div>
  );
};
