[![Python Version](https://img.shields.io/badge/python-3.8%2B-blue)](https://www.python.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020)](https://workers.cloudflare.com/)

# AI-Driven Cybersecurity Web Application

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

A full-stack web application that uses machine learning models to detect cybersecurity threats in real time:

- **Phishing URL Detection** - Identifies malicious URLs impersonating legitimate websites
- **Phishing Email Detection** - Classifies emails as legitimate or phishing attempts
- **Credit Card Fraud Detection** - Detects fraudulent credit card transactions
- **SMS Fraud Detection** - Identifies fraudulent SMS messages
- **AI Chatbot Assistant** - Interactive cybersecurity assistant powered by Cloudflare AI (Nemotron-3-120B) with tool-calling capabilities for real-time threat analysis

---

## Architecture

```
apps/
├── web/          # React 19 + Vite + Tailwind CSS (frontend)
├── backend/      # FastAPI + ML models (Python API)
└── worker/       # Cloudflare Worker + D1 + AI (prediction history & chatbot)
```

---

## Project Structure

```
.
├── apps/
│   ├── web/                        # Frontend (React + Vite)
│   │   ├── src/
│   │   │   ├── components/         # Reusable UI components
│   │   │   │   ├── charts/         # Chart.js chart components
│   │   │   │   ├── CSVUploadForm.jsx
│   │   │   │   ├── TextInputForm.jsx
│   │   │   │   ├── URLInputForm.jsx
│   │   │   │   ├── PredictionResult.jsx
│   │   │   │   ├── ModelMetrics.jsx
│   │   │   │   ├── ExportButton.jsx
│   │   │   │   └── Navigation.jsx
│   │   │   ├── pages/              # Route-level pages
│   │   │   │   ├── HomePage.jsx
│   │   │   │   ├── UploadPage.jsx
│   │   │   │   ├── TextPage.jsx
│   │   │   │   ├── URLPage.jsx
│   │   │   │   ├── HistoryPage.jsx
│   │   │   │   └── ChatbotPage.jsx
│   │   │   └── services/
│   │   │       └── api.js          # Axios API client
│   │   ├── package.json
│   │   └── vite.config.js
│   │
│   ├── backend/                    # Python API (FastAPI + uv)
│   │   ├── app/
│   │   │   ├── main.py             # App entry, middleware, CORS, rate limiting
│   │   │   ├── routers/            # upload, predict routers
│   │   │   │   ├── upload.py       # CSV upload endpoint
│   │   │   │   └── predict.py      # URL & text prediction endpoints
│   │   │   └── services/
│   │   │       ├── model_registry.py   # ML model loading from pkl/pth
│   │   │       ├── prediction.py        # Prediction orchestration
│   │   │       └── validation.py       # Input validation
│   │   ├── models/                 # Trained ML models (pkl/pth files)
│   │   ├── pyproject.toml          # uv project config
│   │   └── Makefile                # Development commands
│   │
│   └── worker/                     # Cloudflare Worker (Hono + D1)
│       ├── src/index.ts            # Hono worker handler
│       ├── schema.sql              # D1 table definitions
│       └── wrangler.toml           # Wrangler config
│
├── notebooks/                      # ML training & research notebooks
│   ├── url-detection/              # Phishing URL models
│   ├── email-detection/            # Phishing email models
│   ├── credit-card/               # Credit card fraud models
│   └── sms-detection/             # SMS fraud + LLM models
│
├── data/                           # Datasets (Git LFS)
└── README.md
```
.
├── apps/
│   ├── web/                        # Frontend (React + Vite)
│   │   ├── src/
│   │   │   ├── components/         # Reusable UI components
│   │   │   │   ├── charts/         # Chart.js chart components
│   │   │   │   ├── CSVUploadForm.jsx
│   │   │   │   ├── TextInputForm.jsx
│   │   │   │   ├── URLInputForm.jsx
│   │   │   │   ├── PredictionResult.jsx
│   │   │   │   ├── ModelMetrics.jsx
│   │   │   │   ├── ExportButton.jsx
│   │   │   │   └── Navigation.jsx
│   │   │   ├── pages/              # Route-level pages
│   │   │   │   ├── HomePage.jsx
│   │   │   │   ├── UploadPage.jsx
│   │   │   │   ├── TextPage.jsx
│   │   │   │   ├── URLPage.jsx
│   │   │   │   ├── HistoryPage.jsx
│   │   │   │   └── ChatbotPage.jsx
│   │   │   └── services/
│   │   │       └── api.js          # Axios API client
│   │   ├── package.json
│   │   └── vite.config.js
│   │
│   ├── backend/                    # Python API (FastAPI)
│   │   ├── app/
│   │   │   ├── main.py             # App entry, middleware, CORS, rate limiting
│   │   │   ├── routers/            # upload, predict, history routers
│   │   │   ├── services/
│   │   │   │   ├── model_loader.py     # ML model loading & caching
│   │   │   │   ├── prediction.py       # Prediction logic
│   │   │   │   ├── preprocessing.py    # Feature engineering
│   │   │   │   ├── validation.py       # Input validation
│   │   │   │   └── history_client.py   # History worker client
│   │   │   └── models/
│   │   │       └── prediction.py       # Pydantic schemas
│   │   ├── tests/                  # Unit & integration tests
│   │   ├── scripts/                # Demo and utility scripts
│   │   └── requirements.txt
│   │
│   └── worker/                     # Cloudflare Worker (D1 history store)
│       ├── src/index.js            # Worker fetch handler
│       ├── schema.sql              # D1 table definitions
│       └── wrangler.toml           # Wrangler config
│
├── notebooks/                      # ML training & research notebooks
│   ├── url-detection/              # Phishing URL models
│   ├── email-detection/            # Phishing email models
│   ├── credit-card/                # Credit card fraud models
│   └── sms-detection/             # SMS fraud + LLM models
│
├── data/                           # Datasets (Git LFS)
└── README.md
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, Tailwind CSS v4, Chart.js, React Router v7 |
| Backend | FastAPI 0.104, Uvicorn, uv, scikit-learn, XGBoost, PyTorch |
| History Store | Cloudflare Worker (Hono), D1 (SQLite), Wrangler |
| AI Chatbot | Cloudflare AI (Nemotron-3-120B), Tool Calling, Function Execution |
| Authentication | Auth0 (OAuth 2.0, Google Sign-In) |
| HTTP Client | Axios |

---

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.10+
- [uv](https://github.com/astral-sh/uv) (fast Python package manager)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) (for the history worker)

---

### Frontend

```bash
cd apps/web
npm install
npm run dev
```

Runs at `http://localhost:5173`. API calls are proxied to `http://localhost:8000`.

---

### Backend

```bash
cd apps/backend

# Install dependencies (uses uv)
make install

# Run development server
make dev

# Or use uv directly
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`.

**API Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/upload` | Upload CSV for batch prediction |
| `POST` | `/api/predict/url` | Predict single URL |
| `POST` | `/api/predict/text` | Predict email/SMS text |
| `POST` | `/api/chatbot` | AI chatbot with tool-calling for threat analysis |
| `GET` | `/health` | Health check |

Rate limiting: 100 requests/minute per IP.

**ML Models:** Place trained `.pkl` or `.pth` files in `apps/backend/models/`:

```
apps/backend/models/
├── random_forest_fraud.pkl    # Credit card fraud (Random Forest)
├── xgboost_fraud.pkl         # Credit card fraud (XGBoost)
├── random_forest_url.pkl      # URL phishing detection
├── logistic_regression_email.pkl
├── logistic_regression_sms.pkl
└── distilbert_phishing.pth    # PyTorch model
```

Models are auto-loaded and cached on first use. Fallback models are used if files are missing.

---

### History Worker (Cloudflare + Hono + AI)

```bash
cd apps/worker
npm install

# Create D1 database
npx wrangler d1 create cybersec-history
# Paste the database_id into wrangler.toml

# Apply schema
npx wrangler d1 execute cybersec-history --local --file=schema.sql

# Deploy to Cloudflare
npx wrangler deploy
```

**Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/predictions` | List predictions (paginated, filterable) |
| `GET` | `/api/predictions/:id` | Get single prediction |
| `POST` | `/api/predictions` | Save prediction record |
| `DELETE` | `/api/predictions/:id` | Delete prediction |
| `GET` | `/health` | Health check |

Stores up to 100 most recent predictions.

---

## AI Chatbot

The application includes an intelligent cybersecurity assistant powered by Cloudflare AI:

**Features:**
- **Natural Language Interface** - Ask questions about URLs, emails, SMS messages, and security threats
- **Tool Calling** - Automatically invokes ML models to analyze content when needed
- **Real-time Analysis** - Integrates with backend prediction services for live threat detection
- **Context-Aware** - Maintains conversation history for better understanding

**Available Tools:**
- `analyze_url` - Analyzes URLs for phishing/malicious indicators
- `analyze_text` - Analyzes email/SMS content for fraud patterns

**Model:** Cloudflare AI Nemotron-3-120B with function calling capabilities

**Usage:**
1. Navigate to the Chatbot page in the dashboard
2. Ask questions like:
   - "Is this URL safe: https://example.com?"
   - "Check this email for phishing: [paste email content]"
   - "What are the signs of a phishing email?"
3. The chatbot will automatically use tools when needed and provide detailed analysis

---

## Machine Learning Models

| Model | Use Case |
|-------|----------|
| Random Forest | URL feature classification, credit card fraud |
| XGBoost | Credit card fraud with class imbalance handling |
| Logistic Regression | Baseline with TF-IDF features |
| DistilBERT | Text-based phishing detection (email, SMS, URL text) |

---

## Model Performance

### DistilBERT (All Tasks Combined)

| Metric | Score |
|--------|-------|
| Accuracy | 0.99 |
| Precision | 0.98 |
| Recall | 0.97 |
| F1-Score | 0.97 |

### Per-Task Performance

| Task | Accuracy | F1-Score |
|------|----------|----------|
| Email Phishing | ~0.99 | ~0.97 |
| SMS Phishing | ~0.99 | ~0.97 |
| URL Phishing | ~1.00 | ~0.99 |

### Tree-Based Models

| Task | Model | Accuracy | F1-Score |
|------|-------|----------|----------|
| URL Detection | Random Forest | ~97.5% | ~97% |
| URL Detection | XGBoost | ~98.0% | ~97% |
| Email Detection | Random Forest | ~95% | ~94% |
| Email Detection | XGBoost | ~96% | ~95% |

---

## Datasets

| Dataset | Description | Samples |
|---------|-------------|---------|
| PhiUSIIL Phishing URL | Pre-computed URL features | 228,722 |
| Phishing Email | Email text + metadata | 91,881 |
| Credit Card | Transaction records | 284,807 |
| SMS Fraud | SMS messages | ~2,389 |
| Email Corpora | CEAS_08, Enron, Ling, Nazario, SpamAssassin | Multiple |

Total evaluated samples: **318,398**

---

## ML Notebooks

Notebooks are organized under `notebooks/` by domain:

```bash
# URL Detection
jupyter notebook notebooks/url-detection/PhiUSIILPhishingURLBenchmark.ipynb
jupyter notebook notebooks/url-detection/PhishDatasetBenchmark.ipynb

# Email Detection
jupyter notebook notebooks/email-detection/phishing-mail-1.ipynb
jupyter notebook notebooks/email-detection/phishing-mail-2.ipynb

# Credit Card Fraud
jupyter notebook notebooks/credit-card/credit-card-1.ipynb
jupyter notebook notebooks/credit-card/credit-card-2.ipynb

# SMS / LLM Detection (DistilBERT)
jupyter notebook notebooks/sms-detection/llm-sms.ipynb
jupyter notebook notebooks/sms-detection/llm-all.ipynb
```
---
