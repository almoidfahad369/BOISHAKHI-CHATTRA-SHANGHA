'use client'
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="bn">
      <body style={{ fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100dvh', textAlign: 'center' }}>
        <div>
          <h1>সাইটটি এখন লোড হচ্ছে না</h1>
          <p>The site could not load. / কিছুক্ষণ পর আবার চেষ্টা করুন।</p>
          <button type="button" onClick={reset} style={{ padding: '0.75rem 1.25rem', background: '#0b6e2e', color: '#fff', border: 0, borderRadius: 6 }}>আবার চেষ্টা করুন</button>
        </div>
      </body>
    </html>
  )
}
