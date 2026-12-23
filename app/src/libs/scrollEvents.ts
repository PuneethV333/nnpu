/**
 * Simple pub/sub for cross-component scroll-to-top requests.
 * Used when the active tab is tapped again to scroll the main scroll view to top.
 */

type Listener = () => void;
const listeners = new Set<Listener>();

export const scrollEvents = {
  /** Subscribe to scroll-to-top requests. Returns an unsubscribe function. */
  onScrollToTop(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Emit a scroll-to-top request to all listeners. */
  emitScrollToTop(): void {
    listeners.forEach((l) => l());
  },
};