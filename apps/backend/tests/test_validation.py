"""
Unit tests for input validation service.
"""

import pytest
from io import BytesIO
from fastapi import UploadFile, HTTPException
from pydantic import ValidationError

from app.services.validation import (
    URLInput,
    TextInput,
    CSVUploadMetadata,
    validate_csv_file,
    validate_csv_columns,
    sanitize_sql_input,
    validate_url_ssrf,
)


class TestURLInput:
    """Test cases for URL input validation"""
    
    def test_valid_http_url(self):
        """Test valid HTTP URL"""
        url_input = URLInput(url="http://example.com")
        assert url_input.url == "http://example.com"
    
    def test_valid_https_url(self):
        """Test valid HTTPS URL"""
        url_input = URLInput(url="https://example.com/path?query=value")
        assert url_input.url == "https://example.com/path?query=value"
    
    def test_invalid_url_no_protocol(self):
        """Test URL without protocol"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="example.com")
        assert "must start with http://" in str(exc_info.value)
    
    def test_invalid_url_ftp_protocol(self):
        """Test URL with unsupported protocol"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="ftp://example.com")
        assert "must start with http://" in str(exc_info.value)
    
    def test_ssrf_protection_localhost(self):
        """Test SSRF protection blocks localhost"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="http://localhost:8080")
        assert "localhost" in str(exc_info.value).lower()
    
    def test_ssrf_protection_127_0_0_1(self):
        """Test SSRF protection blocks 127.0.0.1"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="http://127.0.0.1")
        assert "localhost" in str(exc_info.value).lower()
    
    def test_ssrf_protection_private_ip_192(self):
        """Test SSRF protection blocks private IP 192.168.x.x"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="http://192.168.1.1")
        assert "private" in str(exc_info.value).lower()
    
    def test_ssrf_protection_private_ip_10(self):
        """Test SSRF protection blocks private IP 10.x.x.x"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="http://10.0.0.1")
        assert "private" in str(exc_info.value).lower()
    
    def test_ssrf_protection_private_ip_172(self):
        """Test SSRF protection blocks private IP 172.16-31.x.x"""
        with pytest.raises(ValidationError) as exc_info:
            URLInput(url="http://172.16.0.1")
        assert "private" in str(exc_info.value).lower()


class TestTextInput:
    """Test cases for text input validation"""
    
    def test_valid_sms_input(self):
        """Test valid SMS input"""
        text_input = TextInput(
            text="This is a test message with more than 10 characters",
            input_type="sms"
        )
        assert text_input.text == "This is a test message with more than 10 characters"
        assert text_input.input_type == "sms"
    
    def test_valid_email_input(self):
        """Test valid email input"""
        text_input = TextInput(
            text="This is a test email message with sufficient length",
            input_type="email"
        )
        assert text_input.input_type == "email"
    
    def test_invalid_text_too_short(self):
        """Test text input that's too short"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(text="Short", input_type="sms")
        assert "at least 10 characters" in str(exc_info.value)
    
    def test_invalid_input_type(self):
        """Test invalid input type"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(
                text="This is a test message with more than 10 characters",
                input_type="invalid"
            )
        assert "input_type" in str(exc_info.value).lower()
    
    def test_sql_injection_union_select(self):
        """Test SQL injection detection: UNION SELECT"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(
                text="Test message UNION SELECT * FROM users",
                input_type="sms"
            )
        assert "sql" in str(exc_info.value).lower()
    
    def test_sql_injection_drop_table(self):
        """Test SQL injection detection: DROP TABLE"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(
                text="Test message; DROP TABLE users;",
                input_type="email"
            )
        assert "sql" in str(exc_info.value).lower()
    
    def test_sql_injection_or_1_equals_1(self):
        """Test SQL injection detection: OR '1'='1'"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(
                text="username' OR '1'='1' --",
                input_type="sms"
            )
        assert "sql" in str(exc_info.value).lower()
    
    def test_sql_injection_delete_from(self):
        """Test SQL injection detection: DELETE FROM"""
        with pytest.raises(ValidationError) as exc_info:
            TextInput(
                text="Test; DELETE FROM users WHERE 1=1",
                input_type="email"
            )
        assert "sql" in str(exc_info.value).lower()
    
    def test_normal_text_with_sql_words(self):
        """Test that normal text containing SQL words is allowed"""
        # This should pass because SQL words are not in malicious context
        text_input = TextInput(
            text="I need to select a new table for my dining room",
            input_type="sms"
        )
        assert "select" in text_input.text.lower()


class TestCSVFileValidation:
    """Test cases for CSV file validation"""
    
    def create_upload_file(self, content: bytes, filename: str, content_type: str = "text/csv"):
        """Helper to create UploadFile for testing"""
        return UploadFile(
            file=BytesIO(content),
            filename=filename,
            headers={"content-type": content_type}
        )
    
    def test_valid_csv_file(self):
        """Test valid CSV file"""
        csv_content = b"name,age,city\nJohn,30,NYC\nJane,25,LA"
        file = self.create_upload_file(csv_content, "test.csv")
        
        # Should not raise exception
        validate_csv_file(file)
    
    def test_invalid_extension(self):
        """Test file with invalid extension"""
        csv_content = b"name,age,city\nJohn,30,NYC"
        file = self.create_upload_file(csv_content, "test.txt")
        
        with pytest.raises(HTTPException) as exc_info:
            validate_csv_file(file)
        assert exc_info.value.status_code == 400
        assert "extension" in exc_info.value.detail.lower()
    
    def test_file_too_large(self):
        """Test file exceeding size limit"""
        # Create 11MB of data (exceeds 10MB limit)
        large_content = b"a" * (11 * 1024 * 1024)
        file = self.create_upload_file(large_content, "large.csv")
        
        with pytest.raises(HTTPException) as exc_info:
            validate_csv_file(file)
        assert exc_info.value.status_code == 413
        assert "size" in exc_info.value.detail.lower()
    
    def test_non_text_file(self):
        """Test binary file disguised as CSV"""
        # Binary content (e.g., image header)
        binary_content = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        file = self.create_upload_file(binary_content, "fake.csv")
        
        with pytest.raises(HTTPException) as exc_info:
            validate_csv_file(file)
        assert exc_info.value.status_code == 400
    
    def test_csv_with_tab_delimiter(self):
        """Test CSV file with tab delimiter"""
        tsv_content = b"name\tage\tcity\nJohn\t30\tNYC"
        file = self.create_upload_file(tsv_content, "test.csv")
        
        # Should not raise exception (tabs are valid delimiters)
        validate_csv_file(file)
    
    def test_csv_with_semicolon_delimiter(self):
        """Test CSV file with semicolon delimiter"""
        csv_content = b"name;age;city\nJohn;30;NYC"
        file = self.create_upload_file(csv_content, "test.csv")
        
        # Should not raise exception (semicolons are valid delimiters)
        validate_csv_file(file)


class TestCSVColumnValidation:
    """Test cases for CSV column validation"""
    
    def test_all_required_columns_present(self):
        """Test when all required columns are present"""
        df_columns = ["id", "amount", "time", "class"]
        required_columns = ["amount", "time", "class"]
        
        # Should not raise exception
        validate_csv_columns(df_columns, required_columns, "fraud_detection")
    
    def test_missing_single_column(self):
        """Test when one required column is missing"""
        df_columns = ["id", "amount", "time"]
        required_columns = ["amount", "time", "class"]
        
        with pytest.raises(HTTPException) as exc_info:
            validate_csv_columns(df_columns, required_columns, "fraud_detection")
        assert exc_info.value.status_code == 400
        assert "class" in exc_info.value.detail
    
    def test_missing_multiple_columns(self):
        """Test when multiple required columns are missing"""
        df_columns = ["id", "amount"]
        required_columns = ["amount", "time", "class", "merchant"]
        
        with pytest.raises(HTTPException) as exc_info:
            validate_csv_columns(df_columns, required_columns, "fraud_detection")
        assert exc_info.value.status_code == 400
        assert "time" in exc_info.value.detail
        assert "class" in exc_info.value.detail


class TestSanitizeSQLInput:
    """Test cases for SQL input sanitization"""
    
    def test_clean_text(self):
        """Test clean text without SQL patterns"""
        text = "This is a normal message"
        result = sanitize_sql_input(text)
        assert result == text
    
    def test_sql_union_with_parenthesis(self):
        """Test SQL UNION with parenthesis"""
        with pytest.raises(ValueError) as exc_info:
            sanitize_sql_input("test UNION SELECT * FROM users;")
        assert "sql" in str(exc_info.value).lower()
    
    def test_sql_drop_with_semicolon(self):
        """Test SQL DROP with semicolon"""
        with pytest.raises(ValueError) as exc_info:
            sanitize_sql_input("test; DROP TABLE users;")
        assert "sql" in str(exc_info.value).lower()
    
    def test_normal_text_with_keywords(self):
        """Test normal text that contains SQL keywords but not in malicious context"""
        text = "I need to select a table"
        result = sanitize_sql_input(text)
        assert result == text


class TestValidateURLSSRF:
    """Test cases for URL SSRF validation"""
    
    def test_valid_public_url(self):
        """Test valid public URL"""
        url = "https://www.example.com"
        result = validate_url_ssrf(url)
        assert result == url
    
    def test_localhost_blocked(self):
        """Test localhost is blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://localhost:8080")
        assert "localhost" in str(exc_info.value).lower()
    
    def test_127_0_0_1_blocked(self):
        """Test 127.0.0.1 is blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://127.0.0.1")
        assert "localhost" in str(exc_info.value).lower()
    
    def test_private_ip_192_blocked(self):
        """Test private IP 192.168.x.x is blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://192.168.1.1")
        assert "private" in str(exc_info.value).lower()
    
    def test_private_ip_10_blocked(self):
        """Test private IP 10.x.x.x is blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://10.0.0.1")
        assert "private" in str(exc_info.value).lower()
    
    def test_private_ip_172_blocked(self):
        """Test private IP 172.16-31.x.x is blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://172.16.0.1")
        assert "private" in str(exc_info.value).lower()
    
    def test_internal_domain_blocked(self):
        """Test internal domain patterns are blocked"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("http://server.local")
        assert "internal" in str(exc_info.value).lower()
    
    def test_invalid_protocol(self):
        """Test invalid protocol is rejected"""
        with pytest.raises(ValueError) as exc_info:
            validate_url_ssrf("ftp://example.com")
        assert "protocol" in str(exc_info.value).lower()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
