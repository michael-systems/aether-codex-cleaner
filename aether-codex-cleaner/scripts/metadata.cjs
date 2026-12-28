'use strict';
// Dedicated read-only entry point. No ticket, prompt, RPC or HTTP listing.
require('./cleaner.cjs').metadata(process.argv.slice(2)).then(
  rows=>console.log('AETHER_META:'+JSON.stringify(rows)),
  ()=>{console.log('AETHER_META:ERROR');process.exitCode=1}
);
