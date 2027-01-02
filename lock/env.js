import { store } from "./store.js";
import { makeNotifier } from "./notify.js";

export const env = {
  store,
  secret: process.env.F1IQ_SECRET,
  adminCode: process.env.F1IQ_ADMIN_CODE,
  // Open sign-up by default (anyone with the link). Set F1IQ_REQUIRE_CODE=yes to ask for a code instead.
  needCode: process.env.F1IQ_REQUIRE_CODE === "yes",
  notify: makeNotifier(),
};
