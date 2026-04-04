import pickle
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CSV_PATH = (ROOT / ".." / "as2" / "creditcard.csv").resolve()
APP_MODEL_PATH = ROOT / "apps" / "backend" / "app" / "models" / "credit_card_1.pkl"
NOTEBOOK_MODEL_PATH = ROOT / "notebooks" / "credit-card" / "credit_card_1.pkl"


def build_model(csv_path: Path) -> dict:
    df = pd.read_csv(csv_path)
    if "Class" not in df.columns:
        raise ValueError("Expected 'Class' column in credit card CSV")

    X = df.drop(columns=["Class"])
    y = df["Class"].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    neg = int((y_train == 0).sum())
    pos = int((y_train == 1).sum())
    if pos == 0:
        raise ValueError("No positive samples in training set")

    scale_pos_weight = neg / pos

    model = XGBClassifier(
        n_estimators=300,
        max_depth=6,
        learning_rate=0.1,
        scale_pos_weight=scale_pos_weight,
        random_state=42,
        eval_metric="logloss",
        tree_method="hist",
    )
    model.fit(X_train, y_train)

    probs = model.predict_proba(X_test)[:, 1]

    # Notebook stores/deploys threshold=0.95 for this model bundle.
    deployed_threshold = 0.95
    preds = (probs >= deployed_threshold).astype(int)

    cm = confusion_matrix(y_test, preds, labels=[0, 1])
    print("Confusion matrix @0.95 [rows=true, cols=pred]:")
    print(cm)
    print("\nClassification report @0.95:")
    print(classification_report(y_test, preds, digits=4))

    thresholds = np.arange(0.01, 1.00, 0.01)
    f1_scores = [f1_score(y_test, (probs >= t).astype(int), zero_division=0) for t in thresholds]
    best_idx = int(np.argmax(f1_scores))
    print(f"\nBest threshold by F1 on test split: {thresholds[best_idx]:.2f}")
    print(f"Best F1: {f1_scores[best_idx]:.4f}")

    return {"model": model, "threshold": deployed_threshold}


def save_bundle(bundle: dict) -> None:
    APP_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    NOTEBOOK_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)

    with open(APP_MODEL_PATH, "wb") as f:
        pickle.dump(bundle, f)
    with open(NOTEBOOK_MODEL_PATH, "wb") as f:
        pickle.dump(bundle, f)

    print(f"\nSaved bundle to: {APP_MODEL_PATH}")
    print(f"Saved bundle to: {NOTEBOOK_MODEL_PATH}")


if __name__ == "__main__":
    bundle = build_model(DEFAULT_CSV_PATH)
    save_bundle(bundle)
