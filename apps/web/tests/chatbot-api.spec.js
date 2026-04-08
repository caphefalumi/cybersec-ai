import { test, expect } from "@playwright/test";

test.describe("Chatbot API", () => {
  const workerUrl = "https://cybersec-history-worker.dangduytoan13l.workers.dev";

  test("should respond to hello message", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "hello",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.response).toBeTruthy();
  });

  test("should analyze URL for phishing", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "Check if https://example.com is phishing",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.tool_results).toHaveLength(1);
    expect(body.tool_results[0].tool).toBe("analyze_url");
    expect(body.tool_results[0].result.risk_level).toBeDefined();
  });

  test("should analyze text for phishing", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message:
          "Check this email: Your account has been suspended. Click here to verify immediately.",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.tool_results).toHaveLength(1);
    expect(body.tool_results[0].tool).toBe("analyze_text");
    expect(body.tool_results[0].result.is_phishing).toBe(true);
  });

  test("should respond to general security questions", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "How to identify phishing emails?",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.response).toContain("phishing");
  });

  test("should handle empty message", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "",
        history: [],
      },
    });

    expect(response.ok()).toBe(false);
    expect(response.status()).toBe(400);
  });

  test("should analyze SMS for phishing", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "Check this SMS: You won $1,000,000! Click here to claim!",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.tool_results).toHaveLength(1);
    expect(body.tool_results[0].tool).toBe("analyze_text");
    expect(body.tool_results[0].result.text_type).toBe("sms");
  });

  test("should show suspicious keywords in phishing analysis", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message:
          "Check this email: URGENT! Your bank account compromised. Verify password immediately.",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.tool_results[0].result.suspicious_keywords).toBeDefined();
    expect(body.tool_results[0].result.suspicious_keywords.length).toBeGreaterThan(0);
  });

  test("should include response and sources in output", async ({ request }) => {
    const response = await request.post(`${workerUrl}/api/chatbot`, {
      data: {
        message: "hello",
        history: [],
      },
    });

    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body).toHaveProperty("response");
    expect(body).toHaveProperty("tool_results");
    expect(body).toHaveProperty("sources");
  });
});
