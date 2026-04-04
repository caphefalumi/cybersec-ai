import pickle
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split


ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = ROOT.parent / "phishing email" / "dataset2" / "Phishing_Email.csv"
BACKEND_MODEL_PATH = ROOT / "apps" / "backend" / "app" / "models" / "email.pkl"
NOTEBOOK_MODEL_PATH = ROOT / "notebooks" / "email-detection" / "email.pkl"


def clean_text(text: str) -> str:
    text = str(text).lower()
    text = re.sub(r"http\S+", "", text)
    text = re.sub(r"[^a-zA-Z\s]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def load_data(dataset_path: Path) -> tuple[pd.Series, pd.Series]:
    df = pd.read_csv(dataset_path)
    if "Email Text" not in df.columns or "Email Type" not in df.columns:
        raise ValueError("Dataset must contain 'Email Text' and 'Email Type' columns")

    df = df.dropna(subset=["Email Text", "Email Type"]).copy()
    df["label"] = df["Email Type"].map({"Safe Email": 0, "Phishing Email": 1})
    df = df.dropna(subset=["label"]).copy()
    df["label"] = df["label"].astype(int)
    df["clean_text"] = df["Email Text"].apply(clean_text)

    return df["clean_text"], df["label"]


def find_best_threshold(y_true: np.ndarray, y_prob: np.ndarray) -> tuple[float, float]:
    thresholds = np.linspace(0.01, 0.99, 99)
    best_t = 0.5
    best_f1 = -1.0

    for t in thresholds:
        y_pred = (y_prob >= t).astype(int)
        f1 = f1_score(y_true, y_pred, pos_label=1)
        if f1 > best_f1:
            best_f1 = f1
            best_t = float(t)

    return best_t, float(best_f1)


def main() -> None:
    print(f"Dataset: {DATASET_PATH}")
    X_text, y = load_data(DATASET_PATH)

    vectorizer = TfidfVectorizer(stop_words="english", max_features=20000)
    X = vectorizer.fit_transform(X_text)

    X_train, X_val, y_train, y_val = train_test_split(
        X,
        y,
        test_size=0.2,
        stratify=y,
        random_state=42,
    )

    model = LogisticRegression(max_iter=1000, class_weight="balanced")
    model.fit(X_train, y_train)

    y_prob = model.predict_proba(X_val)[:, 1]
    best_threshold, best_f1 = find_best_threshold(y_val.to_numpy(), y_prob)

    y_pred_default = (y_prob >= 0.5).astype(int)
    y_pred_best = (y_prob >= best_threshold).astype(int)

    print("\nValidation @ threshold=0.5")
    print(confusion_matrix(y_val, y_pred_default, labels=[0, 1]))
    print(classification_report(y_val, y_pred_default, digits=4, target_names=["Safe", "Phishing"]))

    print(f"\nValidation @ best threshold={best_threshold:.2f} (F1={best_f1:.4f})")
    print(confusion_matrix(y_val, y_pred_best, labels=[0, 1]))
    print(classification_report(y_val, y_pred_best, digits=4, target_names=["Safe", "Phishing"]))

    bundle = {
        "vectorizer": vectorizer,
        "model": model,
        "threshold": best_threshold,
        "metadata": {
            "dataset": str(DATASET_PATH),
            "random_state": 42,
            "class_weight": "balanced",
            "max_features": 20000,
        },
    }

    BACKEND_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    NOTEBOOK_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)

    with open(BACKEND_MODEL_PATH, "wb") as f:
        pickle.dump(bundle, f)

    with open(NOTEBOOK_MODEL_PATH, "wb") as f:
        pickle.dump(bundle, f)

    print("\nSaved:")
    print(f"- {BACKEND_MODEL_PATH}")
    print(f"- {NOTEBOOK_MODEL_PATH}")


if __name__ == "__main__":
    main()
