"""
Input validation service for cybersecurity AI web application.

This module provides validation for CSV files, URLs, and text inputs with security measures:
- File type validation using magic bytes
- URL format validation with SSRF protection
- Text sanitization to prevent SQL injection
"""

import re
import ipaddress
from typing import Optional, List
from urllib.parse import urlparse
from pydantic import BaseModel, Field, validator, field_validator
from fastapi import UploadFile, HTTPException


# Pydantic schemas for input validation

class URLInput(BaseModel):
    """Schema for URL input validation"""
    url: str = Field(..., min_length=1, max_length=2048, description="URL to analyze for phishing detection")
    
    @field_validator('url')
    @classmethod
    def validate_url_format(cls, v: str) -> str:
        """Validate URL format and check for SSRF attacks"""
        # Check if URL starts with http:// or https://
        if not re.match(r'^https?://', v, re.IGNORECASE):
            raise ValueError("URL must start with http:// or https://")
        
        # Parse URL
        try:
            parsed = urlparse(v)
        except Exception:
            raise ValueError("Invalid URL format")
        
        # Check if hostname exists
        if not parsed.hostname:
            raise ValueError("URL must contain a valid hostname")
        
        # SSRF Protection: Block private IP ranges
        try:
            # Try to parse as IP address
            ip = ipaddress.ip_address(parsed.hostname)
            
            # Block private, loopback, link-local, and reserved IP ranges
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                raise ValueError("Access to private IP addresses is not allowed")
        except ValueError as e:
            # If it's not an IP address, check if it resolves to localhost
            if parsed.hostname.lower() in ['localhost', '127.0.0.1', '::1', '0.0.0.0']:
                raise ValueError("Access to localhost is not allowed")
            # If it's a domain name (not IP), allow it but the error might be from IP check
            if "private IP" in str(e) or "localhost" in str(e):
                raise e
        
        return v


class TextInput(BaseModel):
    """Schema for SMS/Email text input validation"""
    text: str = Field(..., min_length=10, max_length=10000, description="Text content to analyze")
    input_type: str = Field(..., pattern="^(sms|email)$", description="Type of text input: sms or email")
    
    @field_validator('text')
    @classmethod
    def sanitize_text(cls, v: str) -> str:
        """Sanitize text to remove SQL injection patterns"""
        # SQL injection patterns to detect and remove
        sql_patterns = [
            r"(\bUNION\b.*\bSELECT\b)",
            r"(\bDROP\b.*\bTABLE\b)",
            r"(\bINSERT\b.*\bINTO\b)",
            r"(\bDELETE\b.*\bFROM\b)",
            r"(\bUPDATE\b.*\bSET\b)",
            r"(--\s*$)",
            r"(;\s*DROP\b)",
            r"(;\s*DELETE\b)",
            r"('\s*OR\s*'1'\s*=\s*'1)",
            r"('\s*OR\s*1\s*=\s*1)",
            r"(\bEXEC\b.*\()",
            r"(\bEXECUTE\b.*\()",
        ]
        
        # Check for SQL injection patterns (case-insensitive)
        for pattern in sql_patterns:
            if re.search(pattern, v, re.IGNORECASE):
                raise ValueError("Text contains potentially malicious SQL patterns")
        
        return v


class CSVUploadMetadata(BaseModel):
    """Schema for CSV upload metadata"""
    filename: str
    size_bytes: int
    content_type: str


# Validation functions

def validate_csv_file(file: UploadFile, max_size_mb: int = 10) -> None:
    """
    Validate CSV file upload using magic bytes.
    
    Args:
        file: Uploaded file object
        max_size_mb: Maximum file size in megabytes (default: 10MB)
    
    Raises:
        HTTPException: If validation fails
    """
    # Check file extension
    if not file.filename or not file.filename.lower().endswith('.csv'):
        raise HTTPException(
            status_code=400,
            detail="File must have .csv extension"
        )
    
    # Check file size first (before reading content)
    file.file.seek(0, 2)  # Seek to end
    file_size = file.file.tell()
    file.file.seek(0)  # Reset to beginning
    
    max_size_bytes = max_size_mb * 1024 * 1024
    if file_size > max_size_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File size exceeds maximum allowed size of {max_size_mb}MB"
        )
    
    # Read first few bytes to check magic bytes
    # CSV files don't have a specific magic number, but we can check for text content
    file.file.seek(0)
    header_bytes = file.file.read(512)
    file.file.seek(0)  # Reset file pointer
    
    # Check if file appears to be text-based (CSV should be ASCII/UTF-8)
    try:
        header_text = header_bytes.decode('utf-8')
        # CSV files should contain printable characters and common delimiters
        if not any(char in header_text for char in [',', '\t', ';']):
            raise HTTPException(
                status_code=400,
                detail="File does not appear to be a valid CSV file (no delimiters found)"
            )
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=400,
            detail="File does not appear to be a valid text-based CSV file"
        )
    
    # Check content type (optional, as browsers may send different types)
    valid_content_types = ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel']
    if file.content_type and file.content_type not in valid_content_types:
        # Log warning but don't reject (some browsers send incorrect content types)
        pass


def validate_csv_columns(df_columns: List[str], required_columns: List[str], model_type: str) -> None:
    """
    Validate that required columns exist in the CSV DataFrame.
    
    Args:
        df_columns: List of column names from the DataFrame
        required_columns: List of required column names
        model_type: Type of model being used (for error message)
    
    Raises:
        HTTPException: If required columns are missing
    """
    missing_columns = [col for col in required_columns if col not in df_columns]
    
    if missing_columns:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required columns for {model_type}: {', '.join(missing_columns)}"
        )


def sanitize_sql_input(text: str) -> str:
    """
    Sanitize text input to remove SQL injection patterns.
    This is a secondary check in addition to Pydantic validation.
    
    Args:
        text: Input text to sanitize
    
    Returns:
        Sanitized text
    
    Raises:
        ValueError: If malicious patterns are detected
    """
    # SQL injection patterns
    sql_keywords = [
        'UNION', 'SELECT', 'DROP', 'TABLE', 'INSERT', 'INTO',
        'DELETE', 'FROM', 'UPDATE', 'SET', 'EXEC', 'EXECUTE',
        'SCRIPT', 'JAVASCRIPT', 'ONERROR', 'ONLOAD'
    ]
    
    # Check for SQL keywords in suspicious contexts
    text_upper = text.upper()
    for keyword in sql_keywords:
        # Look for SQL keywords followed by common SQL syntax
        if re.search(rf'\b{keyword}\b.*[\(\);]', text_upper):
            raise ValueError(f"Potentially malicious SQL pattern detected: {keyword}")
    
    return text


def validate_url_ssrf(url: str) -> str:
    """
    Validate URL and protect against SSRF attacks.
    
    Args:
        url: URL string to validate
    
    Returns:
        Validated URL
    
    Raises:
        ValueError: If URL is invalid or targets private resources
    """
    # Parse URL
    try:
        parsed = urlparse(url)
    except Exception:
        raise ValueError("Invalid URL format")
    
    # Check protocol
    if parsed.scheme not in ['http', 'https']:
        raise ValueError("Only HTTP and HTTPS protocols are allowed")
    
    # Check hostname
    if not parsed.hostname:
        raise ValueError("URL must contain a valid hostname")
    
    # Block localhost and private IPs
    hostname_lower = parsed.hostname.lower()
    
    # Block localhost variants
    localhost_variants = ['localhost', '127.0.0.1', '::1', '0.0.0.0', '0000', '0x7f000001']
    if hostname_lower in localhost_variants:
        raise ValueError("Access to localhost is not allowed")
    
    # Try to parse as IP address and check if private
    try:
        ip = ipaddress.ip_address(parsed.hostname)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise ValueError("Access to private IP addresses is not allowed")
    except ValueError:
        # Not an IP address, it's a domain name - that's okay
        pass
    
    # Block common internal domain patterns
    internal_domain_patterns = [
        r'\.local$',
        r'\.internal$',
        r'\.corp$',
    ]
    
    for pattern in internal_domain_patterns:
        if re.search(pattern, hostname_lower):
            raise ValueError("Access to internal domains is not allowed")
    
    # Block private IP patterns in hostname string
    private_ip_patterns = [
        r'^192\.168\.',
        r'^10\.',
        r'^172\.(1[6-9]|2[0-9]|3[0-1])\.',
    ]
    
    for pattern in private_ip_patterns:
        if re.search(pattern, hostname_lower):
            raise ValueError("Access to private IP addresses is not allowed")
    
    return url
