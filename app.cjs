// CommonJS startup wrapper for cPanel "Setup Node.js App" (Phusion Passenger)
// Run `npm run build:cpanel` locally before uploading to cPanel.
process.chdir(__dirname);
process.env.NODE_ENV = process.env.NODE_ENV || 'production';

import('./dist-server/server.mjs').catch((err) => {
  console.error('Failed to launch AuraNav server:', err);
  process.exit(1);
});
