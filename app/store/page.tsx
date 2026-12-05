import { StoreSignup } from '@/components/StoreSignup';
import {
  BOOK,
  FORMATS,
  UNAVAILABLE_LABEL,
  formatDetail,
  formatPurchase,
  type BookFormat,
} from '@/lib/store';
import './store.css';

export default function StorePage() {
  return (
    <>
      <div className="grain" />
      <main className="store">
        <div className="store-layout">
          <div className="store-cover-col">
            <img
              className="store-cover"
              src={BOOK.coverSrc}
              alt={BOOK.coverAlt}
              width={BOOK.coverWidth}
              height={BOOK.coverHeight}
            />
          </div>

          <div className="store-copy">
            <p className="store-label">
              <span className="store-bar" />
              Launches December 15, 2026
            </p>
            <h1>
              Be <em>Rich</em> Now
            </h1>
            <p className="store-subtitle">{BOOK.subtitle}</p>
            <p className="store-author">
              <span>A book by</span>
              {BOOK.author}
            </p>
            <p className="store-description">{BOOK.description}</p>

            <section className="store-formats" aria-labelledby="store-formats-heading">
              <h2 className="store-formats-heading" id="store-formats-heading">
                Formats
              </h2>
              <ul className="store-format-list">
                {FORMATS.map((format) => (
                  <FormatRow format={format} key={format.id} />
                ))}
              </ul>
            </section>

            <StoreSignup />
          </div>
        </div>

        <footer className="store-footer">
          <a href="/">
            Unbreakable Wealth <span className="store-dot" /> berichnow.com
          </a>
        </footer>
      </main>
    </>
  );
}

function FormatRow({ format }: { format: BookFormat }) {
  const detail = formatDetail(format);

  return (
    <li className="store-format">
      <div>
        <p className="store-format-name">{format.name}</p>
        {detail ? <p className="store-format-detail">{detail}</p> : null}
      </div>
      <FormatAction format={format} />
    </li>
  );
}

function FormatAction({ format }: { format: BookFormat }) {
  const purchase = formatPurchase(format);

  if (purchase.state === 'external') {
    return (
      <a className="store-buy" href={purchase.href} target="_blank" rel="noopener noreferrer">
        {purchase.label}
        <span className="store-sr"> (opens in a new tab)</span>
      </a>
    );
  }

  if (purchase.state === 'direct') {
    return <DirectCheckoutSlot format={format} />;
  }

  return (
    <button
      className="store-buy is-waiting"
      type="button"
      disabled
      aria-label={`${format.name}, ${purchase.label}`}
    >
      {purchase.label}
    </button>
  );
}

/**
 * On-site checkout is not built. This is the place a later direct purchase
 * (BookFunnel for digital, print-on-demand for print, Shopify or Stripe,
 * including the buyer email and the purchase) replaces an external link
 * without redesigning the format list.
 */
function DirectCheckoutSlot({ format }: { format: BookFormat }) {
  return (
    <button
      className="store-buy is-waiting"
      type="button"
      disabled
      data-checkout="direct"
      data-format={format.id}
      aria-label={`${format.name}, ${UNAVAILABLE_LABEL}`}
    >
      {UNAVAILABLE_LABEL}
    </button>
  );
}
