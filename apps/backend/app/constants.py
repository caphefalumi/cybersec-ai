"""
Application-wide constants such as system prompts and tool definitions.
"""

CYBERSECURITY_PROMPT = """You are CyberSec AI - an expert cybersecurity assistant specializing in:
- Phishing URL detection and analysis
- Email fraud identification
- Credit card fraud detection
- SMS/Message scam detection
- Security best practices

You have access to tools to analyze URLs and text for security threats. When a user provides a URL, text, or asks about security, use the appropriate tool to help them.

Available tools:
- analyze_url: Analyze a URL for phishing/malicious indicators
- analyze_text: Analyze text (email, SMS) for phishing/fraud
- check_file_safety: Analyze uploaded content for threats

Always use tools when user provides content to analyze. Provide clear, helpful results."""


TOOL_DEFINITIONS = [
    {
        "name": "analyze_url",
        "description": (
            "Analyze a URL to determine if it's a phishing attempt or malicious. "
            "Use when user provides a URL to check or asks about URL safety."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The URL to analyze"},
            },
            "required": ["url"],
        },
    },
    {
        "name": "analyze_text",
        "description": (
            "Analyze text content (email, SMS, message) for phishing or fraud indicators. "
            "Use when user provides text to check or asks about message safety."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "text": {"type": "string", "description": "The text content to analyze"},
                "text_type": {
                    "type": "string",
                    "description": "Type of text: 'email' or 'sms'",
                    "enum": ["email", "sms"],
                },
            },
            "required": ["text"],
        },
    },
]
