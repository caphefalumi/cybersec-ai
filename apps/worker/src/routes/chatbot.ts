import { Hono } from "hono";
import { createWorkersAI } from "workers-ai-provider";
import { generateText, streamText } from "ai";
import { CYBERSECURITY_SYSTEM_PROMPT, AI_MODEL } from "../config";
import { detectAnalysisIntent } from "../services/chatbot";
import type { Env, ChatResponse } from "../types";

const chatbot = new Hono<{ Bindings: Env }>();

chatbot.post("/stream", async (c) => {
  try {
    const body = await c.req.json();
    const userMessage = body.message || "";

    if (!userMessage.trim()) {
      return c.json({ error: "Empty message" }, 400);
    }

    const workersai = createWorkersAI({ binding: c.env.AI });
    const { needsAnalysis, hasUrl } = detectAnalysisIntent(userMessage);

    let systemPrompt = CYBERSECURITY_SYSTEM_PROMPT;
    if (needsAnalysis) {
      // Prompt is specialized at runtime so the model emits tool_results only
      // when an analysis intent is detected.
      if (hasUrl) {
        const urlMatch = userMessage.match(/https?:\/\/[^\s]+/i);
        systemPrompt += `\n\nThe user is asking you to analyze this URL: ${urlMatch?.[0]}. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      } else {
        systemPrompt += `\n\nThe user is asking you to analyze text/email/SMS content. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      }
    }

    const result = await streamText({
      model: workersai(AI_MODEL) as ReturnType<typeof workersai>,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    });

    const stream = result.toTextStreamResponse();
    const reader = stream.body?.getReader();

    if (!reader) {
      return c.json({ error: "Failed to create stream" }, 500);
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          let fullResponse = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              let finalData: string;
              try {
                const parsed = JSON.parse(fullResponse);
                if (parsed.tool_results && parsed.response) {
                  finalData = JSON.stringify({
                    response: parsed.response,
                    tool_results: parsed.tool_results,
                    sources: [],
                    done: true,
                  });
                } else {
                  finalData = JSON.stringify({
                    response: fullResponse,
                    tool_results: [],
                    sources: [],
                    done: true,
                  });
                }
              } catch {
                // Keep non-JSON generations usable instead of failing the whole
                // stream response contract.
                finalData = JSON.stringify({
                  response: fullResponse,
                  tool_results: [],
                  sources: [],
                  done: true,
                });
              }

              controller.enqueue(encoder.encode(`data: ${finalData}\n\n`));
              controller.close();
              break;
            }

            const chunk = decoder.decode(value, { stream: true });
            fullResponse += chunk;

            // Stream incremental chunks as SSE so the web app can render token
            // progress while retaining fullResponse for final JSON parse.
            const chunkData = JSON.stringify({ response: chunk, done: false });
            controller.enqueue(encoder.encode(`data: ${chunkData}\n\n`));
          }
        } catch (error) {
          controller.error(error);
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: unknown) {
    console.error("Chatbot stream error:", error);
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

chatbot.post("/", async (c) => {
  try {
    const body = await c.req.json();
    const userMessage = body.message || "";

    if (!userMessage.trim()) {
      return c.json({ error: "Empty message" }, 400);
    }

    const workersai = createWorkersAI({ binding: c.env.AI });
    const { needsAnalysis, hasUrl } = detectAnalysisIntent(userMessage);

    let systemPrompt = CYBERSECURITY_SYSTEM_PROMPT;
    if (needsAnalysis) {
      if (hasUrl) {
        const urlMatch = userMessage.match(/https?:\/\/[^\s]+/i);
        systemPrompt += `\n\nThe user is asking you to analyze this URL: ${urlMatch?.[0]}. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      } else {
        systemPrompt += `\n\nThe user is asking you to analyze text/email/SMS content. You MUST respond with a JSON object containing tool_results and response fields as specified above.`;
      }
    }

    const result = await generateText({
      model: workersai(AI_MODEL) as ReturnType<typeof workersai>,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    });

    let responseText = result.text;
    let toolResults: ChatResponse["tool_results"] = [];

    try {
      const parsed = JSON.parse(responseText);
      if (parsed.tool_results && parsed.response) {
        toolResults = parsed.tool_results;
        responseText = parsed.response;
      }
    } catch { }

    return c.json({ response: responseText, tool_results: toolResults, sources: [] });
  } catch (error: unknown) {
    console.error("Chatbot error:", error);
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

export default chatbot;
