# SubtitleParrot – ops notes
- Rename: set BRAND_NAME / BASE_URL in .env (or edit config.js), regenerate public/og.png (tools/make-og.py "<Name>"), restart: sudo systemctl restart ceo-subs
- make-og.py requires Python 3 and Pillow (PIL). Example: python3 tools/make-og.py "SubtitleParrot" (writes public/og.png; uses tools/mark.png when present)
- Models / limits: config.js
- SEO pages: lib/seo-data.js (sitemap updates automatically)
- Strings: i18n/{en,es,pt}.json
- Logs: journalctl -u ceo-subs -f
- Logo mark: public/favicon.svg (same SVG inline in lib/pages.js); tools/mark.png is used by make-og.py
