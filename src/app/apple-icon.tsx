import { ImageResponse } from 'next/og';

// iOS ignores manifest.icons entirely — it only reads this convention.
// next/og ships with Next.js, so no new dependency for a 180x180 PNG.
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: '#f97316',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 110,
        }}
      >
        👶
      </div>
    ),
    { ...size },
  );
}
