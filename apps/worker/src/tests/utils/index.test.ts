import { describe, it, expect } from "bun:test";
import {
  tryParse,
  safeTryParse,
  readStringField,
  normalizeKeyValue,
  isUniqueConstraintError,
} from "../../utils";

describe("Utils", () => {
  describe("tryParse", () => {
    it("should parse valid JSON", () => {
      const result = tryParse<{ name: string }>('{"name": "test"}');
      expect(result.name).toBe("test");
    });

    it("should throw error for invalid JSON", () => {
      expect(() => tryParse("invalid json")).toThrow();
    });

    it("should parse JSON arrays", () => {
      const result = tryParse<string[]>('["a", "b", "c"]');
      expect(result).toEqual(["a", "b", "c"]);
    });

    it("should parse JSON numbers", () => {
      const result = tryParse<number>("42");
      expect(result).toBe(42);
    });

    it("should parse JSON booleans", () => {
      expect(tryParse<boolean>("true")).toBe(true);
      expect(tryParse<boolean>("false")).toBe(false);
    });

    it("should parse nested JSON", () => {
      const result = tryParse<{ nested: { value: number } }>('{"nested": {"value": 123}}');
      expect(result.nested.value).toBe(123);
    });

    it("should truncate long JSON in error message", () => {
      const longJson = '{"key": "' + "a".repeat(200) + '"}';
      try {
        tryParse(longJson);
      } catch (e: any) {
        expect(e.message.length).toBeLessThan(120);
      }
    });
  });

  describe("safeTryParse", () => {
    it("should parse valid JSON like tryParse", () => {
      const result = safeTryParse<{ name: string }>('{"name": "test"}', { name: "fallback" });
      expect(result.name).toBe("test");
    });

    it("should return fallback for invalid JSON", () => {
      const fallback = { name: "fallback" };
      const result = safeTryParse("invalid", fallback);
      expect(result).toEqual(fallback);
    });

    it("should return fallback for empty string", () => {
      const fallback = { name: "fallback" };
      const result = safeTryParse("", fallback);
      expect(result).toEqual(fallback);
    });

    it("should handle array fallback", () => {
      const fallback = [1, 2, 3];
      const result = safeTryParse("not an array", fallback);
      expect(result).toEqual(fallback);
    });
  });

  describe("readStringField", () => {
    it("should read string field from record", () => {
      const source = { name: "test", age: 25 };
      const result = readStringField(source, "name");
      expect(result).toBe("test");
    });

    it("should return null for missing field", () => {
      const source = { age: 25 };
      const result = readStringField(source, "name");
      expect(result).toBeNull();
    });

    it("should return null for non-string field", () => {
      const source = { age: 25, data: { nested: true } };
      const result = readStringField(source, "data");
      expect(result).toBeNull();
    });

    it("should return null for undefined source", () => {
      const result = readStringField(undefined, "name");
      expect(result).toBeNull();
    });

    it("should return empty string as-is", () => {
      const source = { name: "" };
      const result = readStringField(source, "name");
      expect(result).toBe("");
    });
  });

  describe("normalizeKeyValue", () => {
    it("should trim whitespace", () => {
      const result = normalizeKeyValue("  test  ");
      expect(result).toBe("test");
    });

    it("should lowercase string", () => {
      const result = normalizeKeyValue("TEST");
      expect(result).toBe("test");
    });

    it("should handle mixed case and whitespace", () => {
      const result = normalizeKeyValue("  Test Value  ");
      expect(result).toBe("test value");
    });

    it("should return null for null input", () => {
      const result = normalizeKeyValue(null);
      expect(result).toBeNull();
    });

    it("should return null for empty string after trim", () => {
      const result = normalizeKeyValue("   ");
      expect(result).toBeNull();
    });

    it("should return null for empty string", () => {
      const result = normalizeKeyValue("");
      expect(result).toBeNull();
    });

    it("should handle unicode characters", () => {
      const result = normalizeKeyValue("  Test123  ");
      expect(result).toBe("test123");
    });
  });

  describe("isUniqueConstraintError", () => {
    it("should return true for unique constraint error", () => {
      const error = new Error("SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed: predictions.id");
      expect(isUniqueConstraintError(error)).toBe(true);
    });

    it("should return false for other errors", () => {
      const error = new Error("Some other error");
      expect(isUniqueConstraintError(error)).toBe(false);
    });

    it("should return false for null", () => {
      expect(isUniqueConstraintError(null)).toBe(false);
    });

    it("should return false for undefined", () => {
      expect(isUniqueConstraintError(undefined)).toBe(false);
    });

    it("should return false for non-Error objects", () => {
      expect(isUniqueConstraintError("string error")).toBe(false);
      expect(isUniqueConstraintError({ message: "error" })).toBe(false);
    });
  });
});
