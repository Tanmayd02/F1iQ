// Runs on Vercel before every request: no login, no site. GitHub Pages ignores this file.
import { next } from "@vercel/functions";
import { check, recordVisit } from "./lock/core.js";
import { env } from "./lock/env.js";
import { lockPage } from "./lock/page.js";

export const config = { runtime: "nodejs" };

export default async function middleware(request, context) {
  let answer;
  try { answer = await check(request, env); } catch (error) { console.error("login check failed:", error.message); answer = { pass: false }; }
  if (!answer.pass) return lockPage(env.needCode);
  if (!answer.cookie) return next();
  context.waitUntil(recordVisit(env, answer.person, "Came back", request).catch((error) => console.error("visit not saved:", error.message)));
  return next({ headers: { "Set-Cookie": answer.cookie } });
}
