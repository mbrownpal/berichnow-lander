'use client';

import { useState } from 'react';
import { postLead } from '@/lib/lead-source-client';
import { CHAPTER_DOWNLOAD_PATH, CHAPTER_SIGNUP_PATH } from '@/lib/store';

export function StoreSignup() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await postLead(CHAPTER_SIGNUP_PATH, { email });
      if (!response.ok) {
        throw new Error('Subscription failed');
      }
      window.location.href = CHAPTER_DOWNLOAD_PATH;
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <section className="store-signup" id="notify" aria-labelledby="store-signup-heading">
      <h2 id="store-signup-heading">
        Get the <em>first chapter</em> free.
      </h2>
      <form onSubmit={handleSubmit}>
        <label className="store-sr" htmlFor="store-email">
          Your email
        </label>
        <input
          id="store-email"
          type="email"
          name="email"
          placeholder="Your email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          disabled={loading}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Sending...' : 'Send Me Chapter One'}
        </button>
      </form>
      {error ? (
        <p className="store-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="store-fineprint">
        Chapter one hits your inbox today. On December 15 you get exclusive early access. No spam.
      </p>
    </section>
  );
}
