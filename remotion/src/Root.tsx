import React from 'react';
import { Composition } from 'remotion';
import { FeatureBanner } from './compositions/FeatureBanner';
import { StorePoster, type PosterIndex } from './compositions/StorePosters';
import { VelvetTrailer } from './compositions/VelvetTrailer';

export const RemotionRoot: React.FC = () => {
  const posterIndices: PosterIndex[] = [1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <>
      {/* Google Play Store Feature Graphic Banner (Exact 1024x500) */}
      <Composition
        id="FeatureBanner1024x500"
        component={FeatureBanner}
        durationInFrames={1}
        fps={30}
        width={1024}
        height={500}
      />

      {/* 8 Full-Hook Animated/Static Google Play Store Screenshot Posters (Exact 1080x1920 Portrait 9:16) */}
      {posterIndices.map((idx) => (
        <Composition
          key={idx}
          id={`StorePoster0${idx}`}
          component={StorePoster}
          durationInFrames={90}
          fps={30}
          width={1080}
          height={1920}
          defaultProps={{ index: idx }}
        />
      ))}

      {/* Flagship Promo Trailer — Portrait 9:16 (1080x1920, 22s @ 30fps, Pure Barista ASMR Foley) */}
      <Composition
        id="VelvetTrailerPortrait"
        component={VelvetTrailer}
        durationInFrames={660}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ orientation: 'portrait' as const }}
      />

      {/* Flagship Promo Trailer — Landscape 16:9 (1920x1080, 22s @ 30fps, Pure Barista ASMR Foley) */}
      <Composition
        id="VelvetTrailerLandscape"
        component={VelvetTrailer}
        durationInFrames={660}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ orientation: 'landscape' as const }}
      />
    </>
  );
};
