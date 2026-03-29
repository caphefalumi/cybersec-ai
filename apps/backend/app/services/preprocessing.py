"""
Data preprocessing service for cybersecurity AI web application.

This module provides preprocessing functions for CSV data, URL feature extraction,
and text preprocessing for machine learning model inputs.
"""

import re
import ipaddress
from typing import Dict, List, Tuple, Optional
from urllib.parse import urlparse
import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.feature_extraction.text import TfidfVectorizer


# CSV Data Preprocessing

def preprocess_csv_data(
    df: pd.DataFrame,
    categorical_columns: Optional[List[str]] = None,
    numerical_columns: Optional[List[str]] = None,
    target_column: Optional[str] = None
) -> Tuple[pd.DataFrame, Dict[str, any]]:
    """
    Preprocess CSV data for machine learning models.
    
    Steps:
    1. Handle missing values with median imputation for numerical columns
    2. Encode categorical columns using label encoding
    3. Apply StandardScaler normalization to numerical features
    
    Args:
        df: Input DataFrame
        categorical_columns: List of categorical column names (optional)
        numerical_columns: List of numerical column names (optional)
        target_column: Name of target column to exclude from preprocessing (optional)
    
    Returns:
        Tuple of (preprocessed_df, metadata_dict)
        metadata_dict contains: scalers, encoders, imputed_values
    
    Requirements: 9.1, 9.2, 9.3
    """
    df_processed = df.copy()
    metadata = {
        'scalers': {},
        'encoders': {},
        'imputed_values': {},
        'features_used': []
    }
    
    # Auto-detect column types if not provided
    if numerical_columns is None:
        numerical_columns = df_processed.select_dtypes(include=[np.number]).columns.tolist()
        if target_column and target_column in numerical_columns:
            numerical_columns.remove(target_column)
    
    if categorical_columns is None:
        categorical_columns = df_processed.select_dtypes(include=['object', 'category', 'string']).columns.tolist()
        if target_column and target_column in categorical_columns:
            categorical_columns.remove(target_column)
    
    # Step 1: Handle missing values with median imputation for numerical columns
    for col in numerical_columns:
        if col in df_processed.columns and df_processed[col].isnull().any():
            median_value = df_processed[col].median()
            df_processed[col] = df_processed[col].fillna(median_value)
            metadata['imputed_values'][col] = {
                'method': 'median',
                'value': float(median_value),
                'missing_count': int(df[col].isnull().sum())
            }
    
    # Step 2: Encode categorical columns using label encoding
    for col in categorical_columns:
        if col in df_processed.columns:
            encoder = LabelEncoder()
            # Handle missing values in categorical columns
            df_processed[col] = df_processed[col].fillna('missing')
            df_processed[col] = encoder.fit_transform(df_processed[col].astype(str))
            metadata['encoders'][col] = {
                'classes': encoder.classes_.tolist(),
                'encoding_type': 'label'
            }
    
    # Step 3: Apply StandardScaler normalization to numerical features
    if numerical_columns:
        scaler = StandardScaler()
        df_processed[numerical_columns] = scaler.fit_transform(df_processed[numerical_columns])
        metadata['scalers']['standard_scaler'] = {
            'mean': scaler.mean_.tolist(),
            'scale': scaler.scale_.tolist(),
            'columns': numerical_columns
        }
    
    metadata['features_used'] = numerical_columns + categorical_columns
    
    return df_processed, metadata


# URL Feature Extraction

def extract_url_features(url: str) -> Dict[str, any]:
    """
    Extract features from URL for phishing detection.
    
    Features extracted:
    - URL length
    - Number of dots in URL
    - Presence of IP address in hostname
    - Special characters count (@, -, _, etc.)
    - Number of subdomains
    - Path length
    - Query parameters count
    
    Args:
        url: URL string to extract features from
    
    Returns:
        Dictionary containing extracted features
    
    Requirements: 9.5
    """
    features = {}
    
    # Basic URL length
    features['url_length'] = len(url)
    
    # Parse URL
    try:
        parsed = urlparse(url)
        hostname = parsed.hostname or ''
        path = parsed.path or ''
        query = parsed.query or ''
    except Exception:
        # If parsing fails, return basic features with defaults
        return {
            'url_length': len(url),
            'num_dots': url.count('.'),
            'has_ip_address': 0,
            'special_char_count': len(re.findall(r'[@\-_~!$&\'()*+,;=]', url)),
            'num_subdomains': 0,
            'path_length': 0,
            'num_query_params': 0
        }
    
    # Number of dots in URL
    features['num_dots'] = url.count('.')
    
    # Check if hostname is an IP address
    features['has_ip_address'] = 0
    if hostname:
        try:
            ipaddress.ip_address(hostname)
            features['has_ip_address'] = 1
        except ValueError:
            features['has_ip_address'] = 0
    
    # Count special characters (@, -, _, ~, !, $, &, ', (, ), *, +, ,, ;, =)
    special_chars = r'[@\-_~!$&\'()*+,;=]'
    features['special_char_count'] = len(re.findall(special_chars, url))
    
    # Number of subdomains (dots in hostname minus 1 for TLD)
    if hostname:
        features['num_subdomains'] = max(0, hostname.count('.') - 1)
    else:
        features['num_subdomains'] = 0
    
    # Path length
    features['path_length'] = len(path)
    
    # Number of query parameters
    if query:
        features['num_query_params'] = len(query.split('&'))
    else:
        features['num_query_params'] = 0
    
    return features


# Text Preprocessing

def preprocess_text(
    text: str,
    lowercase: bool = True,
    remove_special_chars: bool = True,
    remove_urls: bool = True,
    remove_emails: bool = True
) -> str:
    """
    Preprocess text content for machine learning models.
    
    Steps:
    1. Convert to lowercase
    2. Remove URLs
    3. Remove email addresses
    4. Remove special characters (keep alphanumeric and spaces)
    5. Remove extra whitespace
    
    Args:
        text: Input text string
        lowercase: Convert to lowercase (default: True)
        remove_special_chars: Remove special characters (default: True)
        remove_urls: Remove URLs from text (default: True)
        remove_emails: Remove email addresses (default: True)
    
    Returns:
        Preprocessed text string
    
    Requirements: 9.4
    """
    processed_text = text
    
    # Step 1: Convert to lowercase
    if lowercase:
        processed_text = processed_text.lower()
    
    # Step 2: Remove URLs
    if remove_urls:
        url_pattern = r'http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+'
        processed_text = re.sub(url_pattern, '', processed_text)
    
    # Step 3: Remove email addresses
    if remove_emails:
        email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
        processed_text = re.sub(email_pattern, '', processed_text)
    
    # Step 4: Remove special characters (keep alphanumeric and spaces)
    if remove_special_chars:
        processed_text = re.sub(r'[^a-zA-Z0-9\s]', ' ', processed_text)
    
    # Step 5: Remove extra whitespace
    processed_text = ' '.join(processed_text.split())
    
    return processed_text


def create_tfidf_vectorizer(
    max_features: int = 5000,
    min_df: int = 1,
    max_df: float = 0.95,
    ngram_range: Tuple[int, int] = (1, 2)
) -> TfidfVectorizer:
    """
    Create and configure TF-IDF vectorizer for text feature extraction.
    
    Args:
        max_features: Maximum number of features (default: 5000)
        min_df: Minimum document frequency (default: 1)
        max_df: Maximum document frequency as proportion (default: 0.95)
        ngram_range: N-gram range for feature extraction (default: (1, 2) for unigrams and bigrams)
    
    Returns:
        Configured TfidfVectorizer instance
    
    Requirements: 9.4
    """
    vectorizer = TfidfVectorizer(
        max_features=max_features,
        min_df=min_df,
        max_df=max_df,
        ngram_range=ngram_range,
        stop_words='english',
        lowercase=True,
        strip_accents='unicode'
    )
    
    return vectorizer


def vectorize_text(
    texts: List[str],
    vectorizer: Optional[TfidfVectorizer] = None,
    fit: bool = True
) -> Tuple[np.ndarray, TfidfVectorizer]:
    """
    Vectorize text using TF-IDF.
    
    Args:
        texts: List of text strings to vectorize
        vectorizer: Pre-fitted TfidfVectorizer (optional)
        fit: Whether to fit the vectorizer (default: True)
    
    Returns:
        Tuple of (feature_matrix, vectorizer)
    
    Requirements: 9.4
    """
    if vectorizer is None:
        vectorizer = create_tfidf_vectorizer()
    
    if fit:
        features = vectorizer.fit_transform(texts)
    else:
        features = vectorizer.transform(texts)
    
    return features.toarray(), vectorizer


# Utility functions for batch processing

def preprocess_csv_batch(
    df: pd.DataFrame,
    model_type: str = 'fraud_detection'
) -> Tuple[pd.DataFrame, Dict[str, any]]:
    """
    Preprocess CSV data based on model type.
    
    Args:
        df: Input DataFrame
        model_type: Type of model ('fraud_detection', 'phishing_email', etc.)
    
    Returns:
        Tuple of (preprocessed_df, metadata)
    
    Requirements: 9.1, 9.2, 9.3
    """
    # Define column configurations based on model type
    if model_type == 'fraud_detection':
        # For credit card fraud detection
        target_column = 'Class' if 'Class' in df.columns else None
        categorical_columns = []
        numerical_columns = [col for col in df.columns if col != target_column]
    elif model_type == 'phishing_email':
        # For email phishing detection
        target_column = 'label' if 'label' in df.columns else None
        categorical_columns = []
        numerical_columns = [col for col in df.columns if col != target_column and df[col].dtype in [np.number]]
    else:
        # Default: auto-detect
        target_column = None
        categorical_columns = None
        numerical_columns = None
    
    return preprocess_csv_data(
        df,
        categorical_columns=categorical_columns,
        numerical_columns=numerical_columns,
        target_column=target_column
    )


def preprocess_text_batch(
    texts: List[str],
    vectorizer: Optional[TfidfVectorizer] = None
) -> Tuple[np.ndarray, TfidfVectorizer, List[str]]:
    """
    Preprocess and vectorize a batch of text strings.
    
    Args:
        texts: List of text strings
        vectorizer: Pre-fitted TfidfVectorizer (optional)
    
    Returns:
        Tuple of (feature_matrix, vectorizer, preprocessed_texts)
    
    Requirements: 9.4
    """
    # Preprocess all texts
    preprocessed_texts = [preprocess_text(text) for text in texts]
    
    # Vectorize
    features, vectorizer = vectorize_text(
        preprocessed_texts,
        vectorizer=vectorizer,
        fit=(vectorizer is None)
    )
    
    return features, vectorizer, preprocessed_texts
