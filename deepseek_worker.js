// Kept so old habits work: the same as `node worker.js --provider deepseek ...`.
"use strict";
process.argv.splice(2, 0, "--provider", "deepseek");
require("./worker").main();
