import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix, f1_score

# Allow importing backend app package when script is run from notebooks folder.
ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "apps" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.prediction import get_prediction_service  # noqa: E402


def parse_args() -> argparse.Namespace:
    default_dataset = ROOT.parent / "phishing email" / "dataset2" / "Phishing_Email.csv"

    parser = argparse.ArgumentParser(description="Benchmark backend email phishing detector on CSV dataset")
    parser.add_argument(
        "--dataset",
        type=Path,
        default=default_dataset,
        help=f"Path to Phishing_Email.csv (default: {default_dataset})",
    )
    parser.add_argument(
        "--max-rows",
        type=int,
        default=0,
        help="Optional cap for faster smoke checks. 0 means use all rows.",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=None,
        help="Optional decision threshold override for phishing probability.",
    )
    parser.add_argument(
        "--sweep-thresholds",
        action="store_true",
        help="Print phishing-class F1 across thresholds on this benchmark run.",
    )
    return parser.parse_args()


def _map_label(value: str) -> int:
    label = str(value).strip().lower()
    if label == "safe email":
        return 0
    if label == "phishing email":
        return 1
    raise ValueError(f"Unsupported Email Type value: {value!r}")


def load_dataset(dataset_path: Path, max_rows: int = 0) -> list[tuple[str, int]]:
    df = pd.read_csv(dataset_path)

    required_columns = {"Email Text", "Email Type"}
    missing_columns = required_columns.difference(df.columns)
    if missing_columns:
        raise ValueError(f"Missing required columns: {sorted(missing_columns)}")

    if max_rows and max_rows > 0:
        df = df.head(max_rows)

    emails = df["Email Text"].fillna("").astype(str)
    labels = df["Email Type"].astype(str)

    return [(email, _map_label(label)) for email, label in zip(emails, labels)]


def main() -> None:
    args = parse_args()
    if not args.dataset.exists():
        raise FileNotFoundError(f"Dataset not found: {args.dataset}")

    service = get_prediction_service()
    samples = load_dataset(args.dataset, args.max_rows)

    print("Notebook baselines (email detection):")
    print("- phishing-mail-2 accuracy: 0.962167963509525")
    print("- phishing-mail-1 accuracies include: 0.99259353850083, 0.9943813050695952, 0.9826977994288594")
    print(f"\nDataset: {args.dataset}")
    print(f"Rows evaluated: {len(samples)}")

    email_bundle = service.registry.load_model("email")
    if isinstance(email_bundle, dict):
        bundle_threshold = email_bundle.get("threshold", 0.5)
    else:
        bundle_threshold = 0.5
    print(f"Bundle threshold: {bundle_threshold}")
    if args.threshold is not None:
        print(f"Override threshold: {args.threshold}")

    y_true = []
    y_pred = []
    y_prob = []

    if isinstance(email_bundle, dict) and "vectorizer" in email_bundle and "model" in email_bundle:
        model = email_bundle["model"]
        vectorizer = email_bundle["vectorizer"]
        if hasattr(model, "predict_proba"):
            texts = [text for text, _ in samples]
            probs = model.predict_proba(vectorizer.transform(texts))[:, 1]
            y_prob = [float(p) for p in probs]

    for text, label in samples:
        prediction = service.predict_text(text, text_type="email")
        pred_value = int(prediction["predictions"][0])
        y_true.append(label)
        y_pred.append(pred_value)

    if args.threshold is not None and y_prob:
        y_pred = [1 if p >= args.threshold else 0 for p in y_prob]

    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])

    print("\nBackend detection (email CSV benchmark):")
    print("Confusion matrix [rows=true, cols=pred]:")
    print(cm)
    print("\nClassification report:")
    print(classification_report(y_true, y_pred, digits=4, target_names=["Safe", "Phishing"]))

    if args.sweep_thresholds and y_prob:
        print("\nThreshold sweep (Phishing F1):")
        for threshold in np.arange(0.1, 0.91, 0.1):
            preds = [1 if p >= float(threshold) else 0 for p in y_prob]
            score = f1_score(y_true, preds, pos_label=1)
            print(f"threshold={threshold:.1f} f1={score:.4f}")


if __name__ == "__main__":
    main()
