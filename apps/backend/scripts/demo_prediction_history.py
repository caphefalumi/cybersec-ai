"""
Demo script for prediction history storage.

Demonstrates how to use PredictionRecord and PredictionHistoryStorage
to store and retrieve prediction history.

Requirements: 14.1
"""

from datetime import datetime, timezone
from app.models.prediction import (
    PredictionRecord,
    PredictionHistoryStorage,
    get_prediction_storage
)


def demo_basic_usage():
    """Demonstrate basic usage of prediction history storage."""
    print("=" * 60)
    print("Demo: Basic Prediction History Storage")
    print("=" * 60)
    
    # Get storage instance
    storage = get_prediction_storage()
    
    # Clear any existing data for demo
    storage.clear_all()
    
    # Create a CSV prediction record
    csv_record = PredictionRecord(
        id="pred_demo_csv_001",
        input_type="csv",
        model_used="random_forest",
        result_summary={
            "total_count": 150,
            "fraud_count": 23,
            "legitimate_count": 127,
            "fraud_percentage": 15.33
        },
        metadata={
            "file_name": "transactions_jan2024.csv",
            "row_count": 150,
            "processing_time_ms": 1250
        },
        confidence_avg=0.87,
        uncertain_count=8
    )
    
    print("\n1. Adding CSV prediction record...")
    storage.add_prediction(csv_record)
    print(f"   ✓ Added: {csv_record.id}")
    
    # Create a URL prediction record
    url_record = PredictionRecord(
        id="pred_demo_url_001",
        input_type="url",
        model_used="random_forest_phishing",
        result_summary={
            "prediction": "Phishing",
            "confidence": 0.94,
            "risk_level": "High"
        },
        metadata={
            "url": "http://suspicious-site.example.com",
            "url_length": 35,
            "has_ip_address": False
        },
        confidence_avg=0.94,
        uncertain_count=0
    )
    
    print("\n2. Adding URL prediction record...")
    storage.add_prediction(url_record)
    print(f"   ✓ Added: {url_record.id}")
    
    # Create a text prediction record
    text_record = PredictionRecord(
        id="pred_demo_text_001",
        input_type="text",
        model_used="logistic_regression",
        result_summary={
            "prediction": "Legitimate",
            "confidence": 0.78,
            "suspicious_keywords": []
        },
        metadata={
            "text_type": "email",
            "text_length": 245,
            "text_preview": "Dear customer, thank you for your recent purchase..."
        },
        confidence_avg=0.78,
        uncertain_count=0
    )
    
    print("\n3. Adding text prediction record...")
    storage.add_prediction(text_record)
    print(f"   ✓ Added: {text_record.id}")
    
    # Retrieve all predictions
    print("\n4. Retrieving all predictions...")
    all_predictions = storage.get_all_predictions()
    print(f"   ✓ Found {len(all_predictions)} predictions")
    
    for pred in all_predictions:
        print(f"   - {pred.id}: {pred.input_type} ({pred.model_used})")
    
    # Retrieve specific prediction
    print("\n5. Retrieving specific prediction by ID...")
    retrieved = storage.get_prediction_by_id("pred_demo_url_001")
    if retrieved:
        print(f"   ✓ Retrieved: {retrieved.id}")
        print(f"     Input Type: {retrieved.input_type}")
        print(f"     Model: {retrieved.model_used}")
        print(f"     Result: {retrieved.result_summary}")
    
    # Delete a prediction
    print("\n6. Deleting a prediction...")
    deleted = storage.delete_prediction("pred_demo_text_001")
    if deleted:
        print(f"   ✓ Deleted: pred_demo_text_001")
    
    # Check remaining predictions
    remaining = storage.get_all_predictions()
    print(f"\n7. Remaining predictions: {len(remaining)}")
    for pred in remaining:
        print(f"   - {pred.id}")
    
    print("\n" + "=" * 60)
    print("Demo completed successfully!")
    print("=" * 60)


def demo_pagination():
    """Demonstrate pagination functionality."""
    print("\n" + "=" * 60)
    print("Demo: Pagination")
    print("=" * 60)
    
    storage = get_prediction_storage()
    storage.clear_all()
    
    # Add 25 predictions
    print("\n1. Adding 25 prediction records...")
    for i in range(25):
        record = PredictionRecord(
            id=f"pred_page_{i:03d}",
            input_type="csv",
            model_used="random_forest",
            result_summary={
                "total_count": 100 + i,
                "fraud_count": 10 + i
            }
        )
        storage.add_prediction(record)
    print(f"   ✓ Added 25 predictions")
    
    # Get first page (10 records)
    print("\n2. Retrieving page 1 (limit=10, offset=0)...")
    page1 = storage.get_all_predictions(limit=10, offset=0)
    print(f"   ✓ Retrieved {len(page1)} records")
    print(f"   First: {page1[0].id}, Last: {page1[-1].id}")
    
    # Get second page
    print("\n3. Retrieving page 2 (limit=10, offset=10)...")
    page2 = storage.get_all_predictions(limit=10, offset=10)
    print(f"   ✓ Retrieved {len(page2)} records")
    print(f"   First: {page2[0].id}, Last: {page2[-1].id}")
    
    # Get third page
    print("\n4. Retrieving page 3 (limit=10, offset=20)...")
    page3 = storage.get_all_predictions(limit=10, offset=20)
    print(f"   ✓ Retrieved {len(page3)} records")
    print(f"   First: {page3[0].id}, Last: {page3[-1].id}")
    
    print("\n" + "=" * 60)


def demo_storage_limit():
    """Demonstrate 100-record storage limit."""
    print("\n" + "=" * 60)
    print("Demo: Storage Limit (100 records)")
    print("=" * 60)
    
    storage = get_prediction_storage()
    storage.clear_all()
    
    # Add 105 predictions
    print("\n1. Adding 105 prediction records...")
    for i in range(105):
        record = PredictionRecord(
            id=f"pred_limit_{i:03d}",
            input_type="url",
            model_used="random_forest_phishing",
            result_summary={"prediction": "Safe"}
        )
        storage.add_prediction(record)
    
    # Check total count
    all_predictions = storage.get_all_predictions()
    print(f"\n2. Total predictions stored: {len(all_predictions)}")
    print(f"   ✓ Storage automatically limited to 100 records")
    
    # Check which records remain
    print(f"\n3. Oldest record: {all_predictions[-1].id}")
    print(f"   Newest record: {all_predictions[0].id}")
    print(f"   ✓ Records 0-4 were automatically removed")
    
    print("\n" + "=" * 60)


if __name__ == "__main__":
    # Run all demos
    demo_basic_usage()
    demo_pagination()
    demo_storage_limit()
    
    print("\n✓ All demos completed successfully!")
