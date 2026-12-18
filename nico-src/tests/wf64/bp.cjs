const { open } = require("./lib2.cjs");
(async () => { const { ctx, p } = await open(1280, 900, false); await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.click('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForTimeout(300); await (await p.$('form[data-form="taikai-create"]')).screenshot({ path: "/tmp/wf/bp.png" }); await ctx.close(); })();
