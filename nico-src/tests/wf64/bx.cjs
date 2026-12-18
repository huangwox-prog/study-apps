const { open } = require("./lib2.cjs");
(async () => { const { ctx, p } = await open(); console.log(await p.evaluate(() => Object.values(App.events()).map((e) => (e.cat || "(shell)") + ":" + e.mode).join(", "))); await ctx.close(); })();
