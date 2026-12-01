// Single place to rename the product / change the domain / set plan limits.
export const config = {
  brand: process.env.BRAND_NAME || 'SubtitleParrot',
  tagline: 'AI subtitles & translation for any video',
  baseUrl: (process.env.BASE_URL || 'https://subtitleparrot.com').replace(/\/$/, ''),
  port: Number(process.env.PORT || 8790),
  contactEmail: process.env.CONTACT_EMAIL || 'support@subtitleparrot.com',
  operator: 'Ricardo Estefano Rosa, Brazil',
  // GA4 Measurement ID (e.g. G-XXXXXXXX). Tag is rendered only when this is set.
  gaMeasurementId: ((id) => /^G-[A-Z0-9]+$/i.test(id) ? id : '')((process.env.GA_MEASUREMENT_ID || '').trim()),
  // Gemini
  transcribeModels: (process.env.TRANSCRIBE_MODELS || 'gemini-3.5-flash-lite,gemini-3.8-flash').split(','),
  translateModels: (process.env.TRANSLATE_MODELS || 'gemini-3.5-flash-lite,gemini-3.8-flash').split(','),
  // Limits (free preview)
  previewSeconds: 120,          // free users: only the first 2 minutes are transcribed (enforced server-side)
  previewsPerDay: 1,            // per account (email) AND per IP, per UTC day
  guestPreviewsPerDay: 150,     // global backstop for previews started without an email (then email is required)
  previewTranslationsPerPreview: 3,
  freeDownloadSeconds: 60,      // free preview: SRT/VTT download of cues in the first 60 s (cut client-side; server never has more than previewSeconds)
  // Length caps: free previews are trimmed to previewSeconds server-side. Paid videos (minutes or a
  // single credit) are uploaded in paidChunkSeconds WAV parts, each split into chunkSeconds Gemini calls,
  // so the per-request cap below (maxUploadBytes / paidChunkSeconds) is not a per-video cap.
  // Per-video caps: plans.single.maxMinutes (credit) and paidMaxSeconds (minutes balance).
  dailySecondsPerIp: 300,       // in-memory backstop per IP per day (previews are 120 s)
  dailyTranslationsPerIp: 10,
  maxUploadBytes: 20 * 1024 * 1024, // 16 kHz mono WAV, 10 min ~= 19.2 MB (server trims to previewSeconds)
  maxSubtitleBytes: 1024 * 1024,  // uploaded .srt/.vtt (nginx: location = /api/subtitles)
  maxSubtitleCues: 1500,          // same as the /api/translate line cap
  concurrency: 2,
  maxQueue: 8,
  chunkSeconds: 120,
  // Public pricing (single source for landing, /pricing, terms, refunds and JSON-LD)
  // Public buy buttons. Keep false until live Dodo keys/products/webhook exist; PAYMENTS_LIVE=1 in .env flips it.
  paymentsLive: process.env.PAYMENTS_LIVE === '1',
  // Hidden test path: signed-in emails listed here see working buy buttons even while paymentsLive is false.
  paytestEmails: (process.env.PAYTEST_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
  // Dodo Payments (merchant of record). Secrets live only in .env (DODO_API_KEY, DODO_WEBHOOK_SECRET).
  dodo: {
    env: process.env.DODO_ENV === 'live' ? 'live' : 'test',
    apiBase: (process.env.DODO_API_BASE || (process.env.DODO_ENV === 'live' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com')).replace(/\/$/, ''),
    // Product IDs per mode (not secret). Live products created 2026-11-21 as copies of the test ones.
    // Switch back to test: in .env set DODO_ENV/DODO_API_BASE/DODO_API_KEY/DODO_WEBHOOK_SECRET from their *_TEST copies.
    products: {
      test: { single: 'pdt_0NsM20sjjjYerHzYl1K3I', pro: 'pdt_0NsM21AKbkv5IkivRtIr1', annual: 'pdt_0NsM21RyXXwbE5WPCO8DX', pack60: 'pdt_0NsM21kmFJDxcv8RaOUQc', pack180: 'pdt_0NsM228omLkIy0d8lw7v5' },
      live: { single: 'pdt_0NsRtMKm2nA7ykDXj7ht1', pro: 'pdt_0NsRtMYOgcUur9vFtTTA5', annual: 'pdt_0NsRtMlLiv2iRfEGc2f5r', pack60: 'pdt_0NsRtMzwo6KoFQqsoi5Rz', pack180: 'pdt_0NsRtNEQHfQpwk6BdqsDg' },
    },
    webhookIds: { test: 'ep_3MMyVgavDuvvkVRxDspj05ZhOve', live: 'ep_3MQiq2gRz3depWHoS17BDCMr8R0' },
    // One-time listing-localization service (not app plans). Kept out of `products` so dodoReady() stays exact.
    listingProducts: {
      test: {},
      live: { basic: 'pdt_0NsvYKEOXrecIXseLe5KX', standard: 'pdt_0NsvYKKNS8Tpi2VFXpUpe', premium: 'pdt_0NsvYKOZLC4LfjiGkUDoE' },
    },
  },
  // Paid processing
  paidMaxSeconds: 3 * 3600,     // longest single video on minutes balance
  paidChunkSeconds: 600,        // client uploads paid audio in <=10 min WAV parts (same 20 MB cap as previews)
  paidTranslationsPerVideo: 10,
  plans: {
    free: { previewMinutes: 2, previewsPerDay: 1, priceUsd: 0 },
    single: { priceUsd: 5, maxMinutes: 30 },
    pro: { priceUsd: 19, minutes: 600, period: 'month' },
    annual: { priceUsd: 180, monthlyUsd: 15, minutes: 600, period: 'year' },
    packs: [
      { priceUsd: 12, minutes: 60 },
      { priceUsd: 25, minutes: 180 },
    ],
  },
};
