'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#020b14',
          color: '#e2e8f0',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            padding: '28px',
            borderRadius: '14px',
            backgroundColor: '#0a1929',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: '0 0 10px', fontSize: '20px', fontWeight: 700 }}>
            Something went wrong
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#94a3b8' }}>
            {error?.message || 'An unexpected error occurred while loading the page.'}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#00bcd4',
              color: '#020b14',
              fontWeight: 700,
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
