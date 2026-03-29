"""
Manual test script for ModelLoader service.

This script tests the model loader functionality without requiring actual model files.
It demonstrates the singleton pattern and error handling.
"""

import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent))

from app.services.model_loader import ModelLoader, get_model_loader, initialize_models


def test_singleton_pattern():
    """Test that ModelLoader implements singleton pattern correctly."""
    print("\n=== Testing Singleton Pattern ===")
    
    loader1 = ModelLoader()
    loader2 = ModelLoader()
    loader3 = get_model_loader()
    
    assert loader1 is loader2, "ModelLoader should return same instance"
    assert loader2 is loader3, "get_model_loader() should return same instance"
    
    print("✓ Singleton pattern working correctly")
    print(f"  Instance ID: {id(loader1)}")


def test_missing_directory():
    """Test error handling when models directory doesn't exist."""
    print("\n=== Testing Missing Directory Error Handling ===")
    
    loader = get_model_loader()
    
    try:
        loader.load_models("nonexistent_directory")
        print("✗ Should have raised FileNotFoundError")
    except FileNotFoundError as e:
        print(f"✓ Correctly raised FileNotFoundError: {e}")


def test_missing_model_file():
    """Test error handling when model file doesn't exist."""
    print("\n=== Testing Missing Model File Error Handling ===")
    
    # Create a temporary empty models directory
    import tempfile
    import os
    
    with tempfile.TemporaryDirectory() as tmpdir:
        loader = get_model_loader()
        
        try:
            loader.load_models(tmpdir)
            print("✗ Should have raised FileNotFoundError for missing model files")
        except FileNotFoundError as e:
            print(f"✓ Correctly raised FileNotFoundError: {e}")


def test_model_access():
    """Test model access methods."""
    print("\n=== Testing Model Access Methods ===")
    
    loader = get_model_loader()
    
    # Test get_loaded_model_names
    model_names = loader.get_loaded_model_names()
    print(f"✓ get_loaded_model_names() returned: {model_names}")
    
    # Test is_loaded
    is_loaded = loader.is_loaded("random_forest_fraud")
    print(f"✓ is_loaded('random_forest_fraud') returned: {is_loaded}")
    
    # Test get_model with non-existent model
    try:
        loader.get_model("nonexistent_model")
        print("✗ Should have raised KeyError")
    except KeyError as e:
        print(f"✓ Correctly raised KeyError for non-existent model")


def main():
    """Run all tests."""
    print("=" * 60)
    print("ModelLoader Manual Test Suite")
    print("=" * 60)
    
    try:
        test_singleton_pattern()
        test_missing_directory()
        test_missing_model_file()
        test_model_access()
        
        print("\n" + "=" * 60)
        print("All tests passed! ✓")
        print("=" * 60)
        
    except Exception as e:
        print(f"\n✗ Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
