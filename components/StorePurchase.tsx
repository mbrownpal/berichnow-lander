import { STORE_BUY_HREF, STORE_BUY_LABEL } from '@/lib/store';

/**
 * One buy button for the book. Mike, Dec 14, 2026: "the button should say
 * Buy on Amazon instead of having multiple buttons." It opens the Amazon
 * paperback listing, which is in stock. No format picker, no price, and no
 * link to the chapter signup.
 */
export function StorePurchase() {
  return (
    <div className="store-purchase">
      <a
        className="store-buy"
        href={STORE_BUY_HREF}
        target="_blank"
        rel="noopener noreferrer"
        data-checkout="external"
        data-format="paperback"
      >
        {STORE_BUY_LABEL}
        <span className="store-sr"> (opens in a new tab)</span>
      </a>
    </div>
  );
}
