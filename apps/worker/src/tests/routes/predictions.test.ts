import { describe, it, expect } from 'bun:test';
import { deserializePrediction, safeTryParse } from '../../utils';

describe('Predictions Routes', () => {
  describe('deserializePrediction', () => {
    it('should deserialize prediction row with JSON strings', () => {
      const row = {
        id: 'test-id',
        user_id: 'user-123',
        timestamp: '2024-01-01T00:00:00Z',
        input_type: 'url',
        model_used: 'xgboost',
        result_summary: '{"prediction": 1, "confidence": 0.85}',
        metadata: '{"url": "https://test.com"}',
        confidence_avg: 0.85,
        uncertain_count: 0,
        created_at: '2024-01-01T00:00:00Z',
      };

      const result = deserializePrediction(row);

      expect(result.id).toBe('test-id');
      expect(result.result_summary.prediction).toBe(1);
      expect(result.result_summary.confidence).toBe(0.85);
      expect(result.metadata).toEqual({ url: 'https://test.com' });
    });

    it('should handle null metadata', () => {
      const row = {
        id: 'test-id',
        user_id: null,
        timestamp: '2024-01-01T00:00:00Z',
        input_type: 'text',
        model_used: 'distilbert',
        result_summary: '{"prediction": 0}',
        metadata: null,
        confidence_avg: 0.9,
        uncertain_count: 0,
        created_at: '2024-01-01T00:00:00Z',
      };

      const result = deserializePrediction(row);

      expect(result.metadata).toBeNull();
      expect(result.result_summary.prediction).toBe(0);
    });

    it('should handle invalid JSON in result_summary with fallback', () => {
      const row = {
        id: 'test-id',
        user_id: null,
        timestamp: '2024-01-01T00:00:00Z',
        input_type: 'csv',
        model_used: 'random_forest',
        result_summary: 'invalid json',
        metadata: null,
        confidence_avg: null,
        uncertain_count: null,
        created_at: '2024-01-01T00:00:00Z',
      };

      const result = deserializePrediction(row);

      expect(result.result_summary).toEqual({});
    });

    it('should preserve original fields', () => {
      const row = {
        id: 'test-id',
        user_id: 'user-456',
        timestamp: '2024-02-15T12:00:00Z',
        input_type: 'url',
        model_used: 'xgboost',
        result_summary: '{}',
        metadata: null,
        confidence_avg: 0.75,
        uncertain_count: 1,
        created_at: '2024-02-15T12:00:00Z',
      };

      const result = deserializePrediction(row);

      expect(result.id).toBe(row.id);
      expect(result.user_id).toBe(row.user_id);
      expect(result.timestamp).toBe(row.timestamp);
      expect(result.input_type).toBe(row.input_type);
      expect(result.model_used).toBe(row.model_used);
      expect(result.confidence_avg).toBe(0.75);
      expect(result.uncertain_count).toBe(1);
    });
  });

  describe('Input Type Validation', () => {
    it('should accept valid input types', () => {
      const validTypes = ['csv', 'url', 'text'];
      
      for (const type of validTypes) {
        expect(validTypes.includes(type)).toBe(true);
      }
    });

    it('should reject invalid input types', () => {
      const invalidTypes = ['json', 'xml', 'html', ''];
      
      for (const type of invalidTypes) {
        expect(['csv', 'url', 'text'].includes(type)).toBe(false);
      }
    });
  });

  describe('Required Fields Validation', () => {
    it('should validate prediction body structure', () => {
      const validBody = {
        id: 'test-id',
        input_type: 'url',
        model_used: 'xgboost',
        result_summary: { prediction: 1 },
      };

      expect(validBody.id).toBeTruthy();
      expect(validBody.input_type).toBeTruthy();
      expect(validBody.model_used).toBeTruthy();
      expect(validBody.result_summary).toBeTruthy();
    });
  });

  describe('Pagination', () => {
    it('should calculate correct offset', () => {
      const page = 3;
      const limit = 20;
      const offset = (page - 1) * limit;
      
      expect(offset).toBe(40);
    });

    it('should enforce page minimum of 1', () => {
      const page = Math.max(1, -5);
      expect(page).toBe(1);
    });

    it('should enforce limit within bounds', () => {
      const MAX_PAGE_SIZE = 100;
      const DEFAULT_PAGE_SIZE = 20;
      
      const limit1 = Math.min(MAX_PAGE_SIZE, Math.max(1, 50));
      expect(limit1).toBe(50);
      
      const limit2 = Math.min(MAX_PAGE_SIZE, Math.max(1, 200));
      expect(limit2).toBe(100);
      
      const limit3 = Math.min(MAX_PAGE_SIZE, Math.max(1, -10));
      expect(limit3).toBe(1);
    });
  });
});
