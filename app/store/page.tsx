import { StorePurchase } from '@/components/StorePurchase';
import { StoreSignup } from '@/components/StoreSignup';
import { BOOK, FORMATS } from '@/lib/store';
import './store.css';

export default function StorePage() {
  return (
    <>
      <div className="grain" />
      <main className="store">
        <div className="store-product">
          <div className="store-cover-panel">
            <img
              className="store-cover"
              src={BOOK.coverSrc}
              alt={BOOK.coverAlt}
              width={BOOK.coverWidth}
              height={BOOK.coverHeight}
            />
          </div>

          <div className="store-buycol">
            <p className="store-kicker">A book by {BOOK.author}</p>
            <h1>
              Be <em>Rich</em> Now
            </h1>
            <p className="store-subtitle">{BOOK.subtitle}</p>
            <p className="store-description">{BOOK.description}</p>
            <StorePurchase formats={FORMATS} />
            <StoreSignup />
          </div>
        </div>

        <footer className="store-footer">
          <a href="/">berichnow.com</a>
        </footer>
      </main>
    </>
  );
}
