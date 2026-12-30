import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeSvg({ value, size = 180, label = 'Código QR de la tarjeta' }: QrCodeSvgProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: {
        dark: '#111113',
        light: '#00000000',
      },
      errorCorrectionLevel: 'M',
    })
      .then((svg) => {
        if (active) {
          setSvgMarkup(svg);
          setError(false);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-zinc-100 text-xs text-[#6e6e73]"
        style={{ width: size, height: size }}
      >
        QR no disponible
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center rounded-2xl bg-white p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.06]"
      role="img"
      aria-label={label}
      style={{ width: size + 24, height: size + 24 }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
