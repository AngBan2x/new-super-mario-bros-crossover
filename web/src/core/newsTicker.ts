/** The scrolling banner of the title screen. AS3: messageBoxes/NewsTicker. */
export const TICKER = { width: 450, height: 18, centerY: 40, speed: 75, gap: 10 };

/** Left edge of every copy of the text that shows in the box, relative to its left side, after `time` seconds. */
export function tickerPositions(time: number, textWidth: number): number[] {
  const out: number[] = [];
  for (let x = TICKER.width - Math.round(TICKER.speed * time); x < TICKER.width; x += textWidth + TICKER.gap) if (x + textWidth > 0) out.push(x);
  return out;
}
