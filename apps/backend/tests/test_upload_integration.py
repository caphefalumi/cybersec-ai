"""
Integration test for CSV upload endpoint with FastAPI app.

Verifies the endpoint is properly registered and accessible.
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_upload_endpoint_registered():
    """Test that /api/upload endpoint is registered in the app"""
    # Get OpenAPI schema
    response = client.get("/openapi.json")
    assert response.status_code == 200
    
    schema = response.json()
    
    # Verify /api/upload endpoint exists
    assert "/api/upload" in schema["paths"]
    
    # Verify POST method exists
    assert "post" in schema["paths"]["/api/upload"]
    
    # Verify endpoint details
    endpoint = schema["paths"]["/api/upload"]["post"]
    assert "Upload" in endpoint["tags"]
    assert "summary" in endpoint or "description" in endpoint


def test_docs_page_accessible():
    """Test that API documentation is accessible"""
    response = client.get("/docs")
    assert response.status_code == 200


def test_health_check():
    """Test health check endpoint still works"""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
