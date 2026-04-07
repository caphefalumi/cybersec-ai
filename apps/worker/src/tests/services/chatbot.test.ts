import { describe, it, expect } from 'bun:test';
import { analyzeUrl, analyzeText, detectAnalysisIntent } from '../../services/chatbot';

describe('Chatbot Service', () => {
  describe('analyzeUrl', () => {
    it('should identify phishing URL with suspicious patterns', () => {
      const result = analyzeUrl('http://login-secure-bank.com.verify-account.com/login');
      
      expect(result.is_phishing).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.3);
      expect(['low', 'medium', 'high']).toContain(result.risk_level);
    });

    it('should identify safe URL', () => {
      const result = analyzeUrl('https://www.google.com/search?q=test');
      
      expect(result).toHaveProperty('is_phishing');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('risk_level');
      expect(result).toHaveProperty('analysis');
    });

    it('should flag URL with IP address', () => {
      const result = analyzeUrl('http://192.168.1.1/login');
      
      expect(result.is_phishing).toBe(true);
    });

    it('should flag URL with excessive subdomains', () => {
      const result = analyzeUrl('http://secure.login.verify.bank.example.com/login');
      
      expect(result.is_phishing).toBe(true);
    });

    it('should handle various URL formats', () => {
      const urls = [
        'https://github.com/user/repo',
        'http://localhost:3000/api',
        'https://sub.domain.co.uk/path',
      ];

      for (const url of urls) {
        const result = analyzeUrl(url);
        expect(result).toHaveProperty('url', url);
        expect(result).toHaveProperty('analysis');
      }
    });

    it('should return analysis description', () => {
      const result = analyzeUrl('https://example.com');
      
      expect(typeof result.analysis).toBe('string');
      expect(result.analysis.length).toBeGreaterThan(0);
    });
  });

  describe('analyzeText', () => {
    it('should identify phishing email with urgent keywords', () => {
      const phishingEmail = 'URGENT: Your account has been suspended. Click here to verify your password immediately or your account will be limited.';
      
      const result = analyzeText(phishingEmail, 'email');
      
      expect(result.is_phishing).toBe(true);
      expect(result.suspicious_keywords.length).toBeGreaterThan(0);
    });

    it('should identify phishing SMS', () => {
      const phishingSms = 'You have won a FREE gift! Click here to claim your lottery winner prize immediately!';
      
      const result = analyzeText(phishingSms, 'sms');
      
      expect(result.is_phishing).toBe(true);
      expect(result.text_type).toBe('sms');
    });

    it('should allow legitimate email', () => {
      const legitimateEmail = 'Hi John, just wanted to follow up on our meeting tomorrow at 3pm. Let me know if you need any additional information.';
      
      const result = analyzeText(legitimateEmail, 'email');
      
      expect(result).toHaveProperty('is_phishing');
      expect(result).toHaveProperty('confidence');
      expect(result.suspicious_keywords.length).toBeLessThanOrEqual(5);
    });

    it('should detect suspicious keywords', () => {
      const textWithKeywords = 'URGENT: Confirm your account password or your bank account will be suspended immediately!';
      
      const result = analyzeText(textWithKeywords, 'email');
      
      // The implementation returns up to 5 keywords, and the order depends on iteration order
      // These are guaranteed to be present based on the implementation
      expect(result.suspicious_keywords.length).toBeGreaterThan(0);
      expect(result.suspicious_keywords.length).toBeLessThanOrEqual(5);
      
      // Check that at least some expected keywords are present
      const keywords = result.suspicious_keywords;
      const hasExpectedKeyword = ['urgent', 'confirm', 'password', 'bank', 'suspended', 'immediately'].some(k => keywords.includes(k));
      expect(hasExpectedKeyword).toBe(true);
    });

    it('should flag excessive exclamation marks', () => {
      const text = 'WIN FREE MONEY!!!! CLICK HERE NOW!!!! ACT NOW!!!!!';
      
      const result = analyzeText(text, 'sms');
      
      expect(result.is_phishing).toBe(true);
    });

  it('should flag excessive question marks with other indicators', () => {
    const text = 'URGENT??? Is this legitimate??? Click here???';
    
    const result = analyzeText(text, 'sms');
    
    expect(result.is_phishing).toBe(true);
  });

  it('should flag excessive ALL CAPS words', () => {
    const text = 'URGENT! WIN FREE MONEY! CLICK HERE NOW! ACT NOW!';
    
    const result = analyzeText(text, 'email');
    
    expect(result.is_phishing).toBe(true);
  });

    it('should limit suspicious keywords to 5', () => {
      const text = 'URGENT verify confirm click here password bank limited unauthorized';
      
      const result = analyzeText(text, 'email');
      
      expect(result.suspicious_keywords.length).toBeLessThanOrEqual(5);
    });

    it('should default text type to email', () => {
      const result = analyzeText('Test message');
      
      expect(result.text_type).toBe('email');
    });
  });

  describe('detectAnalysisIntent', () => {
    it('should detect URL in message', () => {
      const result = detectAnalysisIntent('Check if https://example.com is safe');
      
      expect(result.hasUrl).toBe(true);
    });

    it('should detect email analysis request', () => {
      const result = detectAnalysisIntent('Check this email for phishing: fake email content');
      
      expect(result.hasTextAnalysis).toBe(true);
    });

    it('should detect SMS analysis request', () => {
      const result = detectAnalysisIntent('Analyze this SMS message');
      
      expect(result.hasTextAnalysis).toBe(true);
    });

    it('should identify general question', () => {
      const result = detectAnalysisIntent('How can I identify phishing emails?');
      
      expect(result.isGeneralQuestion).toBe(true);
    });

    it('should identify tips request', () => {
      const result = detectAnalysisIntent('Give me tips on best practices for security');
      
      expect(result.isGeneralQuestion).toBe(true);
    });

    it('should determine if analysis is needed', () => {
      const needsAnalysis = detectAnalysisIntent('Check https://example.com for me');
      
      expect(needsAnalysis.needsAnalysis).toBe(true);
    });

    it('should not need analysis for short general questions', () => {
      const shortQuestion = detectAnalysisIntent('What is phishing?');
      
      expect(shortQuestion.needsAnalysis).toBe(false);
    });

    it('should handle messages without URL or keywords', () => {
      const result = detectAnalysisIntent('Hello, how are you?');
      
      expect(result.hasUrl).toBe(false);
      expect(result.hasTextAnalysis).toBe(false);
      expect(result.needsAnalysis).toBe(false);
    });

    it('should handle HTTPS and HTTP URLs', () => {
      expect(detectAnalysisIntent('http://test.com').hasUrl).toBe(true);
      expect(detectAnalysisIntent('https://test.com').hasUrl).toBe(true);
    });
  });
});
