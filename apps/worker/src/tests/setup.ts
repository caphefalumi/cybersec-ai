export function createMockEnv() {
  return {
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => null,
          all: async () => ({ results: [] }),
          run: async () => ({ success: true, meta: { changes: 0 } }),
        }),
      }),
    } as unknown as D1Database,
    AI: {} as Ai,
    AVATARS: {
      put: async () => ({ key: "test-key" }),
      get: async () => null,
      delete: async () => {},
    } as unknown as R2Bucket,
  };
}
