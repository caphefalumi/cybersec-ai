import { describe, it, expect } from "bun:test";
import {
  formatConfidence,
  getRiskColor,
  type PredictionResult,
  type RiskLevel,
} from "../../src/types";

describe("Type Utilities", () => {
  describe("formatConfidence", () => {
    it("should format confidence score as percentage with 1 decimal", () => {
      expect(formatConfidence(0.85)).toBe("85.0%");
      expect(formatConfidence(0.5)).toBe("50.0%");
      expect(formatConfidence(1.0)).toBe("100.0%");
      expect(formatConfidence(0.123456)).toBe("12.3%");
    });

    it("should handle edge cases", () => {
      expect(formatConfidence(0)).toBe("0.0%");
      expect(formatConfidence(0.9999)).toBe("100.0%");
    });
  });

  describe("getRiskColor", () => {
    it("should return correct color for high risk", () => {
      expect(getRiskColor("high")).toBe("text-red-600");
    });

    it("should return correct color for medium risk", () => {
      expect(getRiskColor("medium")).toBe("text-yellow-600");
    });

    it("should return correct color for low risk", () => {
      expect(getRiskColor("low")).toBe("text-green-600");
    });

    it("should return default color for unknown risk level", () => {
      expect(getRiskColor("unknown")).toBe("text-gray-600");
      expect(getRiskColor("")).toBe("text-gray-600");
    });
  });

  describe("Type Guards", () => {
    it("should validate PredictionResult structure", () => {
      const validResult: PredictionResult = {
        is_phishing: true,
        confidence: 0.85,
        model_type: "xgboost",
        risk_level: "high",
      };

      expect(validResult.is_phishing).toBe(true);
      expect(validResult.confidence).toBe(0.85);
      expect(validResult.model_type).toBe("xgboost");
    });

    it("should allow optional fields", () => {
      const minimalResult: PredictionResult = {
        is_phishing: false,
        confidence: 0.5,
        model_type: "random_forest",
      };

      expect(minimalResult.is_phishing).toBe(false);
      expect(minimalResult.prediction).toBeUndefined();
      expect(minimalResult.analysis).toBeUndefined();
    });
  });

  describe("RiskLevel Type", () => {
    it("should accept valid risk levels", () => {
      const riskLevels: RiskLevel[] = ["low", "medium", "high"];
      expect(riskLevels).toContain("low");
      expect(riskLevels).toContain("medium");
      expect(riskLevels).toContain("high");
    });
  });
});
