import { beforeAll, afterAll, afterEach } from "bun:test";

global.fetch = globalThis.fetch;

beforeAll(() => {
  Object.defineProperty(globalThis, "crypto", {
    value: {
      randomUUID: () => crypto.randomUUID(),
    },
  });
});

afterAll(() => {});
afterEach(() => {});
