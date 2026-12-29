let razorpayScriptPromise = null;

/**
 * Dynamically loads Razorpay Checkout SDK only when a payment is initiated.
 */
export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => {
        razorpayScriptPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

/**
 * Opens Razorpay Checkout modal and resolves/rejects via callbacks.
 */
export async function openRazorpayCheckout({
  keyId,
  orderId,
  amountPaise,
  currency = 'INR',
  name = 'Cricket Score App',
  description = '',
  prefill = {},
  notes = {},
  onSuccess,
  onFailure,
  onDismiss,
}) {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load Razorpay Checkout. Please check your internet connection.');
  }

  const rzp = new window.Razorpay({
    key: keyId,
    amount: amountPaise,
    currency,
    name,
    description,
    order_id: orderId,
    prefill: {
      name: prefill.name || '',
      contact: prefill.contact || '',
    },
    notes,
    theme: {
      color: '#059669',
    },
    modal: {
      ondismiss: () => {
        onDismiss?.();
      },
    },
    handler: (response) => {
      onSuccess?.(response);
    },
  });

  rzp.on('payment.failed', (resp) => {
    const desc = resp?.error?.description || resp?.error?.reason || 'Payment failed';
    onFailure?.(new Error(desc));
  });

  rzp.open();
}
