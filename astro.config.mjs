import { defineConfig } from 'astro/config';
import { hagilight, hagilightFavicon } from '@hagicode/hagilight/integration';

// The site URL feeds sitemap, canonical links and metadata. Hosting activation is a separate stage.
export default defineConfig({
  site: process.env.UPP_SITE_URL ?? 'https://status.hagicode.com',
  output: 'static',
  // PostHog, Google Analytics and 51LA are composed in StatusLayout.astro with one consent popup, so the integration's own PostHog and popup are off here.
  integrations: [hagilight({ rss: false, llms: false, analytics: { posthog: { enabled: false } } }), hagilightFavicon()],
});
