import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  SparklesIcon,
  PaperAirplaneIcon,
  PencilIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { streamChatMessage } from "../services/api";
import ChatAnalysisResult from "../components/ChatAnalysisResult";

interface ToolResult {
  tool: string;
  result: {
    url?: string;
    text_type?: string;
    is_phishing?: boolean;
    risk_level?: string;
    confidence?: number;
    analysis?: string;
    suspicious_keywords?: string[];
  };
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  toolResults?: ToolResult[];
}

interface DonePayload {
  done?: boolean;
  response?: string;
  tool_results?: ToolResult[];
}

interface ParsedAssistantPayload {
  content: string;
  toolResults: ToolResult[];
}

const MAX_CHARS = 2000;

const examplePrompts = [
  "How do I identify a phishing email?",
  "Analyze this URL for security threats",
  "What are the latest cybersecurity threats?",
  "Explain multi-factor authentication",
  "How to secure my home network?",
  "What is zero-trust security model?",
];

const generateId = () => Math.random().toString(36).substring(2, 15);

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function extractAssistantPayload(
  rawResponse: string,
  streamedToolResults: ToolResult[],
): ParsedAssistantPayload {
  const parsed = safeJsonParse(rawResponse);

  if (parsed && typeof parsed === "object") {
    // Assistant responses are expected to be JSON but can fall back to plain
    // markdown text, so preserve whichever shape arrives.
    const candidate = parsed as { response?: unknown; tool_results?: unknown };
    const extractedResponse =
      typeof candidate.response === "string" ? candidate.response : rawResponse;
    const extractedToolResults = Array.isArray(candidate.tool_results)
      ? (candidate.tool_results as ToolResult[])
      : streamedToolResults;

    return {
      content: extractedResponse,
      toolResults: extractedToolResults,
    };
  }

  return {
    content: rawResponse,
    toolResults: streamedToolResults,
  };
}

function ChatbotPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hoverHideTimeoutRef = useRef<number | null>(null);

  const hasMessages = messages.length > 0;

  useEffect(() => {
    if (textareaRef.current) {
      // Reset then measure to support both growth and shrink; max height keeps
      // the input dock stable while long prompts remain scrollable.
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [inputValue]);

  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, streamingContent]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        textareaRef.current?.focus();
      }
      if (e.key === "Escape") {
        if (editingMessageId) {
          setEditingMessageId(null);
          setEditValue("");
        } else {
          setInputValue("");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingMessageId]);

  const clearHoverHideTimeout = useCallback(() => {
    if (hoverHideTimeoutRef.current !== null) {
      window.clearTimeout(hoverHideTimeoutRef.current);
      hoverHideTimeoutRef.current = null;
    }
  }, []);

  const handleMessageHoverEnter = useCallback(
    (messageId: string) => {
      clearHoverHideTimeout();
      setHoveredMessageId(messageId);
    },
    [clearHoverHideTimeout],
  );

  const handleMessageHoverLeave = useCallback(
    (messageId: string) => {
      clearHoverHideTimeout();
      // Small delay prevents action buttons from flickering while moving the
      // pointer between the bubble and the floating action menu.
      hoverHideTimeoutRef.current = window.setTimeout(() => {
        setHoveredMessageId((currentId) => (currentId === messageId ? null : currentId));
        hoverHideTimeoutRef.current = null;
      }, 350);
    },
    [clearHoverHideTimeout],
  );

  useEffect(() => {
    return () => {
      clearHoverHideTimeout();
    };
  }, [clearHoverHideTimeout]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData("text");
    if (/^https?:\/\//.test(pastedText)) {
      // URL pastes are converted into explicit analysis prompts so the backend
      // model takes the analysis path immediately.
      setInputValue(`Analyze this URL: ${pastedText}`);
      e.preventDefault();
    }
  }, []);

  const handleSend = useCallback(async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage: Message = {
      id: generateId(),
      role: "user",
      content: inputValue.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const messageToSend = inputValue.trim();
    setInputValue("");
    setIsLoading(true);
    setStreamingContent("");

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      // Detect if this is an analysis request
      const isAnalysisRequest =
        /analyze|check|scan|verify|inspect|is this (safe|phishing|legitimate|fraud)|phishing\?/i.test(
          messageToSend,
        ) || /https?:\/\/[^\s]+/i.test(messageToSend);

      let fullResponse = "";
      let toolResults: ToolResult[] = [];

      if (isAnalysisRequest) {
        // Analysis flows usually return structured tool results at completion,
        // so stream rendering is suppressed to avoid partial JSON on screen.
        // For analysis requests, wait for complete response without streaming
        await streamChatMessage(
          messageToSend,
          () => {}, // Don't show streaming for analysis
          (data: DonePayload) => {
            if (data.done) {
              fullResponse = data.response || "";
              toolResults = data.tool_results || [];
            }
          },
        );
      } else {
        // For general questions, stream normally
        await streamChatMessage(
          messageToSend,
          (chunk) => {
            fullResponse += chunk;
            setStreamingContent(fullResponse);
          },
          (data: DonePayload) => {
            if (data.done && data.tool_results) {
              toolResults = data.tool_results;
            }
          },
        );
      }

      const parsedPayload = extractAssistantPayload(fullResponse, toolResults);

      const assistantMessage: Message = {
        id: generateId(),
        role: "assistant",
        content: parsedPayload.content,
        timestamp: new Date(),
        toolResults: parsedPayload.toolResults.length > 0 ? parsedPayload.toolResults : undefined,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setStreamingContent("");
      setIsLoading(false);
    } catch (error) {
      console.error("Chat error:", error);
      const errorMessage: Message = {
        id: generateId(),
        role: "assistant",
        content: "Sorry, I encountered an error. Please try again.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      setStreamingContent("");
      setIsLoading(false);
    }
  }, [inputValue, isLoading]);

  const handleCopyMessage = useCallback(async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      setTimeout(() => setCopiedMessageId(null), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  }, []);

  const handleRegenerate = useCallback(async () => {
    const lastUserIndex = messages.findLastIndex((m) => m.role === "user");
    if (lastUserIndex === -1 || isLoading) return;

    const lastUserMessage = messages[lastUserIndex];
    const messagesBeforeRegenerate = messages.slice(0, lastUserIndex);
    setMessages(messagesBeforeRegenerate);
    setInputValue(lastUserMessage.content);
    setTimeout(() => handleSend(), 0);
  }, [messages, isLoading, handleSend]);

  const handleStartEdit = useCallback((message: Message) => {
    if (message.role !== "user") return;
    setEditingMessageId(message.id);
    setEditValue(message.content);
  }, []);

  const handleSaveEdit = useCallback(() => {
    if (!editingMessageId || !editValue.trim()) {
      setEditingMessageId(null);
      setEditValue("");
      return;
    }
    const updatedMessages = messages.map((m) =>
      m.id === editingMessageId ? { ...m, content: editValue.trim() } : m,
    );
    setMessages(updatedMessages);
    setEditingMessageId(null);
    setEditValue("");
    setInputValue(editValue.trim());
  }, [editingMessageId, editValue, messages]);

  const handleExampleClick = useCallback((prompt: string) => {
    setInputValue(prompt);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, []);

  const formatTime = (date: Date) => {
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white rounded-2xl shadow-card border border-sky-100 overflow-hidden">
      <div ref={chatContainerRef} className="chatbot-scrollbar flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6 pb-4">
          {!hasMessages && !isLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] md:min-h-[calc(100dvh-280px)]">
              <div className="text-center mb-12">
                <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg shadow-cyan-500/30">
                  <ShieldCheckIcon className="w-10 h-10 text-white" />
                </div>
                <h1 className="text-3xl md:text-4xl font-bold text-gray-900 font-heading mb-3">
                  How can I help secure your systems?
                </h1>
                <p className="text-gray-500 text-lg max-w-lg mx-auto">
                  Get instant analysis and expert guidance on cybersecurity threats,
                  vulnerabilities, and best practices.
                </p>
              </div>

              <div className="w-full max-w-2xl">
                <p className="text-sm font-medium text-gray-500 text-center mb-4">
                  Try asking about:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {examplePrompts.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => handleExampleClick(prompt)}
                      className="text-left p-4 bg-white border-2 border-gray-900 rounded-xl hover:border-black hover:shadow-md transition-all duration-200 cursor-pointer"
                    >
                      <p className="text-sm text-primary font-medium">{prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6 pt-6 pb-24">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  onMouseEnter={() => handleMessageHoverEnter(msg.id)}
                  onMouseLeave={() => handleMessageHoverLeave(msg.id)}
                >
                  <div
                    className={`max-w-[85%] w-full ${msg.role === "user" ? "ml-auto" : "mr-auto"}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex items-center gap-2 mb-2 ml-2">
                        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                          <SparklesIcon className="w-4 h-4 text-white" />
                        </div>
                        <span className="text-xs font-semibold text-gray-500">
                          Security Assistant
                        </span>
                      </div>
                    )}
                    <div
                      className={`
                        relative group
                        ${
                          msg.role === "user"
                            ? "bg-gradient-to-br from-primary to-secondary text-white shadow-md"
                            : "bg-white text-gray-800 shadow-sm"
                        }
                        p-4 shadow-sm
                      `}
                      style={{
                        borderRadius:
                          msg.role === "user"
                            ? "1.25rem 1.25rem 0.25rem 1.25rem"
                            : "1.25rem 1.25rem 1.25rem 0.25rem",
                      }}
                    >
                      {hoveredMessageId === msg.id && (
                        <div
                          className={`
                          absolute ${msg.role === "user" ? "-top-10 right-0" : "-top-10 left-0"}
                          flex items-center gap-1 bg-white rounded-lg shadow-lg border border-gray-200 p-1
                        `}
                          onMouseEnter={() => handleMessageHoverEnter(msg.id)}
                          onMouseLeave={() => handleMessageHoverLeave(msg.id)}
                        >
                          <button
                            onClick={() => handleCopyMessage(msg)}
                            className="p-1.5 hover:bg-gray-100 rounded transition-colors duration-150 cursor-pointer"
                          >
                            {copiedMessageId === msg.id ? (
                              <CheckIcon className="w-4 h-4 text-green-500" />
                            ) : (
                              <ClipboardDocumentIcon className="w-4 h-4 text-gray-500" />
                            )}
                          </button>
                          {msg.role === "user" && (
                            <button
                              onClick={() => handleStartEdit(msg)}
                              className="p-1.5 hover:bg-gray-100 rounded transition-colors duration-150 cursor-pointer"
                            >
                              <PencilIcon className="w-4 h-4 text-gray-500" />
                            </button>
                          )}
                          <button
                            onClick={handleRegenerate}
                            className="p-1.5 hover:bg-gray-100 rounded transition-colors duration-150 cursor-pointer"
                          >
                            <ArrowPathIcon className="w-4 h-4 text-gray-500" />
                          </button>
                        </div>
                      )}

                      {editingMessageId === msg.id ? (
                        <div className="space-y-3">
                          <textarea
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="w-full p-3 bg-white border border-gray-200 rounded-lg text-gray-800 placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                            rows={3}
                            autoFocus
                          />
                          <div className="flex gap-2 justify-end">
                            <button
                              onClick={() => {
                                setEditingMessageId(null);
                                setEditValue("");
                              }}
                              className="px-3 py-1.5 text-sm font-medium text-white/80 hover:text-white transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleSaveEdit}
                              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                            >
                              Save & Resend
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm md:text-base leading-relaxed break-words">
                          {msg.toolResults && msg.toolResults.length > 0 && (
                            <ChatAnalysisResult toolResults={msg.toolResults} />
                          )}
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                    <div
                      className={`flex items-center gap-2 mt-2 text-xs text-gray-500 ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <span>{formatTime(msg.timestamp)}</span>
                      {msg.role === "user" && <CheckIcon className="w-3 h-3 text-green-500" />}
                    </div>
                  </div>
                </div>
              ))}

              {streamingContent && (
                <div className="flex justify-start">
                  <div className="max-w-[85%]">
                    <div className="flex items-center gap-2 mb-2 ml-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                        <SparklesIcon className="w-4 h-4 text-white" />
                      </div>
                      <span className="text-xs font-semibold text-gray-500">
                        Security Assistant
                      </span>
                    </div>
                    <div
                      className="bg-white text-gray-800 p-4 shadow-sm"
                      style={{ borderRadius: "1.25rem 1.25rem 1.25rem 0.25rem" }}
                    >
                      <div className="text-sm md:text-base leading-relaxed break-words">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {streamingContent}
                        </ReactMarkdown>
                        <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isLoading && !streamingContent && (
                <div className="flex justify-start">
                  <div className="max-w-[85%]">
                    <div className="flex items-center gap-2 mb-2 ml-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                        <SparklesIcon className="w-4 h-4 text-white" />
                      </div>
                      <span className="text-xs font-semibold text-gray-500">
                        Security Assistant
                      </span>
                    </div>
                    <div
                      className="bg-white p-4 shadow-sm"
                      style={{ borderRadius: "1.25rem 1.25rem 1.25rem 0.25rem" }}
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          <div
                            className="w-2 h-2 bg-primary rounded-full animate-bounce"
                            style={{ animationDelay: "0ms" }}
                          />
                          <div
                            className="w-2 h-2 bg-primary rounded-full animate-bounce"
                            style={{ animationDelay: "150ms" }}
                          />
                          <div
                            className="w-2 h-2 bg-primary rounded-full animate-bounce"
                            style={{ animationDelay: "300ms" }}
                          />
                        </div>
                        <span className="text-sm text-gray-500">
                          Analyzing threat indicators...
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 z-10 border-t border-gray-200 bg-white/95 p-4 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto">
          <div className="relative bg-white border-0 border-gray-300 rounded-2xl focus-within:border-primary transition-all duration-200">
            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask about security threats..."
              className="w-full px-4 py-3 pr-12 resize-none rounded-2xl focus:outline-none text-sm md:text-base min-h-[48px] max-h-[200px] bg-white"
              rows={1}
              disabled={isLoading}
              autoFocus
            />
            <button
              onClick={handleSend}
              disabled={isLoading || !inputValue.trim()}
              className="absolute right-2 bottom-2 p-2 bg-gradient-to-br from-primary to-secondary text-white rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <PaperAirplaneIcon className="w-5 h-5" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between mt-2 px-1">
            <span className="hidden sm:inline text-xs text-gray-500">
              <kbd className="px-1.5 py-0.5 bg-gray-100 rounded border border-gray-200 font-mono text-[10px]">
                Enter
              </kbd>
              <span className="ml-1">to send</span>
            </span>
            <span
              className={`ml-auto text-xs ${inputValue.length > MAX_CHARS ? "text-red-500 font-semibold" : "text-gray-500"}`}
            >
              {inputValue.length} / {MAX_CHARS}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatbotPage;
