"""
Demo script to test the text prediction endpoint manually.

This script demonstrates how to use the POST /api/predict/text endpoint
for SMS and email phishing detection.
"""

import requests
import json

# Base URL for the API
BASE_URL = "http://localhost:8000"

def test_text_prediction():
    """Test the text prediction endpoint with various examples"""
    
    print("=" * 80)
    print("TEXT PREDICTION ENDPOINT DEMO")
    print("=" * 80)
    
    # Test cases
    test_cases = [
        {
            "name": "Phishing Email - Account Suspension",
            "payload": {
                "text": "Dear customer, your account has been suspended. Click here to verify your identity immediately.",
                "input_type": "email"
            }
        },
        {
            "name": "Phishing SMS - Prize Winner",
            "payload": {
                "text": "URGENT: You are the winner! Claim your prize immediately by clicking here to verify your account.",
                "input_type": "sms"
            }
        },
        {
            "name": "Legitimate Email - Work Communication",
            "payload": {
                "text": "Hi John, thanks for your email. I'll send you the report by tomorrow afternoon. Let me know if you need anything else.",
                "input_type": "email"
            }
        },
        {
            "name": "Phishing Email - Password Reset",
            "payload": {
                "text": "URGENT: Your password will expire immediately. Click to verify your account and update your security settings now!",
                "input_type": "email"
            }
        },
        {
            "name": "Legitimate SMS - Meeting Reminder",
            "payload": {
                "text": "Reminder: Team meeting tomorrow at 2 PM in conference room B. Please bring your project updates.",
                "input_type": "sms"
            }
        }
    ]
    
    # Run test cases
    for i, test_case in enumerate(test_cases, 1):
        print(f"\n{'=' * 80}")
        print(f"Test Case {i}: {test_case['name']}")
        print(f"{'=' * 80}")
        
        payload = test_case['payload']
        print(f"\nInput:")
        print(f"  Type: {payload['input_type']}")
        print(f"  Text: {payload['text'][:100]}{'...' if len(payload['text']) > 100 else ''}")
        
        try:
            # Make API request
            response = requests.post(
                f"{BASE_URL}/api/predict/text",
                json=payload,
                headers={"Content-Type": "application/json"}
            )
            
            if response.status_code == 200:
                data = response.json()
                
                print(f"\nResponse:")
                print(f"  Status: {data['status']}")
                print(f"  Prediction: {data['prediction']} ({data['label']})")
                print(f"  Confidence: {data['confidence_score']:.3f}")
                print(f"  Uncertain: {data['is_uncertain']}")
                
                if data['suspicious_keywords']:
                    print(f"  Suspicious Keywords: {', '.join(data['suspicious_keywords'])}")
                else:
                    print(f"  Suspicious Keywords: None detected")
                
                print(f"\nSummary Statistics:")
                stats = data['summary_statistics']
                print(f"  Total: {stats['total_count']}")
                print(f"  Phishing: {stats['fraud_count']}")
                print(f"  Legitimate: {stats['legitimate_count']}")
                print(f"  Phishing %: {stats['fraud_percentage']:.1f}%")
                
            else:
                print(f"\nError: HTTP {response.status_code}")
                print(f"Response: {response.text}")
                
        except requests.exceptions.ConnectionError:
            print(f"\nError: Could not connect to API at {BASE_URL}")
            print("Make sure the FastAPI server is running:")
            print("  cd backend && uvicorn app.main:app --reload")
            break
        except Exception as e:
            print(f"\nError: {str(e)}")
    
    print(f"\n{'=' * 80}")
    print("DEMO COMPLETE")
    print(f"{'=' * 80}\n")


def test_validation_errors():
    """Test validation error cases"""
    
    print("\n" + "=" * 80)
    print("VALIDATION ERROR TESTS")
    print("=" * 80)
    
    error_cases = [
        {
            "name": "Text Too Short",
            "payload": {"text": "Hello", "input_type": "email"},
            "expected": "422 - Text must be at least 10 characters"
        },
        {
            "name": "Invalid Input Type",
            "payload": {"text": "This is a test message.", "input_type": "invalid"},
            "expected": "422 - Input type must be 'sms' or 'email'"
        },
        {
            "name": "Missing Text Field",
            "payload": {"input_type": "email"},
            "expected": "422 - Text field is required"
        },
        {
            "name": "SQL Injection Attempt",
            "payload": {"text": "Hello'; DROP TABLE users; --", "input_type": "email"},
            "expected": "422 - Malicious SQL pattern detected"
        }
    ]
    
    for i, test_case in enumerate(error_cases, 1):
        print(f"\n{'-' * 80}")
        print(f"Error Test {i}: {test_case['name']}")
        print(f"Expected: {test_case['expected']}")
        
        try:
            response = requests.post(
                f"{BASE_URL}/api/predict/text",
                json=test_case['payload'],
                headers={"Content-Type": "application/json"}
            )
            
            print(f"Result: HTTP {response.status_code}")
            
            if response.status_code == 422:
                print("✓ Validation error correctly returned")
            else:
                print(f"Response: {response.text[:200]}")
                
        except requests.exceptions.ConnectionError:
            print(f"Error: Could not connect to API at {BASE_URL}")
            break
        except Exception as e:
            print(f"Error: {str(e)}")
    
    print(f"\n{'=' * 80}\n")


if __name__ == "__main__":
    print("\nStarting Text Prediction Endpoint Demo...")
    print("Make sure the FastAPI server is running:")
    print("  cd backend && uvicorn app.main:app --reload\n")
    
    input("Press Enter to continue...")
    
    # Run demos
    test_text_prediction()
    test_validation_errors()
    
    print("\nDemo complete! Check the output above for results.")
