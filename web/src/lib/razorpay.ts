/**
 * Razorpay Checkout JS loader for web payments.
 *
 * The mobile app uses `react-native-razorpay`; the web equivalent is the
 * hosted Checkout script. It is loaded on demand so the public site and the
 * rest of the portal never pay for it.
 */

export type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  theme: { color: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: { ondismiss?: () => void };
};

type RazorpayInstance = {
  open: () => void;
};

type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

type RazorpayWindow = Window & { Razorpay?: RazorpayConstructor };

const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loadingPromise: Promise<void> | null = null;

export class RazorpayCancelledError extends Error {
  constructor() {
    super('Payment cancelled');
    this.name = 'RazorpayCancelledError';
  }
}

export const loadRazorpayCheckout = (): Promise<void> => {
  if (typeof window === 'undefined') {
    return Promise.reject(
      new Error('Payment checkout is only available in the browser.'),
    );
  }

  const win = window as RazorpayWindow;
  if (win.Razorpay) return Promise.resolve();
  if (loadingPromise) return loadingPromise;

  loadingPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.dataset.razorpayCheckout = 'true';

    const fail = () => {
      script.remove();
      loadingPromise = null;
      reject(new Error('Could not load the payment gateway.'));
    };

    script.onload = () => {
      if (win.Razorpay) resolve();
      else fail();
    };
    script.onerror = fail;

    document.head.appendChild(script);
  });

  return loadingPromise;
};

export const openRazorpayCheckout = async (
  options: Omit<RazorpayOptions, 'handler' | 'modal'>,
): Promise<RazorpaySuccessResponse> => {
  await loadRazorpayCheckout();
  const win = window as RazorpayWindow;
  const Razorpay = win.Razorpay;

  if (!Razorpay) {
    throw new Error('Payment gateway is unavailable.');
  }

  return new Promise<RazorpaySuccessResponse>((resolve, reject) => {
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const checkout = new Razorpay({
      ...options,
      handler: (response) => settle(() => resolve(response)),
      modal: {
        ondismiss: () => settle(() => reject(new RazorpayCancelledError())),
      },
    });

    try {
      checkout.open();
    } catch (err) {
      settle(() =>
        reject(
          err instanceof Error
            ? err
            : new Error('Could not open the payment checkout.'),
        ),
      );
    }
  });
};
