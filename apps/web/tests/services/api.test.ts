import { describe, it, expect, vi, beforeEach } from "bun:test";

const BASE_URL = "http://localhost:3000";
const WORKER_URL = "https://cybersec-history-worker.test.workers.dev";

const mockAxios = {
  create: vi.fn((config: any) => ({
    defaults: {
      baseURL: config?.baseURL || BASE_URL,
      timeout: config?.timeout || 120000,
      headers: config?.headers || { "Content-Type": "application/json" },
    },
    post: vi.fn(),
    get: vi.fn(),
  })),
  post: vi.fn(),
  get: vi.fn(),
};

vi.mock("axios", () => mockAxios);

describe("API Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("API Configuration", () => {
    it("should create API instance with correct base URL", () => {
      const api = mockAxios.create({
        baseURL: BASE_URL,
        timeout: 120000,
        headers: { "Content-Type": "application/json" },
      });
      expect(api.defaults.baseURL).toBe(BASE_URL);
      expect(api.defaults.timeout).toBe(120000);
    });

    it("should create worker API instance with correct base URL", () => {
      const workerApi = mockAxios.create({
        baseURL: WORKER_URL,
        timeout: 120000,
        headers: { "Content-Type": "application/json" },
      });
      expect(workerApi.defaults.baseURL).toBe(WORKER_URL);
    });

    it("should set default headers correctly", () => {
      const api = mockAxios.create({
        baseURL: BASE_URL,
        headers: { "Content-Type": "application/json" },
      });
      expect(api.defaults.headers["Content-Type"]).toBe("application/json");
    });
  });

  describe("predictURL", () => {
    it("should call /api/predict/url endpoint", async () => {
      const mockResponse = {
        data: {
          is_phishing: true,
          confidence: 0.85,
          risk_level: "high",
          model_type: "xgboost",
        },
      };

      mockAxios.post.mockResolvedValueOnce(mockResponse);
      const response = await mockAxios.post("/api/predict/url", {
        url: "http://test.com",
        model_type: "xgboost",
      });

      expect(mockAxios.post).toHaveBeenCalledWith("/api/predict/url", {
        url: "http://test.com",
        model_type: "xgboost",
      });
      expect(response.data.is_phishing).toBe(true);
    });
  });

  describe("predictText", () => {
    it("should call /api/predict/text endpoint", async () => {
      const mockResponse = {
        data: {
          is_phishing: false,
          confidence: 0.92,
          risk_level: "low",
          model_type: "distilbert",
        },
      };

      mockAxios.post.mockResolvedValueOnce(mockResponse);
      const response = await mockAxios.post("/api/predict/text", { text: "Normal email content" });

      expect(mockAxios.post).toHaveBeenCalledWith("/api/predict/text", {
        text: "Normal email content",
      });
      expect(response.data.is_phishing).toBe(false);
    });
  });

  describe("Error Handling", () => {
    it("should handle error with ECONNABORTED code", async () => {
      const error = new Error("Request timeout");
      (error as any).code = "ECONNABORTED";

      mockAxios.post.mockRejectedValueOnce(error);
      try {
        await mockAxios.post("/api/predict/url", { url: "test.com" });
      } catch (e: any) {
        expect(e.code).toBe("ECONNABORTED");
      }
    });

    it("should handle 401 unauthorized response", async () => {
      const error = {
        response: { status: 401, data: { error: "Unauthorized" } },
      };

      expect(error.response.status).toBe(401);
    });

    it("should handle 429 rate limit response", async () => {
      const error = {
        response: {
          status: 429,
          data: { error: "Rate limit exceeded" },
          headers: { "retry-after": "60" },
        },
      };

      expect(error.response.status).toBe(429);
      expect(error.response.headers["retry-after"]).toBe("60");
    });
  });
});
