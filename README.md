[![Python Version](https://img.shields.io/badge/python-3.8%2B-blue)](https://www.python.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Jupyter Notebook](https://img.shields.io/badge/Jupyter-Notebook-orange)](https://jupyter.org/)
[![Machine Learning](https://img.shields.io/badge/Machine-Learning-red)](https://scikit-learn.org/)
[![Deep Learning](https://img.shields.io/badge/PyTorch-Deep%20Learning-purple)](https://pytorch.org/)

# AI-Driven Fraud Detection System

**COS30049 - Computing Technology Innovation Project**

---

## Team Members

| Name | Student ID | Email |
|------|------------|-------|
| Dang Duy Toan | 105508402 | 105508402@student.swin.edu.au |
| Vo Ngoc Nam | 105551859 | 105551859@student.swin.edu.au |
| Ho Quoc Khanh | 105544477 | 105544477@student.swin.edu.au |
| Phan Le Minh Hieu | 105543377 | 105543377@student.swin.edu.au |
| Lam An Thinh | 105551859 | 105551859@student.swin.edu.au |

---

## Project Overview

This project implements multiple machine learning models to detect various types of fraud in real-world scenarios:

- **Phishing URL Detection** - Identifies malicious URLs that attempt to impersonate legitimate websites
- **Phishing Email Detection** - Classifies emails as legitimate or phishing attempts
- **Credit Card Fraud Detection** - Detects fraudulent credit card transactions
- **SMS Fraud Detection** - Identifies fraudulent SMS messages

---

## Project Structure

```
.
├── data/                                    # Datasets (managed by Git LFS)
│   ├── PhiUSIIL_Phishing_URL_Dataset.csv   # Phishing URL dataset
│   ├── balanced.csv                         # Balanced URL dataset
│   ├── imbalanced.csv                       # Imbalanced URL dataset
│   ├── Phishing_Email.csv                   # Phishing email dataset
│   ├── CEAS_08.csv                          # Email corpus
│   ├── Enron.csv                            # Email corpus
│   ├── Ling.csv                             # Email corpus
│   ├── Nazario.csv                          # Email corpus
│   ├── Nazario_5.csv                        # Email corpus
│   ├── Nigerian_Fraud.csv                   # Email corpus
│   ├── Nigerian_5.csv                       # Email corpus
│   ├── SpamAssasin.csv                      # Email corpus
│   ├── creditcard.csv                       # Credit card transactions
│   ├── train_transaction.csv                # IEEE-CIS train transactions
│   ├── test_transaction.csv                 # IEEE-CIS test transactions
│   ├── train_identity.csv                   # IEEE-CIS train identity
│   ├── test_identity.csv                    # IEEE-CIS test identity
│   ├── scam_data.csv                        # SMS fraud dataset
│   └── sample_submission.csv                # Sample submission
│
├── PhiUSIILPhisingURLbenchmark.ipynb        # URL detection benchmark
├── PhishDatasetBenchmark.ipynb              # Additional URL benchmarks
├── phishing-mail-1.ipynb                    # Email detection Part 1
├── phishing-mail-2.ipynb                    # Email detection Part 2
├── credit-card-1.ipynb                      # Credit card fraud Part 1
├── credit-card-2.ipynb                      # Credit card fraud Part 2
├── llm-sms.ipynb                            # SMS fraud detection (DistilBERT)
├── llm-all.ipynb                            # Multi-domain fraud detection (DistilBERT)
│
├── .gitattributes                           # Git LFS configuration
├── .gitignore                              # Git ignore rules
├── requirements.txt                         # Python dependencies
└── README.md                               # This file
```

---

## Datasets

### Data Sources

| Dataset | Description | File |
|---------|-------------|------|
| PhiUSIIL Phishing URL | Pre-computed features from URLs (228,722 samples) | PhiUSIIL_Phishing_URL_Dataset.csv |
| Phishing Email | Email text and metadata | Phishing_Email.csv |
| Credit Card | Transaction records (284,807 samples) | creditcard.csv |
| IEEE-CIS Fraud | Large-scale transaction + identity tables | train_transaction.csv, train_identity.csv |
| SMS Fraud | SMS messages with labels (~2,389 samples) | scam_data.csv |
| Email Corpora | CEAS_08, Enron, Ling, Nazario, Nigerian_Fraud, SpamAssassin | Multiple CSV files |

### Dataset Statistics

| Task | Training Samples | Validation/Test Samples |
|------|------------------|-------------------------|
| Email Phishing Detection | 4,594 | 87,287 |
| SMS Phishing Detection | 3,582 | 2,389 |
| URLs Phishing Detection | 7,073 | 228,722 |

**Total evaluated samples across all tasks:** 318,398

---

## Machine Learning Models

### Models Used

| Model | Use Case |
|-------|----------|
| **Random Forest** | Structured fraud detection (URL features, credit card transactions) |
| **XGBoost** | Credit card fraud detection with class imbalance handling |
| **Logistic Regression** | Baseline model with TF-IDF features |
| **DistilBERT** | Text-based phishing detection (email, SMS, URL text) |

### Model Selection Criteria

- Compatibility with data type (structured vs. textual)
- Ability to detect nonlinear patterns
- Robustness to imbalanced datasets
- Computational efficiency

---

## Model Performance

### DistilBERT Overall Performance (All Tasks Combined)

| Metric | Score |
|--------|-------|
| **Accuracy** | 0.99 |
| **Precision** | 0.98 |
| **Recall** | 0.97 |
| **F1-Score** | 0.97 |

### Per-Task Performance

| Task | Accuracy | Precision | Recall | F1-Score |
|------|----------|-----------|--------|----------|
| Email Phishing Detection | ~0.99 | ~0.98 | ~0.97 | ~0.97 |
| SMS Phishing Detection | ~0.99 | ~0.98 | ~0.97 | ~0.97 |
| URL Phishing Detection | ~1.00 | ~0.99 | ~0.99 | ~0.99 |

### Tree-Based Models Performance

**Phishing URL Detection:**

| Model | Accuracy | Precision | Recall | F1-Score |
|-------|----------|-----------|--------|----------|
| Random Forest | ~97.5% | ~97% | ~97% | ~97% |
| XGBoost | ~98.0% | ~98% | ~97% | ~97% |

**Phishing Email Detection:**

| Model | Accuracy | Precision | Recall | F1-Score |
|-------|----------|-----------|--------|----------|
| Random Forest | ~95% | ~94% | ~95% | ~94% |
| XGBoost | ~96% | ~95% | ~96% | ~95% |

---

## Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/assignment-hcmc1_1.git
cd assignment-hcmc1_1
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

---

## Requirements

- Python 3.8+
- Jupyter Notebook
- pandas
- numpy
- scikit-learn
- xgboost
- matplotlib
- transformers
- torch

---

## Usage

Open any Jupyter notebook to explore the models:

```bash
# URL Detection
jupyter notebook PhiUSIILPhishingURLbenchmark.ipynb

# Email Detection
jupyter notebook phishing-mail-1.ipynb

# Credit Card Fraud
jupyter notebook credit-card-1.ipynb

# SMS/Text-based Detection (DistilBERT)
jupyter notebook llm-sms.ipynb

# Multi-domain Detection
jupyter notebook llm-all.ipynb
```

---

## Evaluation Metrics

| Metric | Description |
|--------|-------------|
| **Accuracy** | Overall fraction of correctly classified instances |
| **Precision** | Of all positive predictions, how many are truly positive |
| **Recall** | Of all actual positives, how many were detected |
| **F1-Score** | Harmonic mean of Precision and Recall |
| **ROC-AUC** | Area under the ROC curve |

---

## Key Features

- **Multi-model approach**: Random Forest, XGBoost, Logistic Regression, and DistilBERT
- **Comprehensive feature engineering**: TF-IDF for text, handcrafted URL features, transaction feature processing
- **Class imbalance handling**: scale_pos_weight (XGBoost), upsampling, class weights
- **Cross-domain learning**: Unified text representation for email, SMS, and URL text
- **Extensive evaluation**: Confusion matrices, ROC curves, per-task metrics

---

## References

- Anonymous (2023). "Phishing Email Curated Datasets." Zenodo.
- Elnahas (no date). "Phishing Email Detection using SVM & RFC." Kaggle.
- Howard, A. and others (2019). "IEEE-CIS Fraud Detection." Kaggle.
- Machine Learning Group - ULB (2018). "Credit Card Fraud Detection." Kaggle.
- Eint Sandi Aung and Hayato Yamana (2022). "Segmentation-based Phishing URL Detection." Github.
- Prasad, A., & Chandra, S. (2023). "PhiUSIIL: A diverse security profile empowered phishing URL detection framework based on similarity index and incremental learning." Kaggle.
