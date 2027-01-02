import { enter } from "../lock/core.js";
import { env } from "../lock/env.js";

export const POST = (request) => enter(request, env);
