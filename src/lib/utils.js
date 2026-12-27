export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

// True when a key press belongs to a field, so shortcuts should leave it alone.
export const isTyping = (event) => Boolean(event.target.closest?.('input, textarea, select, [contenteditable]'));
