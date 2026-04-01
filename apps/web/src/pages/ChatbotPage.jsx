import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Send, Bot, AlertTriangle, CheckCircle, Loader2, Sparkles } from 'lucide-react';
import { streamChatMessage } from '../services/api';
import { useAuth0 } from '@auth0/auth0-react';

const ChatMessage = ({ role, content, toolResults, isStreaming }) => {
  const isUser = role === 'user';
  const { user } = useAuth0();
  
  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div className={`flex gap-2 max-w-[85%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 overflow-hidden ${
          isUser ? 'bg-blue-600' : 'bg-gradient-to-r from-cyan-600 to-blue-800'
        }`}>
          {isUser && user?.picture ? (
            <img src={user.picture} alt="Profile" className="w-full h-full object-cover" />
          ) : isUser ? (
            <span className="text-white text-xs font-semibold">{user?.name?.[0]?.toUpperCase() || 'U'}</span>
          ) : (
            <Bot className="w-4 h-4 text-white" />
          )}
        </div>
        <div className={`rounded-2xl px-4 py-3 ${
          isUser ? 'bg-blue-600 text-white' : 'bg-white text-gray-800 border border-gray-200'
        }`}>
          {!isUser ? (
            <ReactMarkdown 
              remarkPlugins={[remarkGfm]}
              components={{
                table: ({node, ...props}) => (
                  <table className="min-w-full border-collapse border border-gray-300 text-xs my-2" {...props} />
                ),
                th: ({node, ...props}) => (
                  <th className="border border-gray-300 bg-gray-100 px-2 py-1 text-left font-semibold" {...props} />
                ),
                td: ({node, ...props}) => (
                  <td className="border border-gray-300 px-2 py-1" {...props} />
                ),
                p: ({node, ...props}) => (
                  <p className="mb-2 last:mb-0 text-sm" {...props} />
                ),
                ul: ({node, ...props}) => (
                  <ul className="list-disc list-inside mb-2 space-y-1 text-sm" {...props} />
                ),
                ol: ({node, ...props}) => (
                  <ol className="list-decimal list-inside mb-2 space-y-1 text-sm" {...props} />
                ),
                li: ({node, ...props}) => (
                  <li className="text-sm" {...props} />
                ),
                h1: ({node, ...props}) => (
                  <h1 className="text-lg font-bold mb-2 text-gray-900" {...props} />
                ),
                h2: ({node, ...props}) => (
                  <h2 className="text-base font-bold mb-2 text-gray-900" {...props} />
                ),
                h3: ({node, ...props}) => (
                  <h3 className="text-sm font-semibold mb-1 text-gray-900" {...props} />
                ),
                strong: ({node, ...props}) => (
                  <strong className="font-semibold text-gray-900" {...props} />
                ),
                em: ({node, ...props}) => (
                  <em className="text-gray-600" {...props} />
                ),
                code: ({node, ...props}) => (
                  <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono text-gray-800" {...props} />
                ),
                blockquote: ({node, ...props}) => (
                  <blockquote className="border-l-4 border-cyan-500 pl-3 italic text-gray-600 my-2" {...props} />
                ),
                hr: () => <hr className="my-3 border-gray-300" />,
              }}
            >
              {content}
            </ReactMarkdown>
          ) : (
            <p className="text-sm whitespace-pre-wrap">{content}</p>
          )}
          
          {isStreaming && (
            <span className="inline-block w-2 h-4 bg-cyan-600 animate-pulse ml-1" />
          )}
          
          {toolResults && toolResults.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-gray-200 pt-3">
              {toolResults.map((tr, idx) => (
                <div key={idx} className="bg-gray-50 rounded-lg p-3 border border-gray-200 text-xs">
                  <div className="font-semibold text-cyan-700 mb-2 flex items-center gap-2">
                    <Sparkles className="w-3 h-3" />
                    {tr.tool === 'analyze_url' ? 'URL Analysis' : 'Text Analysis'}
                  </div>
                  {tr.result && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {tr.result.is_phishing !== undefined && (
                          tr.result.is_phishing ? 
                            <AlertTriangle className="w-4 h-4 text-red-500" /> :
                            <CheckCircle className="w-4 h-4 text-green-500" />
                        )}
                        <span className={`font-medium px-2 py-0.5 rounded text-xs ${
                          tr.result.risk_level === 'high' ? 'bg-red-100 text-red-700' :
                          tr.result.risk_level === 'medium' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'
                        }`}>
                          {tr.result.risk_level?.toUpperCase() || 'UNKNOWN'} RISK
                        </span>
                      </div>
                      {tr.result.confidence && (
                        <div className="flex items-center gap-2">
                          <span className="text-gray-500 text-xs">Confidence:</span>
                          <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-[100px]">
                            <div 
                              className={`h-2 rounded-full ${
                                tr.result.risk_level === 'high' ? 'bg-red-500' :
                                tr.result.risk_level === 'medium' ? 'bg-yellow-500' : 'bg-green-500'
                              }`}
                              style={{ width: `${(tr.result.confidence * 100).toFixed(0)}%` }}
                            />
                          </div>
                          <span className="text-gray-600 font-medium text-xs">{(tr.result.confidence * 100).toFixed(0)}%</span>
                        </div>
                      )}
                      {tr.result.analysis && (
                        <div className="text-gray-600 mt-1 text-xs">{tr.result.analysis}</div>
                      )}
                      {tr.result.suspicious_keywords && tr.result.suspicious_keywords.length > 0 && (
                        <div className="mt-2">
                          <span className="text-red-600 font-medium text-xs">Suspicious Keywords:</span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {tr.result.suspicious_keywords.map((kw, i) => (
                              <span key={i} className="px-2 py-0.5 bg-red-100 text-red-700 rounded text-xs">{kw}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default function ChatbotPage() {
  const [messages, setMessages] = useState([
    { 
      role: 'assistant', 
      content: "I'm ready to help you analyze security threats!\n\n**How can I help:**\n1. **URL Analysis** - Paste a URL to check for phishing indicators\n2. **Text Analysis** - Share email or SMS content to detect fraud\n3. **Security Advice** - Ask about best practices for identifying scams\n\nWhat would you like me to examine today?"
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState(null);
  const [currentStreamingContent, setCurrentStreamingContent] = useState('');
  const messagesEndRef = useRef(null);
  const { user } = useAuth0();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, currentStreamingContent]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    const messageId = Date.now();
    setStreamingMessageId(messageId);
    setCurrentStreamingContent('');

    try {
      await new Promise((resolve, reject) => {
        streamChatMessage(
          userMessage,
          (chunk) => {
            setCurrentStreamingContent(prev => prev + chunk);
          },
          (data) => {
            setMessages(prev => [
              ...prev,
              { 
                role: 'assistant', 
                content: data.response || currentStreamingContent,
                toolResults: data.tool_results
              }
            ]);
            resolve(data);
          }
        );
      });
    } catch (error) {
      setMessages(prev => [
        ...prev,
        { 
          role: 'assistant', 
          content: `Error: ${error.message || 'Failed to get response. Please try again.'}`
        }
      ]);
    } finally {
      setLoading(false);
      setStreamingMessageId(null);
      setCurrentStreamingContent('');
    }
  };

  const quickActions = [
    { label: 'Check URL', example: 'https://example.com' },
    { label: 'Check Email', example: 'Check this email: Your account has been suspended. Click here to verify.' },
    { label: 'Security Tips', example: 'How to identify phishing emails?' },
  ];

  return (
    <div className="h-full flex flex-col bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-3 p-4 md:p-6 border-b border-gray-200 bg-white">
        <div className="w-8 md:w-10 h-8 md:h-10 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-800 flex items-center justify-center">
          <Sparkles className="w-4 md:w-5 h-4 md:h-5 text-white" />
        </div>
        <div>
          <h1 className="text-lg md:text-xl font-bold text-gray-900">AI Chat</h1>
          <p className="text-xs md:text-sm text-gray-500">NVIDIA Nemotron</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-6 space-y-3 md:space-y-4 bg-white min-h-0">
        {messages.map((msg, idx) => (
          <ChatMessage 
            key={idx} 
            role={msg.role} 
            content={msg.content} 
            toolResults={msg.toolResults}
          />
        ))}
        
        {loading && currentStreamingContent && (
          <div className="flex gap-2 md:gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-r from-cyan-600 to-blue-800 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="rounded-2xl px-3 md:px-4 py-2 md:py-3 bg-white border border-gray-200 max-w-[85%]">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {currentStreamingContent}
              </ReactMarkdown>
            </div>
          </div>
        )}
        
        {loading && !currentStreamingContent && (
          <div className="flex gap-2 md:gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-r from-cyan-600 to-blue-800 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="bg-white rounded-2xl px-3 md:px-4 py-2 md:py-3 border border-gray-200">
              <Loader2 className="w-4 md:w-5 h-4 md:h-5 animate-spin text-cyan-600" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-3 md:p-6 border-t border-gray-200 bg-white">
        <div className="flex gap-2 mb-3 flex-wrap">
          {quickActions.map((action, idx) => (
            <button
              key={idx}
              onClick={() => setInput(action.example)}
              className="text-xs px-2 md:px-3 py-1.5 bg-cyan-50 text-cyan-700 rounded-full hover:bg-cyan-100 transition-colors border border-cyan-200"
            >
              {action.label}
            </button>
          ))}
        </div>
        
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="URL or text to analyze..."
            className="flex-1 px-3 md:px-4 py-2 md:py-3 text-base border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-3 md:px-4 py-2 md:py-3 bg-gradient-to-r from-cyan-600 to-blue-800 text-white rounded-xl hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
          >
            <Send className="w-4 md:w-5 h-4 md:h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
