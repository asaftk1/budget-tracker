export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

// A part of a whole in whole percents. What would round down to nothing is "<1%".
export const formatShare = (part, whole) => (part / whole < 0.01 ? '<1%' : `${Math.round((part / whole) * 100)}%`);

// True when a key press belongs to a field, so shortcuts should leave it alone.
export const isTyping = (event) => Boolean(event.target.closest?.('input, textarea, select, [contenteditable]'));
