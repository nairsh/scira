import { defineCloudflareConfig } from '@opennextjs/cloudflare';

const config = defineCloudflareConfig({});
config.buildCommand = 'pnpm build && node scripts/remove-node-proxy-manifest.mjs';

export default config;
