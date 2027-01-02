// Where accounts, codes and visits live: a private Vercel Blob store.
import { del, get, list, put } from "@vercel/blob";

const PRIVATE = { access: "private", addRandomSuffix: false, contentType: "application/json" };
async function read(path) {
  const found = await get(path, { access: "private", useCache: false });
  return found?.statusCode === 200 ? JSON.parse(await new Response(found.stream).text()) : null;
}
const write = (path, data) => put(path, JSON.stringify(data), { ...PRIVATE, allowOverwrite: true });
async function all(prefix) {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}
const personPath = (id) => `people/${id}.json`;

export const store = {
  person: (id) => (/^[0-9a-f]{32}$/.test(id) ? read(personPath(id)) : null),
  /** False when the name already has an account. */
  async addPerson(person) {
    if (await read(personPath(person.id))) return false;
    await put(personPath(person.id), JSON.stringify(person), { ...PRIVATE, allowOverwrite: false });
    return true;
  },
  savePerson: (person) => write(personPath(person.id), person),
  removePerson: (id) => del(personPath(id)),
  people: async () => (await Promise.all((await all("people/")).map((b) => read(b.pathname)))).filter(Boolean),
  // Until the owner's page has saved a list, the first code comes from the project's settings.
  codes: async () => (await read("codes.json")) || (process.env.F1IQ_FIRST_CODE ? [{ code: process.env.F1IQ_FIRST_CODE, note: "First code", on: true }] : []),
  setCodes: (codes) => write("codes.json", codes),
  fails: async (id) => (await read(`fails/${id}.json`)) || { count: 0, at: 0 },
  setFails: (id, fails) => write(`fails/${id}.json`, fails),
  // The visit is written in the file's name, so listing the names is enough to show them all.
  addVisit: (visit) => put(`visits/${visit.at}.${Buffer.from(JSON.stringify(visit)).toString("base64url")}`, "-", { ...PRIVATE, allowOverwrite: true }),
  async visits(limit) {
    return (await all("visits/")).map((b) => { try { return JSON.parse(Buffer.from(b.pathname.split(".")[1], "base64url").toString()); } catch { return null; } })
      .filter(Boolean).sort((a, b) => b.at - a.at).slice(0, limit);
  },
};
