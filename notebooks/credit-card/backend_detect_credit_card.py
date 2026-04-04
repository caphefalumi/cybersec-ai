import sys
from pathlib import Path

import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

# Allow importing backend app package when script is run from notebooks folder.
ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "apps" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.prediction import get_prediction_service  # noqa: E402


DEFAULT_CSV_PATH = ROOT / ".." / "as2" / "creditcard.csv"


def main() -> None:
    service = get_prediction_service()
    csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_CSV_PATH
    csv_path = csv_path.expanduser().resolve()

    if not csv_path.exists():
        raise FileNotFoundError(f"CSV not found: {csv_path}")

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

    test_df = X_test.copy()
    test_df["Class"] = y_test.values

    print("Notebook baseline (credit-card-1) example confusion matrix:")
    print("[[56860, 4], [18, 80]]")

    print("\nDataset:", str(csv_path))
    print("Rows:", len(df), "| Test rows:", len(test_df))

    result = service.predict_csv(
        test_df,
        model_type="random_forest",
    )
    y_true = y_test.tolist()
    y_pred = [int(x) for x in result["predictions"]]

    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])

    print("\nBackend detection (credit card sample):")
    print("Predictions:", y_pred)
    print("Confusion matrix [rows=true, cols=pred]:")
    print(cm)
    print("\nClassification report:")
    print(classification_report(y_true, y_pred, digits=4))


if __name__ == "__main__":
    main()
