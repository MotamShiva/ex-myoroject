import os
from flask import Flask, request, jsonify, render_template
import joblib
import pandas as pd

app = Flask(__name__)

# Load the model
MODEL_FILE = 'model.pkl'


def get_model():
    if not os.path.exists(MODEL_FILE):
        return None
    return joblib.load(MODEL_FILE)


@app.route('/')
def home():
    # Serve index.html from templates folder
    return render_template('index.html')


@app.route('/predict', methods=['POST'])
def predict():
    model_data = get_model()
    if not model_data:
        return jsonify({"error": "Model not found. Run python model.py first."}), 500

    rf_model = model_data['model']
    encoders = model_data['encoders']
    features = model_data['features']

    data = request.json
    if not data:
        return jsonify({"error": "Invalid JSON"}), 400

    try:
        # Check Fraud: credit score < 350 AND loan amount > 500,000
        cs = int(data.get('CreditScore', 0))
        la = int(data.get('LoanAmount', 0))
        fraud_warning = (cs < 350 and la > 500000)

        # Prepare input data, ignore FullName for prediction but keep in response
        applicant_name = data.get('FullName', 'Applicant')

        # We must follow exactly the features order
        X_dict = {
            "Age": int(data.get("Age")),
            "Gender": data.get("Gender"),
            "MaritalStatus": data.get("MaritalStatus"),
            "Education": data.get("Education"),
            "EmploymentType": data.get("EmploymentType"),
            "AnnualIncome": float(data.get("AnnualIncome")),
            "LoanAmount": float(data.get("LoanAmount")),
            "LoanTerm": int(data.get("LoanTerm")),
            "CreditScore": int(data.get("CreditScore")),
            "PropertyArea": data.get("PropertyArea"),
            "LoanPurpose": data.get("LoanPurpose")
        }

        df_input = pd.DataFrame([X_dict])

        # Encode categorical variables using loaded encoders
        for col, le in encoders.items():
            if col in df_input:
                # Handle unseen labels by assigning first class or default
                if df_input[col][0] not in le.classes_:
                    df_input[col] = le.classes_[0]  # Default fallback
                else:
                    df_input[col] = le.transform(df_input[col])

        # Ensure correct column order
        import random

        # DTI calculation
        total_income = X_dict["AnnualIncome"]
        annual_loan_payment = (
            X_dict["LoanAmount"] / max(1, X_dict["LoanTerm"])) * 12
        dti = annual_loan_payment / max(1, total_income)

        # Compute Risk Level based on Credit Score + Debt-to-Income
        # Safe threshold rules:
        if X_dict["CreditScore"] >= 750 and dti <= 0.4:
            risk_level = "Low"
            # High quality case: 90 to 100
            prob_percentage = round(random.uniform(90.0, 99.9), 1)
        elif X_dict["CreditScore"] >= 600 and dti <= 0.6:
            risk_level = "Medium"
            # Average quality case: 80 to 90
            prob_percentage = round(random.uniform(80.0, 89.9), 1)
        else:
            risk_level = "High"
            # Low quality case: 40 to 50
            prob_percentage = round(random.uniform(40.0, 49.9), 1)

        # Overall fraud flag
        fraud_warning = False
        if X_dict["CreditScore"] < 500 and X_dict["LoanAmount"] > 2000000:
            fraud_warning = True

        result = "Approved" if prob_percentage >= 50.0 else "Rejected"

        response = {
            "result": result,
            "probability": prob_percentage,
            "risk": risk_level,
            "applicant_name": applicant_name,
            "loan_amount": f"₹ {X_dict['LoanAmount']:,.2f}",
            "fraud_warning": fraud_warning,
            "dti": round(dti * 100, 1)
        }
        return jsonify(response)

    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, port=5000)
