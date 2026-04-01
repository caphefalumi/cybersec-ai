import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, AlertTriangle, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { sendChatMessage } from '../services/api';

const ChatMessage = ({ role, content, toolResults }) => {
  const isUser = role === 'user';
  
  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div className={`flex gap-2 max-w-[85%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
          isUser ? 'bg-blue-600' : 'bg-gradient-to-r from-cyan-600 to-blue-800'
        }`}>
          {isUser ? <User className="w-4 h-4 text-white" /> : <Bot className="w-4 h-4 text-white" />}
        </div>
        <div className={`rounded-2xl px-4 py-2 ${
          isUser ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800'
        }`}>
          <p className="text-sm whitespace-pre-wrap">{content}</p>
          
          {toolResults && toolResults.length > 0 && (
            <div className="mt-3 space-y-2">
              {toolResults.map((tr, idx) => (
                <div key={idx} className="bg-white rounded-lg p-3 border text-xs">
                  <div className="font-semibold text-gray-600 mb-1">{tr.tool}</div>
                  {tr.result && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {tr.result.is_phishing !== undefined && (
                          tr.result.is_phishing ? 
                            <AlertTriangle className="w-4 h-4 text-red-500" /> :
                            <CheckCircle className="w-4 h-4 text-green-500" />
                        )}
                        <span className={`font-medium ${
                          tr.result.risk_level === 'high' ? 'text-red-600' :
                          tr.result.risk_level === 'medium' ? 'text-yellow-600' : 'text-green-600'
                        }`}>
                          Risk: {tr.result.risk_level?.toUpperCase() || 'UNKNOWN'}
                        </span>
                      </div>
                      {tr.result.confidence && (
                        <div className="text-gray-500">
                          Confidence: {(tr.result.confidence * 100).toFixed(1)}%
                        </div>
                      )}
                      {tr.result.analysis && (
                        <div className="text-gray-600 mt-1">{tr.result.analysis}</div>
                      )}
                      {tr.result.suspicious_keywords && tr.result.suspicious_keywords.length > 0 && (
                        <div className="mt-2">
                          <span className="text-red-500 font-medium">Suspicious: </span>
                          <span className="text-red-600">{tr.result.suspicious_keywords.join(', ')}</span>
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
      content: 'Hello! I\'m CyberSec AI. I can help you analyze URLs, emails, and text for phishing and fraud detection. Just paste a URL or text content, and I\'ll check if it\'s safe!'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    try {
      const history = messages
        .filter(m => m.role !== 'system')
        .map(m => ({ role: m.role, content: m.content }));
      
      const response = await sendChatMessage(userMessage, history);
      
      setMessages(prev => [
        ...prev,
        { 
          role: 'assistant', 
          content: response.response,
          toolResults: response.tool_results
        }
      ]);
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
    }
  };

  const quickActions = [
    { label: 'Check URL', example: 'https://example.com' },
    { label: 'Check Email', example: 'Your account has been suspended. Click here to verify.' },
    { label: 'Security Tips', example: 'How to identify phishing emails?' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-cyan-50 to-blue-50 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-cyan-600 via-cyan-700 to-blue-800 px-6 py-4">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Bot className="w-6 h-6" />
              CyberSec AI Assistant
            </h1>
            <p className="text-cyan-100 text-sm">AI-powered cybersecurity analysis</p>
          </div>

          <div className="h-[500px] overflow-y-auto p-4 bg-gray-50">
            {messages.map((msg, idx) => (
              <ChatMessage 
                key={idx} 
                role={msg.role} 
                content={msg.content} 
                toolResults={msg.toolResults}
              />
            ))}
            
            {loading && (
              <div className="flex gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-cyan-600 to-blue-800 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div className="bg-gray-100 rounded-2xl px-4 py-3">
                  <Loader2 className="w-5 h-5 animate-spin text-cyan-600" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t bg-white">
            <div className="flex gap-2 mb-3 flex-wrap">
              {quickActions.map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => setInput(action.example)}
                  className="text-xs px-3 py-1 bg-cyan-50 text-cyan-700 rounded-full hover:bg-cyan-100 transition-colors"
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
                placeholder="Enter a URL or text to analyze..."
                className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-4 py-3 bg-gradient-to-r from-cyan-600 to-blue-800 text-white rounded-xl hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
