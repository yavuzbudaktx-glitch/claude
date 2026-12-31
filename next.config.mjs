import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  // The climb is a standalone static site with its own service worker.
  publicExcludes: ["!noprecache/**/*", "!climb/**/*"],
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    // Never satisfy /zuya or API navigations from a stale precache — the login
    // page must always come fresh from the network so a half-updated service
    // worker can't serve an old, broken auth bundle.
    navigateFallbackDenylist: [/^\/zuya/, /^\/api/, /^\/climb/],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/climb", destination: "/climb/index.html", permanent: false }];
  },
};

export default withPWA(nextConfig);
