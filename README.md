# AI-Driven Cybersecurity Web Application

**COS30049 - Computing Technology Innovation Project**

[![Python](https://img.shields.io/badge/python-3.10+-blue)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688)](https://fastapi.tiangolo.com/)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020)](https://workers.cloudflare.com/)

A full-stack web application using machine learning to detect cybersecurity threats in real-time.

## Team Members

| Name | Student ID | Email |
|------|------------|-------|
| Dang Duy Toan | 105508402 | 105508402@student.swin.edu.au |
| Vo Ngoc Nam | 105551859 | 105551859@student.swin.edu.au |
| Ho Quoc Khanh | 105544477 | 105544477@student.swin.edu.au |
| Phan Le Minh Hieu | 105543377 | 105543377@student.swin.edu.au |
| Lam An Thinh | 105551859 | 105551859@student.swin.edu.au |
## Features

- **Phishing URL Detection** - Identifies malicious URLs
- **Phishing Email Detection** - Classifies phishing attempts
- **Credit Card Fraud Detection** - Detects fraudulent transactions
- **SMS Fraud Detection** - Identifies fraudulent SMS
- **AI Chatbot** - Interactive cybersecurity assistant

## Quick Start

### Prerequisites

- Node.js 18+
- Python 3.10+
- [uv](https://github.com/astral-sh/uv)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/)

### Frontend

```bash
cd apps/web && npm install && npm run dev
```

### Backend

```bash
cd apps/backend && uv sync && uv run uvicorn app.main:app --reload --port 3000
```

### Worker (optional)

```bash
cd apps/worker && npm install
npx wrangler d1 create cybersec-history
npx wrangler d1 execute cybersec-history --local --file=schema.sql
npx wrangler deploy
```

## Architecture

```
apps/
├── web/      # React 19 + Vite + TypeScript
├── backend/  # FastAPI + ML models + AI chatbot
└── worker/   # Cloudflare Worker (auth, history)
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, Chart.js |
| Backend | FastAPI, Uvicorn, scikit-learn, XGBoost, PyTorch |
| AI | Qwen2.5-0.5B-Instruct (chatbot with tool-calling) |
| Infrastructure | Cloudflare Workers, D1, R2, JWT + Google OAuth |

## API Endpoints

### Backend (`localhost:8000`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/predict/url` | Predict URL threat |
| `POST` | `/api/predict/text` | Predict email/SMS threat |
| `POST` | `/api/upload` | Batch CSV prediction |
| `POST` | `/api/chatbot` | AI chatbot |
| `GET` | `/api/history` | Prediction history |
| `GET` | `/health` | Health check |

### Worker (`cloudflare.com`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/predictions` | List predictions |
| `POST` | `/api/predictions` | Save prediction |
| `DELETE` | `/api/predictions/:id` | Delete prediction |

## ML Models

| Model | Task | Performance |
|-------|------|-------------|
| Random Forest | URL/Email detection | ~97% accuracy |
| XGBoost | Credit card fraud | ~98% accuracy |
| DistilBERT | Text phishing | ~99% accuracy |
| ELECTRA | Text classification | High efficiency |

## License

MIT
