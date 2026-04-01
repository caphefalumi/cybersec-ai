import { test, expect } from '@playwright/test';

test.describe('Chatbot Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard/chatbot');
  });

  test('should load chatbot page', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('CyberSec AI Assistant');
  });

  test('should show welcome message', async ({ page }) => {
    await expect(page.locator('text=I\'m CyberSec AI')).toBeVisible();
  });

  test('should accept user input and send message', async ({ page }) => {
    const input = page.locator('input[placeholder*="URL or text"]');
    const sendButton = page.locator('button[type="submit"]');
    
    await input.fill('hello');
    await sendButton.click();
    
    await expect(page.locator('text=hello')).toBeVisible();
  });

  test('should analyze URL input', async ({ page }) => {
    const input = page.locator('input[placeholder*="URL or text"]');
    const sendButton = page.locator('button[type="submit"]');
    
    await input.fill('Check if https://example.com is safe');
    await sendButton.click();
    
    await expect(page.locator('Risk:')).toBeVisible();
  });

  test('should analyze text input', async ({ page }) => {
    const input = page.locator('input[placeholder*="URL or text"]');
    const sendButton = page.locator('button[type="submit"]');
    
    await input.fill('Your account has been suspended. Click here to verify immediately.');
    await sendButton.click();
    
    await expect(page.locator('Risk:')).toBeVisible();
  });

  test('should show loading state while waiting for response', async ({ page }) => {
    const input = page.locator('input[placeholder*="URL or text"]');
    const sendButton = page.locator('button[type="submit"]');
    
    await input.fill('How to identify phishing?');
    await sendButton.click();
    
    await expect(page.locator('.animate-spin')).toBeVisible();
  });

  test('should have quick action buttons', async ({ page }) => {
    await expect(page.locator('button:has-text("Check URL")')).toBeVisible();
    await expect(page.locator('button:has-text("Check Email")')).toBeVisible();
    await expect(page.locator('button:has-text("Security Tips")')).toBeVisible();
  });

  test('quick action button should fill input', async ({ page }) => {
    await page.locator('button:has-text("Check URL")').click();
    
    const input = page.locator('input[placeholder*="URL or text"]');
    await expect(input).toHaveValue('https://example.com');
  });
});
