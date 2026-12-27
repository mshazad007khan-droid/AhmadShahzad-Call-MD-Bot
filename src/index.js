// AhmadShahzad Call MD Bot — alag bot, main bot se bilkul alag service
const store = require('./store');
const sessions = require('./sessions');
const commands = require('./commands');
const { createWeb } = require('./web');

(async () => {
  await store.initStore();
  sessions.setMessageHandler(commands.handle);
  const port = Number(process.env.PORT || 8080);
  createWeb().listen(port, () => console.log(`[call-md] web http://localhost:${port} pair + /admin.html`));
  const n = await sessions.restoreAll();
  console.log(`[call-md] ${n} saved session wapas lane ki koshish`);
})().catch((e) => { console.error(e); process.exit(1); });
