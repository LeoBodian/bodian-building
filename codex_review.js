// Kept so old habits work: a review through OpenRouter on the old default model, unless you pick another.
"use strict";
const given = (name) => process.argv.some((arg) => arg === name || arg.startsWith(`${name}=`));
if (!given("--provider") && !process.env.REVIEWER_PROVIDER) process.argv.splice(2, 0, "--provider", "openrouter");
if (!given("--model") && !process.env.REVIEWER_MODEL) process.argv.splice(2, 0, "--model", "openai/gpt-6.1-terra");
require("./reviewer").main();
