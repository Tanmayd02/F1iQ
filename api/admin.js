import { admin } from "../lock/core.js";
import { env } from "../lock/env.js";

export const POST = (request) => admin(request, env);
