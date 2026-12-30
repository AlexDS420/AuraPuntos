import React from 'react';

interface ThreeUISparkleIconProps {
  className?: string;
  lit?: boolean;
}

/**
 * Exact sparkle SVG path from ThreeUI RectangleButtons (generate-button).
 */
export function ThreeUISparkleIcon({
  className = 'h-4 w-4',
  lit = false,
}: ThreeUISparkleIconProps) {
  return (
    <svg
      className={`threeui-svg shrink-0 ${lit ? 'threeui-svg--lit' : ''} ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
      />
    </svg>
  );
}

interface ThreeUIAnimatedTextProps {
  text: string;
  className?: string;
}

/**
 * Staggered animated lettering matching ThreeUI generate-button (`0.08s` per glyph)
 * while preserving clean screen-reader accessible text.
 */
export function ThreeUIAnimatedText({ text, className = '' }: ThreeUIAnimatedTextProps) {
  let letterIndex = 0;
  const words = text.split(' ');

  return (
    <span className={`inline-flex flex-wrap items-center justify-center ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex flex-wrap items-center justify-center">
        {words.map((word, wordIdx) => (
          <React.Fragment key={`${wordIdx}-${word}`}>
            <span className="inline-flex items-baseline whitespace-nowrap">
              {Array.from(word).map((char, charIdx) => {
                const delay = `${(letterIndex * 0.08).toFixed(2)}s`;
                letterIndex += 1;
                return (
                  <span
                    key={`${charIdx}-${char}`}
                    className="threeui-letter"
                    style={{ animationDelay: delay }}
                  >
                    {char}
                  </span>
                );
              })}
            </span>
            {wordIdx < words.length - 1 && (
              <span className="inline-block w-[0.28em]" />
            )}
          </React.Fragment>
        ))}
      </span>
    </span>
  );
}
