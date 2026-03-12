[![Python Version](https://img.shields.io/badge/python-3.8%2B-blue)](https://www.python.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Jupyter Notebook](https://img.shields.io/badge/Jupyter-Notebook-orange)](https://jupyter.org/)
[![Machine Learning](https://img.shields.io/badge/Machine-Learning-red)](https://scikit-learn.org/)
[![Deep Learning](https://img.shields.io/badge/TensorFlow-Keras-purple)](https://keras.io/)
[![XGBoost](https://img.shields.io/badge-XGBoost-green)](https://xgboost.readthedocs.io/)

# Fraud & Phishing Detection System

A comprehensive machine learning project for detecting fraudulent activities including phishing URLs, phishing emails, credit card fraud, and SMS fraud. Built as part of COS30049 - Computing Technology Innovation Project.

## Overview

This project implements multiple machine learning models to detect various types of fraud in real-world scenarios:

- **Phishing URL Detection** - Identifies malicious URLs that attempt to impersonate legitimate websites
- **Phishing Email Detection** - Classifies emails as legitimate or phishing attempts
- **Credit Card Fraud Detection** - Detects fraudulent credit card transactions
- **SMS Fraud Detection** - Identifies fraudulent SMS messages

## Features

- Multi-model approach with Random Forest, XGBoost, and deep learning classifiers
- Comprehensive feature engineering from raw data sources
- Extensive evaluation metrics including Accuracy, Precision, Recall, F1-Score, and ROC-AUC
- Visualization of model performance through confusion matrices and ROC curves
- Pre-processed datasets included for immediate experimentation

## Project Structure

```
.
├── data/                           # Datasets
│   ├── PhishingDataset1.zip       # Phishing URL dataset
│   ├── Phishing_Email.csv.zip     # Phishing email dataset
│   ├── creditcard.csv.zip         # Credit card transactions
│   ├── SMS_Fraud.zip              # SMS fraud dataset
│   └── ieee-fraud-detection.zip   # IEEE fraud detection dataset
│
├── notebooks/                      # Jupyter notebooks
│   ├── PhiUSIILPhisingURLbenchmark.ipynb   # URL detection benchmark
│   ├── phishing-mail-1.ipynb               # Email detection Part 1
│   ├── phishing-mail-2.ipynb               # Email detection Part 2
│   ├── credit-card-1.ipynb                  # Credit card fraud Part 1
│   ├── credit-card-2.ipynb                 # Credit card fraud Part 2
│   └── PhishDatasetBenchmark.ipynb         # Additional benchmarks
│
├── README.md                       # This file
└── LICENSE                         # MIT License
```

## Datasets

| Dataset | Description | Samples |
|---------|-------------|---------|
| PhiUSIIL Phishing URL | Pre-computed features from URLs | ~235,000 |
| Phishing Email | Email text and metadata | ~186,000 |
| Credit Card | Transaction records | ~284,000 |
| SMS Fraud | SMS messages with labels | ~6,000 |

## Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/assignment-hcmc1_1.git
cd assignment-hcmc1_1
```

2. Create and activate a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

## Requirements

- Python 3.8+
- Jupyter Notebook
- NumPy
- Pandas
- Scikit-learn
- XGBoost
- TensorFlow/Keras
- Matplotlib
- Seaborn

## Usage

Open any notebook in the `notebooks/` directory to explore the models:

```bash
jupyter notebook notebooks/PhiUSIILPhisingURLbenchmark.ipynb
```

### Quick Start Example

```python
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report

# Load data
data = pd.read_csv('data/Phishing_Email.csv')

# Prepare features and labels
X = data.drop('label', axis=1)
y = data['label']

# Split data
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# Train model
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X_train, y_train)

# Evaluate
predictions = model.predict(X_test)
print(f"Accuracy: {accuracy_score(y_test, predictions):.4f}")
print(classification_report(y_test, predictions))
```

## Model Performance

### Phishing URL Detection (PhiUSIIL Dataset)

| Model | Accuracy | Precision | Recall | F1-Score | ROC-AUC |
|-------|----------|-----------|--------|----------|---------|
| Random Forest | ~97.5% | ~97% | ~97% | ~97% | ~99% |
| XGBoost | ~98.0% | ~98% | ~97% | ~97% | ~99% |

### Phishing Email Detection

| Model | Accuracy | Precision | Recall | F1-Score | ROC-AUC |
|-------|----------|-----------|--------|----------|---------|
| Random Forest | ~95%+ | ~94% | ~95% | ~94% | ~98% |
| XGBoost | ~96%+ | ~95% | ~96% | ~95% | ~99% |

## Evaluation Metrics

| Metric | Description |
|--------|-------------|
| **Accuracy** | Overall fraction of correctly classified instances |
| **Precision** | Of all positive predictions, how many are truly positive |
| **Recall** | Of all actual positives, how many were detected |
| **F1-Score** | Harmonic mean of Precision and Recall |
| **ROC-AUC** | Area under the ROC curve - measures ranking quality |

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- PhiUSIIL Phishing URL Dataset
- IEEE-CIS Fraud Detection Dataset
- Various open-source phishing email datasets

## Contact

For questions or suggestions, please open an issue on GitHub.

---

**Course:** COS30049 - Computing Technology Innovation Project  
**Institution:** Swinburne University of Technology
