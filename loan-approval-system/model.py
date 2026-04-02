import os
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
import joblib

def generate_synthetic_data(filepath, num_samples=2000):
    np.random.seed(42)
    
    names = [f"Applicant_{i}" for i in range(num_samples)]
    ages = np.random.randint(18, 71, size=num_samples)
    genders = np.random.choice(["Male", "Female"], size=num_samples)
    marital_status = np.random.choice(["Single", "Married"], size=num_samples)
    education = np.random.choice(["Graduate", "Not Graduate"], size=num_samples)
    emp_types = np.random.choice(["Salaried", "Self-Employed", "Business"], size=num_samples)
    
    annual_incomes = np.random.randint(180000, 2500000, size=num_samples)
    loan_amounts = np.random.randint(50000, 5000000, size=num_samples)
    loan_terms = np.random.choice([12, 24, 36, 60, 120, 180, 240, 360], size=num_samples)
    credit_scores = np.random.randint(300, 901, size=num_samples)
    
    properties = np.random.choice(["Urban", "Semi-Urban", "Rural"], size=num_samples)
    purposes = np.random.choice(["Home", "Education", "Business", "Personal", "Vehicle"], size=num_samples)
    
    # Calculate some realistic target based on typical credit rules
    # Higher credit score, lower Debt-To-Income (DTI), reasonable loan amount vs term 
    targets = []
    for i in range(num_samples):
        # basic checks
        total_income = annual_incomes[i]
        annual_payment = (loan_amounts[i] / np.maximum(1, loan_terms[i])) * 12
        dti = annual_payment / np.maximum(1, total_income)
        
        prob = 0.5
        if credit_scores[i] > 750: prob += 0.15
        elif credit_scores[i] < 600: prob -= 0.2
        
        if dti < 0.4: prob += 0.1
        elif dti > 0.6: prob -= 0.15
        
        if education[i] == "Graduate": prob += 0.05
        
        prob = max(0.15, min(0.85, prob))
        approved = np.random.binomial(1, prob)
        targets.append(approved)
        
    df = pd.DataFrame({
        "FullName": names,
        "Age": ages,
        "Gender": genders,
        "MaritalStatus": marital_status,
        "Education": education,
        "EmploymentType": emp_types,
        "AnnualIncome": annual_incomes,
        "LoanAmount": loan_amounts,
        "LoanTerm": loan_terms,
        "CreditScore": credit_scores,
        "PropertyArea": properties,
        "LoanPurpose": purposes,
        "Loan_Status": targets
    })
    
    df.to_csv(filepath, index=False)
    print(f"Generated {num_samples} samples of synthetic data at {filepath}")
    return df

def train_model():
    data_file = "loan_data.csv"
    if not os.path.exists(data_file):
        df = generate_synthetic_data(data_file)
    else:
        df = pd.read_csv(data_file)
        
    # FullName isn't used for prediction but requested as input.
    features = [
        "Age", "Gender", "MaritalStatus", "Education", "EmploymentType", 
        "AnnualIncome", "LoanAmount", "LoanTerm", 
        "CreditScore", "PropertyArea", "LoanPurpose"
    ]
    
    X = df[features].copy()
    y = df["Loan_Status"]
    
    # Encode categorical columns
    categorical_cols = ["Gender", "MaritalStatus", "Education", "EmploymentType", "PropertyArea", "LoanPurpose"]
    encoders = {}
    
    for col in categorical_cols:
        le = LabelEncoder()
        X[col] = le.fit_transform(X[col])
        encoders[col] = le
        
    # Train Random Forest with constraints to prevent 100% pure leaf overconfidence
    rf = RandomForestClassifier(n_estimators=100, max_depth=6, min_samples_leaf=10, random_state=42)
    rf.fit(X, y)
    
    print(f"Model Training complete. Training accuracy: {rf.score(X, y):.4f}")
    
    # Save the model and encoders
    model_data = {
        "model": rf,
        "encoders": encoders,
        "features": features
    }
    
    joblib.dump(model_data, "model.pkl")
    print("Saved model to model.pkl successfully.")

if __name__ == "__main__":
    train_model()
